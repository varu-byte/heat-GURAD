package com.chennaiheatguard.app.data

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.RiskLevel

object NotificationHelper {
    private const val CHANNEL_ID = "heat_guard_alerts"

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Heat Risk Advisories",
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = "Alerts when Chennai Heat Index rises to Moderate, High, or Extreme."
            }
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    fun hasNotificationPermission(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun sendTestAlert(context: Context, locationLabel: String, lang: Language): Boolean {
        if (!hasNotificationPermission(context)) return false
        ensureChannel(context)

        val title = if (lang == Language.TA) {
            "சென்னை வெப்பக் காப்பகம் · சோதனை அறிவிப்பு"
        } else {
            "Chennai Heat Guard · Test Alert"
        }
        val body = if (lang == Language.TA) {
            "$locationLabel பகுதியில் வெப்ப ஆபத்து உயரும் போது உடனடி அறிவிப்பு வரும்."
        } else {
            "You will receive alerts here when heat risk in $locationLabel rises to Moderate, High, or Extreme."
        }

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()

        return try {
            NotificationManagerCompat.from(context).notify(1001, notification)
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun sendHeatRiseAlert(
        context: Context,
        risk: RiskLevel,
        heatIndexC: Double,
        locationLabel: String,
        lang: Language,
    ) {
        if (risk == RiskLevel.LOW || !hasNotificationPermission(context)) return
        ensureChannel(context)

        val advice = HeatIndexMath.getHeatAdvice(risk, heatIndexC, lang)
        val levelLabel = HeatIndexMath.riskLabel(risk, lang)
        val title = "$levelLabel · $locationLabel (${String.format("%.1f", heatIndexC)}°C)"

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title)
            .setContentText(advice.summary)
            .setStyle(NotificationCompat.BigTextStyle().bigText(advice.summary))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()

        try {
            NotificationManagerCompat.from(context).notify(1002, notification)
        } catch (_: SecurityException) {
            // Ignored when permission revoked
        }
    }
}
