package com.chennaiheatguard.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.MyLocation
import androidx.compose.material.icons.outlined.Navigation
import androidx.compose.material.icons.outlined.Park
import androidx.compose.material.icons.outlined.SatelliteAlt
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.chennaiheatguard.app.data.ChennaiData
import com.chennaiheatguard.app.data.HeatIndexMath
import com.chennaiheatguard.app.model.ChennaiZone
import com.chennaiheatguard.app.model.HourlyReading
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.ReliefPoint
import com.chennaiheatguard.app.model.ReliefType
import com.chennaiheatguard.app.model.RiskLevel
import com.chennaiheatguard.app.model.UserCoords
import com.chennaiheatguard.app.model.ZoneHeatSummary
import com.chennaiheatguard.app.ui.components.BanyanRiskPill
import com.chennaiheatguard.app.ui.components.LeafletMapView
import com.chennaiheatguard.app.ui.components.openGoogleMapsDirections
import com.chennaiheatguard.app.ui.theme.BanyanCanopyTheme
import com.chennaiheatguard.app.ui.theme.BanyanColors
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import kotlin.math.roundToInt

private data class MappedWardSnapshot(
    val zone: ChennaiZone,
    val heatIndexC: Double,
    val tempC: Double,
    val humidityPct: Double,
    val risk: RiskLevel,
)

