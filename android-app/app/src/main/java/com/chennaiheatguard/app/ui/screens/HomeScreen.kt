package com.chennaiheatguard.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Coffee
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.MyLocation
import androidx.compose.material.icons.outlined.Navigation
import androidx.compose.material.icons.outlined.Park
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.Thermostat
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.WaterDrop
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.chennaiheatguard.app.data.ChennaiData
import com.chennaiheatguard.app.data.HeatIndexMath
import com.chennaiheatguard.app.model.ChennaiZone
import com.chennaiheatguard.app.model.DailyForecastSummary
import com.chennaiheatguard.app.model.HourlyReading
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.ReliefPointWithDistance
import com.chennaiheatguard.app.model.RiskLevel
import com.chennaiheatguard.app.model.WeatherSnapshot
import com.chennaiheatguard.app.model.WorkerTab
import com.chennaiheatguard.app.model.WorkerUiState
import com.chennaiheatguard.app.ui.components.BanyanRiskPill
import com.chennaiheatguard.app.ui.components.BanyanTonalCard
import com.chennaiheatguard.app.ui.components.SolarSunScaleChart
import com.chennaiheatguard.app.ui.components.openGoogleMapsDirections
import com.chennaiheatguard.app.ui.theme.BanyanCanopyTheme
import com.chennaiheatguard.app.ui.theme.BanyanColors
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette
import com.chennaiheatguard.app.ui.theme.thermalHeroFieldColor
import java.util.Locale
import kotlin.math.roundToInt

