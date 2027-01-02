package com.chennaiheatguard.app.ui.screens

import android.content.Context
import android.content.Intent
import android.net.Uri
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.Navigation
import androidx.compose.material.icons.outlined.PinDrop
import androidx.compose.material.icons.outlined.SatelliteAlt
import androidx.compose.material.icons.outlined.SwapVert
import androidx.compose.material.icons.outlined.WaterDrop
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import com.chennaiheatguard.app.data.ChennaiData
import com.chennaiheatguard.app.data.HeatIndexMath
import com.chennaiheatguard.app.data.LatLngPoint
import com.chennaiheatguard.app.data.OsrmRouteClient
import com.chennaiheatguard.app.data.StreetRouteGeometry
import com.chennaiheatguard.app.model.ChennaiZone
import com.chennaiheatguard.app.model.Language
import com.chennaiheatguard.app.model.ReliefPoint
import com.chennaiheatguard.app.model.ReliefType
import com.chennaiheatguard.app.model.RiskLevel
import com.chennaiheatguard.app.model.UserCoords
import com.chennaiheatguard.app.ui.components.BanyanRiskPill
import com.chennaiheatguard.app.ui.components.BanyanTonalCard
import com.chennaiheatguard.app.ui.components.LeafletMapView
import com.chennaiheatguard.app.ui.theme.BanyanCanopyTheme
import com.chennaiheatguard.app.ui.theme.BanyanColors
import com.chennaiheatguard.app.ui.theme.LocalBanyanPalette
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private data class RoutePlace(
    val id: String,
    val labelEn: String,
    val labelTa: String,
    val lat: Double,
    val lng: Double,
    val treeCoverPct: Int,
)

private data class ShadedRouteOption(
    val id: String,
    val titleEn: String,
    val titleTa: String,
    val subtitleEn: String,
    val subtitleTa: String,
    val distanceKm: Double,
    val walkMinutes: Int,
    val shadePct: Int,
    val exposureRisk: RiskLevel,
    val accentColor: Color,
    val colorHex: String,
    val stopsAlongRoute: List<ReliefPoint>,
    val geometry: List<LatLngPoint>,
)

