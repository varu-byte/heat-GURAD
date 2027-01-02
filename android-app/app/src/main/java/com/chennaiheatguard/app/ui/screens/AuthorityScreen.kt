package com.chennaiheatguard.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Send
import androidx.compose.material.icons.outlined.Sensors
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.chennaiheatguard.app.data.ChennaiData
import com.chennaiheatguard.app.data.HeatIndexMath
import com.chennaiheatguard.app.model.Esp32SensorNode
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.ReliefType
import com.chennaiheatguard.app.model.RiskLevel
import com.chennaiheatguard.app.model.WorkerUiState
import com.chennaiheatguard.app.model.ZoneHeatSummary
import com.chennaiheatguard.app.ui.components.BanyanRiskPill
import com.chennaiheatguard.app.ui.components.BanyanTonalCard
import com.chennaiheatguard.app.ui.theme.BanyanCanopyTheme
import com.chennaiheatguard.app.ui.theme.BanyanColors
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette
import java.util.Locale
import kotlin.math.max

private data class WardPriorityRow(
    val summary: ZoneHeatSummary,
    val shadeWithin500m: Int,
    val waterWithin500m: Int,
    val reliefGap: Int,
    val priorityScore: Int,
    val actionEn: String,
    val actionTa: String,
)

@Composable
fun AuthorityScreen(
    state: WorkerUiState,
    onBackToWorker: () -> Unit,
    onUpdateServerUrl: (String) -> Unit,
    onRefreshSensors: () -> Unit,
    onSendTestPacket: (sensorId: String, zoneId: String, tempC: Double, humidityPct: Double) -> Unit,
) {
    val palette = LocalBanyanPalette.current
    val lang = state.lang

    var selectedSection by remember { mutableIntStateOf(0) } // 0 = Ward Priority, 1 = ESP32 Sensors
    var serverInput by remember(state.espServerUrl) { mutableStateOf(state.espServerUrl) }
    var testTemp by remember { mutableStateOf("35.4") }
    var testHum by remember { mutableStateOf("68") }

    val priorityRows = remember(state.zoneSummaries) {
        val base = state.zoneSummaries.ifEmpty {
            ChennaiData.zones.map { z ->
                val hi = HeatIndexMath.predictStreetLevelHeatIndex(37.5, 13, z.treeCoverPct, z.builtUpPct)
                ZoneHeatSummary(z, 34.8, 60.0, hi, HeatIndexMath.getRiskLevel(hi), if (hi > 41.0) 3 else 1, emptyList())
            }
        }
        base.map { summary ->
            var shade = 0
            var water = 0
            ChennaiData.reliefPoints.forEach { rp ->
                val km = HeatIndexMath.haversineKm(summary.zone.lat, summary.zone.lng, rp.lat, rp.lng)
                if (km <= 0.5) {
                    if (rp.type == ReliefType.SHADE) shade++
                    if (rp.type == ReliefType.WATER) water++
                }
            }
            val gap = max(0, 3 - (shade + water))
            val score = summary.extremeHoursToday * gap
            val (actEn, actTa) = when {
                shade == 0 && water == 0 -> "Add shade & water point" to "நிழல் & குடிநீர் மையம் அமை"
                shade == 0 -> "Add shade shelter" to "நிழல் மையம் அமை"
                water == 0 -> "Add drinking water point" to "குடிநீர் மையம் அமை"
                else -> "Maintain existing spots" to "தற்போதைய மையங்களை பராமரி"
            }
            WardPriorityRow(summary, shade, water, gap, score, actEn, actTa)
        }.sortedWith(
            compareByDescending<WardPriorityRow> { it.priorityScore }
                .thenByDescending { it.reliefGap }
                .thenByDescending { it.summary.heatIndexC }
        )
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.ground)
            .statusBarsPadding(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Authority Top Banner
        item {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(24.dp),
                color = BanyanColors.ForestMoss,
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Surface(
                            onClick = onBackToWorker,
                            shape = RoundedCornerShape(999.dp),
                            color = Color.White.copy(alpha = 0.16f),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Icon(Icons.Outlined.ArrowBack, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                                Text(
                                    text = if (lang == Language.TA) "தொழிலாளர் பக்கம்" else "Worker View",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White,
                                )
                            }
                        }

                        Icon(Icons.Outlined.Shield, contentDescription = null, tint = BanyanColors.CanopyLichen, modifier = Modifier.size(22.dp))
                    }

                    Text(
                        text = if (lang == Language.TA) "அதிகாரிகள் & ESP32 தளம்" else "Authority & ESP32 Portal",
                        style = MaterialTheme.typography.titleLarge,
                        color = Color.White,
                    )
                    Text(
                        text = if (lang == Language.TA) {
                            "வார்டு நிவாரண இடைவெளி பகுப்பாய்வு & நேரடி ESP32 சென்சார் கண்காணிப்பு"
                        } else {
                            "Chennai ward relief-gap priority & live ESP32 + DHT22 hardware stations"
                        },
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.85f),
                    )
                }
            }
        }

        // 2-Tab Segmented Switcher: Ward Priority | ESP32 Sensors
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                val tabs = listOf(
                    0 to (if (lang == Language.TA) "வார்டு முன்னுரிமை" else "Ward Priority"),
                    1 to (if (lang == Language.TA) "ESP32 சென்சார்கள்" else "ESP32 Sensors"),
                )
                tabs.forEach { (idx, label) ->
                    val active = selectedSection == idx
                    Surface(
                        onClick = {
                            selectedSection = idx
                            if (idx == 1 && state.espSensors.isEmpty()) onRefreshSensors()
                        },
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp),
                        shape = RoundedCornerShape(14.dp),
                        color = if (active) palette.primary else palette.sheet,
                        border = if (active) null else BorderStroke(1.dp, palette.outline),
                    ) {
                        Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 12.dp)) {
                            Text(
                                text = label,
                                style = MaterialTheme.typography.labelLarge,
                                color = if (active) palette.onPrimary else palette.textSecondary,
                            )
                        }
                    }
                }
            }
        }

        if (selectedSection == 0) {
            // SECTION 0: WARD PRIORITY & RECOMMENDED MIDDAY-REST WINDOW
            item {
                BanyanTonalCard(
                    modifier = Modifier.fillMaxWidth(),
                    containerColor = Color(0xFFFEF3C7).copy(alpha = if (palette.isDark) 0.14f else 0.72f),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(Icons.Outlined.Schedule, contentDescription = null, tint = Color(0xFFB45309), modifier = Modifier.size(18.dp))
                        Text(
                            text = if (lang == Language.TA) "பரிந்துரை (கட்டாயமல்ல)" else "RECOMMENDATION · NOT ENFORCED",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = if (palette.isDark) Color(0xFFFCD34D) else Color(0xFF92400E),
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = if (lang == Language.TA) {
                            "தீவிர வெப்பம் (> 41°C) இருக்கும்போது மதியம் 12 – மாலை 4 மணி (12 PM – 4 PM) வரை கடின வெளிப்புற வேலைகளுக்கு ஓய்வு பரிந்துரைக்கப்படுகிறது."
                        } else {
                            "Recommended midday-rest window: 12 PM – 4 PM when Heat Index exceeds 41°C (advisory guidance only)."
                        },
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = palette.text,
                    )
                }
            }

            itemsIndexed(priorityRows, key = { _, row -> row.summary.zone.id }) { idx, row ->
                BanyanTonalCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "#${idx + 1} · Ward ${row.summary.zone.wardNo}",
                                style = MaterialTheme.typography.labelMedium,
                                color = palette.textMuted,
                            )
                            Text(
                                text = if (lang == Language.TA) row.summary.zone.nameTa else row.summary.zone.nameEn,
                                style = MaterialTheme.typography.titleMedium,
                                color = palette.text,
                            )
                        }
                        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                text = "${String.format(Locale.US, "%.1f", row.summary.heatIndexC)}°C",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.ExtraBold,
                                color = palette.text,
                            )
                            BanyanRiskPill(risk = row.summary.risk, lang = lang)
                        }
                    }

                    Spacer(Modifier.height(10.dp))
                    HorizontalDivider(color = palette.outline.copy(alpha = 0.6f))
                    Spacer(Modifier.height(10.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = "Gap: ${row.reliefGap} · Score: ${row.priorityScore}",
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.textSecondary,
                        )
                        Text(
                            text = if (lang == Language.TA) row.actionTa else row.actionEn,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.ExtraBold,
                            color = palette.primary,
                        )
                    }
                }
            }
        } else {
            // SECTION 1: LIVE ESP32 HARDWARE SENSORS
            item {
                BanyanTonalCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(Icons.Outlined.Sensors, contentDescription = null, tint = palette.primary, modifier = Modifier.size(20.dp))
                        Text(
                            text = if (lang == Language.TA) "ESP32 சர்வர் முகவரி" else "Backend Server URL (Wi-Fi LAN)",
                            style = MaterialTheme.typography.titleMedium,
                            color = palette.text,
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = serverInput,
                        onValueChange = {
                            serverInput = it
                            onUpdateServerUrl(it)
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = palette.primary,
                            unfocusedBorderColor = palette.outline,
                        ),
                        placeholder = { Text("http://192.168.1.100:3000") },
                    )
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = onRefreshSensors,
                        enabled = !state.isLoadingSensors,
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 46.dp),
                        shape = RoundedCornerShape(999.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = palette.primary,
                            contentColor = palette.onPrimary,
                        ),
                    ) {
                        if (state.isLoadingSensors) {
                            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = palette.onPrimary)
                        } else {
                            Icon(Icons.Outlined.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                        }
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = if (lang == Language.TA) "சென்சார்களைப் புதுப்பி" else "Fetch Live ESP32 Sensors",
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }

                    state.espSensorError?.let { err ->
                        Spacer(Modifier.height(8.dp))
                        Text(text = err, style = MaterialTheme.typography.labelMedium, color = BanyanColors.SignalExtreme)
                    }
                    state.espSensorStatusMessage?.let { ok ->
                        Spacer(Modifier.height(8.dp))
                        Text(text = ok, style = MaterialTheme.typography.labelMedium, color = BanyanColors.SignalLow)
                    }
                }
            }

            // Live Station Cards
            itemsIndexed(state.espSensors, key = { _, s -> s.id }) { _, sensor ->
                val risk = HeatIndexMath.getRiskLevel(sensor.heatIndexC)
                val ledText = when {
                    sensor.heatIndexC < 32.0 -> "GPIO 26: Green LED ON (Safe)"
                    sensor.heatIndexC < 41.0 -> "GPIO 25: Red LED SOLID (Caution)"
                    else -> "GPIO 25: Red LED BLINK 250ms (Danger)"
                }
                val ledColor = when {
                    sensor.heatIndexC < 32.0 -> BanyanColors.SignalLow
                    sensor.heatIndexC < 41.0 -> BanyanColors.SignalHigh
                    else -> BanyanColors.SignalExtreme
                }

                BanyanTonalCard(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "${sensor.id} · ${sensor.status.uppercase()}",
                                style = MaterialTheme.typography.labelMedium,
                                color = if (sensor.status == "online") BanyanColors.SignalLow else palette.textMuted,
                            )
                            Text(
                                text = sensor.zoneName,
                                style = MaterialTheme.typography.titleMedium,
                                color = palette.text,
                            )
                        }
                        BanyanRiskPill(risk = risk, lang = lang)
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "${String.format(Locale.US, "%.1f", sensor.heatIndexC)}°C Feels Like · ${String.format(Locale.US, "%.1f", sensor.tempC)}°C Air · ${sensor.humidityPct.toInt()}% RH",
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Bold,
                        color = palette.text,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "$ledText · ${sensor.lastReadingTimeLabel}",
                        style = MaterialTheme.typography.labelMedium,
                        color = ledColor,
                    )
                }
            }

            // Test Packet Ingestion Form
            item {
                BanyanTonalCard(modifier = Modifier.fillMaxWidth(), tonal = true) {
                    Text(
                        text = if (lang == Language.TA) "ESP32 சோதனைத் தரவு அனுப்பு" else "Send Test Packet (POST /api/sensor)",
                        style = MaterialTheme.typography.titleMedium,
                        color = palette.text,
                    )
                    Spacer(Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        OutlinedTextField(
                            value = testTemp,
                            onValueChange = { testTemp = it },
                            label = { Text("Temp °C") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        )
                        OutlinedTextField(
                            value = testHum,
                            onValueChange = { testHum = it },
                            label = { Text("Humidity %") },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = {
                            val t = testTemp.toDoubleOrNull() ?: 35.4
                            val h = testHum.toDoubleOrNull() ?: 68.0
                            onSendTestPacket("ESP32-KOY-01", "koyambedu", t, h)
                        },
                        enabled = !state.isLoadingSensors,
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp),
                        shape = RoundedCornerShape(999.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = BanyanColors.CitrusSun,
                            contentColor = Color.White,
                        ),
                    ) {
                        Icon(Icons.Outlined.Send, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = if (lang == Language.TA) "சோதனைத் தரவு அனுப்பு" else "Send ESP32-KOY-01 Packet",
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }
                }
            }
        }
    }
}

@Preview(name = "Banyan Authority Portal", showBackground = true, widthDp = 390, heightDp = 844)
@Composable
fun AuthorityScreenPreview() {
    val sampleZones = ChennaiData.zones.take(4).map { z ->
        val hi = HeatIndexMath.predictStreetLevelHeatIndex(39.0, 13, z.treeCoverPct, z.builtUpPct)
        ZoneHeatSummary(z, 35.4, 58.0, hi, HeatIndexMath.getRiskLevel(hi), if (hi > 41.0) 4 else 1, emptyList())
    }
    val sampleSensors = listOf(
        Esp32SensorNode("ESP32-KOY-01", "koyambedu", "Koyambedu", "Market Gate 3", 35.4, 68.0, 50.6, "online", 94, "5:40 PM"),
    )
    BanyanCanopyTheme(darkTheme = false) {
        AuthorityScreen(
            state = WorkerUiState(zoneSummaries = sampleZones, espSensors = sampleSensors),
            onBackToWorker = {},
            onUpdateServerUrl = {},
            onRefreshSensors = {},
            onSendTestPacket = { _, _, _, _ -> },
        )
    }
}
