package com.chennaiheatguard.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AltRoute
import androidx.compose.material.icons.outlined.DarkMode
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.LightMode
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.WaterDrop
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.chennaiheatguard.app.model.AppPortal
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.WorkerTab
import com.chennaiheatguard.app.ui.screens.AlertsScreen
import com.chennaiheatguard.app.ui.screens.AuthorityScreen
import com.chennaiheatguard.app.ui.screens.CoolRouteScreen
import com.chennaiheatguard.app.ui.screens.HeatMapScreen
import com.chennaiheatguard.app.ui.screens.HomeScreen
import com.chennaiheatguard.app.ui.screens.ReliefSpotsScreen
import com.chennaiheatguard.app.ui.theme.BanyanCanopyTheme
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette
import com.chennaiheatguard.app.viewmodel.HeatGuardViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HeatGuardApp(
    viewModel: HeatGuardViewModel,
    onRequestGpsLocation: () -> Unit,
    onRequestNotificationPermission: () -> Unit,
) {
    val state by viewModel.uiState.collectAsState()
    val activeZone = viewModel.activeZone()
    val sortedRelief = remember(state.selectedZoneId, state.userCoords) {
        viewModel.sortedReliefPoints()
    }
    val nearestWater = remember(sortedRelief) { viewModel.nearestWaterPoint() }
    var showPrefsSheet by remember { mutableStateOf(false) }

    BanyanCanopyTheme(
        darkTheme = state.darkMode,
        highContrast = state.highContrast,
        largeText = state.largeText,
    ) {
        val palette = LocalBanyanPalette.current
        val lang = state.lang

        if (state.portal == AppPortal.AUTHORITY) {
            AuthorityScreen(
                state = state,
                onBackToWorker = { viewModel.setPortal(AppPortal.WORKER) },
                onUpdateServerUrl = viewModel::updateEspServerUrl,
                onRefreshSensors = viewModel::refreshEsp32Sensors,
                onSendTestPacket = viewModel::sendEsp32TestPacket,
            )
            return@BanyanCanopyTheme
        }

        Scaffold(
            modifier = Modifier.fillMaxSize(),
            containerColor = palette.ground,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            bottomBar = {
                NavigationBar(
                    containerColor = palette.sheet,
                    tonalElevation = 0.dp,
                ) {
                    val items = listOf(
                        Triple(
                            WorkerTab.HOME,
                            if (lang == Language.TA) "முகப்பு" else "Home",
                            Icons.Outlined.Home,
                        ),
                        Triple(
                            WorkerTab.MAP,
                            if (lang == Language.TA) "வரைபடம்" else "Map",
                            Icons.Outlined.Map,
                        ),
                        Triple(
                            WorkerTab.COOLROUTE,
                            if (lang == Language.TA) "குளிர் வழி" else "Route",
                            Icons.Outlined.AltRoute,
                        ),
                        Triple(
                            WorkerTab.RELIEF,
                            if (lang == Language.TA) "நிழல்" else "Relief",
                            Icons.Outlined.WaterDrop,
                        ),
                        Triple(
                            WorkerTab.ALERTS,
                            if (lang == Language.TA) "ஓய்வு" else "Rest",
                            Icons.Outlined.Notifications,
                        ),
                    )
                    items.forEach { (tab, label, icon) ->
                        val selected = state.activeTab == tab
                        NavigationBarItem(
                            selected = selected,
                            onClick = { viewModel.setActiveTab(tab) },
                            icon = { Icon(icon, contentDescription = null) },
                            label = {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelMedium,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = palette.primary,
                                selectedTextColor = palette.text,
                                indicatorColor = palette.containerHigh,
                                unselectedIconColor = palette.textMuted,
                                unselectedTextColor = palette.textMuted,
                            ),
                        )
                    }
                }
            },
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(bottom = innerPadding.calculateBottomPadding()),
            ) {
                when (state.activeTab) {
                    WorkerTab.HOME -> HomeScreen(
                        state = state,
                        activeZone = activeZone,
                        nearestWater = nearestWater,
                        onSelectZone = viewModel::selectZone,
                        onSelectLanguage = viewModel::setLanguage,
                        onRequestGpsLocation = onRequestGpsLocation,
                        onOpenDisplaySheet = { showPrefsSheet = true },
                        onSelectHour = viewModel::selectHour,
                        onRefreshWeather = { viewModel.refreshWeather(forceRefresh = true) },
                        onNavigateTab = viewModel::setActiveTab,
                    )

                    WorkerTab.MAP -> HeatMapScreen(
                        zoneSummaries = state.zoneSummaries,
                        selectedZoneId = activeZone.id,
                        userCoords = state.userCoords,
                        isLocating = state.isLocating,
                        locationNotice = state.locationNotice,
                        currentChennaiHour = state.currentChennaiHour,
                        lang = lang,
                        onRequestGpsLocation = onRequestGpsLocation,
                        onSelectZoneForHome = { zoneId ->
                            viewModel.selectZone(zoneId)
                            viewModel.setActiveTab(WorkerTab.HOME)
                        },
                        onOpenCoolRoute = { viewModel.setActiveTab(WorkerTab.COOLROUTE) },
                    )

                    WorkerTab.COOLROUTE -> CoolRouteScreen(
                        activeZone = activeZone,
                        userCoords = state.userCoords,
                        currentHeatIndexC = state.weather?.heatIndexC ?: 36.0,
                        currentChennaiHour = state.currentChennaiHour,
                        lang = lang,
                    )

                    WorkerTab.RELIEF -> ReliefSpotsScreen(
                        reliefPoints = sortedRelief,
                        activeZone = activeZone,
                        usingGps = state.userCoords != null,
                        lang = lang,
                    )

                    WorkerTab.ALERTS -> AlertsScreen(
                        state = state,
                        activeZone = activeZone,
                        onLogBreak = viewModel::logFifteenMinuteBreak,
                        onToggleHeatAlerts = viewModel::toggleHeatRiseAlerts,
                        onRequestNotificationPermission = onRequestNotificationPermission,
                    )
                }
            }
        }

        if (showPrefsSheet) {
            ModalBottomSheet(
                onDismissRequest = { showPrefsSheet = false },
                containerColor = palette.sheet,
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Text(
                        text = if (lang == Language.TA) "காட்சி & அதிகாரிகள் தளம்" else "Display & Portal",
                        style = MaterialTheme.typography.titleLarge,
                        color = palette.text,
                    )

                    PreferenceToggleRow(
                        title = if (lang == Language.TA) "இரவுப் பயன்முறை (Night Canopy)" else "Night Canopy Dark Mode",
                        subtitle = if (lang == Language.TA) "பகல் பயன்முறை வெயிலுக்கு சிறந்தது" else "Sage daylight is default for outdoor sun",
                        checked = state.darkMode,
                        onToggle = { viewModel.toggleDarkMode() },
                        icon = if (state.darkMode) Icons.Outlined.DarkMode else Icons.Outlined.LightMode,
                    )
                    HorizontalDivider(color = palette.outline)
                    PreferenceToggleRow(
                        title = if (lang == Language.TA) "வெயில் அதிக மாறுபாடு" else "Sunlight High Contrast",
                        subtitle = if (lang == Language.TA) "தெளிவான எல்லைகள் & அதிக மாறுபாடு" else "Crisp borders and high legibility in direct glare",
                        checked = state.highContrast,
                        onToggle = { viewModel.toggleHighContrast() },
                        icon = Icons.Outlined.Tune,
                    )
                    HorizontalDivider(color = palette.outline)
                    PreferenceToggleRow(
                        title = if (lang == Language.TA) "பெரிய எழுத்து" else "Large Text Mode",
                        subtitle = if (lang == Language.TA) "எழுத்துக்களை பெரிதாக்கு" else "Scales all readouts and labels cleanly",
                        checked = state.largeText,
                        onToggle = { viewModel.toggleLargeText() },
                        icon = Icons.Outlined.Tune,
                    )
                    HorizontalDivider(color = palette.outline)

                    Button(
                        onClick = {
                            showPrefsSheet = false
                            viewModel.setPortal(AppPortal.AUTHORITY)
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 50.dp),
                        shape = RoundedCornerShape(999.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = palette.primary,
                            contentColor = palette.onPrimary,
                        ),
                    ) {
                        Icon(Icons.Outlined.Shield, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = if (lang == Language.TA) "அதிகாரிகள் & ESP32 தளத்தைத் திற" else "Open Authority & ESP32 Portal",
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }

                    Spacer(Modifier.height(16.dp))
                }
            }
        }
    }
}

@Composable
private fun PreferenceToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onToggle: () -> Unit,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
) {
    val palette = LocalBanyanPalette.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onToggle() }
            .padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(icon, contentDescription = null, tint = palette.primary, modifier = Modifier.size(20.dp))
            Column {
                Text(title, style = MaterialTheme.typography.titleMedium, color = palette.text)
                Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = palette.textMuted)
            }
        }
        Spacer(Modifier.width(12.dp))
        Switch(checked = checked, onCheckedChange = { onToggle() })
    }
}
