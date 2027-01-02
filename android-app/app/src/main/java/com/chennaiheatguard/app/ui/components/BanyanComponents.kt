package com.chennaiheatguard.app.ui.components

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Dangerous
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.chennaiheatguard.app.data.HeatIndexMath
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.RiskLevel
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette
import com.chennaiheatguard.app.ui.theme.thermalSignalColor

@Composable
fun BanyanTonalCard(
    modifier: Modifier = Modifier,
    padding: Dp = 18.dp,
    tonal: Boolean = false,
    containerColor: Color? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val palette = LocalBanyanPalette.current
    val resolvedBg = containerColor ?: if (tonal) palette.container else palette.sheet
    val borderStroke = if (palette.isHighContrast) {
        BorderStroke(2.dp, palette.outline)
    } else if (!tonal) {
        BorderStroke(1.dp, palette.outline.copy(alpha = 0.7f))
    } else {
        null
    }

    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(20.dp),
        color = resolvedBg,
        border = borderStroke,
        tonalElevation = 0.dp,
    ) {
        Column(
            modifier = Modifier.padding(padding),
            content = content,
        )
    }
}

@Composable
fun BanyanRiskPill(
    risk: RiskLevel,
    lang: Language,
    onDrenchedField: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val icon = when (risk) {
        RiskLevel.LOW -> Icons.Outlined.Shield
        RiskLevel.MODERATE -> Icons.Outlined.WbSunny
        RiskLevel.HIGH -> Icons.Outlined.WarningAmber
        RiskLevel.EXTREME -> Icons.Outlined.Dangerous
    }

    val bg = if (onDrenchedField) Color.White.copy(alpha = 0.18f) else thermalSignalColor(risk)
    val border = if (onDrenchedField) BorderStroke(1.dp, Color.White.copy(alpha = 0.30f)) else null

    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(999.dp),
        color = bg,
        border = border,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = Color.White,
                modifier = Modifier.size(15.dp),
            )
            Text(
                text = HeatIndexMath.riskLabel(risk, lang),
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.ExtraBold,
                color = Color.White,
            )
        }
    }
}

fun openGoogleMapsDirections(context: Context, lat: Double, lng: Double) {
    val uri = Uri.parse("https://www.google.com/maps/dir/?api=1&destination=$lat,$lng")
    val intent = Intent(Intent.ACTION_VIEW, uri).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    runCatching { context.startActivity(intent) }
}

fun dialEmergency108(context: Context) {
    val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:108")).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    runCatching { context.startActivity(intent) }
}
