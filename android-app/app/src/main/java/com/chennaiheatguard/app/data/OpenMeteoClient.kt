package com.chennaiheatguard.app.data

import android.content.Context
import com.chennaiheatguard.app.model.ChennaiZone
import com.chennaiheatguard.app.model.DailyForecastSummary
import com.chennaiheatguard.app.model.HourlyReading
import com.chennaiheatguard.app.model.RiskLevel
import com.chennaiheatguard.app.model.WeatherSnapshot
import com.chennaiheatguard.app.model.ZoneHeatSummary
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.roundToInt

class OpenMeteoClient(context: Context) {
    private val prefs = context.getSharedPreferences("chg_weather_cache", Context.MODE_PRIVATE)
    private val memoryCache = mutableMapOf<String, Pair<Long, WeatherSnapshot>>()
    private val cacheTtlMs = 12 * 60 * 1000L

    suspend fun fetchPointWeather(
        lat: Double,
        lng: Double,
        zoneContext: ChennaiZone,
        forceRefresh: Boolean = false,
    ): Result<WeatherSnapshot> = withContext(Dispatchers.IO) {
        val key = "${String.format(Locale.US, "%.2f", lat)}_${String.format(Locale.US, "%.2f", lng)}"

        if (!forceRefresh) {
            val cached = memoryCache[key]
            if (cached != null && System.currentTimeMillis() - cached.first < cacheTtlMs) {
                return@withContext Result.success(cached.second)
            }
        }

        val urlString =
            "https://api.open-meteo.com/v1/forecast" +
                "?latitude=${String.format(Locale.US, "%.4f", lat)}" +
                "&longitude=${String.format(Locale.US, "%.4f", lng)}" +
                "&current=temperature_2m,relative_humidity_2m" +
                "&hourly=temperature_2m,relative_humidity_2m" +
                "&timezone=Asia%2FKolkata" +
                "&forecast_days=3"

        try {
            val conn = (URL(urlString).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 9000
                readTimeout = 9000
                setRequestProperty("Accept", "application/json")
            }

            val code = conn.responseCode
            if (code !in 200..299) {
                throw IllegalStateException("Open-Meteo returned HTTP $code")
            }

            val body = conn.inputStream.bufferedReader().use { it.readText() }
            conn.disconnect()

            val updatedLabel = formatIstTimeNow()
            val snapshot = parseOpenMeteoJson(
                jsonText = body,
                zoneContext = zoneContext,
                updatedLabel = updatedLabel,
                isLive = true,
                isFromCache = false,
            )

            memoryCache[key] = System.currentTimeMillis() to snapshot
            prefs.edit()
                .putString("json_$key", body)
                .putString("time_$key", updatedLabel)
                .apply()

            Result.success(snapshot)
        } catch (err: Exception) {
            val savedJson = prefs.getString("json_$key", null)
            val savedTime = prefs.getString("time_$key", "") ?: ""
            if (savedJson != null) {
                return@withContext try {
                    val offlineSnap = parseOpenMeteoJson(
                        jsonText = savedJson,
                        zoneContext = zoneContext,
                        updatedLabel = savedTime,
                        isLive = false,
                        isFromCache = true,
                    )
                    Result.success(offlineSnap)
                } catch (_: Exception) {
                    Result.failure(err)
                }
            }
            Result.failure(err)
        }
    }

    /**
     * Derives all 10 Chennai zone heat summaries from a single live Chennai weather reading
     * adjusted by each ward's verified urban morphology (tree cover % vs built-up %),
     * so Heat Map and Authority Priority Report load instantaneously without 10 slow serial calls.
     */
    fun buildAllZoneSummaries(baseSnapshot: WeatherSnapshot): List<ZoneHeatSummary> {
        val nowHour = HeatIndexMath.currentChennaiHour()
        return ChennaiData.zones.map { zone ->
            val zoneHourly = baseSnapshot.hourly.map { hr ->
                val adjustedHi = HeatIndexMath.predictStreetLevelHeatIndex(
                    baseHeatIndex = hr.heatIndexC,
                    hourNum = hr.hourNum,
                    treeCoverPct = zone.treeCoverPct,
                    builtUpPct = zone.builtUpPct,
                )
                val risk = HeatIndexMath.getRiskLevel(adjustedHi)
                hr.copy(
                    heatIndexC = adjustedHi,
                    streetEstimateC = adjustedHi,
                    risk = risk,
                    isSafer = risk == RiskLevel.LOW,
                    isAvoid = risk == RiskLevel.EXTREME || (risk == RiskLevel.HIGH && hr.hourNum in 11..16),
                )
            }
            val currentAdjustedHi = HeatIndexMath.predictStreetLevelHeatIndex(
                baseHeatIndex = baseSnapshot.heatIndexC,
                hourNum = nowHour,
                treeCoverPct = zone.treeCoverPct,
                builtUpPct = zone.builtUpPct,
            )
            val extremeHours = zoneHourly.count { it.heatIndexC > HeatIndexMath.EXTREME_THRESHOLD }
            ZoneHeatSummary(
                zone = zone,
                tempC = baseSnapshot.tempC,
                humidityPct = baseSnapshot.humidityPct,
                heatIndexC = currentAdjustedHi,
                risk = HeatIndexMath.getRiskLevel(currentAdjustedHi),
                extremeHoursToday = extremeHours,
                hourly = zoneHourly,
            )
        }
    }

