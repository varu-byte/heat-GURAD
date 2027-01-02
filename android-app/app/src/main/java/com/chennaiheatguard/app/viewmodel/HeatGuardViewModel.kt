package com.chennaiheatguard.app.viewmodel

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.chennaiheatguard.app.data.ChennaiData
import com.chennaiheatguard.app.data.Esp32ApiClient
import com.chennaiheatguard.app.data.HeatIndexMath
import com.chennaiheatguard.app.data.NotificationHelper
import com.chennaiheatguard.app.data.OpenMeteoClient
import com.chennaiheatguard.app.model.AppPortal
import com.chennaiheatguard.app.model.ChennaiZone
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.ReliefPointWithDistance
import com.chennaiheatguard.app.model.ReliefType
import com.chennaiheatguard.app.model.RiskLevel
import com.chennaiheatguard.app.model.UserCoords
import com.chennaiheatguard.app.model.WorkerTab
import com.chennaiheatguard.app.model.WorkerUiState
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

class HeatGuardViewModel(application: Application) : AndroidViewModel(application) {
    private val weatherClient = OpenMeteoClient(application)
    private val esp32Client = Esp32ApiClient()
    private val prefs = application.getSharedPreferences("chg_worker_prefs", Context.MODE_PRIVATE)
    private var lastNotifiedRisk: RiskLevel? = null

    private val _uiState = MutableStateFlow(loadInitialState())
    val uiState: StateFlow<WorkerUiState> = _uiState.asStateFlow()

    init {
        refreshWeather(forceRefresh = false)
    }

    private fun loadInitialState(): WorkerUiState {
        val savedLang = if (prefs.getString("lang", "en") == "ta") Language.TA else Language.EN
        val savedZone = prefs.getString("zone_id", "koyambedu") ?: "koyambedu"
        val savedDark = prefs.getBoolean("dark_mode", false)
        val savedContrast = prefs.getBoolean("high_contrast", false)
        val savedLarge = prefs.getBoolean("large_text", false)
        val savedAlerts = prefs.getBoolean("heat_rise_alerts", true)
        val savedServer = prefs.getString("esp_server_url", "http://192.168.1.100:3000") ?: "http://192.168.1.100:3000"

        val todayKey = HeatIndexMath.currentChennaiDayKey()
        val storedBreakDay = prefs.getString("break_day", "")
        val todayBreaks = if (storedBreakDay == todayKey) {
            prefs.getInt("break_count", 0)
        } else {
            0
        }

        return WorkerUiState(
            lang = savedLang,
            darkMode = savedDark,
            highContrast = savedContrast,
            largeText = savedLarge,
            selectedZoneId = savedZone,
            currentChennaiHour = HeatIndexMath.currentChennaiHour(),
            todayBreakCount = todayBreaks,
            heatRiseAlertsEnabled = savedAlerts,
            espServerUrl = savedServer,
        )
    }

    fun activeZone(): ChennaiZone {
        val state = _uiState.value
        val coords = state.userCoords
        if (coords != null) {
            return ChennaiData.findNearestZone(coords.lat, coords.lng)
        }
        return ChennaiData.zones.find { it.id == state.selectedZoneId } ?: ChennaiData.zones.first()
    }

    fun sortedReliefPoints(): List<ReliefPointWithDistance> {
        val state = _uiState.value
        val zone = activeZone()
        val baseLat = state.userCoords?.lat ?: zone.lat
        val baseLng = state.userCoords?.lng ?: zone.lng
        return ChennaiData.reliefPoints
            .map { rp ->
                ReliefPointWithDistance(
                    point = rp,
                    distanceKm = HeatIndexMath.haversineKm(baseLat, baseLng, rp.lat, rp.lng),
                )
            }
            .sortedBy { it.distanceKm }
    }

    fun nearestWaterPoint(): ReliefPointWithDistance? {
        return sortedReliefPoints().firstOrNull { it.point.type == ReliefType.WATER }
    }

    fun setLanguage(lang: Language) {
        prefs.edit().putString("lang", if (lang == Language.TA) "ta" else "en").apply()
        _uiState.update { it.copy(lang = lang) }
    }

    fun toggleDarkMode() {
        val next = !_uiState.value.darkMode
        prefs.edit().putBoolean("dark_mode", next).apply()
        _uiState.update { it.copy(darkMode = next) }
    }

    fun toggleHighContrast() {
        val next = !_uiState.value.highContrast
        prefs.edit().putBoolean("high_contrast", next).apply()
        _uiState.update { it.copy(highContrast = next) }
    }

    fun toggleLargeText() {
        val next = !_uiState.value.largeText
        prefs.edit().putBoolean("large_text", next).apply()
        _uiState.update { it.copy(largeText = next) }
    }

    fun toggleHeatRiseAlerts(enabled: Boolean) {
        prefs.edit().putBoolean("heat_rise_alerts", enabled).apply()
        _uiState.update { it.copy(heatRiseAlertsEnabled = enabled) }
    }

    fun setPortal(portal: AppPortal) {
        _uiState.update { it.copy(portal = portal) }
        if (portal == AppPortal.AUTHORITY && _uiState.value.espSensors.isEmpty()) {
            refreshEsp32Sensors()
        }
    }

