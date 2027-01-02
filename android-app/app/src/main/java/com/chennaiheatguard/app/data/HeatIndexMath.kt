package com.chennaiheatguard.app.data

import com.chennaiheatguard.app.model.HeatAdvice
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.RiskLevel
import java.util.Calendar
import java.util.TimeZone
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round
import kotlin.math.sin
import kotlin.math.sqrt

object HeatIndexMath {
    // Matches DEFAULT_RISK_THRESHOLDS in src/utils/heatIndex.ts
    const val MODERATE_THRESHOLD = 32.0
    const val HIGH_THRESHOLD = 36.0
    const val EXTREME_THRESHOLD = 41.0

    /**
     * Standard NOAA Rothfusz regression equation returning Heat Index in °C (rounded to 0.1).
     */
    fun calculateRothfuszHeatIndex(tempC: Double, humidity: Double): Double {
        val tF = (tempC * 9.0) / 5.0 + 32.0
        val rh = max(0.0, min(100.0, humidity))

        if (tF < 80.0) {
            val simpleHi = 0.5 * (tF + 61.0 + (tF - 68.0) * 1.2 + rh * 0.094)
            val hiC = ((simpleHi - 32.0) * 5.0) / 9.0
            return round1(hiC)
        }

        var hi =
            -42.379 +
                2.04901523 * tF +
                10.14333127 * rh -
                0.22475541 * tF * rh -
                0.00683783 * tF * tF -
                0.05481717 * rh * rh +
                0.00122874 * tF * tF * rh +
                0.00085282 * tF * rh * rh -
                0.00000199 * tF * tF * rh * rh

        if (rh < 13.0 && tF in 80.0..112.0) {
            val adj = ((13.0 - rh) / 4.0) * sqrt(max(0.0, (17.0 - abs(tF - 95.0)) / 17.0))
            hi -= adj
        } else if (rh > 85.0 && tF in 80.0..87.0) {
            val adj = ((rh - 85.0) / 10.0) * ((87.0 - tF) / 5.0)
            hi += adj
        }

        val hiC = ((hi - 32.0) * 5.0) / 9.0
        return round1(hiC)
    }

    fun getRiskLevel(heatIndexC: Double): RiskLevel = when {
        heatIndexC < MODERATE_THRESHOLD -> RiskLevel.LOW
        heatIndexC < HIGH_THRESHOLD -> RiskLevel.MODERATE
        heatIndexC <= EXTREME_THRESHOLD -> RiskLevel.HIGH
        else -> RiskLevel.EXTREME
    }

    fun getRiskRank(risk: RiskLevel): Int = when (risk) {
        RiskLevel.LOW -> 0
        RiskLevel.MODERATE -> 1
        RiskLevel.HIGH -> 2
        RiskLevel.EXTREME -> 3
    }

    fun predictStreetLevelHeatIndex(
        baseHeatIndex: Double,
        hourNum: Int,
        treeCoverPct: Int,
        builtUpPct: Int,
    ): Double {
        val solarFactor = when (hourNum) {
            in 6..8 -> 0.2
            in 9..10 -> 0.6
            in 11..15 -> 1.0
            in 16..17 -> 0.5
            in 18..19 -> 0.15
            else -> 0.05
        }
        val builtUpDelta = (builtUpPct / 100.0) * 3.8 * solarFactor
        val canopyCooling = (treeCoverPct / 100.0) * 3.2 * solarFactor
        return round1(baseHeatIndex + builtUpDelta - canopyCooling)
    }

    fun formatClockHour(hour24: Int): String {
        val h = ((hour24 % 24) + 24) % 24
        return when {
            h == 0 -> "12 AM"
            h < 12 -> "$h AM"
            h == 12 -> "12 PM"
            else -> "${h - 12} PM"
        }
    }

    fun riskLabel(risk: RiskLevel, lang: Language): String = if (lang == Language.TA) {
        when (risk) {
            RiskLevel.LOW -> "குறைந்த வெப்பம்"
            RiskLevel.MODERATE -> "மிதமான வெப்பம்"
            RiskLevel.HIGH -> "அதிக வெப்பம்"
            RiskLevel.EXTREME -> "தீவிர வெப்பம்"
        }
    } else {
        when (risk) {
            RiskLevel.LOW -> "Low heat"
            RiskLevel.MODERATE -> "Moderate heat"
            RiskLevel.HIGH -> "High heat"
            RiskLevel.EXTREME -> "Extreme heat"
        }
    }

