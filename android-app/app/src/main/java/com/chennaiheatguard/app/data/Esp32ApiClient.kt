package com.chennaiheatguard.app.data

import com.chennaiheatguard.app.model.Esp32SensorNode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class Esp32ApiClient {
    suspend fun fetchSensors(baseUrl: String): Result<List<Esp32SensorNode>> = withContext(Dispatchers.IO) {
        val cleanBase = baseUrl.trim().trimEnd('/')
        if (cleanBase.isEmpty()) {
            return@withContext Result.failure(IllegalArgumentException("Enter your backend server URL first."))
        }

        try {
            val conn = (URL("$cleanBase/api/sensors").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("Accept", "application/json")
            }

            val code = conn.responseCode
            if (code !in 200..299) {
                throw IllegalStateException("Server returned HTTP $code")
            }

            val body = conn.inputStream.bufferedReader().use { it.readText() }
            conn.disconnect()

            val arr = JSONArray(body)
            val list = mutableListOf<Esp32SensorNode>()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                list.add(
                    Esp32SensorNode(
                        id = obj.optString("id", "ESP32-NODE"),
                        zoneId = obj.optString("zone_id", "koyambedu"),
                        zoneName = obj.optString("zone_name", "Chennai"),
                        locationDesc = obj.optString("location_desc", "Field station"),
                        tempC = obj.optDouble("last_temp", 32.0),
                        humidityPct = obj.optDouble("last_humidity", 65.0),
                        heatIndexC = obj.optDouble("last_heat_index", 36.0),
                        status = obj.optString("status", "offline"),
                        batteryPct = obj.optInt("battery_pct", 90),
                        lastReadingTimeLabel = formatIsoTo12Hour(obj.optString("last_reading_time", "")),
                    )
                )
            }
            Result.success(list)
        } catch (err: Exception) {
            Result.failure(err)
        }
    }

    suspend fun postSensorPacket(
        baseUrl: String,
        sensorId: String,
        zoneId: String,
        tempC: Double,
        humidityPct: Double,
    ): Result<String> = withContext(Dispatchers.IO) {
        val cleanBase = baseUrl.trim().trimEnd('/')
        try {
            val conn = (URL("$cleanBase/api/sensor").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "application/json")
            }

            val payload = JSONObject().apply {
                put("sensor_id", sensorId)
                put("zone_id", zoneId)
                put("temp", tempC)
                put("humidity", humidityPct)
            }

            OutputStreamWriter(conn.outputStream).use { it.write(payload.toString()) }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val respBody = stream?.bufferedReader()?.use { it.readText() } ?: ""
            conn.disconnect()

            if (code !in 200..299) {
                throw IllegalStateException("HTTP $code: $respBody")
            }

            val json = JSONObject(respBody)
            val hi = json.optDouble("heat_index", HeatIndexMath.calculateRothfuszHeatIndex(tempC, humidityPct))
            val risk = json.optString("risk", HeatIndexMath.getRiskLevel(hi).name).uppercase(Locale.US)
            Result.success("Ingested $sensorId ($zoneId) -> ${String.format(Locale.US, "%.1f", hi)}°C ($risk). Live for 30m.")
        } catch (err: Exception) {
            Result.failure(err)
        }
    }

    private fun formatIsoTo12Hour(iso: String): String {
        if (iso.isBlank()) return "—"
        return try {
            val parser = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            val parsed = parser.parse(iso.take(19)) ?: return iso
            val out = SimpleDateFormat("h:mm a", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("Asia/Kolkata")
            }
            out.format(parsed)
        } catch (_: Exception) {
            iso.takeLast(8)
        }
    }
}
