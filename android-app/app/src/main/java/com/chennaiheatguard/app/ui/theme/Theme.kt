package com.chennaiheatguard.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.sp

@Immutable
data class BanyanPalette(
    val ground: Color,
    val sheet: Color,
    val container: Color,
    val containerHigh: Color,
    val outline: Color,
    val outlineStrong: Color,
    val text: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val primary: Color,
    val onPrimary: Color,
    val accent: Color,
    val isDark: Boolean,
    val isHighContrast: Boolean,
)

private val DaylightBanyan = BanyanPalette(
    ground = BanyanColors.SageGround,
    sheet = BanyanColors.IvorySheet,
    container = BanyanColors.LeafContainer,
    containerHigh = BanyanColors.LeafContainerHigh,
    outline = BanyanColors.SageOutline,
    outlineStrong = BanyanColors.SageOutlineStrong,
    text = BanyanColors.BarkInk,
    textSecondary = BanyanColors.MossSecondary,
    textMuted = BanyanColors.MossMuted,
    primary = BanyanColors.ForestMoss,
    onPrimary = Color.White,
    accent = BanyanColors.CitrusSun,
    isDark = false,
    isHighContrast = false,
)

private val HighContrastDaylightBanyan = DaylightBanyan.copy(
    ground = Color.White,
    sheet = Color.White,
    container = Color(0xFFEAF2E8),
    outline = BanyanColors.ForestMoss,
    outlineStrong = Color.Black,
    text = Color.Black,
    textSecondary = Color(0xFF0E1D13),
    textMuted = Color(0xFF1F3827),
    isHighContrast = true,
)

private val NightCanopyBanyan = BanyanPalette(
    ground = BanyanColors.NightCanopy,
    sheet = BanyanColors.NightSheet,
    container = BanyanColors.NightContainer,
    containerHigh = BanyanColors.NightContainerHigh,
    outline = BanyanColors.NightOutline,
    outlineStrong = BanyanColors.NightOutlineStrong,
    text = BanyanColors.NightInk,
    textSecondary = BanyanColors.NightSecondary,
    textMuted = BanyanColors.NightMuted,
    primary = BanyanColors.CanopyLichen,
    onPrimary = BanyanColors.NightCanopy,
    accent = BanyanColors.CitrusGold,
    isDark = true,
    isHighContrast = false,
)

private val HighContrastNightBanyan = NightCanopyBanyan.copy(
    ground = Color.Black,
    sheet = Color(0xFF0B140E),
    outline = BanyanColors.CanopyLichen,
    outlineStrong = Color.White,
    text = Color.White,
    textSecondary = Color(0xFFE2F2E7),
    textMuted = Color(0xFFC4DEC9),
    isHighContrast = true,
)

val LocalBanyanPalette = staticCompositionLocalOf { DaylightBanyan }

private val BanyanTypography = Typography(
    displayLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Black,
        fontSize = 64.sp,
        lineHeight = 62.sp,
        letterSpacing = (-2.0).sp,
        fontFeatureSettings = "tnum",
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.ExtraBold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
        letterSpacing = (-0.4).sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.ExtraBold,
        fontSize = 18.sp,
        lineHeight = 24.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 16.sp,
        lineHeight = 23.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.ExtraBold,
        fontSize = 14.sp,
        lineHeight = 18.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        letterSpacing = 0.35.sp,
    ),
)

@Composable
fun BanyanCanopyTheme(
    darkTheme: Boolean = false,
    highContrast: Boolean = false,
    largeText: Boolean = false,
    content: @Composable () -> Unit,
) {
    val palette = when {
        darkTheme && highContrast -> HighContrastNightBanyan
        darkTheme -> NightCanopyBanyan
        highContrast -> HighContrastDaylightBanyan
        else -> DaylightBanyan
    }

    val colorScheme = if (darkTheme) {
        darkColorScheme(
            primary = BanyanColors.CanopyLichen,
            onPrimary = BanyanColors.NightCanopy,
            primaryContainer = BanyanColors.ForestMossElevated,
            onPrimaryContainer = Color.White,
            secondary = BanyanColors.CitrusGold,
            onSecondary = BanyanColors.NightCanopy,
            secondaryContainer = BanyanColors.NightContainerHigh,
            onSecondaryContainer = BanyanColors.NightInk,
            background = palette.ground,
            onBackground = palette.text,
            surface = palette.sheet,
            onSurface = palette.text,
            surfaceVariant = palette.container,
            onSurfaceVariant = palette.textSecondary,
            outline = palette.outline,
            error = BanyanColors.SignalExtreme,
        )
    } else {
        lightColorScheme(
            primary = BanyanColors.ForestMoss,
            onPrimary = Color.White,
            primaryContainer = BanyanColors.LeafContainer,
            onPrimaryContainer = BanyanColors.ForestMoss,
            secondary = BanyanColors.CitrusSun,
            onSecondary = Color.White,
            secondaryContainer = BanyanColors.LeafContainerHigh,
            onSecondaryContainer = BanyanColors.BarkInk,
            background = palette.ground,
            onBackground = palette.text,
            surface = palette.sheet,
            onSurface = palette.text,
            surfaceVariant = palette.container,
            onSurfaceVariant = palette.textSecondary,
            outline = palette.outline,
            error = BanyanColors.SignalExtreme,
        )
    }

    val baseDensity = LocalDensity.current
    val effectiveDensity = if (largeText) {
        Density(
            density = baseDensity.density,
            fontScale = (baseDensity.fontScale * 1.15f).coerceAtMost(1.45f),
        )
    } else {
        baseDensity
    }

    CompositionLocalProvider(
        LocalBanyanPalette provides palette,
        LocalDensity provides effectiveDensity,
    ) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = BanyanTypography,
            content = content,
        )
    }
}