    fun getHeatAdvice(risk: RiskLevel, heatIndexC: Double, lang: Language): HeatAdvice {
        if (lang == Language.TA) {
            return when (risk) {
                RiskLevel.LOW -> HeatAdvice(
                    title = "குறைந்த வெப்ப ஆபத்து",
                    summary = "வழக்கமான வெளிப்புறப் பணிக்கு பாதுகாப்பானது. தொடர்ந்து தண்ணீர் குடித்து தலையை வெயிலிலிருந்து பாதுகாக்கவும்.",
                    actions = listOf(
                        "ஒவ்வொரு 45 நிமிடத்திற்கும் 1 டம்ளர் தண்ணீர் குடிக்கவும்",
                        "தலையில் துணி அல்லது தொப்பி அணியவும்",
                        "நேரடி வெயிலில் தொடர்ச்சியாக நிற்பதைத் தவிர்க்கவும்",
                    ),
                )
                RiskLevel.MODERATE -> HeatAdvice(
                    title = "மிதமான வெப்ப எச்சரிக்கை",
                    summary = "உணரப்படும் வெப்பம் ${String.format("%.1f", heatIndexC)}°C. அடிக்கடி குளிர்ந்த நீர் குடித்து நிழலில் சிறு ஓய்வு எடுக்கவும்.",
                    actions = listOf(
                        "ஒவ்வொரு 30 நிமிடத்திற்கும் குளிர்ந்த நீர் பருகவும்",
                        "வெயில் நேரத்தில் லேசான பருத்தி ஆடை மற்றும் தொப்பி அணியவும்",
                        "ஒவ்வொரு மணி நேரமும் 10 நிமிடம் நிழலில் ஓய்வு எடுக்கவும்",
                    ),
                )
                RiskLevel.HIGH -> HeatAdvice(
                    title = "அதிக வெப்ப எச்சரிக்கை",
                    summary = "வெப்ப அழுத்தம் அதிகம். ஒவ்வொரு மணி நேரமும் நிழலில் 15 நிமிடம் ஓய்வு எடுத்து, தண்ணீர் அல்லது ORS குடிக்கவும்.",
                    actions = listOf(
                        "ஒவ்வொரு 20 நிமிடங்களுக்கும் நீர் அல்லது ORS குடிக்கவும்",
                        "ஒவ்வொரு மணி நேரமும் 15 நிமிடம் நிழல் மற்றும் காற்றோட்டமான இடத்தில் ஓய்வெடுக்கவும்",
                        "அதிக எடையைத் தூக்கும் கடின வேலைகளைக் குறைக்கவும்",
                        "மயக்கம், குமட்டல் அல்லது தலைசுற்றல் ஏற்பட்டால் உடனடியாக வேலையை நிறுத்தி நிழலில் அமரவும்",
                    ),
                )
                RiskLevel.EXTREME -> HeatAdvice(
                    title = "தீவிர வெப்ப அபாயம் — கடுமையான வேலையை நிறுத்துக",
                    summary = "வெப்பப் பக்கவாத அபாயம்! மதியம் 12 முதல் மாலை 4 மணி வரை கடுமையான வெளிப்புறப் பணிகளை நிறுத்தி நிழல் அல்லது குளிர் மையத்தில் ஓய்வெடுக்கவும்.",
                    actions = listOf(
                        "பரிந்துரை: உச்ச வெயில் நேரத்தில் (12 PM – 4 PM) கடுமையான வெளிப்புற வேலையை நிறுத்தவும்",
                        "உடனடியாக அருகிலுள்ள குளிர் மையம் அல்லது அம்மா குடிநீர் நிலையத்தை அடையவும்",
                        "கழுத்து, முகம், மணிக்கட்டில் குளிர்ந்த நீர் தடவி, தண்ணீர், மோர் அல்லது ORS பருகவும்",
                        "குழப்பம், வியர்வை நிற்றல் அல்லது மயக்கம் ஏற்பட்டால் உடனடியாக 108 அவசர சேவையை அழைக்கவும்",
                    ),
                )
            }
        }

        return when (risk) {
            RiskLevel.LOW -> HeatAdvice(
                title = "Low Heat Risk",
                summary = "Safe for regular outdoor work. Keep drinking water steadily and cover your head in direct sun.",
                actions = listOf(
                    "Drink 1 cup of water every 45 minutes",
                    "Wear light cotton clothing and a hat or head cloth",
                    "Avoid standing in direct sun for long stretches",
                ),
            )
            RiskLevel.MODERATE -> HeatAdvice(
                title = "Moderate Heat Caution",
                summary = "Feels like ${String.format("%.1f", heatIndexC)}°C. Drink cool water often and take short shade breaks.",
                actions = listOf(
                    "Drink cool water every 30 minutes",
                    "Take a 10-minute shade break every hour",
                    "Use a wet neck cloth or head covering under direct sun",
                ),
            )
            RiskLevel.HIGH -> HeatAdvice(
                title = "High Heat Risk — Take Regular Shade Breaks",
                summary = "High heat strain. Rest in the shade for 15 minutes every hour and drink water or ORS.",
                actions = listOf(
                    "Drink water or ORS every 20 minutes",
                    "Take a 15-minute rest in deep shade every hour",
                    "Pace heavy physical work and limit time in direct sun",
                    "Stop and rest in shade immediately if you feel dizzy, nauseous, or cramped",
                ),
            )
            RiskLevel.EXTREME -> HeatAdvice(
                title = "Extreme Heat Danger — Pause Heavy Outdoor Work",
                summary = "Heat stroke danger. Pause heavy outdoor work between 12 PM and 4 PM and move to shade or a cooling shelter.",
                actions = listOf(
                    "Recommended: Pause heavy outdoor work during peak midday hours (12 PM – 4 PM)",
                    "Move to the nearest cooling shelter or Amma Kudineer water point",
                    "Cool your neck, face, and wrists with water and drink cool water or ORS",
                    "Call 108 immediately if someone feels confused, stops sweating, or faints",
                ),
            )
        }
    }

    fun haversineKm(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
        val r = 6371.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLng = Math.toRadians(lng2 - lng1)
        val a = sin(dLat / 2) * sin(dLat / 2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) *
            sin(dLng / 2) * sin(dLng / 2)
        val c = 2 * atan2(sqrt(a), sqrt(1 - a))
        return round1(r * c)
    }

    fun currentChennaiHour(): Int {
        val cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"))
        return cal.get(Calendar.HOUR_OF_DAY)
    }

    fun currentChennaiDayKey(): String {
        val cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"))
        val year = cal.get(Calendar.YEAR)
        val month = cal.get(Calendar.MONTH) + 1
        val day = cal.get(Calendar.DAY_OF_MONTH)
        return "$year-$month-$day"
    }

    fun round1(value: Double): Double = round(value * 10.0) / 10.0
}
