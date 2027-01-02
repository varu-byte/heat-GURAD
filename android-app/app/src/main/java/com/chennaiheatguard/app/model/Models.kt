package com.chennaiheatguard.app.model

enum class RiskLevel {
    LOW,
    MODERATE,
    HIGH,
    EXTREME,
}

enum class Language {
    EN,
    TA,
}

enum class ReliefType {
    WATER,
    SHADE,
    COOLING,
}

enum class WorkerTab {
    HOME,
    MAP,
    COOLROUTE,
    RELIEF,
    ALERTS,
}

enum class AppPortal {
    WORKER,
    AUTHORITY,
}

data class ChennaiZone(
    val id: String,
    val nameEn: String,
    val nameTa: String,
    val wardNo: Int,
    val lat: Double,
    val lng: Double,
    val treeCoverPct: Int,
    val builtUpPct: Int,
)

data class HourlyReading(
    val hour: String,
    val hourNum: Int,
    val tempC: Double,
    val humidityPct: Double,
    val heatIndexC: Double,
    val streetEstimateC: Double,
    val risk: RiskLevel,
    val isSafer: Boolean,
    val isAvoid: Boolean,
)

data class DailyForecastSummary(
    val dayIndex: Int,
    val labelEn: String,
    val labelTa: String,
    val peakHeatIndexC: Double,
    val minTempC: Double,
    val maxTempC: Double,
    val avgHumidityPct: Int,
    val peakRisk: RiskLevel,
    val saferWindow: String,
    val riskyWindow: String,
)

data class WeatherSnapshot(
    val tempC: Double,
    val humidityPct: Double,
    val heatIndexC: Double,
    val streetEstimateC: Double,
    val risk: RiskLevel,
    val hourly: List<HourlyReading>,
    val dailySummaries: List<DailyForecastSummary> = emptyList(),
    val updatedTimeLabel: String,
    val isLive: Boolean,
    val isFromCache: Boolean,
)

data class ZoneHeatSummary(
    val zone: ChennaiZone,
    val tempC: Double,
    val humidityPct: Double,
    val heatIndexC: Double,
    val risk: RiskLevel,
    val extremeHoursToday: Int,
    val hourly: List<HourlyReading>,
)

data class Esp32SensorNode(
    val id: String,
    val zoneId: String,
    val zoneName: String,
    val locationDesc: String,
    val tempC: Double,
    val humidityPct: Double,
    val heatIndexC: Double,
    val status: String,
    val batteryPct: Int,
    val lastReadingTimeLabel: String,
)

data class ReliefPoint(
    val id: String,
    val zoneId: String,
    val nameEn: String,
    val nameTa: String,
    val type: ReliefType,
    val lat: Double,
    val lng: Double,
    val addressEn: String,
    val addressTa: String,
    val capacity: Int,
    val verified: Boolean,
    val facilities: List<String>,
)

data class ReliefPointWithDistance(
    val point: ReliefPoint,
    val distanceKm: Double,
)

data class HeatAdvice(
    val title: String,
    val summary: String,
    val actions: List<String>,
)

data class SafetyTip(
    val badgeEn: String,
    val badgeTa: String,
    val titleEn: String,
    val titleTa: String,
    val bodyEn: String,
    val bodyTa: String,
    val isEmergency: Boolean = false,
)

data class UserCoords(
    val lat: Double,
    val lng: Double,
)

data class WorkerUiState(
    val lang: Language = Language.EN,
    val darkMode: Boolean = false,
    val highContrast: Boolean = false,
    val largeText: Boolean = false,
    val portal: AppPortal = AppPortal.WORKER,
    val activeTab: WorkerTab = WorkerTab.HOME,
    val selectedZoneId: String = "koyambedu",
    val userCoords: UserCoords? = null,
    val isLocating: Boolean = false,
    val locationNotice: String? = null,
    val weather: WeatherSnapshot? = null,
    val isLoadingWeather: Boolean = true,
    val weatherError: String? = null,
    val selectedHourNum: Int? = null,
    val currentChennaiHour: Int = 12,
    val todayBreakCount: Int = 0,
    val breakJustLogged: Boolean = false,
    val heatRiseAlertsEnabled: Boolean = true,
    val zoneSummaries: List<ZoneHeatSummary> = emptyList(),
    val isLoadingZones: Boolean = false,
    val espServerUrl: String = "http://192.168.1.100:3000",
    val espSensors: List<Esp32SensorNode> = emptyList(),
    val isLoadingSensors: Boolean = false,
    val espSensorStatusMessage: String? = null,
    val espSensorError: String? = null,
)