@Composable
fun HomeScreen(
    state: WorkerUiState,
    activeZone: ChennaiZone,
    nearestWater: ReliefPointWithDistance?,
    onSelectZone: (String) -> Unit,
    onSelectLanguage: (Language) -> Unit,
    onRequestGpsLocation: () -> Unit,
    onOpenDisplaySheet: () -> Unit,
    onSelectHour: (Int?) -> Unit,
    onRefreshWeather: () -> Unit,
    onNavigateTab: (WorkerTab) -> Unit,
) {
    val palette = LocalBanyanPalette.current
    val context = LocalContext.current
    val lang = state.lang

    var showMoreGuidance by remember { mutableStateOf(false) }
    var showExtendedForecast by remember { mutableStateOf(false) }
    var zoneMenuExpanded by remember { mutableStateOf(false) }

    val weather = state.weather
    val hourly = weather?.hourly.orEmpty()
    val selectedHourItem = state.selectedHourNum?.let { h -> hourly.find { it.hourNum == h } }

    val displayHi = selectedHourItem?.heatIndexC ?: weather?.heatIndexC ?: 30.0
    val displayTemp = selectedHourItem?.tempC ?: weather?.tempC ?: 29.0
    val displayHum = selectedHourItem?.humidityPct ?: weather?.humidityPct ?: 65.0
    val displayStreet = selectedHourItem?.streetEstimateC ?: weather?.streetEstimateC ?: displayHi
    val displayRisk = selectedHourItem?.risk ?: weather?.risk ?: RiskLevel.LOW

    val heroFieldColor by animateColorAsState(
        targetValue = thermalHeroFieldColor(displayRisk),
        label = "thermal_hero_field",
    )

    val advice = HeatIndexMath.getHeatAdvice(displayRisk, displayHi, lang)
    val saferHours = hourly.filter { it.isSafer }.map { it.hour }
    val avoidHours = hourly.filter { it.isAvoid }.map { it.hour }
    val safeWindowSummary = when {
        saferHours.size >= 2 -> "${saferHours.first()} – ${saferHours.last()}"
        saferHours.size == 1 -> saferHours.first()
        else -> if (lang == Language.TA) "6 AM – 8:30 AM" else "Before 9 AM"
    }
    val countdownText = buildCountdownMessage(
        hourly = hourly,
        currentHour = state.currentChennaiHour,
        currentRisk = weather?.risk ?: RiskLevel.LOW,
        lang = lang,
    )
    val isUrgentHeat = displayRisk == RiskLevel.HIGH || displayRisk == RiskLevel.EXTREME

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.ground),
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = 100.dp),
        ) {
            // 1. EDGE-TO-EDGE DRENCHED THERMAL HERO FIELD
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(heroFieldColor),
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .statusBarsPadding()
                            .padding(horizontal = 18.dp, vertical = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        // Compact Native Top Utility Row (Zone selector + GPS + EN/தமிழ் + Display)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(modifier = Modifier.weight(1f)) {
                                Surface(
                                    onClick = { zoneMenuExpanded = true },
                                    shape = RoundedCornerShape(999.dp),
                                    color = Color.White.copy(alpha = 0.16f),
                                    border = BorderStroke(1.dp, Color.White.copy(alpha = 0.24f)),
                                    modifier = Modifier.heightIn(min = 44.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.LocationOn,
                                            contentDescription = null,
                                            tint = Color.White,
                                            modifier = Modifier.size(16.dp),
                                        )
                                        Text(
                                            text = if (state.userCoords != null) {
                                                if (lang == Language.TA) "என் இடம் (GPS)" else "Your GPS"
                                            } else {
                                                if (lang == Language.TA) activeZone.nameTa else activeZone.nameEn
                                            },
                                            style = MaterialTheme.typography.labelLarge,
                                            color = Color.White,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        Icon(
                                            imageVector = Icons.Outlined.KeyboardArrowDown,
                                            contentDescription = "Select Chennai zone",
                                            tint = Color.White.copy(alpha = 0.85f),
                                            modifier = Modifier.size(16.dp),
                                        )
                                    }
                                }

                                DropdownMenu(
                                    expanded = zoneMenuExpanded,
                                    onDismissRequest = { zoneMenuExpanded = false },
                                ) {
                                    ChennaiData.zones.forEach { z ->
                                        DropdownMenuItem(
                                            text = {
                                                Text(
                                                    text = (if (lang == Language.TA) z.nameTa else z.nameEn) + " · Ward ${z.wardNo}",
                                                    fontWeight = if (z.id == activeZone.id && state.userCoords == null) {
                                                        FontWeight.ExtraBold
                                                    } else {
                                                        FontWeight.Medium
                                                    },
                                                )
                                            },
                                            onClick = {
                                                zoneMenuExpanded = false
                                                onSelectZone(z.id)
                                            },
                                        )
                                    }
                                }
                            }

                            Spacer(Modifier.width(8.dp))

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                // GPS Locate Trigger
                                Surface(
                                    onClick = onRequestGpsLocation,
                                    shape = RoundedCornerShape(999.dp),
                                    color = Color.White.copy(alpha = 0.16f),
                                    modifier = Modifier.size(44.dp),
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        if (state.isLocating) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(16.dp),
                                                strokeWidth = 2.dp,
                                                color = Color.White,
                                            )
                                        } else {
                                            Icon(
                                                imageVector = Icons.Outlined.MyLocation,
                                                contentDescription = if (lang == Language.TA) "என் இருப்பிடம்" else "Use GPS location",
                                                tint = Color.White,
                                                modifier = Modifier.size(18.dp),
                                            )
                                        }
                                    }
                                }

                                // Compact Bilingual Switcher Pill
                                Surface(
                                    onClick = {
                                        onSelectLanguage(if (lang == Language.EN) Language.TA else Language.EN)
                                    },
                                    shape = RoundedCornerShape(999.dp),
                                    color = Color.White.copy(alpha = 0.16f),
                                    modifier = Modifier.heightIn(min = 44.dp),
                                ) {
                                    Box(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Text(
                                            text = if (lang == Language.EN) "தமிழ்" else "EN",
                                            style = MaterialTheme.typography.labelMedium,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = Color.White,
                                        )
                                    }
                                }

                                // Display & Accessibility Sheet
                                Surface(
                                    onClick = onOpenDisplaySheet,
                                    shape = RoundedCornerShape(999.dp),
                                    color = Color.White.copy(alpha = 0.16f),
                                    modifier = Modifier.size(44.dp),
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = Icons.Outlined.Tune,
                                            contentDescription = "Display & accessibility",
                                            tint = Color.White,
                                            modifier = Modifier.size(18.dp),
                                        )
                                    }
                                }
                            }
                        }

                        // Giant Feels-Like °C + Risk Pill + Refresh
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top,
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    text = (if (lang == Language.TA) "உணரப்படும் வெப்பம்" else "FEELS LIKE") +
                                        (selectedHourItem?.let { " · ${it.hour}" } ?: ""),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = Color.White.copy(alpha = 0.82f),
                                )
                                Row(verticalAlignment = Alignment.Bottom) {
                                    Text(
                                        text = String.format(Locale.US, "%.1f", displayHi),
                                        style = MaterialTheme.typography.displayLarge,
                                        color = Color.White,
                                    )
                                    Text(
                                        text = "°C",
                                        style = MaterialTheme.typography.headlineMedium,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color.White.copy(alpha = 0.88f),
                                        modifier = Modifier.padding(start = 3.dp, bottom = 8.dp),
                                    )
                                }
                            }

                            Column(
                                horizontalAlignment = Alignment.End,
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                BanyanRiskPill(risk = displayRisk, lang = lang, onDrenchedField = true)
                                Surface(
                                    onClick = onRefreshWeather,
                                    shape = RoundedCornerShape(999.dp),
                                    color = Color.Black.copy(alpha = 0.18f),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp),
                                    ) {
                                        if (state.isLoadingWeather) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(12.dp),
                                                strokeWidth = 2.dp,
                                                color = Color.White,
                                            )
                                        } else {
                                            Icon(
                                                Icons.Outlined.Refresh,
                                                contentDescription = "Refresh",
                                                tint = Color.White.copy(alpha = 0.9f),
                                                modifier = Modifier.size(13.dp),
                                            )
                                        }
                                        Text(
                                            text = weather?.updatedTimeLabel?.ifBlank { null }
                                                ?: if (lang == Language.TA) "புதுப்பி" else "Live",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = Color.White.copy(alpha = 0.9f),
                                        )
                                    }
                                }
                            }
                        }

                        // Plain-language directive + Countdown
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = advice.summary,
                                style = MaterialTheme.typography.bodyLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = Color.White,
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Icon(
                                    Icons.Outlined.Schedule,
                                    contentDescription = null,
                                    tint = Color.White.copy(alpha = 0.82f),
                                    modifier = Modifier.size(14.dp),
                                )
                                Text(
                                    text = countdownText,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = Color.White.copy(alpha = 0.88f),
                                )
                            }
                        }

                        // 3-Column Inline Telemetry Directly on the Drenched Thermal Field
                        HorizontalDivider(color = Color.White.copy(alpha = 0.22f))
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 18.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            DrenchedMetric(
                                label = if (lang == Language.TA) "காற்று" else "AIR TEMP",
                                value = "${String.format(Locale.US, "%.1f", displayTemp)}°C",
                                icon = Icons.Outlined.Thermostat,
                                modifier = Modifier.weight(1f),
                            )
                            DrenchedMetric(
                                label = if (lang == Language.TA) "ஈரப்பதம்" else "HUMIDITY",
                                value = "${displayHum.roundToInt()}%",
                                icon = Icons.Outlined.WaterDrop,
                                modifier = Modifier.weight(1f),
                            )
                            DrenchedMetric(
                                label = if (lang == Language.TA) "தெருநிலை" else "STREET EST.",
                                value = "${String.format(Locale.US, "%.1f", displayStreet)}°C",
                                icon = Icons.Outlined.Park,
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }
            }

            // 2. CURVED 28DP SAGE-MIST SHEET RISING OUT OF THE DRENCHED HERO
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(heroFieldColor),
                ) {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
                        color = palette.ground,
                    ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 18.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        // Offline / Location Notices if active
                        state.locationNotice?.let { notice ->
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = Color(0xFFFEF3C7),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(
                                    text = notice,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = Color(0xFF78350F),
                                    modifier = Modifier.padding(14.dp),
                                )
                            }
                        }

                        if (state.weatherError != null && !state.isLoadingWeather) {
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = Color(0xFFFEF3C7),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    Icon(Icons.Outlined.WifiOff, contentDescription = null, tint = Color(0xFF92400E))
                                    Text(
                                        text = state.weatherError,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = Color(0xFF78350F),
                                    )
                                }
                            }
                        }

                        // INTERACTIVE SUN SCALE (Sun-Arc & Heat Curve across 6 AM – 10 PM)
                        if (hourly.isNotEmpty()) {
                            SolarSunScaleChart(
                                hourly = hourly,
                                currentHourNum = state.currentChennaiHour,
                                selectedHourNum = state.selectedHourNum,
                                onSelectHour = onSelectHour,
                                lang = lang,
                            )
                        }

                        // Tonal Shift-Window Pair (Safer Window & Peak Sun Avoid)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            BanyanTonalCard(
                                modifier = Modifier.weight(1f),
                                padding = 14.dp,
                                tonal = true,
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                ) {
                                    Icon(
                                        Icons.Outlined.Shield,
                                        contentDescription = null,
                                        tint = BanyanColors.SignalLow,
                                        modifier = Modifier.size(15.dp),
                                    )
                                    Text(
                                        text = if (lang == Language.TA) "பாதுகாப்பான நேரம்" else "SAFE WINDOW",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = palette.primary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = safeWindowSummary,
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = palette.text,
                                )
                            }

                            BanyanTonalCard(
                                modifier = Modifier.weight(1f),
                                padding = 14.dp,
                                containerColor = BanyanColors.SignalExtreme.copy(
                                    alpha = if (palette.isDark) 0.18f else 0.09f,
                                ),
                            ) {
                                Text(
                                    text = if (lang == Language.TA) "தவிர்க்க வேண்டிய நேரம்" else "AVOID PEAK",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (palette.isDark) Color(0xFFFCA5A5) else BanyanColors.SignalExtreme,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = if (avoidHours.size >= 2) {
                                        "${avoidHours.first()} – ${avoidHours.last()}"
                                    } else {
                                        "11:30 AM – 3:30 PM"
                                    },
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = palette.text,
                                )
                            }
                        }

                        // Expandable 3-Day (24–72h) Extended Heat Forecast
                        val dailySummaries = weather?.dailySummaries.orEmpty()
                        if (dailySummaries.isNotEmpty()) {
                            BanyanTonalCard(modifier = Modifier.fillMaxWidth()) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .heightIn(min = 44.dp)
                                        .clickable { showExtendedForecast = !showExtendedForecast },
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        Icon(
                                            Icons.Outlined.CalendarToday,
                                            contentDescription = null,
                                            tint = palette.primary,
                                            modifier = Modifier.size(18.dp),
                                        )
                                        Column {
                                            Text(
                                                text = if (lang == Language.TA) "3-நாள் வெப்ப முன்னறிவிப்பு" else "3-Day Extended Forecast",
                                                style = MaterialTheme.typography.titleMedium,
                                                color = palette.text,
                                            )
                                            Text(
                                                text = if (lang == Language.TA) "இன்று, நாளை & நாள் 3 உச்ச வெப்பம்" else "Today, Tomorrow & Day 3 peak feels-like",
                                                style = MaterialTheme.typography.labelMedium,
                                                color = palette.textMuted,
                                            )
                                        }
                                    }
                                    Icon(
                                        imageVector = if (showExtendedForecast) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                                        contentDescription = null,
                                        tint = palette.primary,
                                    )
                                }

                                AnimatedVisibility(visible = showExtendedForecast) {
                                    Column(
                                        modifier = Modifier.padding(top = 12.dp),
                                        verticalArrangement = Arrangement.spacedBy(10.dp),
                                    ) {
                                        HorizontalDivider(color = palette.outline.copy(alpha = 0.6f))
                                        dailySummaries.forEach { day ->
                                            Surface(
                                                modifier = Modifier.fillMaxWidth(),
                                                shape = RoundedCornerShape(14.dp),
                                                color = palette.container,
                                            ) {
                                                Column(
                                                    modifier = Modifier.padding(12.dp),
                                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                                ) {
                                                    Row(
                                                        modifier = Modifier.fillMaxWidth(),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically,
                                                    ) {
                                                        Text(
                                                            text = if (lang == Language.TA) day.labelTa else day.labelEn,
                                                            style = MaterialTheme.typography.titleMedium,
                                                            color = palette.text,
                                                        )
                                                        Row(
                                                            verticalAlignment = Alignment.CenterVertically,
                                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                        ) {
                                                            Text(
                                                                text = "${String.format(Locale.US, "%.1f", day.peakHeatIndexC)}°C",
                                                                style = MaterialTheme.typography.titleMedium,
                                                                fontWeight = FontWeight.ExtraBold,
                                                                color = palette.text,
                                                            )
                                                            BanyanRiskPill(risk = day.peakRisk, lang = lang)
                                                        }
                                                    }
                                                    Text(
                                                        text = (if (lang == Language.TA) "பாதுகாப்பு: " else "Safer: ") +
                                                            day.saferWindow +
                                                            (if (lang == Language.TA) " · தவிர்க்க: " else " · Avoid: ") +
                                                            day.riskyWindow,
                                                        style = MaterialTheme.typography.labelMedium,
                                                        color = palette.textSecondary,
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // Protective Checklist with Progressive Disclosure
                        BanyanTonalCard(modifier = Modifier.fillMaxWidth()) {
                            Text(
                                text = advice.title,
                                style = MaterialTheme.typography.titleMedium,
                                color = palette.text,
                            )
                            Spacer(Modifier.height(10.dp))

                            advice.actions.take(2).forEach { act ->
                                BanyanBullet(text = act)
                            }

                            Spacer(Modifier.height(6.dp))
                            HorizontalDivider(color = palette.outline.copy(alpha = 0.6f))

                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp)
                                    .clickable { showMoreGuidance = !showMoreGuidance },
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = if (showMoreGuidance) {
                                        if (lang == Language.TA) "விவரங்களைச் சுருக்கு" else "Hide extra steps & shade info"
                                    } else {
                                        if (lang == Language.TA) "மேலும் குறிப்புகள் & மர நிழல்" else "More safety steps & ward tree cover"
                                    },
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = palette.primary,
                                )
                                Icon(
                                    imageVector = if (showMoreGuidance) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                                    contentDescription = null,
                                    tint = palette.primary,
                                )
                            }

                            AnimatedVisibility(visible = showMoreGuidance) {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    advice.actions.drop(2).forEach { act ->
                                        BanyanBullet(text = act)
                                    }
                                    Surface(
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(14.dp),
                                        color = palette.container,
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(12.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            ) {
                                                Icon(
                                                    Icons.Outlined.Park,
                                                    contentDescription = null,
                                                    tint = palette.primary,
                                                    modifier = Modifier.size(18.dp),
                                                )
                                                Text(
                                                    text = "${activeZone.treeCoverPct}% " +
                                                        (if (lang == Language.TA) "மர நிழல்" else "Tree Cover") +
                                                        " · ${activeZone.builtUpPct}% " +
                                                        (if (lang == Language.TA) "கட்டடம்" else "Built-up"),
                                                    style = MaterialTheme.typography.labelMedium,
                                                    color = palette.text,
                                                )
                                            }
                                            Text(
                                                text = "Ward ${activeZone.wardNo}",
                                                style = MaterialTheme.typography.labelMedium,
                                                color = palette.textMuted,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                    }
                }
            }
        }

        // SINGLE MATERIAL 3 EXTENDED FAB FOR THE ONE PRIMARY ACTION
        ExtendedFloatingActionButton(
            onClick = {
                if (isUrgentHeat) {
                    onNavigateTab(WorkerTab.ALERTS)
                } else if (nearestWater != null) {
                    openGoogleMapsDirections(context, nearestWater.point.lat, nearestWater.point.lng)
                } else {
                    onNavigateTab(WorkerTab.RELIEF)
                }
            },
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(16.dp),
            containerColor = palette.primary,
            contentColor = palette.onPrimary,
            shape = RoundedCornerShape(18.dp),
            icon = {
                Icon(
                    imageVector = if (isUrgentHeat) Icons.Outlined.Coffee else Icons.Outlined.Navigation,
                    contentDescription = null,
                )
            },
            text = {
                Text(
                    text = if (isUrgentHeat) {
                        if (lang == Language.TA) "15 நிமிட ஓய்வு (${state.todayBreakCount})" else "Take 15m Break (${state.todayBreakCount})"
                    } else if (nearestWater != null) {
                        if (lang == Language.TA) {
                            "குடிநீர் · ${String.format(Locale.US, "%.1f", nearestWater.distanceKm)} km"
                        } else {
                            "Nearest Water · ${String.format(Locale.US, "%.1f", nearestWater.distanceKm)} km"
                        }
                    } else {
                        if (lang == Language.TA) "நிழல் & நீர்" else "Relief Spots"
                    },
                    style = MaterialTheme.typography.labelLarge,
                )
            },
        )
    }
}

@Composable
private fun DrenchedMetric(
    label: String,
    value: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = Color.White.copy(alpha = 0.8f),
                modifier = Modifier.size(14.dp),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = Color.White.copy(alpha = 0.78f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Text(
            text = value,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.ExtraBold,
            color = Color.White,
        )
    }
}

@Composable
private fun BanyanBullet(text: String) {
    val palette = LocalBanyanPalette.current
    Row(
        modifier = Modifier.padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Icon(
            imageVector = Icons.Outlined.CheckCircle,
            contentDescription = null,
            tint = BanyanColors.SignalLow,
            modifier = Modifier
                .padding(top = 2.dp)
                .size(16.dp),
        )
        Text(
            text = text,
            style = MaterialTheme.typography.bodyMedium,
            color = palette.text,
        )
    }
}

private fun buildCountdownMessage(
    hourly: List<HourlyReading>,
    currentHour: Int,
    currentRisk: RiskLevel,
    lang: Language,
): String {
    val future = hourly.filter { it.hourNum > currentHour }
    if (currentRisk == RiskLevel.EXTREME || currentRisk == RiskLevel.HIGH) {
        val safe = future.firstOrNull { it.risk == RiskLevel.LOW || it.risk == RiskLevel.MODERATE }
        return if (safe != null) {
            if (lang == Language.TA) "${safe.hour} மணிக்கு மீண்டும் பாதுகாப்பாகும்" else "Safe again around ${safe.hour}"
        } else {
            if (lang == Language.TA) "மாலை வரை அதிக வெப்பம் தொடரும்" else "Elevated heat continues until evening"
        }
    }

    val nextExtreme = future.firstOrNull { it.risk == RiskLevel.EXTREME }
    if (nextExtreme != null) {
        val hrs = (nextExtreme.hourNum - currentHour).coerceAtLeast(1)
        return if (lang == Language.TA) "தீவிர வெப்பம் ${hrs} மணி நேரத்தில் (${nextExtreme.hour})" else "Extreme heat starts in ~${hrs}h (${nextExtreme.hour})"
    }

    val nextHigh = future.firstOrNull { it.risk == RiskLevel.HIGH }
    if (nextHigh != null) {
        val hrs = (nextHigh.hourNum - currentHour).coerceAtLeast(1)
        return if (lang == Language.TA) "அதிக வெப்பம் ${hrs} மணி நேரத்தில் (${nextHigh.hour})" else "High heat starts in ~${hrs}h (${nextHigh.hour})"
    }

    return if (lang == Language.TA) {
        "இன்று தீவிர வெப்ப அலை எதிர்பார்க்கப்படவில்லை"
    } else {
        "No extreme heat expected for the rest of today"
    }
}

private fun sampleBanyanHourly(): List<HourlyReading> {
    val temps = listOf(
        27.2, 28.4, 30.2, 32.1, 33.9, 35.1, 36.2, 36.8, 36.4, 35.4, 34.1, 32.8, 31.5, 30.5, 29.8, 29.2, 28.6
    )
    val hums = listOf(
        77.0, 74.0, 69.0, 64.0, 59.0, 56.0, 54.0, 53.0, 55.0, 58.0, 62.0, 66.0, 70.0, 73.0, 76.0, 78.0, 80.0
    )
    return (6..22).mapIndexed { idx, hourNum ->
        val temp = temps[idx]
        val hum = hums[idx]
        val hi = HeatIndexMath.calculateRothfuszHeatIndex(temp, hum)
        val risk = HeatIndexMath.getRiskLevel(hi)
        HourlyReading(
            hour = HeatIndexMath.formatClockHour(hourNum),
            hourNum = hourNum,
            tempC = temp,
            humidityPct = hum,
            heatIndexC = hi,
            streetEstimateC = HeatIndexMath.predictStreetLevelHeatIndex(hi, hourNum, 6, 75),
            risk = risk,
            isSafer = risk == RiskLevel.LOW,
            isAvoid = risk == RiskLevel.EXTREME || (risk == RiskLevel.HIGH && hourNum in 11..16),
        )
    }
}

@Preview(name = "Banyan Home Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Composable
fun HomeScreenDaylightPreview() {
    val zone = ChennaiData.zones.first()
    val hourly = sampleBanyanHourly()
    val current = hourly.first { it.hourNum == 13 }
    val state = WorkerUiState(
        lang = Language.EN,
        darkMode = false,
        selectedZoneId = zone.id,
        currentChennaiHour = 13,
        todayBreakCount = 2,
        isLoadingWeather = false,
        weather = WeatherSnapshot(
            tempC = current.tempC,
            humidityPct = current.humidityPct,
            heatIndexC = current.heatIndexC,
            streetEstimateC = current.streetEstimateC,
            risk = current.risk,
            hourly = hourly,
            dailySummaries = listOf(
                DailyForecastSummary(0, "Today", "இன்று", 46.8, 27.2, 36.8, 62, RiskLevel.EXTREME, "6 AM – 8 AM", "10 AM – 5 PM"),
                DailyForecastSummary(1, "Tomorrow", "நாளை", 43.2, 26.8, 35.9, 64, RiskLevel.EXTREME, "6 AM – 9 AM", "11 AM – 4 PM"),
                DailyForecastSummary(2, "Day 3", "நாள் 3", 39.4, 26.5, 34.8, 66, RiskLevel.HIGH, "6 AM – 9 AM", "12 PM – 4 PM"),
            ),
            updatedTimeLabel = "1:15 PM",
            isLive = true,
            isFromCache = false,
        ),
    )
    BanyanCanopyTheme(darkTheme = false) {
        HomeScreen(
            state = state,
            activeZone = zone,
            nearestWater = ReliefPointWithDistance(ChennaiData.reliefPoints.first(), 0.4),
            onSelectZone = {},
            onSelectLanguage = {},
            onRequestGpsLocation = {},
            onOpenDisplaySheet = {},
            onSelectHour = {},
            onRefreshWeather = {},
            onNavigateTab = {},
        )
    }
}

@Preview(name = "Banyan Night Canopy", showBackground = true, widthDp = 390, heightDp = 844)
@Composable
fun HomeScreenDarkPreview() {
    val zone = ChennaiData.zones[2]
    val hourly = sampleBanyanHourly()
    val current = hourly.first { it.hourNum == 18 }
    val state = WorkerUiState(
        lang = Language.EN,
        darkMode = true,
        selectedZoneId = zone.id,
        currentChennaiHour = 18,
        todayBreakCount = 4,
        isLoadingWeather = false,
        weather = WeatherSnapshot(
            tempC = current.tempC,
            humidityPct = current.humidityPct,
            heatIndexC = current.heatIndexC,
            streetEstimateC = current.streetEstimateC,
            risk = current.risk,
            hourly = hourly,
            updatedTimeLabel = "6:10 PM",
            isLive = true,
            isFromCache = false,
        ),
    )
    BanyanCanopyTheme(darkTheme = true) {
        HomeScreen(
            state = state,
            activeZone = zone,
            nearestWater = ReliefPointWithDistance(ChennaiData.reliefPoints[8], 0.7),
            onSelectZone = {},
            onSelectLanguage = {},
            onRequestGpsLocation = {},
            onOpenDisplaySheet = {},
            onSelectHour = {},
            onRefreshWeather = {},
            onNavigateTab = {},
        )
    }
}