@Composable
fun HeatMapScreen(
    zoneSummaries: List<ZoneHeatSummary>,
    selectedZoneId: String,
    userCoords: UserCoords?,
    isLocating: Boolean,
    locationNotice: String?,
    currentChennaiHour: Int,
    lang: Language,
    onRequestGpsLocation: () -> Unit,
    onSelectZoneForHome: (String) -> Unit,
    onOpenCoolRoute: () -> Unit,
) {
    val palette = LocalBanyanPalette.current
    val context = LocalContext.current

    val clampedNow = currentChennaiHour.coerceIn(6, 22)
    var sliderHour by remember(clampedNow) { mutableIntStateOf(clampedNow) }
    var mapStyle by remember { mutableStateOf("street") }
    var showHeatRisk by remember { mutableStateOf(true) }
    var showRelief by remember { mutableStateOf(true) }
    var showLayersPanel by remember { mutableStateOf(false) }

    var inspectedZoneId by remember { mutableStateOf<String?>(null) }
    var flyTarget by remember { mutableStateOf<Triple<Double, Double, Int>?>(null) }

    // Smoothly fly the Leaflet map to the user's live GPS whenever GPS resolves
    LaunchedEffect(userCoords) {
        userCoords?.let { u ->
            flyTarget = Triple(u.lat, u.lng, 15)
        }
    }

    val wardsAtHour = remember(zoneSummaries, sliderHour, clampedNow) {
        if (zoneSummaries.isNotEmpty()) {
            zoneSummaries.map { zs ->
                val match = if (sliderHour != clampedNow) {
                    zs.hourly.find { it.hourNum == sliderHour }
                } else {
                    null
                }
                val hi = match?.heatIndexC ?: zs.heatIndexC
                MappedWardSnapshot(
                    zone = zs.zone,
                    heatIndexC = hi,
                    tempC = match?.tempC ?: zs.tempC,
                    humidityPct = match?.humidityPct ?: zs.humidityPct,
                    risk = HeatIndexMath.getRiskLevel(hi),
                )
            }
        } else {
            ChennaiData.zones.map { z ->
                val hi = HeatIndexMath.predictStreetLevelHeatIndex(36.0, sliderHour, z.treeCoverPct, z.builtUpPct)
                MappedWardSnapshot(z, hi, 33.2, 62.0, HeatIndexMath.getRiskLevel(hi))
            }
        }
    }

    val jsRenderCall = remember(wardsAtHour, inspectedZoneId, selectedZoneId, showHeatRisk, showRelief, userCoords, lang) {
        val root = JSONObject().apply {
            put("showHeatRisk", showHeatRisk)
            put("selectedZoneId", inspectedZoneId ?: selectedZoneId)

            val zonesArr = JSONArray()
            wardsAtHour.forEach { w ->
                zonesArr.put(
                    JSONObject().apply {
                        put("id", w.zone.id)
                        put("label", if (lang == Language.TA) w.zone.nameTa else w.zone.nameEn)
                        put("lat", w.zone.lat)
                        put("lng", w.zone.lng)
                        put("heatIndex", w.heatIndexC)
                        put("color", riskHexForMap(w.risk))
                    }
                )
            }
            put("zones", zonesArr)

            if (userCoords != null) {
                put(
                    "userCoords",
                    JSONObject().apply {
                        put("lat", userCoords.lat)
                        put("lng", userCoords.lng)
                    }
                )
            }

            val rpArr = JSONArray()
            if (showRelief) {
                ChennaiData.reliefPoints.forEach { rp ->
                    rpArr.put(
                        JSONObject().apply {
                            put("id", rp.id)
                            put("name", if (lang == Language.TA) rp.nameTa else rp.nameEn)
                            put("address", if (lang == Language.TA) rp.addressTa else rp.addressEn)
                            put("lat", rp.lat)
                            put("lng", rp.lng)
                            put(
                                "type",
                                when (rp.type) {
                                    ReliefType.SHADE -> "shade"
                                    ReliefType.COOLING -> "cooling"
                                    ReliefType.WATER -> "water"
                                }
                            )
                        }
                    )
                }
            }
            put("reliefPoints", rpArr)
        }
        "window.hgRenderHeatMap(${root});"
    }

    val inspectedWard = inspectedZoneId?.let { id -> wardsAtHour.find { it.zone.id == id } }
    val nearestSpot: ReliefPoint? = remember(inspectedWard?.zone?.id) {
        inspectedWard?.let { w ->
            ChennaiData.reliefPoints.minByOrNull {
                HeatIndexMath.haversineKm(w.zone.lat, w.zone.lng, it.lat, it.lng)
            }
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.ground),
    ) {
        // 1. FULL-SCREEN LIVE INTERACTIVE LEAFLET HEAT MAP (Street + Satellite)
        LeafletMapView(
            mapStyle = mapStyle,
            jsRenderCall = jsRenderCall,
            flyToCommand = flyTarget,
            onZoneSelected = { zId ->
                inspectedZoneId = zId
                wardsAtHour.find { it.zone.id == zId }?.let { w ->
                    flyTarget = Triple(w.zone.lat, w.zone.lng, 13)
                }
            },
            previewFallbackLabel = "Full-Screen Chennai Leaflet Heat Map",
            modifier = Modifier.fillMaxSize(),
        )

        // 2. FLOATING TOP CONTROLS (Street/Satellite + Layers + GPS Locate)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                // Street / Satellite Pill Switcher
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = palette.sheet.copy(alpha = 0.95f),
                    border = BorderStroke(1.dp, palette.outline),
                    shadowElevation = 4.dp,
                ) {
                    Row(
                        modifier = Modifier.padding(4.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        MapModeChip(
                            selected = mapStyle == "street",
                            label = if (lang == Language.TA) "தெரு" else "Street",
                            icon = Icons.Outlined.Map,
                            onClick = { mapStyle = "street" },
                        )
                        MapModeChip(
                            selected = mapStyle == "satellite",
                            label = if (lang == Language.TA) "செயற்கைக்கோள்" else "Satellite",
                            icon = Icons.Outlined.SatelliteAlt,
                            onClick = { mapStyle = "satellite" },
                        )
                    }
                }

                // Right Utility Pills: Layers + GPS Locate
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Surface(
                        onClick = { showLayersPanel = !showLayersPanel },
                        shape = RoundedCornerShape(999.dp),
                        color = if (showLayersPanel) palette.primary else palette.sheet.copy(alpha = 0.95f),
                        border = BorderStroke(1.dp, palette.outline),
                        shadowElevation = 4.dp,
                        modifier = Modifier.size(46.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Outlined.Layers,
                                contentDescription = "Map layers",
                                tint = if (showLayersPanel) palette.onPrimary else palette.text,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }

                    Surface(
                        onClick = {
                            onRequestGpsLocation()
                            userCoords?.let { u -> flyTarget = Triple(u.lat, u.lng, 15) }
                        },
                        shape = RoundedCornerShape(999.dp),
                        color = palette.sheet.copy(alpha = 0.95f),
                        border = BorderStroke(1.dp, palette.outline),
                        shadowElevation = 4.dp,
                        modifier = Modifier.size(46.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            if (isLocating) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp,
                                    color = BanyanColors.WaterTeal,
                                )
                            } else {
                                Icon(
                                    Icons.Outlined.MyLocation,
                                    contentDescription = "Center on GPS",
                                    tint = BanyanColors.WaterTeal,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                        }
                    }
                }
            }

            if (locationNotice != null) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color(0xFFFEF3C7),
                    shadowElevation = 4.dp,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = locationNotice,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF78350F),
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                    )
                }
            }

            // Expandable Layers & Legend Pill Strip
            AnimatedVisibility(visible = showLayersPanel) {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = palette.sheet.copy(alpha = 0.96f),
                    border = BorderStroke(1.dp, palette.outline),
                    shadowElevation = 4.dp,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ToggleLayerPill(
                                label = if (lang == Language.TA) "வெப்ப மண்டலம்" else "Heat Zones",
                                active = showHeatRisk,
                                onClick = { showHeatRisk = !showHeatRisk },
                            )
                            ToggleLayerPill(
                                label = if (lang == Language.TA) "நிழல் & நீர் (16)" else "Relief Spots (16)",
                                active = showRelief,
                                onClick = { showRelief = !showRelief },
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            LegendDot(BanyanColors.SignalLow, "<32°")
                            LegendDot(BanyanColors.SignalModerate, "32–36°")
                            LegendDot(BanyanColors.SignalHigh, "36–41°")
                            LegendDot(BanyanColors.SignalExtreme, ">41°")
                        }
                    }
                }
            }
        }

        // 3. FLOATING BOTTOM PANEL: Either Tapped Ward Sheet OR 6 AM – 10 PM Time Slider
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (inspectedWard != null) {
                val distKm = nearestSpot?.let {
                    HeatIndexMath.haversineKm(inspectedWard.zone.lat, inspectedWard.zone.lng, it.lat, it.lng)
                }
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(22.dp),
                    color = palette.sheet.copy(alpha = 0.97f),
                    border = BorderStroke(1.dp, palette.outline),
                    shadowElevation = 8.dp,
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "WARD ${inspectedWard.zone.wardNo} · ${HeatIndexMath.formatClockHour(sliderHour)}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = palette.primary,
                                )
                                Text(
                                    text = if (lang == Language.TA) inspectedWard.zone.nameTa else inspectedWard.zone.nameEn,
                                    style = MaterialTheme.typography.titleLarge,
                                    color = palette.text,
                                )
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                BanyanRiskPill(risk = inspectedWard.risk, lang = lang)
                                IconButton(
                                    onClick = { inspectedZoneId = null },
                                    modifier = Modifier.size(34.dp),
                                ) {
                                    Icon(Icons.Outlined.Close, contentDescription = "Close", tint = palette.textMuted)
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "${String.format(Locale.US, "%.1f", inspectedWard.heatIndexC)}°C Feels like",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.ExtraBold,
                                color = palette.text,
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(Icons.Outlined.Park, contentDescription = null, tint = palette.primary, modifier = Modifier.size(15.dp))
                                Text(
                                    text = "${inspectedWard.zone.treeCoverPct}% canopy",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = palette.textSecondary,
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Button(
                                onClick = { onSelectZoneForHome(inspectedWard.zone.id) },
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 44.dp),
                                shape = RoundedCornerShape(999.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = palette.primary,
                                    contentColor = palette.onPrimary,
                                ),
                            ) {
                                Text(
                                    text = if (lang == Language.TA) "முகப்பு" else "Home",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.ExtraBold,
                                )
                            }

                            if (nearestSpot != null) {
                                FilledTonalButton(
                                    onClick = { openGoogleMapsDirections(context, nearestSpot.lat, nearestSpot.lng) },
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 44.dp),
                                    shape = RoundedCornerShape(999.dp),
                                    colors = ButtonDefaults.filledTonalButtonColors(
                                        containerColor = BanyanColors.CitrusSun,
                                        contentColor = Color.White,
                                    ),
                                ) {
                                    Icon(Icons.Outlined.Navigation, contentDescription = null, modifier = Modifier.size(15.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text(
                                        text = if (distKm != null) "${String.format(Locale.US, "%.1f", distKm)} km" else "Relief",
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.ExtraBold,
                                    )
                                }
                            }

                            FilledTonalButton(
                                onClick = onOpenCoolRoute,
                                modifier = Modifier.heightIn(min = 44.dp),
                                shape = RoundedCornerShape(999.dp),
                                colors = ButtonDefaults.filledTonalButtonColors(
                                    containerColor = palette.container,
                                    contentColor = palette.text,
                                ),
                            ) {
                                Text(
                                    text = if (lang == Language.TA) "வழி" else "Route",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.ExtraBold,
                                )
                            }
                        }
                    }
                }
            }

            // Floating 6 AM – 10 PM Time Slider (matches website TimeSlider!)
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                color = palette.sheet.copy(alpha = 0.96f),
                border = BorderStroke(1.dp, palette.outline),
                shadowElevation = 6.dp,
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(Icons.Outlined.Schedule, contentDescription = null, tint = palette.primary, modifier = Modifier.size(16.dp))
                            Text(
                                text = HeatIndexMath.formatClockHour(sliderHour) +
                                    if (sliderHour == clampedNow) {
                                        if (lang == Language.TA) " · நேரலை" else " · Live hour"
                                    } else {
                                        if (lang == Language.TA) " · முன்னறிவிப்பு" else " · Forecast preview"
                                    },
                                style = MaterialTheme.typography.labelLarge,
                                color = palette.text,
                            )
                        }

                        if (sliderHour != clampedNow) {
                            Surface(
                                onClick = { sliderHour = clampedNow },
                                shape = RoundedCornerShape(999.dp),
                                color = palette.primary,
                            ) {
                                Text(
                                    text = if (lang == Language.TA) "இப்போது" else "Now",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = palette.onPrimary,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }

                    Slider(
                        value = sliderHour.toFloat(),
                        onValueChange = { sliderHour = it.roundToInt().coerceIn(6, 22) },
                        valueRange = 6f..22f,
                        steps = 15,
                        colors = SliderDefaults.colors(
                            thumbColor = BanyanColors.CitrusSun,
                            activeTrackColor = palette.primary,
                            inactiveTrackColor = palette.containerHigh,
                            activeTickColor = Color.Transparent,
                            inactiveTickColor = Color.Transparent,
                        ),
                        modifier = Modifier.fillMaxWidth(),
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        listOf("6 AM", "10 AM", "2 PM", "6 PM", "10 PM").forEach { tick ->
                            Text(text = tick, style = MaterialTheme.typography.labelMedium, color = palette.textMuted)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MapModeChip(
    selected: Boolean,
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    onClick: () -> Unit,
) {
    val palette = LocalBanyanPalette.current
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(999.dp),
        color = if (selected) palette.primary else Color.Transparent,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (selected) palette.onPrimary else palette.textSecondary,
                modifier = Modifier.size(16.dp),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.ExtraBold,
                color = if (selected) palette.onPrimary else palette.textSecondary,
            )
        }
    }
}

@Composable
private fun ToggleLayerPill(label: String, active: Boolean, onClick: () -> Unit) {
    val palette = LocalBanyanPalette.current
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(999.dp),
        color = if (active) palette.primary else palette.container,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.Bold,
            color = if (active) palette.onPrimary else palette.textSecondary,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
        )
    }
}