@Composable
fun CoolRouteScreen(
    activeZone: ChennaiZone,
    userCoords: UserCoords?,
    currentHeatIndexC: Double,
    currentChennaiHour: Int,
    lang: Language,
) {
    val palette = LocalBanyanPalette.current
    val context = LocalContext.current
    val isPreview = LocalInspectionMode.current
    val osrmClient = remember { OsrmRouteClient() }

    var customStart by remember { mutableStateOf<RoutePlace?>(null) }
    var customEnd by remember { mutableStateOf<RoutePlace?>(null) }

    val places = remember(userCoords, customStart, customEnd) {
        buildList {
            if (userCoords != null) {
                add(
                    RoutePlace(
                        id = "gps",
                        labelEn = "Your GPS Location",
                        labelTa = "என் இருப்பிடம் (GPS)",
                        lat = userCoords.lat,
                        lng = userCoords.lng,
                        treeCoverPct = 14,
                    )
                )
            }
            customStart?.let { add(it) }
            customEnd?.let { add(it) }
            ChennaiData.zones.forEach { z ->
                add(RoutePlace("z:${z.id}", "${z.nameEn} (Ward ${z.wardNo})", z.nameTa, z.lat, z.lng, z.treeCoverPct))
            }
            ChennaiData.reliefPoints.take(8).forEach { rp ->
                add(RoutePlace("r:${rp.id}", rp.nameEn, rp.nameTa, rp.lat, rp.lng, 26))
            }
        }
    }

    val defaultStartId = if (userCoords != null) "gps" else "z:${activeZone.id}"
    val defaultEndId = remember(activeZone.id) {
        val other = ChennaiData.zones.firstOrNull { it.id != activeZone.id }
            ?: ChennaiData.zones.last()
        "z:${other.id}"
    }

    var startId by remember(defaultStartId) { mutableStateOf(defaultStartId) }
    var endId by remember(defaultEndId) { mutableStateOf(defaultEndId) }
    var selectedDepartureHour by remember(currentChennaiHour) {
        mutableIntStateOf(if (currentChennaiHour in 6..18) currentChennaiHour else 12)
    }
    var selectedRouteId by remember { mutableStateOf("most-shaded") }
    var mapStyle by remember { mutableStateOf("street") }
    var showRelief by remember { mutableStateOf(true) }
    var pickMode by remember { mutableStateOf("none") } // "none" | "start" | "end"

    val startPlace = places.find { it.id == startId } ?: places.first()
    val endPlace = places.find { it.id == endId } ?: places.last()

    // Corridor stops sorted near midpoint
    val corridorStops = remember(startPlace.lat, startPlace.lng, endPlace.lat, endPlace.lng) {
        val midLat = (startPlace.lat + endPlace.lat) / 2.0
        val midLng = (startPlace.lng + endPlace.lng) / 2.0
        ChennaiData.reliefPoints
            .sortedBy { HeatIndexMath.haversineKm(midLat, midLng, it.lat, it.lng) }
            .take(2)
    }

    var shadedGeom by remember { mutableStateOf<StreetRouteGeometry?>(null) }
    var balancedGeom by remember { mutableStateOf<StreetRouteGeometry?>(null) }
    var fastestGeom by remember { mutableStateOf<StreetRouteGeometry?>(null) }
    var isFetchingRoutes by remember { mutableStateOf(false) }

    LaunchedEffect(startPlace.lat, startPlace.lng, endPlace.lat, endPlace.lng, isPreview) {
        if (isPreview) return@LaunchedEffect
        isFetchingRoutes = true
        val startPt = LatLngPoint(startPlace.lat, startPlace.lng)
        val endPt = LatLngPoint(endPlace.lat, endPlace.lng)
        val shadeStop = corridorStops.firstOrNull()?.let { LatLngPoint(it.lat, it.lng) }
        val midOffset = LatLngPoint(
            lat = (startPt.lat + endPt.lat) / 2.0 + 0.0022,
            lng = (startPt.lng + endPt.lng) / 2.0 - 0.0018,
        )

        coroutineScope {
            val fastDef = async { osrmClient.fetchWalkingRoute(startPt, endPt, null) }
            val shadeDef = async { osrmClient.fetchWalkingRoute(startPt, endPt, shadeStop) }
            val balDef = async { osrmClient.fetchWalkingRoute(startPt, endPt, midOffset) }
            fastestGeom = fastDef.await()
            shadedGeom = shadeDef.await()
            balancedGeom = balDef.await()
        }
        isFetchingRoutes = false
    }

    val routes = remember(
        startPlace,
        endPlace,
        selectedDepartureHour,
        currentHeatIndexC,
        shadedGeom,
        balancedGeom,
        fastestGeom,
        corridorStops,
    ) {
        buildCoolRouteOptions(
            start = startPlace,
            end = endPlace,
            departureHour = selectedDepartureHour,
            baseHeatIndexC = currentHeatIndexC,
            corridorStops = corridorStops,
            shadedGeom = shadedGeom,
            balancedGeom = balancedGeom,
            fastestGeom = fastestGeom,
        )
    }
    val chosenRoute = routes.find { it.id == selectedRouteId } ?: routes.first()

    // Build Leaflet JSON payload to draw all 3 walking street polylines + START/GOAL + relief pins
    val jsRenderCall = remember(routes, selectedRouteId, startPlace, endPlace, showRelief, lang) {
        val root = JSONObject().apply {
            put("selectedRouteId", selectedRouteId)
            put("showRelief", showRelief)
            put("start", JSONObject().apply { put("lat", startPlace.lat); put("lng", startPlace.lng) })
            put("end", JSONObject().apply { put("lat", endPlace.lat); put("lng", endPlace.lng) })

            val routesArr = JSONArray()
            routes.forEach { r ->
                val ptsArr = JSONArray()
                r.geometry.forEach { p ->
                    ptsArr.put(JSONArray().apply { put(p.lat); put(p.lng) })
                }
                routesArr.put(
                    JSONObject().apply {
                        put("id", r.id)
                        put("color", r.colorHex)
                        put("points", ptsArr)
                    }
                )
            }
            put("routes", routesArr)

            val rpArr = JSONArray()
            if (showRelief) {
                ChennaiData.reliefPoints.forEach { rp ->
                    rpArr.put(
                        JSONObject().apply {
                            put("name", if (lang == Language.TA) rp.nameTa else rp.nameEn)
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
        "window.hgRenderCoolRoute(${root});"
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.ground)
            .statusBarsPadding(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = if (lang == Language.TA) "குளிர் வழி (CoolRoute)" else "CoolRoute Walking Map",
                    style = MaterialTheme.typography.headlineMedium,
                    color = palette.text,
                )
                Text(
                    text = if (lang == Language.TA) {
                        "தெரு வரைபடத்தில் நிழல், சமநிலை & வேகமான வழிகளை ஒப்பிடுங்கள்"
                    } else {
                        "Live Chennai street paths comparing shade, distance & water stops"
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = palette.textMuted,
                )
            }
        }

        // 1. LIVE INTERACTIVE LEAFLET STREET ROUTE MAP
        item {
            BanyanTonalCard(modifier = Modifier.fillMaxWidth(), padding = 12.dp) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        SmallMapChip(
                            selected = mapStyle == "street",
                            label = if (lang == Language.TA) "தெரு" else "Street",
                            icon = Icons.Outlined.Map,
                            onClick = { mapStyle = "street" },
                        )
                        SmallMapChip(
                            selected = mapStyle == "satellite",
                            label = if (lang == Language.TA) "செயற்கைக்கோள்" else "Satellite",
                            icon = Icons.Outlined.SatelliteAlt,
                            onClick = { mapStyle = "satellite" },
                        )
                    }

                    SmallMapChip(
                        selected = showRelief,
                        label = if (lang == Language.TA) "நிழல்/நீர்" else "Spots",
                        icon = Icons.Outlined.WaterDrop,
                        onClick = { showRelief = !showRelief },
                    )
                }

                Spacer(Modifier.height(10.dp))

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(300.dp)
                        .clip(RoundedCornerShape(16.dp)),
                ) {
                    LeafletMapView(
                        mapStyle = mapStyle,
                        jsRenderCall = jsRenderCall,
                        preventParentScrollIntercept = true,
                        onRouteSelected = { id -> selectedRouteId = id },
                        onMapTapped = { lat, lng ->
                            if (pickMode == "start") {
                                val pinned = RoutePlace(
                                    id = "custom:start",
                                    labelEn = "Pinned Start (${String.format(Locale.US, "%.3f", lat)}, ${String.format(Locale.US, "%.3f", lng)})",
                                    labelTa = "தேர்ந்தெடுத்த தொடக்கம்",
                                    lat = lat,
                                    lng = lng,
                                    treeCoverPct = 14,
                                )
                                customStart = pinned
                                startId = pinned.id
                                pickMode = "none"
                            } else if (pickMode == "end") {
                                val pinned = RoutePlace(
                                    id = "custom:end",
                                    labelEn = "Pinned Goal (${String.format(Locale.US, "%.3f", lat)}, ${String.format(Locale.US, "%.3f", lng)})",
                                    labelTa = "தேர்ந்தெடுத்த இலக்கு",
                                    lat = lat,
                                    lng = lng,
                                    treeCoverPct = 16,
                                )
                                customEnd = pinned
                                endId = pinned.id
                                pickMode = "none"
                            }
                        },
                        previewFallbackLabel = "Live Leaflet CoolRoute Street Map",
                        modifier = Modifier.fillMaxSize(),
                    )

                    if (pickMode != "none") {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = BanyanColors.ForestMoss,
                            modifier = Modifier
                                .align(Alignment.TopCenter)
                                .padding(10.dp),
                        ) {
                            Text(
                                text = if (pickMode == "start") "Tap map to pin START" else "Tap map to pin DESTINATION",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = Color.White,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                            )
                        }
                    }

                    if (isFetchingRoutes) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = BanyanColors.ForestMoss.copy(alpha = 0.92f),
                            modifier = Modifier
                                .align(Alignment.BottomStart)
                                .padding(10.dp),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                CircularProgressIndicator(modifier = Modifier.size(13.dp), strokeWidth = 2.dp, color = BanyanColors.CitrusGold)
                                Text(
                                    text = "Tracing Chennai streets...",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = Color.White,
                                )
                            }
                        }
                    }
                }

                Spacer(Modifier.height(10.dp))

                // Map Route Color Legend + Pin-on-Map Row (stacked cleanly so chips never squeeze)
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RouteColorKey(BanyanColors.SignalLow, if (lang == Language.TA) "அதிக நிழல்" else "Most Shaded")
                        RouteColorKey(BanyanColors.WaterTeal, if (lang == Language.TA) "சமநிலை" else "Balanced")
                        RouteColorKey(BanyanColors.CitrusSun, if (lang == Language.TA) "வேகமானது" else "Fastest")
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        PinMapChip(
                            label = if (pickMode == "start") {
                                if (lang == Language.TA) "ரத்து" else "Cancel Pin"
                            } else {
                                if (lang == Language.TA) "வரைபடத்தில் தொடக்கம்" else "Pin Start on Map"
                            },
                            active = pickMode == "start",
                            onClick = { pickMode = if (pickMode == "start") "none" else "start" },
                            modifier = Modifier.weight(1f),
                        )
                        PinMapChip(
                            label = if (pickMode == "end") {
                                if (lang == Language.TA) "ரத்து" else "Cancel Pin"
                            } else {
                                if (lang == Language.TA) "வரைபடத்தில் இலக்கு" else "Pin Goal on Map"
                            },
                            active = pickMode == "end",
                            onClick = { pickMode = if (pickMode == "end") "none" else "end" },
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }
        }

        // 2. Start / Goal Dropdowns + Departure Sun Presets
        item {
            BanyanTonalCard(modifier = Modifier.fillMaxWidth()) {
                PlaceDropdownField(
                    label = if (lang == Language.TA) "தொடங்கும் இடம்" else "START POINT",
                    selected = startPlace,
                    places = places,
                    lang = lang,
                    onSelect = { startId = it.id },
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 8.dp),
                    horizontalArrangement = Arrangement.Center,
                ) {
                    Surface(
                        onClick = {
                            val tmp = startId
                            startId = endId
                            endId = tmp
                        },
                        shape = RoundedCornerShape(999.dp),
                        color = palette.container,
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(Icons.Outlined.SwapVert, contentDescription = "Swap", tint = palette.primary, modifier = Modifier.size(16.dp))
                            Text(
                                text = if (lang == Language.TA) "மாற்று" else "Swap",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = palette.primary,
                            )
                        }
                    }
                }

                PlaceDropdownField(
                    label = if (lang == Language.TA) "சேரும் இடம்" else "DESTINATION",
                    selected = endPlace,
                    places = places,
                    lang = lang,
                    onSelect = { endId = it.id },
                )

                Spacer(Modifier.height(12.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(Icons.Outlined.WbSunny, contentDescription = null, tint = BanyanColors.CitrusSun, modifier = Modifier.size(16.dp))
                    Text(
                        text = if (lang == Language.TA) "புறப்படும் வெயில் நேரம்" else "Sun Departure Time",
                        style = MaterialTheme.typography.labelMedium,
                        color = palette.textSecondary,
                    )
                }
                Spacer(Modifier.height(8.dp))

                val presets = listOf(
                    currentChennaiHour.coerceIn(6, 22) to (if (lang == Language.TA) "இப்போது" else "Now"),
                    (currentChennaiHour + 1).coerceIn(6, 22) to "+1h",
                    (currentChennaiHour + 3).coerceIn(6, 22) to "+3h",
                    12 to "12:30 PM",
                )
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(presets) { (hr, lbl) ->
                        val active = selectedDepartureHour == hr
                        FilterChip(
                            selected = active,
                            onClick = { selectedDepartureHour = hr },
                            shape = RoundedCornerShape(999.dp),
                            label = {
                                Text(
                                    text = lbl,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = palette.primary,
                                selectedLabelColor = palette.onPrimary,
                                containerColor = palette.container,
                                labelColor = palette.textSecondary,
                            ),
                            border = null,
                        )
                    }
                }
            }
        }

        // 3. Three Selectable Route Cards Synced to the Live Street Map
        items(routes, key = { it.id }) { route ->
            val selected = route.id == chosenRoute.id
            Surface(
                onClick = { selectedRouteId = route.id },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(22.dp),
                color = if (selected) palette.container else palette.sheet,
                border = if (selected) BorderStroke(2.dp, route.accentColor) else BorderStroke(1.dp, palette.outline),
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Top,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Surface(
                                    modifier = Modifier.size(10.dp),
                                    shape = RoundedCornerShape(999.dp),
                                    color = route.accentColor,
                                ) {}
                                Text(
                                    text = if (lang == Language.TA) route.titleTa else route.titleEn,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = palette.text,
                                )
                            }
                            Text(
                                text = if (lang == Language.TA) route.subtitleTa else route.subtitleEn,
                                style = MaterialTheme.typography.labelMedium,
                                color = palette.textMuted,
                            )
                        }
                        BanyanRiskPill(risk = route.exposureRisk, lang = lang)
                    }

                    HorizontalDivider(color = palette.outline.copy(alpha = 0.6f))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        RouteStat(
                            label = if (lang == Language.TA) "நடை நேரம்" else "WALK TIME",
                            value = "${route.walkMinutes} min",
                        )
                        RouteStat(
                            label = if (lang == Language.TA) "தொலைவு" else "DISTANCE",
                            value = "${String.format(Locale.US, "%.1f", route.distanceKm)} km",
                        )
                        RouteStat(
                            label = if (lang == Language.TA) "மர/கட்டிட நிழல்" else "EST. SHADE",
                            value = "${route.shadePct}%",
                            highlight = BanyanColors.SignalLow,
                        )
                    }

                    if (route.stopsAlongRoute.isNotEmpty()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(Icons.Outlined.WaterDrop, contentDescription = null, tint = BanyanColors.WaterTeal, modifier = Modifier.size(15.dp))
                            Text(
                                text = (if (lang == Language.TA) "வழியில் நிழல்/நீர்: " else "Stops along path: ") +
                                    route.stopsAlongRoute.joinToString(" · ") {
                                        if (lang == Language.TA) it.nameTa else it.nameEn
                                    },
                                style = MaterialTheme.typography.labelMedium,
                                color = palette.textSecondary,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }

                    if (selected) {
                        Button(
                            onClick = {
                                val waypoint = if (route.id == "most-shaded") route.stopsAlongRoute.firstOrNull() else null
                                openGoogleMapsWalkingRoute(
                                    context = context,
                                    startLat = startPlace.lat,
                                    startLng = startPlace.lng,
                                    endLat = endPlace.lat,
                                    endLng = endPlace.lng,
                                    waypoint = waypoint,
                                )
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp),
                            shape = RoundedCornerShape(999.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = BanyanColors.CitrusSun,
                                contentColor = Color.White,
                            ),
                        ) {
                            Icon(Icons.Outlined.Navigation, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = if (lang == Language.TA) "Google Maps நடை வழியைத் தொடங்கு" else "Start Walking in Google Maps",
                                style = MaterialTheme.typography.labelLarge,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SmallMapChip(
    selected: Boolean,
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    onClick: () -> Unit,
) {
    val palette = LocalBanyanPalette.current
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(999.dp),
        color = if (selected) palette.primary else palette.container,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (selected) palette.onPrimary else palette.textSecondary,
                modifier = Modifier.size(14.dp),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = if (selected) palette.onPrimary else palette.textSecondary,
            )
        }
    }
}

@Composable
private fun PinMapChip(
    label: String,
    active: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalBanyanPalette.current
    Surface(
        onClick = onClick,
        modifier = modifier.heightIn(min = 38.dp),
        shape = RoundedCornerShape(999.dp),
        color = if (active) BanyanColors.CitrusSun else palette.container,
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(
                Icons.Outlined.PinDrop,
                contentDescription = null,
                tint = if (active) Color.White else palette.primary,
                modifier = Modifier.size(14.dp),
            )
            Spacer(Modifier.width(4.dp))
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = if (active) Color.White else palette.text,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun RouteColorKey(color: Color, label: String) {
    val palette = LocalBanyanPalette.current
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Surface(
            modifier = Modifier
                .width(12.dp)
                .height(4.dp),
            shape = RoundedCornerShape(999.dp),
            color = color,
        ) {}
        Text(text = label, style = MaterialTheme.typography.labelMedium, color = palette.textSecondary)
    }
}

@Composable
private fun PlaceDropdownField(
    label: String,
    selected: RoutePlace,
    places: List<RoutePlace>,
    lang: Language,
    onSelect: (RoutePlace) -> Unit,
) {
    val palette = LocalBanyanPalette.current
    var expanded by remember { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(text = label, style = MaterialTheme.typography.labelMedium, color = palette.textMuted)
        Box {
            Surface(
                onClick = { expanded = true },
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp),
                shape = RoundedCornerShape(14.dp),
                color = palette.container,
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (lang == Language.TA) selected.labelTa else selected.labelEn,
                        style = MaterialTheme.typography.bodyLarge,
                        fontWeight = FontWeight.SemiBold,
                        color = palette.text,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    Icon(Icons.Outlined.KeyboardArrowDown, contentDescription = null, tint = palette.textMuted)
                }
            }

            DropdownMenu(
                expanded = expanded,
                onDismissRequest = { expanded = false },
            ) {
                places.forEach { place ->
                    DropdownMenuItem(
                        text = {
                            Text(
                                text = if (lang == Language.TA) place.labelTa else place.labelEn,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        },
                        onClick = {
                            expanded = false
                            onSelect(place)
                        },
                    )
                }
            }
        }
    }
}

@Composable
private fun RouteStat(label: String, value: String, highlight: Color? = null) {
    val palette = LocalBanyanPalette.current
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(text = label, style = MaterialTheme.typography.labelMedium, color = palette.textMuted)
        Text(
            text = value,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.ExtraBold,
            color = highlight ?: palette.text,
        )
    }
}

