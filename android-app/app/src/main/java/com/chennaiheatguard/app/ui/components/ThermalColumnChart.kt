package com.chennaiheatguard.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.chennaiheatguard.app.model.HourlyReading
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.ui.theme.BanyanColors
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette
import com.chennaiheatguard.app.ui.theme.thermalSignalColor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Banyan Canopy Signature Move:
 * Vertical Thermal Bar Chart (06:00 - 22:00) crossed by dashed 36°C (High) and 41°C (Extreme)
 * safety threshold lines so workers immediately see when the day crosses into danger.
 */
@Composable
fun ThermalColumnChart(
    hourly: List<HourlyReading>,
    currentHourNum: Int,
    selectedHourNum: Int?,
    onSelectHour: (Int?) -> Unit,
    lang: Language,
    modifier: Modifier = Modifier,
) {
    if (hourly.isEmpty()) return

    val palette = LocalBanyanPalette.current
    val activeHour = selectedHourNum
        ?: hourly.find { it.hourNum == currentHourNum }?.hourNum
        ?: hourly.first().hourNum
    val activeIdx = hourly.indexOfFirst { it.hourNum == activeHour }.coerceAtLeast(0)
    val activeItem = hourly[activeIdx]

    val minScale = min(22.0, (hourly.minOfOrNull { it.heatIndexC } ?: 26.0) - 3.0)
    val maxScale = max(46.0, (hourly.maxOfOrNull { it.heatIndexC } ?: 42.0) + 3.0)
    val span = max(12.0, maxScale - minScale)

    BanyanTonalCard(
        modifier = modifier.fillMaxWidth(),
        padding = 18.dp,
        tonal = false,
    ) {
        // Header Row: Title + Selected Hour Pill + Reset
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = Icons.Outlined.BarChart,
                    contentDescription = null,
                    tint = palette.primary,
                    modifier = Modifier.size(18.dp),
                )
                Column {
                    Text(
                        text = if (lang == Language.TA) "இன்றைய வெப்ப உயர்வு" else "Hourly Heat Columns",
                        style = MaterialTheme.typography.titleMedium,
                        color = palette.text,
                    )
                    Text(
                        text = if (lang == Language.TA) "தட்டி நேரத்தை ஆராயவும்" else "Tap or drag a bar to inspect",
                        style = MaterialTheme.typography.labelMedium,
                        color = palette.textMuted,
                    )
                }
            }

            Surface(
                onClick = { if (selectedHourNum != null) onSelectHour(null) },
                shape = RoundedCornerShape(999.dp),
                color = thermalSignalColor(activeItem.risk).copy(alpha = if (palette.isDark) 0.24f else 0.14f),
            ) {
                Text(
                    text = "${activeItem.hour} · ${activeItem.heatIndexC.roundToInt()}°C",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = if (palette.isDark) palette.text else thermalSignalColor(activeItem.risk),
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
        }

        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 18.dp),
        ) {
            val chartTotalHeight = 156.dp
            val padTDp = 12.dp
            val padBDp = 6.dp
            val usableChartDp = chartTotalHeight - padTDp - padBDp

            fun yDpForTemp(hi: Double): androidx.compose.ui.unit.Dp {
                val norm = ((hi - minScale) / span).toFloat().coerceIn(0f, 1f)
                return padTDp + usableChartDp * (1f - norm)
            }

            Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(chartTotalHeight)
                    .pointerInput(hourly) {
                        detectTapGestures { offset ->
                            val idx = xToBarIndex(offset.x, size.width.toFloat(), hourly.size)
                            val target = hourly[idx]
                            onSelectHour(if (target.hourNum == currentHourNum) null else target.hourNum)
                        }
                    }
                    .pointerInput(hourly) {
                        detectHorizontalDragGestures { change, _ ->
                            val idx = xToBarIndex(change.position.x, size.width.toFloat(), hourly.size)
                            val target = hourly[idx]
                            onSelectHour(if (target.hourNum == currentHourNum) null else target.hourNum)
                        }
                    },
            ) {
                val rightLabelReserve = 34.dp.toPx()
                val chartW = (size.width - rightLabelReserve).coerceAtLeast(1f)
                val padT = padTDp.toPx()
                val padB = padBDp.toPx()
                val chartH = (size.height - padT - padB).coerceAtLeast(1f)
                val baselineY = padT + chartH

                fun yForTemp(hi: Double): Float {
                    val norm = ((hi - minScale) / span).toFloat().coerceIn(0f, 1f)
                    return baselineY - norm * chartH
                }

                // Subtle baseline hairline
                drawLine(
                    color = palette.outline,
                    start = Offset(0f, baselineY),
                    end = Offset(chartW, baselineY),
                    strokeWidth = 1.dp.toPx(),
                )

                // Draw 17 vertical rounded columns (06:00 to 22:00)
                val slotW = chartW / hourly.size
                val barW = (slotW * 0.64f).coerceIn(6.dp.toPx(), 16.dp.toPx())
                val radius = CornerRadius(barW / 2f, barW / 2f)

                hourly.forEachIndexed { idx, item ->
                    val cx = slotW * idx + slotW / 2f
                    val topY = yForTemp(item.heatIndexC)
                    val barH = (baselineY - topY).coerceAtLeast(6.dp.toPx())
                    val isActive = idx == activeIdx
                    val isCurrent = item.hourNum == currentHourNum
                    val signal = thermalSignalColor(item.risk)

                    // Subtle full-height track behind active bar
                    if (isActive) {
                        drawRoundRect(
                            color = palette.container,
                            topLeft = Offset(cx - barW * 0.7f, padT),
                            size = Size(barW * 1.4f, chartH),
                            cornerRadius = CornerRadius(barW, barW),
                        )
                    }

                    // Thermal column bar
                    drawRoundRect(
                        color = if (isActive) signal else signal.copy(alpha = if (palette.isDark) 0.55f else 0.44f),
                        topLeft = Offset(cx - barW / 2f, topY),
                        size = Size(barW, barH),
                        cornerRadius = radius,
                    )

                    // Active crown indicator dot
                    if (isActive) {
                        drawCircle(
                            color = palette.text,
                            radius = 3.5.dp.toPx(),
                            center = Offset(cx, (topY - 7.dp.toPx()).coerceAtLeast(4.dp.toPx())),
                        )
                    } else if (isCurrent) {
                        drawCircle(
                            color = BanyanColors.CitrusSun,
                            radius = 2.5.dp.toPx(),
                            center = Offset(cx, (topY - 6.dp.toPx()).coerceAtLeast(4.dp.toPx())),
                        )
                    }
                }

                // 36°C High-Heat dashed threshold line
                val y36 = yForTemp(36.0)
                drawLine(
                    color = BanyanColors.SignalHigh.copy(alpha = 0.72f),
                    start = Offset(0f, y36),
                    end = Offset(chartW, y36),
                    strokeWidth = 1.3.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f),
                )

                // 41°C Extreme-Heat dashed threshold line
                val y41 = yForTemp(41.0)
                drawLine(
                    color = BanyanColors.SignalExtreme.copy(alpha = 0.85f),
                    start = Offset(0f, y41),
                    end = Offset(chartW, y41),
                    strokeWidth = 1.5.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 7f), 0f),
                )
            }

            // Right-edge threshold labels pinned to exact y-coordinates of the dashed lines
            Text(
                text = "41°",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.ExtraBold,
                color = BanyanColors.SignalExtreme,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .offset(y = (yDpForTemp(41.0) - 8.dp).coerceAtLeast(0.dp)),
            )
            Text(
                text = "36°",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.ExtraBold,
                color = BanyanColors.SignalHigh,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .offset(y = (yDpForTemp(36.0) - 8.dp).coerceAtLeast(0.dp)),
            )
            Text(
                text = "24°",
                style = MaterialTheme.typography.labelMedium,
                color = palette.textMuted,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .offset(y = (yDpForTemp(24.0) - 8.dp).coerceIn(0.dp, chartTotalHeight - 16.dp)),
            )
        }

        // Bottom X-axis time ticks aligned with chart width
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(end = 34.dp, top = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            listOf("6 AM", "10 AM", "2 PM", "6 PM", "10 PM").forEach { tick ->
                Text(
                    text = tick,
                    style = MaterialTheme.typography.labelMedium,
                    color = palette.textMuted,
                )
            }
        }

        // Compact legend row explaining the dashed threshold lines
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            ThresholdLegendDot(
                color = BanyanColors.SignalHigh,
                label = if (lang == Language.TA) "36°C+ அதிக வெப்பம்" else "36°C+ High",
            )
            ThresholdLegendDot(
                color = BanyanColors.SignalExtreme,
                label = if (lang == Language.TA) "41°C+ தீவிரம்" else "41°C+ Extreme",
            )
            if (selectedHourNum != null) {
                Surface(
                    onClick = { onSelectHour(null) },
                    shape = RoundedCornerShape(999.dp),
                    color = palette.container,
                ) {
                    Text(
                        text = if (lang == Language.TA) "இப்போது" else "Back to Now",
                        style = MaterialTheme.typography.labelMedium,
                        color = palette.primary,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun ThresholdLegendDot(color: Color, label: String) {
    val palette = LocalBanyanPalette.current
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Surface(
            modifier = Modifier.size(8.dp),
            shape = RoundedCornerShape(999.dp),
            color = color,
        ) {}
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = palette.textSecondary,
        )
    }
}

private fun xToBarIndex(x: Float, width: Float, count: Int): Int {
    if (width <= 0f || count <= 1) return 0
    val usable = (width * 0.90f).coerceAtLeast(1f)
    val norm = (x / usable).coerceIn(0f, 0.999f)
    return (norm * count).toInt().coerceIn(0, count - 1)
}