    private fun parseOpenMeteoJson(
        jsonText: String,
        zoneContext: ChennaiZone,
        updatedLabel: String,
        isLive: Boolean,
        isFromCache: Boolean,
    ): WeatherSnapshot {
        val root = JSONObject(jsonText)
        val hourlyObj = root.getJSONObject("hourly")
        val times = hourlyObj.getJSONArray("time")
        val temps = hourlyObj.getJSONArray("temperature_2m")
        val hums = hourlyObj.getJSONArray("relative_humidity_2m")

        val workdayHourly = mutableListOf<HourlyReading>()
        val nowHour = HeatIndexMath.currentChennaiHour()
        var currentTempFallback = 31.0
        var currentHumFallback = 65.0

        val dayDates = mutableListOf<String>()
        val dayBuckets = linkedMapOf<String, MutableList<HourlyReading>>()

        for (i in 0 until times.length()) {
            val timeIso = times.getString(i)
            val dateKey = timeIso.substringBefore("T", "")
            val hourPart = timeIso.substringAfter("T", "00:00").take(2).toIntOrNull() ?: continue
            val temp = HeatIndexMath.round1(temps.getDouble(i))
            val hum = HeatIndexMath.round1(hums.getDouble(i))

            if (dateKey.isNotEmpty() && !dayBuckets.containsKey(dateKey)) {
                dayDates.add(dateKey)
                dayBuckets[dateKey] = mutableListOf()
            }

            val hi = HeatIndexMath.calculateRothfuszHeatIndex(temp, hum)
            val street = HeatIndexMath.predictStreetLevelHeatIndex(
                baseHeatIndex = hi,
                hourNum = hourPart,
                treeCoverPct = zoneContext.treeCoverPct,
                builtUpPct = zoneContext.builtUpPct,
            )
            val risk = HeatIndexMath.getRiskLevel(hi)
            val isSafer = risk == RiskLevel.LOW
            val isAvoid = risk == RiskLevel.EXTREME || (risk == RiskLevel.HIGH && hourPart in 11..16)

            val reading = HourlyReading(
                hour = HeatIndexMath.formatClockHour(hourPart),
                hourNum = hourPart,
                tempC = temp,
                humidityPct = hum,
                heatIndexC = hi,
                streetEstimateC = street,
                risk = risk,
                isSafer = isSafer,
                isAvoid = isAvoid,
            )

            dayBuckets[dateKey]?.add(reading)

            if (dayDates.firstOrNull() == dateKey) {
                if (hourPart == nowHour) {
                    currentTempFallback = temp
                    currentHumFallback = hum
                }
                if (hourPart in 6..22) {
                    workdayHourly.add(reading)
                }
            }
        }

        val dailySummaries = dayDates.take(3).mapIndexed { idx, dateKey ->
            val list = dayBuckets[dateKey].orEmpty()
            val workday = list.filter { it.hourNum in 6..22 }.ifEmpty { list }
            val peakHi = workday.maxOfOrNull { it.heatIndexC } ?: 32.0
            val minT = workday.minOfOrNull { it.tempC } ?: 26.0
            val maxT = workday.maxOfOrNull { it.tempC } ?: 34.0
            val avgHum = if (workday.isNotEmpty()) workday.map { it.humidityPct }.average().roundToInt() else 65
            val safer = workday.filter { it.isSafer }.map { it.hour }
            val risky = workday.filter { it.isAvoid }.map { it.hour }

            val labelEn = when (idx) {
                0 -> "Today"
                1 -> "Tomorrow"
                else -> "Day 3"
            }
            val labelTa = when (idx) {
                0 -> "இன்று"
                1 -> "நாளை"
                else -> "நாள் 3"
            }

            DailyForecastSummary(
                dayIndex = idx,
                labelEn = labelEn,
                labelTa = labelTa,
                peakHeatIndexC = peakHi,
                minTempC = minT,
                maxTempC = maxT,
                avgHumidityPct = avgHum,
                peakRisk = HeatIndexMath.getRiskLevel(peakHi),
                saferWindow = when {
                    safer.size >= 2 -> "${safer.first()} – ${safer.last()}"
                    safer.size == 1 -> safer.first()
                    else -> "Before 9 AM"
                },
                riskyWindow = when {
                    risky.size >= 2 -> "${risky.first()} – ${risky.last()}"
                    risky.size == 1 -> risky.first()
                    else -> "12 PM – 4 PM"
                },
            )
        }

        val currentObj = root.optJSONObject("current")
        val currentTemp = if (currentObj != null && currentObj.has("temperature_2m")) {
            HeatIndexMath.round1(currentObj.getDouble("temperature_2m"))
        } else {
            currentTempFallback
        }
        val currentHum = if (currentObj != null && currentObj.has("relative_humidity_2m")) {
            HeatIndexMath.round1(currentObj.getDouble("relative_humidity_2m"))
        } else {
            currentHumFallback
        }

        val currentHi = HeatIndexMath.calculateRothfuszHeatIndex(currentTemp, currentHum)
        val currentStreet = HeatIndexMath.predictStreetLevelHeatIndex(
            baseHeatIndex = currentHi,
            hourNum = nowHour,
            treeCoverPct = zoneContext.treeCoverPct,
            builtUpPct = zoneContext.builtUpPct,
        )
        val currentRisk = HeatIndexMath.getRiskLevel(currentHi)

        return WeatherSnapshot(
            tempC = currentTemp,
            humidityPct = currentHum,
            heatIndexC = currentHi,
            streetEstimateC = currentStreet,
            risk = currentRisk,
            hourly = workdayHourly,
            dailySummaries = dailySummaries,
            updatedTimeLabel = updatedLabel,
            isLive = isLive,
            isFromCache = isFromCache,
        )
    }

    private fun formatIstTimeNow(): String {
        val sdf = SimpleDateFormat("h:mm a", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("Asia/Kolkata")
        return sdf.format(Date())
    }
}