    fun setActiveTab(tab: WorkerTab) {
        _uiState.update { it.copy(portal = AppPortal.WORKER, activeTab = tab) }
    }

    fun selectZone(zoneId: String) {
        prefs.edit().putString("zone_id", zoneId).apply()
        _uiState.update {
            it.copy(
                selectedZoneId = zoneId,
                userCoords = null,
                locationNotice = null,
                selectedHourNum = null,
            )
        }
        refreshWeather(forceRefresh = false)
    }

    fun selectHour(hourNum: Int?) {
        _uiState.update { it.copy(selectedHourNum = hourNum) }
    }

    fun setLocating(locating: Boolean) {
        _uiState.update { it.copy(isLocating = locating) }
    }

    fun onGpsLocationResolved(lat: Double, lng: Double) {
        val nearest = ChennaiData.findNearestZone(lat, lng)
        _uiState.update {
            it.copy(
                userCoords = UserCoords(lat, lng),
                selectedZoneId = nearest.id,
                isLocating = false,
                locationNotice = null,
                selectedHourNum = null,
            )
        }
        refreshWeather(forceRefresh = true)
    }

    fun onGpsLocationFailed(reasonEn: String, reasonTa: String) {
        val lang = _uiState.value.lang
        _uiState.update {
            it.copy(
                isLocating = false,
                userCoords = null,
                locationNotice = if (lang == Language.TA) reasonTa else reasonEn,
            )
        }
    }

    fun refreshWeather(forceRefresh: Boolean = true) {
        val state = _uiState.value
        val zone = activeZone()
        val lat = state.userCoords?.lat ?: zone.lat
        val lng = state.userCoords?.lng ?: zone.lng

        _uiState.update {
            it.copy(
                isLoadingWeather = true,
                weatherError = null,
                currentChennaiHour = HeatIndexMath.currentChennaiHour(),
            )
        }

        viewModelScope.launch {
            val result = weatherClient.fetchPointWeather(
                lat = lat,
                lng = lng,
                zoneContext = zone,
                forceRefresh = forceRefresh,
            )

            result.onSuccess { snapshot ->
                val prev = lastNotifiedRisk
                if (
                    _uiState.value.heatRiseAlertsEnabled &&
                    snapshot.risk != RiskLevel.LOW &&
                    prev != null &&
                    HeatIndexMath.getRiskRank(snapshot.risk) > HeatIndexMath.getRiskRank(prev)
                ) {
                    val label = if (_uiState.value.lang == Language.TA) zone.nameTa else zone.nameEn
                    NotificationHelper.sendHeatRiseAlert(
                        context = getApplication(),
                        risk = snapshot.risk,
                        heatIndexC = snapshot.heatIndexC,
                        locationLabel = label,
                        lang = _uiState.value.lang,
                    )
                }
                lastNotifiedRisk = snapshot.risk
                val allZones = weatherClient.buildAllZoneSummaries(snapshot)

                _uiState.update {
                    it.copy(
                        weather = snapshot,
                        zoneSummaries = allZones,
                        isLoadingWeather = false,
                        weatherError = null,
                    )
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isLoadingWeather = false,
                        weatherError = err.message ?: "Unable to fetch Open-Meteo readings.",
                    )
                }
            }
        }
    }

    fun updateEspServerUrl(url: String) {
        prefs.edit().putString("esp_server_url", url).apply()
        _uiState.update { it.copy(espServerUrl = url, espSensorError = null) }
    }

    fun refreshEsp32Sensors() {
        val url = _uiState.value.espServerUrl
        _uiState.update { it.copy(isLoadingSensors = true, espSensorError = null) }
        viewModelScope.launch {
            esp32Client.fetchSensors(url)
                .onSuccess { list ->
                    _uiState.update {
                        it.copy(
                            espSensors = list,
                            isLoadingSensors = false,
                            espSensorError = null,
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoadingSensors = false,
                            espSensorError = "Could not reach $url/api/sensors (${err.message ?: "offline"}). Make sure phone & PC share Wi-Fi.",
                        )
                    }
                }
        }
    }

    fun sendEsp32TestPacket(sensorId: String, zoneId: String, tempC: Double, humidityPct: Double) {
        val url = _uiState.value.espServerUrl
        _uiState.update {
            it.copy(
                isLoadingSensors = true,
                espSensorError = null,
                espSensorStatusMessage = null,
            )
        }
        viewModelScope.launch {
            esp32Client.postSensorPacket(url, sensorId, zoneId, tempC, humidityPct)
                .onSuccess { msg ->
                    _uiState.update { it.copy(espSensorStatusMessage = msg, isLoadingSensors = false) }
                    refreshEsp32Sensors()
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoadingSensors = false,
                            espSensorError = err.message ?: "Failed to post test packet.",
                        )
                    }
                }
        }
    }

    fun logFifteenMinuteBreak() {
        val todayKey = HeatIndexMath.currentChennaiDayKey()
        val nextCount = _uiState.value.todayBreakCount + 1
        prefs.edit()
            .putString("break_day", todayKey)
            .putInt("break_count", nextCount)
            .apply()

        _uiState.update {
            it.copy(
                todayBreakCount = nextCount,
                breakJustLogged = true,
            )
        }

        viewModelScope.launch {
            delay(3500)
            _uiState.update { it.copy(breakJustLogged = false) }
        }
    }
}
