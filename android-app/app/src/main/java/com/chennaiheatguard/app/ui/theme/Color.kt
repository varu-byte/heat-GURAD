package com.chennaiheatguard.app.ui.theme

import androidx.compose.ui.graphics.Color
import com.chennaiheatguard.app.model.ReliefType
import com.chennaiheatguard.app.model.RiskLevel

/**
 * Banyan Canopy — Native Android Material 3 Design Palette
 * Distinct from the web app: sunlit sage-mist tonal elevation, deep forest moss chrome,
 * citrus solar markers, and drenched edge-to-edge thermal hero fields.
 */
object BanyanColors {
    // Core Botanical Brand Roles
    val ForestMoss = Color(0xFF163B28)
    val ForestMossElevated = Color(0xFF1F5137)
    val CanopyLichen = Color(0xFF8FD8AE)
    val CitrusSun = Color(0xFFD98200)
    val CitrusGold = Color(0xFFF5B73B)

    // Daylight Sage-Mist Tonal Ladder (Material 3 surface containers)
    val SageGround = Color(0xFFF3F7F2)
    val IvorySheet = Color(0xFFFCFDFB)
    val LeafContainer = Color(0xFFE4EDE2)
    val LeafContainerHigh = Color(0xFFD7E4D4)
    val SageOutline = Color(0xFFC2D1BF)
    val SageOutlineStrong = Color(0xFF93A990)
    val BarkInk = Color(0xFF111C15)
    val MossSecondary = Color(0xFF33473A)
    val MossMuted = Color(0xFF53695B)

    // Night Canopy Dark Mode Tonal Ladder
    val NightCanopy = Color(0xFF0B1610)
    val NightSheet = Color(0xFF132219)
    val NightContainer = Color(0xFF1B2E23)
    val NightContainerHigh = Color(0xFF243B2E)
    val NightOutline = Color(0xFF324F3E)
    val NightOutlineStrong = Color(0xFF4D725C)
    val NightInk = Color(0xFFEAF3EC)
    val NightSecondary = Color(0xFFBBD0C1)
    val NightMuted = Color(0xFF88A492)

    // Drenched Edge-to-Edge Thermal Header Fields (high contrast with white ink)
    val ThermalLowField = Color(0xFF145A32)
    val ThermalModerateField = Color(0xFF9C5700)
    val ThermalHighField = Color(0xFFB83B0B)
    val ThermalExtremeField = Color(0xFFA61B1B)

    // Vivid Bar & Badge Signal Hues
    val SignalLow = Color(0xFF1A7F45)
    val SignalModerate = Color(0xFFD98200)
    val SignalHigh = Color(0xFFE04F16)
    val SignalExtreme = Color(0xFFD32F2F)

    // Relief Category Accents
    val WaterTeal = Color(0xFF0277BD)
    val ShadeCanopy = Color(0xFF1B7A43)
    val CoolingIndigo = Color(0xFF3949AB)
}

fun thermalHeroFieldColor(risk: RiskLevel): Color = when (risk) {
    RiskLevel.LOW -> BanyanColors.ThermalLowField
    RiskLevel.MODERATE -> BanyanColors.ThermalModerateField
    RiskLevel.HIGH -> BanyanColors.ThermalHighField
    RiskLevel.EXTREME -> BanyanColors.ThermalExtremeField
}

fun thermalSignalColor(risk: RiskLevel): Color = when (risk) {
    RiskLevel.LOW -> BanyanColors.SignalLow
    RiskLevel.MODERATE -> BanyanColors.SignalModerate
    RiskLevel.HIGH -> BanyanColors.SignalHigh
    RiskLevel.EXTREME -> BanyanColors.SignalExtreme
}

fun reliefCategoryColor(type: ReliefType): Color = when (type) {
    ReliefType.WATER -> BanyanColors.WaterTeal
    ReliefType.SHADE -> BanyanColors.ShadeCanopy
    ReliefType.COOLING -> BanyanColors.CoolingIndigo
}