private fun buildCoolRouteOptions(
    start: RoutePlace,
    end: RoutePlace,
    departureHour: Int,
    baseHeatIndexC: Double,
    corridorStops: List<ReliefPoint>,
    shadedGeom: StreetRouteGeometry?,
    balancedGeom: StreetRouteGeometry?,
    fastestGeom: StreetRouteGeometry?,
): List<ShadedRouteOption> {
    val directKm = max(0.4, HeatIndexMath.haversineKm(start.lat, start.lng, end.lat, end.lng))
    val sunAngleShadeBonus = when (departureHour) {
        in 6..9, in 16..18 -> 18
        in 10..11, 15 -> 8
        in 12..14 -> 0
        else -> 24
    }
    val avgCanopy = (start.treeCoverPct + end.treeCoverPct) / 2

    val shadedDist = shadedGeom?.let { HeatIndexMath.round1(it.distanceMeters / 1000.0) }
        ?: HeatIndexMath.round1(directKm * 1.34)
    val balancedDist = balancedGeom?.let { HeatIndexMath.round1(it.distanceMeters / 1000.0) }
        ?: HeatIndexMath.round1(directKm * 1.24)
    val fastestDist = fastestGeom?.let { HeatIndexMath.round1(it.distanceMeters / 1000.0) }
        ?: HeatIndexMath.round1(directKm * 1.15)

    val shadedMins = shadedGeom?.durationMinutes ?: max(4, ((shadedDist * 1000) / 74.0).roundToInt())
    val balancedMins = balancedGeom?.durationMinutes ?: max(3, ((balancedDist * 1000) / 76.0).roundToInt())
    val fastestMins = fastestGeom?.durationMinutes ?: max(3, ((fastestDist * 1000) / 78.0).roundToInt())

    val shadedPct = min(84, 34 + avgCanopy + sunAngleShadeBonus)
    val balancedPct = min(68, 22 + avgCanopy + (sunAngleShadeBonus / 2))
    val fastestPct = min(46, 12 + (avgCanopy / 2) + (sunAngleShadeBonus / 3))

    val defaultPts = listOf(LatLngPoint(start.lat, start.lng), LatLngPoint(end.lat, end.lng))

    return listOf(
        ShadedRouteOption(
            id = "most-shaded",
            titleEn = "Most Shaded",
            titleTa = "அதிக நிழல் வழி",
            subtitleEn = "Prioritizes tree canopy & relief stops",
            subtitleTa = "மர நிழல் & குடிநீர் வழியே",
            distanceKm = shadedDist,
            walkMinutes = shadedMins,
            shadePct = shadedPct,
            exposureRisk = HeatIndexMath.getRiskLevel(baseHeatIndexC - 3.0),
            accentColor = BanyanColors.SignalLow,
            colorHex = "#1A7F45",
            stopsAlongRoute = corridorStops,
            geometry = shadedGeom?.points ?: defaultPts,
        ),
        ShadedRouteOption(
            id = "balanced",
            titleEn = "Balanced",
            titleTa = "சமநிலை வழி",
            subtitleEn = "Good shade with modest detour",
            subtitleTa = "குறைந்த கூடுதல் தூரத்தில் நிழல்",
            distanceKm = balancedDist,
            walkMinutes = balancedMins,
            shadePct = balancedPct,
            exposureRisk = HeatIndexMath.getRiskLevel(baseHeatIndexC - 1.4),
            accentColor = BanyanColors.WaterTeal,
            colorHex = "#0277BD",
            stopsAlongRoute = corridorStops.take(1),
            geometry = balancedGeom?.points ?: defaultPts,
        ),
        ShadedRouteOption(
            id = "fastest",
            titleEn = "Fastest Direct",
            titleTa = "வேகமான வழி",
            subtitleEn = "Shortest road path · higher sun exposure",
            subtitleTa = "குறைந்த தூரம் · அதிக வெயில்",
            distanceKm = fastestDist,
            walkMinutes = fastestMins,
            shadePct = fastestPct,
            exposureRisk = HeatIndexMath.getRiskLevel(baseHeatIndexC),
            accentColor = BanyanColors.CitrusSun,
            colorHex = "#D98200",
            stopsAlongRoute = emptyList(),
            geometry = fastestGeom?.points ?: defaultPts,
        ),
    )
}

private fun openGoogleMapsWalkingRoute(
    context: Context,
    startLat: Double,
    startLng: Double,
    endLat: Double,
    endLng: Double,
    waypoint: ReliefPoint?,
) {
    val sb = StringBuilder(
        "https://www.google.com/maps/dir/?api=1&origin=$startLat,$startLng&destination=$endLat,$endLng&travelmode=walking"
    )
    if (waypoint != null) {
        sb.append("&waypoints=${waypoint.lat},${waypoint.lng}")
    }
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(sb.toString())).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    context.startActivity(intent)
}

@Preview(name = "Banyan CoolRoute", showBackground = true, widthDp = 390, heightDp = 844)
@Composable
fun CoolRouteScreenPreview() {
    BanyanCanopyTheme(darkTheme = false) {
        CoolRouteScreen(
            activeZone = ChennaiData.zones.first(),
            userCoords = null,
            currentHeatIndexC = 42.5,
            currentChennaiHour = 13,
            lang = Language.EN,
        )
    }
}
