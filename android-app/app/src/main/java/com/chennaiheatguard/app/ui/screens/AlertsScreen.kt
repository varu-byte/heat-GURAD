package com.chennaiheatguard.app.ui.screens

import androidx.compose.animation.AnimatedContent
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
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ChevronLeft
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.material.icons.outlined.Coffee
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.chennaiheatguard.app.data.ChennaiData
import com.chennaiheatguard.app.data.HeatIndexMath
import com.chennaiheatguard.app.data.NotificationHelper
import com.chennaiheatguard.app.model.ChennaiZone
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.RiskLevel
import com.chennaiheatguard.app.model.WeatherSnapshot
import com.chennaiheatguard.app.model.WorkerUiState
import com.chennaiheatguard.app.ui.components.BanyanRiskPill
import com.chennaiheatguard.app.ui.components.BanyanTonalCard
import com.chennaiheatguard.app.ui.components.dialEmergency108
import com.chennaiheatguard.app.ui.theme.BanyanCanopyTheme
import com.chennaiheatguard.app.ui.theme.BanyanColors
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette

@Composable
fun AlertsScreen(
    state: WorkerUiState,
    activeZone: ChennaiZone,
    onLogBreak: () -> Unit,
    onToggleHeatAlerts: (Boolean) -> Unit,
    onRequestNotificationPermission: () -> Unit,
) {
    val palette = LocalBanyanPalette.current
    val context = LocalContext.current
    val lang = state.lang

    var tipIndex by remember { mutableIntStateOf(0) }
    var showAlertControls by remember { mutableStateOf(false) }
    var testNotice by remember { mutableStateOf<String?>(null) }

    val tips = ChennaiData.safetyTips
    val currentTip = tips[tipIndex % tips.size]
    val risk = state.weather?.risk ?: RiskLevel.LOW
    val heatIndexC = state.weather?.heatIndexC ?: 30.0
    val advice = HeatIndexMath.getHeatAdvice(risk, heatIndexC, lang)
    val hasNotifPerm = NotificationHelper.hasNotificationPermission(context)

    val breakBtnColor by animateColorAsState(
        targetValue = if (state.breakJustLogged) BanyanColors.SignalLow else BanyanColors.CitrusSun,
        label = "banyan_break_btn",
    )

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.ground)
            .statusBarsPadding(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 18.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = if (lang == Language.TA) "ஓய்வு & எச்சரிக்கைகள்" else "Rest & Alerts",
                    style = MaterialTheme.typography.headlineMedium,
                    color = palette.text,
                )
                Text(
                    text = if (lang == Language.TA) {
                        "நிழல் ஓய்வு பதிவு, வெப்ப நிலை & 108 அவசர உதவி"
                    } else {
                        "Log 15-min shade breaks, review active heat advice, and reach 108"
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = palette.textMuted,
                )
            }
        }

        // 1. DEEP FOREST MOSS 15-MIN REST CARD
        item {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(24.dp),
                color = BanyanColors.ForestMoss,
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top,
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Text(
                                text = if (lang == Language.TA) "15 நிமிட நிழல் ஓய்வு" else "15-MIN SHADE REST",
                                style = MaterialTheme.typography.labelMedium,
                                color = BanyanColors.CanopyLichen,
                            )
                            Text(
                                text = if (lang == Language.TA) {
                                    "நிழலில் ஓய்வு & நீரேற்றம்"
                                } else {
                                    "Pause in Shade & Hydrate"
                                },
                                style = MaterialTheme.typography.titleLarge,
                                color = Color.White,
                            )
                            Text(
                                text = if (lang == Language.TA) {
                                    "மணிக்கு 15 நிமிடம் நிழலில் ஓய்வெடுப்பது வெப்ப பக்கவாதத்தைத் தடுக்கிறது."
                                } else {
                                    "Resting 15 minutes every hour under shade lowers core body heat safely."
                                },
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color.White.copy(alpha = 0.85f),
                            )
                        }

                        Spacer(Modifier.width(12.dp))

                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = Color.White.copy(alpha = 0.12f),
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Text(
                                    text = "${state.todayBreakCount}",
                                    style = MaterialTheme.typography.headlineMedium,
                                    color = Color.White,
                                )
                                Text(
                                    text = if (lang == Language.TA) "இன்று" else "Today",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = BanyanColors.CanopyLichen,
                                )
                            }
                        }
                    }

                    Button(
                        onClick = onLogBreak,
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 52.dp),
                        shape = RoundedCornerShape(999.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = breakBtnColor,
                            contentColor = Color.White,
                        ),
                    ) {
                        AnimatedContent(
                            targetState = state.breakJustLogged,
                            label = "banyan_break_label",
                        ) { logged ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(
                                    imageVector = if (logged) Icons.Outlined.CheckCircle else Icons.Outlined.Coffee,
                                    contentDescription = null,
                                    modifier = Modifier.size(20.dp),
                                )
                                Text(
                                    text = if (logged) {
                                        if (lang == Language.TA) "ஓய்வு பதிவு செய்யப்பட்டது!" else "Break logged. Stay in shade."
                                    } else {
                                        if (lang == Language.TA) "நான் 15 நிமிடம் ஓய்வு எடுத்தேன்" else "I Took a Break (15m)"
                                    },
                                    style = MaterialTheme.typography.labelLarge,
                                )
                            }
                        }
                    }
                }
            }
        }

        // 2. CURRENT AREA ADVISORY + 108 EMERGENCY PILL
        item {
            BanyanTonalCard(modifier = Modifier.fillMaxWidth(), tonal = true) {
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
                            Icons.Outlined.Shield,
                            contentDescription = null,
                            tint = palette.primary,
                            modifier = Modifier.size(20.dp),
                        )
                        Text(
                            text = if (lang == Language.TA) activeZone.nameTa else activeZone.nameEn,
                            style = MaterialTheme.typography.titleMedium,
                            color = palette.text,
                        )
                    }
                    BanyanRiskPill(risk = risk, lang = lang)
                }

                Spacer(Modifier.height(10.dp))
                Text(
                    text = advice.summary,
                    style = MaterialTheme.typography.bodyMedium,
                    color = palette.textSecondary,
                )
            }
        }

        item {
            Button(
                onClick = { dialEmergency108(context) },
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 54.dp),
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = BanyanColors.SignalExtreme,
                    contentColor = Color.White,
                ),
            ) {
                Icon(Icons.Outlined.Phone, contentDescription = null, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(10.dp))
                Text(
                    text = if (lang == Language.TA) "108 அவசர உதவியை உடனே அழை" else "Call 108 Emergency Immediately",
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        }

        // 3. HEAT SAFETY TIPS DECK
        item {
            BanyanTonalCard(modifier = Modifier.fillMaxWidth()) {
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
                            Icons.Outlined.FavoriteBorder,
                            contentDescription = null,
                            tint = BanyanColors.SignalExtreme,
                            modifier = Modifier.size(20.dp),
                        )
                        Text(
                            text = if (lang == Language.TA) "பாதுகாப்பு வழிகாட்டி" else "Heat Safety Tips",
                            style = MaterialTheme.typography.titleMedium,
                            color = palette.text,
                        )
                    }

                    Row {
                        IconButton(onClick = { tipIndex = (tipIndex - 1 + tips.size) % tips.size }) {
                            Icon(Icons.Outlined.ChevronLeft, contentDescription = "Previous tip", tint = palette.text)
                        }
                        IconButton(onClick = { tipIndex = (tipIndex + 1) % tips.size }) {
                            Icon(Icons.Outlined.ChevronRight, contentDescription = "Next tip", tint = palette.text)
                        }
                    }
                }

                Spacer(Modifier.height(8.dp))

                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    color = palette.container,
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            text = (if (lang == Language.TA) currentTip.badgeTa else currentTip.badgeEn).uppercase(),
                            style = MaterialTheme.typography.labelMedium,
                            color = if (currentTip.isEmergency) BanyanColors.SignalExtreme else palette.primary,
                        )
                        Text(
                            text = if (lang == Language.TA) currentTip.titleTa else currentTip.titleEn,
                            style = MaterialTheme.typography.titleMedium,
                            color = palette.text,
                        )
                        Text(
                            text = if (lang == Language.TA) currentTip.bodyTa else currentTip.bodyEn,
                            style = MaterialTheme.typography.bodyMedium,
                            color = palette.textSecondary,
                        )
                    }
                }

                Spacer(Modifier.height(12.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    tips.indices.forEach { i ->
                        Box(
                            modifier = Modifier
                                .padding(horizontal = 4.dp)
                                .height(8.dp)
                                .width(if (i == tipIndex) 24.dp else 8.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(if (i == tipIndex) palette.primary else palette.outlineStrong)
                                .clickable { tipIndex = i },
                        )
                    }
                }
            }
        }

        // 4. EXPANDABLE DEVICE HEAT-RISE ALERTS
        item {
            BanyanTonalCard(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp)
                        .clickable { showAlertControls = !showAlertControls },
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(
                            Icons.Outlined.NotificationsActive,
                            contentDescription = null,
                            tint = palette.primary,
                            modifier = Modifier.size(20.dp),
                        )
                        Column {
                            Text(
                                text = if (lang == Language.TA) "வெப்ப உயர்வு அறிவிப்புகள்" else "Device Heat-Rise Alerts",
                                style = MaterialTheme.typography.titleMedium,
                                color = palette.text,
                            )
                            Text(
                                text = if (hasNotifPerm && state.heatRiseAlertsEnabled) {
                                    if (lang == Language.TA) "இயக்கப்பட்டது" else "Enabled on this phone"
                                } else {
                                    if (lang == Language.TA) "அமைக்கத் தட்டவும்" else "Tap to configure"
                                },
                                style = MaterialTheme.typography.labelMedium,
                                color = palette.textMuted,
                            )
                        }
                    }

                    Icon(
                        imageVector = if (showAlertControls) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                        contentDescription = null,
                        tint = palette.textMuted,
                    )
                }

                AnimatedVisibility(visible = showAlertControls) {
                    Column(
                        modifier = Modifier.padding(top = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        HorizontalDivider(color = palette.outline)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = if (lang == Language.TA) "வெப்ப நிலை உயரும்போது அறிவி" else "Notify when risk rises",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = palette.text,
                                modifier = Modifier.weight(1f),
                            )
                            Switch(
                                checked = state.heatRiseAlertsEnabled,
                                onCheckedChange = onToggleHeatAlerts,
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            if (!hasNotifPerm) {
                                Button(
                                    onClick = onRequestNotificationPermission,
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 48.dp),
                                    shape = RoundedCornerShape(999.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = palette.primary,
                                        contentColor = palette.onPrimary,
                                    ),
                                ) {
                                    Text(
                                        text = if (lang == Language.TA) "அனுமதி" else "Allow Alerts",
                                        style = MaterialTheme.typography.labelLarge,
                                    )
                                }
                            }

                            OutlinedButton(
                                onClick = {
                                    val locName = if (lang == Language.TA) activeZone.nameTa else activeZone.nameEn
                                    val ok = NotificationHelper.sendTestAlert(context, locName, lang)
                                    testNotice = if (ok) {
                                        if (lang == Language.TA) "சோதனை அறிவிப்பு அனுப்பப்பட்டது!" else "Test notification sent!"
                                    } else {
                                        onRequestNotificationPermission()
                                        if (lang == Language.TA) "முதலில் அறிவிப்பு அனுமதி வழங்கவும்." else "Allow notification permission first."
                                    }
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp),
                                shape = RoundedCornerShape(999.dp),
                                border = BorderStroke(1.dp, palette.outlineStrong),
                            ) {
                                Text(
                                    text = if (lang == Language.TA) "சோதனை அறிவிப்பு" else "Send Test Alert",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = palette.text,
                                )
                            }
                        }

                        testNotice?.let { msg ->
                            Text(
                                text = msg,
                                style = MaterialTheme.typography.labelMedium,
                                color = BanyanColors.SignalLow,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Preview(name = "Banyan Alerts & Rest", showBackground = true, widthDp = 390, heightDp = 844)
@Composable
fun AlertsScreenPreview() {
    val zone = ChennaiData.zones.first()
    val state = WorkerUiState(
        lang = Language.EN,
        darkMode = false,
        todayBreakCount = 3,
        isLoadingWeather = false,
        weather = WeatherSnapshot(
            tempC = 35.4,
            humidityPct = 56.0,
            heatIndexC = 39.2,
            streetEstimateC = 41.8,
            risk = RiskLevel.HIGH,
            hourly = emptyList(),
            updatedTimeLabel = "01:30 PM",
            isLive = true,
            isFromCache = false,
        ),
    )
    BanyanCanopyTheme(darkTheme = false) {
        AlertsScreen(
            state = state,
            activeZone = zone,
            onLogBreak = {},
            onToggleHeatAlerts = {},
            onRequestNotificationPermission = {},
        )
    }
}
