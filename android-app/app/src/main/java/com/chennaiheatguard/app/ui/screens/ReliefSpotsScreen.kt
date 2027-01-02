package com.chennaiheatguard.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AcUnit
import androidx.compose.material.icons.outlined.BeachAccess
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Navigation
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.WaterDrop
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.chennaiheatguard.app.data.ChennaiData
import com.chennaiheatguard.app.model.ChennaiZone
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.ReliefPointWithDistance
import com.chennaiheatguard.app.model.ReliefType
import com.chennaiheatguard.app.ui.components.BanyanTonalCard
import com.chennaiheatguard.app.ui.components.openGoogleMapsDirections
import com.chennaiheatguard.app.ui.theme.BanyanCanopyTheme
import com.chennaiheatguard.app.ui.theme.BanyanColors
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette
import com.chennaiheatguard.app.ui.theme.reliefCategoryColor
import java.util.Locale

@Composable
fun ReliefSpotsScreen(
    reliefPoints: List<ReliefPointWithDistance>,
    activeZone: ChennaiZone,
    usingGps: Boolean,
    lang: Language,
) {
    val palette = LocalBanyanPalette.current
    val context = LocalContext.current

    var selectedFilter by remember { mutableStateOf<ReliefType?>(null) }
    var searchQuery by remember { mutableStateOf("") }

    val filtered = remember(reliefPoints, selectedFilter, searchQuery) {
        reliefPoints.filter { item ->
            val typeOk = selectedFilter == null || item.point.type == selectedFilter
            val q = searchQuery.trim().lowercase()
            val queryOk = q.isEmpty() ||
                item.point.nameEn.lowercase().contains(q) ||
                item.point.nameTa.lowercase().contains(q) ||
                item.point.addressEn.lowercase().contains(q) ||
                item.point.zoneId.lowercase().contains(q)
            typeOk && queryOk
        }
    }

    val closest = if (searchQuery.isBlank() && filtered.isNotEmpty()) filtered.first() else null
    val remaining = if (closest != null) filtered.drop(1) else filtered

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
                    text = if (lang == Language.TA) "அருகிலுள்ள நிவாரண இடங்கள்" else "Shade & Water Spots",
                    style = MaterialTheme.typography.headlineMedium,
                    color = palette.text,
                )
                Text(
                    text = if (usingGps) {
                        if (lang == Language.TA) "உங்கள் GPS இருப்பிடத்திலிருந்து தொலைவு" else "Sorted by distance from your GPS"
                    } else {
                        if (lang == Language.TA) "${activeZone.nameTa} இலிருந்து தொலைவு" else "Sorted from ${activeZone.nameEn} · Ward ${activeZone.wardNo}"
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = palette.textMuted,
                )
            }
        }

        // Featured Deep Forest Moss Closest-Spot Hero
        if (closest != null) {
            item {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(24.dp),
                    color = BanyanColors.ForestMoss,
                ) {
                    Column(
                        modifier = Modifier.padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Text(
                            text = (if (lang == Language.TA) "மிக அருகில்" else "CLOSEST TO YOU") +
                                " · ${reliefTypeLabel(closest.point.type, lang)} · ${String.format(Locale.US, "%.1f", closest.distanceKm)} km",
                            style = MaterialTheme.typography.labelMedium,
                            color = BanyanColors.CanopyLichen,
                        )
                        Text(
                            text = if (lang == Language.TA) closest.point.nameTa else closest.point.nameEn,
                            style = MaterialTheme.typography.titleLarge,
                            color = Color.White,
                        )
                        Text(
                            text = if (lang == Language.TA) closest.point.addressTa else closest.point.addressEn,
                            style = MaterialTheme.typography.bodyMedium,
                            color = Color.White.copy(alpha = 0.84f),
                        )
                        Button(
                            onClick = {
                                openGoogleMapsDirections(context, closest.point.lat, closest.point.lng)
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 50.dp),
                            shape = RoundedCornerShape(999.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = BanyanColors.CitrusSun,
                                contentColor = Color.White,
                            ),
                        ) {
                            Icon(Icons.Outlined.Navigation, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = if (lang == Language.TA) "வழி காட்டுக" else "Get Directions",
                                style = MaterialTheme.typography.labelLarge,
                            )
                        }
                    }
                }
            }
        }

        // Pill Search Field + M3 Filter Chips
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    shape = RoundedCornerShape(999.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = palette.sheet,
                        unfocusedContainerColor = palette.sheet,
                        focusedBorderColor = palette.primary,
                        unfocusedBorderColor = palette.outline,
                    ),
                    leadingIcon = {
                        Icon(Icons.Outlined.Search, contentDescription = null, tint = palette.textMuted)
                    },
                    placeholder = {
                        Text(
                            text = if (lang == Language.TA) "இடம் அல்லது தெருவைத் தேடு..." else "Search shade, water, or street...",
                            color = palette.textMuted,
                        )
                    },
                )

                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    val chips = listOf(
                        null to (if (lang == Language.TA) "அனைத்தும் (${reliefPoints.size})" else "All (${reliefPoints.size})"),
                        ReliefType.SHADE to (if (lang == Language.TA) "நிழல்" else "Shade"),
                        ReliefType.WATER to (if (lang == Language.TA) "குடிநீர்" else "Water"),
                        ReliefType.COOLING to (if (lang == Language.TA) "குளிர்" else "Cooling"),
                    )
                    items(chips) { (type, label) ->
                        val active = selectedFilter == type
                        FilterChip(
                            selected = active,
                            onClick = { selectedFilter = type },
                            shape = RoundedCornerShape(999.dp),
                            label = {
                                Text(
                                    text = label,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = type?.let { reliefCategoryColor(it) } ?: palette.primary,
                                selectedLabelColor = if (type == null) palette.onPrimary else Color.White,
                                containerColor = palette.container,
                                labelColor = palette.textSecondary,
                            ),
                            border = null,
                            modifier = Modifier.heightIn(min = 44.dp),
                        )
                    }
                }
            }
        }

        items(remaining, key = { it.point.id }) { item ->
            val accent = reliefCategoryColor(item.point.type)
            val typeIcon = when (item.point.type) {
                ReliefType.WATER -> Icons.Outlined.WaterDrop
                ReliefType.SHADE -> Icons.Outlined.BeachAccess
                ReliefType.COOLING -> Icons.Outlined.AcUnit
            }

            BanyanTonalCard(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Top,
                ) {
                    Row(
                        modifier = Modifier.weight(1f),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.Top,
                    ) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = accent.copy(alpha = if (palette.isDark) 0.22f else 0.12f),
                        ) {
                            Icon(
                                imageVector = typeIcon,
                                contentDescription = null,
                                tint = accent,
                                modifier = Modifier
                                    .padding(10.dp)
                                    .size(20.dp),
                            )
                        }
                        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp),
                            ) {
                                Text(
                                    text = reliefTypeLabel(item.point.type, lang),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = palette.textMuted,
                                )
                                if (item.point.verified) {
                                    Text("·", color = palette.textMuted)
                                    Icon(
                                        Icons.Outlined.CheckCircle,
                                        contentDescription = null,
                                        tint = BanyanColors.SignalLow,
                                        modifier = Modifier.size(13.dp),
                                    )
                                    Text(
                                        text = if (lang == Language.TA) "பட்டியல்" else "Listed",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = BanyanColors.SignalLow,
                                    )
                                }
                            }
                            Text(
                                text = if (lang == Language.TA) item.point.nameTa else item.point.nameEn,
                                style = MaterialTheme.typography.titleMedium,
                                color = palette.text,
                            )
                        }
                    }

                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "${String.format(Locale.US, "%.1f", item.distanceKm)} km",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = palette.primary,
                        maxLines = 1,
                    )
                }

                Spacer(Modifier.height(8.dp))
                Text(
                    text = if (lang == Language.TA) item.point.addressTa else item.point.addressEn,
                    style = MaterialTheme.typography.bodyMedium,
                    color = palette.textSecondary,
                )

                Spacer(Modifier.height(12.dp))
                HorizontalDivider(color = palette.outline.copy(alpha = 0.6f))
                Spacer(Modifier.height(12.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            Icons.Outlined.People,
                            contentDescription = null,
                            tint = palette.textMuted,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = "${item.point.capacity} " + if (lang == Language.TA) "நபர்கள்" else "workers",
                            style = MaterialTheme.typography.labelMedium,
                            color = palette.textMuted,
                        )
                    }

                    FilledTonalButton(
                        onClick = { openGoogleMapsDirections(context, item.point.lat, item.point.lng) },
                        modifier = Modifier.heightIn(min = 46.dp),
                        shape = RoundedCornerShape(999.dp),
                        colors = ButtonDefaults.filledTonalButtonColors(
                            containerColor = palette.containerHigh,
                            contentColor = palette.text,
                        ),
                    ) {
                        Icon(Icons.Outlined.Navigation, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = if (lang == Language.TA) "வழி" else "Directions",
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }
                }
            }
        }
    }
}

private fun reliefTypeLabel(type: ReliefType, lang: Language): String = when (type) {
    ReliefType.WATER -> if (lang == Language.TA) "குடிநீர்" else "Water"
    ReliefType.SHADE -> if (lang == Language.TA) "நிழல்" else "Shade"
    ReliefType.COOLING -> if (lang == Language.TA) "குளிர் மையம்" else "Cooling"
}

@Preview(name = "Banyan Relief Spots", showBackground = true, widthDp = 390, heightDp = 844)
@Composable
fun ReliefSpotsScreenPreview() {
    val zone = ChennaiData.zones.first()
    val sample = ChennaiData.reliefPoints.take(4).mapIndexed { idx, rp ->
        ReliefPointWithDistance(rp, (idx + 1) * 0.6)
    }
    BanyanCanopyTheme(darkTheme = false) {
        ReliefSpotsScreen(
            reliefPoints = sample,
            activeZone = zone,
            usingGps = false,
            lang = Language.EN,
        )
    }
}
