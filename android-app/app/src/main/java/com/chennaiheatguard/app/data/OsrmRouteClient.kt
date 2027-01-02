package com.chennaiheatguard.app.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

data class LatLngPoint(val lat: Double, val lng: Double)

data class StreetRouteGeometry(
    val points: List<LatLngPoint>,
    val distanceMeters: Double,
    val durationMinutes: Int,
    val isRealStreetRoute: Boolean,
)

class OsrmRouteClient {
    suspend fun fetchWalkingRoute(
        start: LatLngPoint,
        end: LatLngPoint,
        waypoint: LatLngPoint? = null,
    ): StreetRouteGeometry = withContext(Dispatchers.IO) {
        val coordsSegment = if (waypoint != null) {
            String.format(
                Locale.US,
                "%.5f,%.5f;%.5f,%.5f;%.5f,%.5f",
                start.lng, start.lat,
                waypoint.lng, waypoint.lat,
                end.lng, end.lat,
            )
        } else {
            String.format(
                Locale.US,
                "%.5f,%.5f;%.5f,%.5f",
                start.lng, start.lat,
                end.lng, end.lat,
            )
        }

        val urlStr =
            "https://router.project-osrm.org/route/v1/foot/$coordsSegment" +
                "?overview=full&geometries=geojson"

        try {
            val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 7000
                readTimeout = 7000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "ChennaiHeatGuard-Android/1.2")
            }

            if (conn.responseCode in 200..299) {
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()
                val root = JSONObject(body)
                val routes = root.optJSONArray("routes")
                if (routes != null && routes.length() > 0) {
                    val best = routes.getJSONObject(0)
                    val distMeters = best.optDouble("distance", 0.0)
                    val durSec = best.optDouble("duration", 0.0)
                    val geom = best.getJSONObject("geometry")
                    val coords = geom.getJSONArray("coordinates")
                    val pts = mutableListOf<LatLngPoint>()
                    for (i in 0 until coords.length()) {
                        val pair = coords.getJSONArray(i)
                        pts.add(LatLngPoint(lat = pair.getDouble(1), lng = pair.getDouble(0)))
                    }
                    if (pts.size >= 2 && distMeters > 10.0) {
                        val walkMins = max(2, (distMeters / 75.0).roundToInt().coerceAtLeast((durSec / 60.0).roundToInt()))
                        return@withContext StreetRouteGeometry(
                            points = pts,
                            distanceMeters = distMeters,
                            durationMinutes = walkMins,
                            isRealStreetRoute = true,
                        )
                    }
                }
            } else {
                conn.disconnect()
            }
        } catch (_: Exception) {
            // Fall through to clean offline corridor geometry
        }

        buildFallbackGeometry(start, end, waypoint)
    }

    private fun buildFallbackGeometry(
        start: LatLngPoint,
        end: LatLngPoint,
        waypoint: LatLngPoint?,
    ): StreetRouteGeometry {
        val pts = mutableListOf<LatLngPoint>()
        pts.add(start)
        if (waypoint != null) {
            pts.add(LatLngPoint((start.lat + waypoint.lat) / 2.0, waypoint.lng))
            pts.add(waypoint)
            pts.add(LatLngPoint(waypoint.lat, (waypoint.lng + end.lng) / 2.0))
        } else {
            val midLat = (start.lat + end.lat) / 2.0
            val midLng = (start.lng + end.lng) / 2.0
            pts.add(LatLngPoint(midLat, start.lng + (end.lng - start.lng) * 0.35))
            pts.add(LatLngPoint(start.lat + (end.lat - start.lat) * 0.72, midLng))
        }
        pts.add(end)

        var totalKm = 0.0
        for (i in 0 until pts.lastIndex) {
            totalKm += HeatIndexMath.haversineKm(pts[i].lat, pts[i].lng, pts[i + 1].lat, pts[i + 1].lng)
        }
        val distMeters = max(250.0, totalKm * 1000.0)
        return StreetRouteGeometry(
            points = pts,
            distanceMeters = distMeters,
            durationMinutes = max(3, (distMeters / 75.0).roundToInt()),
            isRealStreetRoute = false,
        )
    }
}