@Composable
private fun LegendDot(color: Color, label: String) {
    val palette = LocalBanyanPalette.current
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Surface(modifier = Modifier.size(8.dp), shape = RoundedCornerShape(999.dp), color = color) {}
        Text(text = label, style = MaterialTheme.typography.labelMedium, color = palette.textSecondary)
    }
}

private fun riskHexForMap(risk: RiskLevel): String = when (risk) {
    RiskLevel.LOW -> "#1A7F45"
    RiskLevel.MODERATE -> "#D98200"
    RiskLevel.HIGH -> "#E04F16"
    RiskLevel.EXTREME -> "#D32F2F"
}

@Preview(name = "Banyan Heat Map", showBackground = true, widthDp = 390, heightDp = 844)
@Composable
fun HeatMapScreenPreview() {
    val sample = ChennaiData.zones.map { z ->
        val hi = HeatIndexMath.predictStreetLevelHeatIndex(38.0, 13, z.treeCoverPct, z.builtUpPct)
        ZoneHeatSummary(
            zone = z,
            tempC = 35.4,
            humidityPct = 58.0,
            heatIndexC = hi,
            risk = HeatIndexMath.getRiskLevel(hi),
            extremeHoursToday = if (hi > 41.0) 4 else 1,
            hourly = listOf(
                HourlyReading("1 PM", 13, 35.4, 58.0, hi, hi, HeatIndexMath.getRiskLevel(hi), false, true),
            ),
        )
    }
    BanyanCanopyTheme(darkTheme = false) {
        HeatMapScreen(
            zoneSummaries = sample,
            selectedZoneId = "koyambedu",
            userCoords = null,
            isLocating = false,
            locationNotice = null,
            currentChennaiHour = 13,
            lang = Language.EN,
            onRequestGpsLocation = {},
            onSelectZoneForHome = {},
            onOpenCoolRoute = {},
        )
    }
}
