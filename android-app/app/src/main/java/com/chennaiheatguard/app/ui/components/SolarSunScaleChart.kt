package com.chennaiheatguard.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.chennaiheatguard.app.model.HourlyReading
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.ui.theme.BanyanColors
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette
import com.chennaiheatguard.app.ui.theme.thermalSignalColor
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Interactive Sun Scale (Sun-Arc & Heat Curve) in Banyan Canopy Material 3 style:
 * Displays the 6 AM – 6:30 PM solar elevation arc with an animated sun disc + rays,
 * a shaded 12 PM – 4 PM peak-sun zone, the hourly feels-like curve, 36°C/41°C safety
 * thresholds, direct Canvas tap/drag, and a smooth thumb Slider scrubber.
 */
@Composable
fun SolarSunScaleChart(
    hourly: List<HourlyReading>,
    currentHourNum: Int,
    selectedHourNum: Int?,
    onSelectHour: (Int?) -> Unit,
    lang: Language,
    modifier: Modifier = Modifier,
) {
    if (hourly.size < 2) return

    val palette = LocalBanyanPalette.current
    val activeHour = selectedHourNum
        ?: hourly.find { it.hourNum == currentHourNum }?.hourNum
        ?: hourly.first().hourNum
    val activeIdx = hourly.indexOfFirst { it.hourNum == activeHour }.coerceAtLeast(0)
    val activeItem = hourly[activeIdx]

    val minScale = min(24.0, (hourly.minOfOrNull { it.heatIndexC } ?: 26.0) - 2.0)
    val maxScale = max(46.0, (hourly.maxOfOrNull { it.heatIndexC } ?: 42.0) + 3.0)
    val span = max(12.0, maxScale - minScale)

    val firstHour = hourly.first().hourNum.toFloat()
    val lastHour = hourly.last().hourNum.toFloat()
    val hourSpan = max(1f, lastHour - firstHour)
    val activeSignal = thermalSignalColor(activeItem.risk)

    BanyanTonalCard(
        modifier = modifier.fillMaxWidth(),
        padding = 18.dp,
        tonal = false,
    ) {
        // Header Row: Title + Active Time & Feels-Like Pill
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = Icons.Outlined.WbSunny,
                    contentDescription = null,
                    tint = BanyanColors.CitrusSun,
                    modifier = Modifier.size(20.dp),
                )
                Column {
                    Text(
                        text = if (lang == Language.TA) "சூரியப் பாதை & வெப்பம்" else "Sun Scale & Heat Curve",
                        style = MaterialTheme.typography.titleMedium,
                        color = palette.text,
                        maxLines = 1,
                    )
                    Text(
                        text = if (lang == Language.TA) "6 AM – 10 PM நகர்த்தவும்" else "Slide or drag 6 AM – 10 PM",
                        style = MaterialTheme.typography.labelMedium,
                        color = palette.textMuted,
                        maxLines = 1,
                    )
                }
            }

            Surface(
                onClick = { if (selectedHourNum != null) onSelectHour(null) },
                shape = RoundedCornerShape(999.dp),
                color = activeSignal.copy(alpha = if (palette.isDark) 0.24f else 0.14f),
            ) {
                Text(
                    text = "${activeItem.hour} · ${activeItem.heatIndexC.roundToInt()}°C",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = if (palette.isDark) palette.text else activeSignal,
                    maxLines = 1,
                    softWrap = false,
                    modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp),
                )
            }
        }

        // Interactive Sun-Arc + Thermal Curve Canvas
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 14.dp),
        ) {
            val chartTotalHeight = 172.dp
            val padTDp = 20.dp
            val padBDp = 8.dp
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
                            val idx = xToIndex(offset.x, size.width.toFloat(), hourly.size)
                            val target = hourly[idx]
                            onSelectHour(if (target.hourNum == currentHourNum) null else target.hourNum)
                        }
                    }
                    .pointerInput(hourly) {
                        detectHorizontalDragGestures { change, _ ->
                            val idx = xToIndex(change.position.x, size.width.toFloat(), hourly.size)
                            val target = hourly[idx]
                            onSelectHour(if (target.hourNum == currentHourNum) null else target.hourNum)
                        }
                    },
            ) {
                val rightLabelReserve = 34.dp.toPx()
                val leftPad = 6.dp.toPx()
                val chartW = (size.width - rightLabelReserve - leftPad).coerceAtLeast(1f)
                val padT = padTDp.toPx()
                val padB = padBDp.toPx()
                val chartH = (size.height - padT - padB).coerceAtLeast(1f)
                val baselineY = padT + chartH

                fun xForHour(h: Float): Float = leftPad + ((h - firstHour) / hourSpan) * chartW

                fun yForTemp(hi: Double): Float {
                    val norm = ((hi - minScale) / span).toFloat().coerceIn(0f, 1f)
                    return baselineY - norm * chartH
                }

                fun yForSun(h: Float): Float {
                    val norm = (h - 6f) / 12.5f
                    if (norm <= 0f || norm >= 1f) return baselineY - 2.dp.toPx()
                    val elev = sin(norm * PI).toFloat()
                    return baselineY - 2.dp.toPx() - elev * (chartH * 0.90f)
                }

                // 1. Midday Peak Sun Band (12 PM – 4 PM)
                val peakLeft = xForHour(12f)
                val peakRight = xForHour(16f)
                drawRoundRect(
                    color = BanyanColors.CitrusSun.copy(alpha = if (palette.isDark) 0.14f else 0.10f),
                    topLeft = Offset(peakLeft, padT - 6.dp.toPx()),
                    size = Size((peakRight - peakLeft).coerceAtLeast(4f), chartH + 6.dp.toPx()),
                    cornerRadius = CornerRadius(10.dp.toPx(), 10.dp.toPx()),
                )

                // 2. Horizon baseline
                drawLine(
                    color = palette.outline,
                    start = Offset(leftPad, baselineY),
                    end = Offset(leftPad + chartW, baselineY),
                    strokeWidth = 1.dp.toPx(),
                )

                // 3. 36°C High & 41°C Extreme dashed safety thresholds
                val y36 = yForTemp(36.0)
                drawLine(
                    color = BanyanColors.SignalHigh.copy(alpha = 0.65f),
                    start = Offset(leftPad, y36),
                    end = Offset(leftPad + chartW, y36),
                    strokeWidth = 1.2.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(9f, 7f), 0f),
                )

                val y41 = yForTemp(41.0)
                drawLine(
                    color = BanyanColors.SignalExtreme.copy(alpha = 0.80f),
                    start = Offset(leftPad, y41),
                    end = Offset(leftPad + chartW, y41),
                    strokeWidth = 1.35.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(9f, 6f), 0f),
                )

                // 4. Solar Elevation Arc (6 AM – 6:30 PM)
                val sunArcPath = Path()
                var stepH = 6f
                while (stepH <= 18.5f) {
                    val sx = xForHour(stepH)
                    val sy = yForSun(stepH)
                    if (stepH == 6f) sunArcPath.moveTo(sx, sy) else sunArcPath.lineTo(sx, sy)
                    stepH += 0.25f
                }
                drawPath(
                    path = sunArcPath,
                    color = BanyanColors.CitrusSun.copy(alpha = 0.70f),
                    style = Stroke(
                        width = 2.dp.toPx(),
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 7f), 0f),
                        cap = StrokeCap.Round,
                    ),
                )

                // 5. Hourly Heat Index Area + Smooth Curve
                val heatPath = Path()
                val areaPath = Path()
                hourly.forEachIndexed { idx, item ->
                    val px = xForHour(item.hourNum.toFloat())
                    val py = yForTemp(item.heatIndexC)
                    if (idx == 0) {
                        heatPath.moveTo(px, py)
                        areaPath.moveTo(px, baselineY)
                        areaPath.lineTo(px, py)
                    } else {
                        heatPath.lineTo(px, py)
                        areaPath.lineTo(px, py)
                    }
                }
                areaPath.lineTo(xForHour(lastHour), baselineY)
                areaPath.close()

                drawPath(
                    path = areaPath,
                    brush = Brush.verticalGradient(
                        colors = listOf(
                            activeSignal.copy(alpha = if (palette.isDark) 0.28f else 0.18f),
                            activeSignal.copy(alpha = 0.02f),
                        ),
                        startY = padT,
                        endY = baselineY,
                    ),
                )

                drawPath(
                    path = heatPath,
                    color = palette.primary,
                    style = Stroke(
                        width = 3.dp.toPx(),
                        cap = StrokeCap.Round,
                        join = StrokeJoin.Round,
                    ),
                )

                // 6. Active Vertical Guide Line + Sun Disc + Heat Curve Dot
                val activeX = xForHour(activeItem.hourNum.toFloat())
                val activeSunY = yForSun(activeItem.hourNum.toFloat())
                val activeHeatY = yForTemp(activeItem.heatIndexC)
                val isDaylight = activeItem.hourNum in 6..18

                drawLine(
                    color = activeSignal.copy(alpha = 0.65f),
                    start = Offset(activeX, if (isDaylight) min(activeSunY, activeHeatY) else activeHeatY),
                    end = Offset(activeX, baselineY),
                    strokeWidth = 1.5.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 6f), 0f),
                )

                // Sun Disc & 8 Corona Rays when sun is above horizon
                if (isDaylight) {
                    drawCircle(
                        color = BanyanColors.CitrusSun.copy(alpha = 0.20f),
                        radius = 15.dp.toPx(),
                        center = Offset(activeX, activeSunY),
                    )
                    val rayInner = 9.5.dp.toPx()
                    val rayOuter = 13.dp.toPx()
                    for (deg in 0 until 360 step 45) {
                        val rad = deg * PI / 180.0
                        drawLine(
                            color = BanyanColors.CitrusSun,
                            start = Offset(
                                activeX + (cos(rad) * rayInner).toFloat(),
                                activeSunY + (sin(rad) * rayInner).toFloat(),
                            ),
                            end = Offset(
                                activeX + (cos(rad) * rayOuter).toFloat(),
                                activeSunY + (sin(rad) * rayOuter).toFloat(),
                            ),
                            strokeWidth = 1.6.dp.toPx(),
                            cap = StrokeCap.Round,
                        )
                    }
                    drawCircle(
                        color = palette.sheet,
                        radius = 7.5.dp.toPx(),
                        center = Offset(activeX, activeSunY),
                    )
                    drawCircle(
                        color = BanyanColors.CitrusSun,
                        radius = 5.8.dp.toPx(),
                        center = Offset(activeX, activeSunY),
                    )
                }

                // Active Heat Index Marker Dot
                drawCircle(
                    color = palette.sheet,
                    radius = 7.dp.toPx(),
                    center = Offset(activeX, activeHeatY),
                )
                drawCircle(
                    color = activeSignal,
                    radius = 5.dp.toPx(),
                    center = Offset(activeX, activeHeatY),
                )
            }

            // Peak Sun label pinned cleanly inside the 12 PM – 4 PM band
            Text(
                text = if (lang == Language.TA) "உச்ச வெயில் 12–4 PM" else "Peak Sun 12–4 PM",
                style = MaterialTheme.typography.labelMedium,
                color = BanyanColors.CitrusSun,
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .offset(x = (-8).dp, y = 0.dp),
            )

            // Right-edge temperature threshold labels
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

        // Bottom X-axis 12-hour clock ticks
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(end = 34.dp, top = 6.dp),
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

        // Smooth Thumb Sun-Scrubber Slider
        Slider(
            value = activeIdx.toFloat(),
            onValueChange = { raw ->
                val idx = raw.roundToInt().coerceIn(0, hourly.lastIndex)
                val target = hourly[idx]
                onSelectHour(if (target.hourNum == currentHourNum) null else target.hourNum)
            },
            valueRange = 0f..hourly.lastIndex.toFloat(),
            steps = (hourly.size - 2).coerceAtLeast(0),
            colors = SliderDefaults.colors(
                thumbColor = BanyanColors.CitrusSun,
                activeTrackColor = palette.primary,
                inactiveTrackColor = palette.containerHigh,
                activeTickColor = Color.Transparent,
                inactiveTickColor = Color.Transparent,
            ),
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 2.dp),
        )

        // Compact Legend + Back to Now Pill
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SunLegendDot(BanyanColors.CitrusSun, if (lang == Language.TA) "சூரிய உயரம்" else "Sun Arc")
                SunLegendDot(palette.primary, if (lang == Language.TA) "வெப்பம்" else "Feels Like")
            }

            if (selectedHourNum != null) {
                Surface(
                    onClick = { onSelectHour(null) },
                    shape = RoundedCornerShape(999.dp),
                    color = palette.container,
                ) {
                    Text(
                        text = if (lang == Language.TA) "இப்போது" else "Back to Now",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = palette.primary,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun SunLegendDot(color: Color, label: String) {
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

private fun xToIndex(x: Float, width: Float, count: Int): Int {
    if (width <= 0f || count <= 1) return 0
    val usable = (width * 0.90f).coerceAtLeast(1f)
    val norm = (x / usable).coerceIn(0f, 0.999f)
    return (norm * (count - 1)).roundToInt().coerceIn(0, count - 1)
}
