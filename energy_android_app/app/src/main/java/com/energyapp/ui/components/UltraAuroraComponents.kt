package com.energyapp.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.energyapp.ui.theme.*

/**
 * Exact Church Color Variant tokens matching UltraHeroCard.tsx
 */
enum class ChurchOrbVariant {
    BLUE, PURPLE, EMERALD, AMBER, CYAN, ROSE
}

private data class OrbStyle(
    val cardTop: Color,
    val cardBottom: Color,
    val cardBorder: Color,
    val orbLight: Color,
    val orbMid: Color,
    val orbDark: Color,
    val orbDeep: Color,
    val waveColor: Color,
    val pillBg: Color,
    val pillText: Color,
    val pillBorder: Color,
    val shadowColor: Color
)

private fun styleFor(variant: ChurchOrbVariant): OrbStyle = when (variant) {
    ChurchOrbVariant.BLUE -> OrbStyle(
        cardTop = Color.White,
        cardBottom = Color(0xFFF0F7FF),
        cardBorder = Color(0xFFDBEAFE),
        orbLight = Color(0xFF93C5FD),
        orbMid = Color(0xFF3B82F6),
        orbDark = Color(0xFF1D4ED8),
        orbDeep = Color(0xFF1E40AF),
        waveColor = Color(0xFF2563EB),
        pillBg = Color(0xFFEFF6FF),
        pillText = Color(0xFF1D4ED8),
        pillBorder = Color(0xFFBFDBFE),
        shadowColor = Color(0xFF2563EB)
    )
    ChurchOrbVariant.PURPLE -> OrbStyle(
        cardTop = Color.White,
        cardBottom = Color(0xFFFAF5FF),
        cardBorder = Color(0xFFE9D5FF),
        orbLight = Color(0xFFD8B4FE),
        orbMid = Color(0xFFA855F7),
        orbDark = Color(0xFF7C3AED),
        orbDeep = Color(0xFF581C87),
        waveColor = Color(0xFF7C3AED),
        pillBg = Color(0xFFF3E8FF),
        pillText = Color(0xFF7C3AED),
        pillBorder = Color(0xFFE9D5FF),
        shadowColor = Color(0xFF7C3AED)
    )
    ChurchOrbVariant.EMERALD -> OrbStyle(
        cardTop = Color.White,
        cardBottom = Color(0xFFF0FDF4),
        cardBorder = Color(0xFFBBF7D0),
        orbLight = Color(0xFF86EFAC),
        orbMid = Color(0xFF22C55E),
        orbDark = Color(0xFF059669),
        orbDeep = Color(0xFF064E3B),
        waveColor = Color(0xFF059669),
        pillBg = Color(0xFFD1FAE5),
        pillText = Color(0xFF059669),
        pillBorder = Color(0xFFA7F3D0),
        shadowColor = Color(0xFF10B981)
    )
    ChurchOrbVariant.AMBER -> OrbStyle(
        cardTop = Color(0xFFFFFCF5),
        cardBottom = Color(0xFFFEF3C7),
        cardBorder = Color(0xFFFDE68A),
        orbLight = Color(0xFFFDE047),
        orbMid = Color(0xFFF59E0B),
        orbDark = Color(0xFFD97706),
        orbDeep = Color(0xFF78350F),
        waveColor = Color(0xFFD97706),
        pillBg = Color(0xFFFEF3C7),
        pillText = Color(0xFFB45309),
        pillBorder = Color(0xFFFDE68A),
        shadowColor = Color(0xFFF59E0B)
    )
    ChurchOrbVariant.CYAN -> OrbStyle(
        cardTop = Color.White,
        cardBottom = Color(0xFFECFEFF),
        cardBorder = Color(0xFFA5F3FC),
        orbLight = Color(0xFF67E8F9),
        orbMid = Color(0xFF06B6D4),
        orbDark = Color(0xFF0891B2),
        orbDeep = Color(0xFF164E63),
        waveColor = Color(0xFF0891B2),
        pillBg = Color(0xFFECFEFF),
        pillText = Color(0xFF0E7490),
        pillBorder = Color(0xFFA5F3FC),
        shadowColor = Color(0xFF0891B2)
    )
    ChurchOrbVariant.ROSE -> OrbStyle(
        cardTop = Color.White,
        cardBottom = Color(0xFFFFF1F2),
        cardBorder = Color(0xFFFECDD3),
        orbLight = Color(0xFFFDA4AF),
        orbMid = Color(0xFFF43F5E),
        orbDark = Color(0xFFE11D48),
        orbDeep = Color(0xFF881337),
        waveColor = Color(0xFFE11D48),
        pillBg = Color(0xFFFFE4E6),
        pillText = Color(0xFFBE123C),
        pillBorder = Color(0xFFFECDD3),
        shadowColor = Color(0xFFE11D48)
    )
}

/**
 * Unified Soft Pearl-Blue Aurora Screen Canvas matching the Church Web background (#E7F1FD -> #EEF5FE -> #F6FAFF).
 */
@Composable
fun AuroraScreenCanvas(
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(
                brush = Brush.verticalGradient(
                    colors = listOf(AuroraBgTop, AuroraBgMid, AuroraBgBottom)
                )
            )
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(AuroraBlue.copy(alpha = 0.06f), Color.Transparent),
                    center = Offset(size.width * 0.9f, size.height * 0.15f),
                    radius = size.width * 0.6f
                ),
                center = Offset(size.width * 0.9f, size.height * 0.15f),
                radius = size.width * 0.6f
            )
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(AuroraMint.copy(alpha = 0.05f), Color.Transparent),
                    center = Offset(size.width * 0.08f, size.height * 0.65f),
                    radius = size.width * 0.52f
                ),
                center = Offset(size.width * 0.08f, size.height * 0.65f),
                radius = size.width * 0.52f
            )
        }
        content()
    }
}

/**
 * EXACT AlphaChurch Floating Pearl-White Navbar crowned with the Emerald -> Deep Royal Navy -> Mint
 * Aurora Ribbon Wave along its top & left edge, resting inside the Pearl-Blue top sky!
 */
@Composable
fun AuroraTopBanner(
    title: String,
    subtitle: String? = null,
    onNavigateBack: (() -> Unit)? = null,
    badgeText: String? = null,
    badgeColor: Color = AuroraEmerald,
    actions: @Composable RowScope.() -> Unit = {},
    extraContent: @Composable (ColumnScope.() -> Unit)? = null
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(
                Brush.verticalGradient(
                    listOf(AuroraBgTop, AuroraBgMid.copy(alpha = 0.95f), Color.Transparent)
                )
            )
            .statusBarsPadding()
            .padding(horizontal = 12.dp, vertical = 8.dp)
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .shadow(
                    elevation = 14.dp,
                    shape = RoundedCornerShape(22.dp),
                    spotColor = Color(0xFF0F285A).copy(alpha = 0.14f),
                    ambientColor = Color(0xFF0F172A).copy(alpha = 0.06f)
                ),
            shape = RoundedCornerShape(22.dp),
            color = Color.White,
            border = BorderStroke(1.dp, Color.White)
        ) {
            Box(modifier = Modifier.fillMaxWidth()) {
                // Iconic AlphaChurch Dot-Matrix + Emerald -> Deep Royal Navy -> Mint Aurora Ribbon Wave
                Canvas(modifier = Modifier.matchParentSize()) {
                    val w = size.width
                    val h = size.height

                    // Subtle dot-matrix grid
                    val step = 12.dp.toPx()
                    var x = step / 2f
                    while (x < w) {
                        var y = step / 2f
                        while (y < h) {
                            drawCircle(
                                color = Color(0xFF94A3B8).copy(alpha = 0.15f),
                                radius = 1.dp.toPx(),
                                center = Offset(x, y)
                            )
                            y += step
                        }
                        x += step
                    }

                    // Top/Left Aurora Ribbon Wave matching layout.tsx lines 524-531
                    val ribbonTop = Path().apply {
                        moveTo(0f, 0f)
                        lineTo(w * 0.96f, 0f)
                        cubicTo(w * 0.80f, h * 0.22f, w * 0.65f, h * 0.34f, w * 0.54f, h * 0.22f)
                        cubicTo(w * 0.42f, h * 0.08f, w * 0.28f, h * 0.30f, w * 0.16f, h * 0.20f)
                        cubicTo(w * 0.06f, h * 0.10f, w * 0.04f, h * 0.62f, w * 0.032f, h)
                        lineTo(0f, h)
                        close()
                    }
                    drawPath(
                        path = ribbonTop,
                        brush = Brush.horizontalGradient(
                            colors = listOf(
                                Color(0xFF16A34A),
                                Color(0xFF047857),
                                Color(0xFF071E4E),
                                Color(0xFF082864),
                                Color(0xFF10B981),
                                Color(0xFF4ADE80).copy(alpha = 0.85f)
                            )
                        )
                    )

                    // Left emerald-sky aurora glow wedge
                    val leftGlow = Path().apply {
                        moveTo(0f, h * 0.72f)
                        cubicTo(w * 0.02f, h * 0.34f, w * 0.06f, h * 0.10f, w * 0.14f, h * 0.18f)
                        cubicTo(w * 0.08f, h * 0.28f, w * 0.055f, h * 0.64f, w * 0.042f, h)
                        lineTo(0f, h)
                        close()
                    }
                    drawPath(
                        path = leftGlow,
                        brush = Brush.linearGradient(
                            colors = listOf(
                                Color(0xFF22C55E).copy(alpha = 0.92f),
                                Color(0xFF0284C7).copy(alpha = 0.65f)
                            ),
                            start = Offset(0f, h),
                            end = Offset(w * 0.15f, 0f)
                        )
                    )
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 20.dp, end = 14.dp, top = 16.dp, bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            modifier = Modifier.weight(1f),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            if (onNavigateBack != null) {
                                Surface(
                                    modifier = Modifier
                                        .size(38.dp)
                                        .clip(CircleShape)
                                        .clickable { onNavigateBack() },
                                    shape = CircleShape,
                                    color = Color(0xFFF5F8FD),
                                    border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                            contentDescription = "Back",
                                            tint = AuroraNavy,
                                            modifier = Modifier.size(19.dp)
                                        )
                                    }
                                }
                            }

                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                                ) {
                                    Text(
                                        text = title,
                                        fontSize = 18.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = OnSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f, fill = false)
                                    )
                                    if (!badgeText.isNullOrBlank()) {
                                        AuroraStatusBadge(
                                            text = badgeText,
                                            color = badgeColor,
                                            showDot = true
                                        )
                                    }
                                }
                                if (!subtitle.isNullOrBlank()) {
                                    Text(
                                        text = subtitle,
                                        fontSize = 11.5.sp,
                                        color = TextSecondary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }

                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            content = actions
                        )
                    }

                    if (extraContent != null) {
                        extraContent()
                    }
                }
            }
        }
    }
}

/**
 * Circular Frosted Soft-Green / Soft-Blue Action Icon Button inside Floating Church Header
 * (matches Maximize/Bell/Settings circular buttons in AlphaChurch layout.tsx line 591-610).
 */
@Composable
fun AuroraHeaderIconButton(
    icon: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    tint: Color = AuroraEmerald,
    containerColor: Color = AuroraSoftEmerald,
    borderColor: Color = Color(0xFFA7F3D0)
) {
    Surface(
        modifier = Modifier
            .size(36.dp)
            .shadow(
                elevation = 4.dp,
                shape = CircleShape,
                spotColor = tint.copy(alpha = 0.22f)
            )
            .clip(CircleShape)
            .clickable { onClick() },
        shape = CircleShape,
        color = containerColor,
        border = BorderStroke(1.dp, borderColor)
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(
                imageVector = icon,
                contentDescription = contentDescription,
                tint = tint,
                modifier = Modifier.size(17.dp)
            )
        }
    }
}

/**
 * EXACT AlphaChurch 3D Specular Glossy Orb + Bottom Sparkline Curve Card (matching UltraHeroCard.tsx).
 */
@Composable
fun ChurchOrbHeroCard(
    label: String,
    value: String,
    icon: ImageVector,
    variant: ChurchOrbVariant = ChurchOrbVariant.BLUE,
    modifier: Modifier = Modifier,
    badgeText: String? = null,
    subtitle: String? = null,
    onClick: (() -> Unit)? = null
) {
    val s = styleFor(variant)
    val shape = RoundedCornerShape(22.dp)
    Box(
        modifier = modifier
            .shadow(
                elevation = 10.dp,
                shape = shape,
                spotColor = s.shadowColor.copy(alpha = 0.16f),
                ambientColor = Color(0xFF143278).copy(alpha = 0.06f)
            )
            .clip(shape)
            .background(
                brush = Brush.verticalGradient(
                    colors = listOf(s.cardTop, s.cardTop, s.cardBottom)
                )
            )
            .border(1.dp, s.cardBorder, shape)
            .let { if (onClick != null) it.clickable { onClick() } else it }
    ) {
        // Bottom-right Bezier Area + Gradient Stroke Wave (Canvas equivalent of UltraHeroCard SVG)
        Canvas(modifier = Modifier.matchParentSize()) {
            val startX = size.width * 0.44f
            val waveW = size.width - startX
            val h = size.height
            val baseY = h * 0.90f

            val strokePath = Path().apply {
                moveTo(startX, h * 0.88f)
                cubicTo(
                    startX + waveW * 0.18f, h * 0.80f,
                    startX + waveW * 0.34f, h * 0.58f,
                    startX + waveW * 0.50f, h * 0.72f
                )
                cubicTo(
                    startX + waveW * 0.66f, h * 0.84f,
                    startX + waveW * 0.82f, h * 0.36f,
                    size.width, h * 0.44f
                )
            }
            val areaPath = Path().apply {
                addPath(strokePath)
                lineTo(size.width, h)
                lineTo(startX, h)
                close()
            }
            drawPath(
                path = areaPath,
                brush = Brush.verticalGradient(
                    colors = listOf(s.waveColor.copy(alpha = 0.22f), s.waveColor.copy(alpha = 0.01f)),
                    startY = baseY * 0.45f,
                    endY = h
                )
            )
            drawPath(
                path = strokePath,
                brush = Brush.horizontalGradient(
                    colors = listOf(s.waveColor.copy(alpha = 0.05f), s.waveColor)
                ),
                style = Stroke(width = 2.6.dp.toPx(), cap = StrokeCap.Round)
            )
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (!badgeText.isNullOrBlank()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = s.pillBg,
                        border = BorderStroke(1.dp, s.pillBorder)
                    ) {
                        Text(
                            text = badgeText,
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = s.pillText,
                            maxLines = 1,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.5.dp)
                        )
                    }
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // 3D Glossy Specular Sphere Orb with Halo Shadow
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .shadow(
                            elevation = 10.dp,
                            shape = CircleShape,
                            spotColor = s.shadowColor.copy(alpha = 0.55f)
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        drawCircle(
                            brush = Brush.radialGradient(
                                colors = listOf(
                                    Color.White.copy(alpha = 0.95f),
                                    s.orbLight,
                                    s.orbMid,
                                    s.orbDark,
                                    s.orbDeep
                                ),
                                center = Offset(size.width * 0.30f, size.height * 0.26f),
                                radius = size.width * 0.80f
                            )
                        )
                        // Glossy inner rim highlight
                        drawCircle(
                            color = Color.White.copy(alpha = 0.45f),
                            radius = size.width * 0.46f,
                            style = Stroke(width = 1.2.dp.toPx())
                        )
                    }
                    Icon(
                        imageVector = icon,
                        contentDescription = label,
                        tint = Color.White,
                        modifier = Modifier.size(21.dp)
                    )
                }

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    Text(
                        text = value,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = OnSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = label,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = TextSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (!subtitle.isNullOrBlank()) {
                        Text(
                            text = subtitle,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Medium,
                            color = s.pillText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}

/**
 * Backward-compatible alias that automatically renders the upgraded ChurchOrbHeroCard.
 */
@Composable
fun AuroraOrbKpiCard(
    title: String,
    value: String,
    subtitle: String,
    icon: ImageVector,
    accentColor: Color,
    accentSecondary: Color = accentColor,
    modifier: Modifier = Modifier,
    trendText: String? = null,
    onClick: (() -> Unit)? = null
) {
    val variant = when (accentColor) {
        AuroraEmerald, AuroraMint, Success -> ChurchOrbVariant.EMERALD
        AuroraAmber, AuroraAmberBright, Warning -> ChurchOrbVariant.AMBER
        AuroraIndigo, AuroraViolet -> ChurchOrbVariant.PURPLE
        AuroraCyan, AuroraCyanBright -> ChurchOrbVariant.CYAN
        AuroraRose, Error -> ChurchOrbVariant.ROSE
        else -> ChurchOrbVariant.BLUE
    }
    ChurchOrbHeroCard(
        label = title,
        value = value,
        icon = icon,
        variant = variant,
        modifier = modifier,
        badgeText = trendText ?: subtitle,
        onClick = onClick
    )
}

/**
 * EXACT AlphaChurch Pastel Gradient Bento Action Tile (matching dashboard/page.tsx lines 529-555).
 */
@Composable
fun ChurchPastelActionTile(
    label: String,
    icon: ImageVector,
    tintColor: Color,
    bgTop: Color,
    bgBottom: Color,
    borderColor: Color,
    modifier: Modifier = Modifier,
    badge: String? = null,
    onClick: () -> Unit
) {
    val shape = RoundedCornerShape(16.dp)
    Box(
        modifier = modifier
            .shadow(
                elevation = 4.dp,
                shape = shape,
                spotColor = tintColor.copy(alpha = 0.14f)
            )
            .clip(shape)
            .background(Brush.verticalGradient(listOf(bgTop, bgBottom)))
            .border(1.dp, borderColor, shape)
            .clickable { onClick() }
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color.White.copy(alpha = 0.85f))
                    .border(1.dp, Color.White, RoundedCornerShape(10.dp)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = label,
                    tint = tintColor,
                    modifier = Modifier.size(18.dp)
                )
            }
            Text(
                text = label,
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = OnSurface,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (!badge.isNullOrBlank()) {
            Surface(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(5.dp),
                shape = RoundedCornerShape(999.dp),
                color = Color.White.copy(alpha = 0.9f),
                border = BorderStroke(1.dp, borderColor)
            ) {
                Text(
                    text = badge,
                    fontSize = 8.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = tintColor,
                    modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                )
            }
        }
    }
}

/**
 * Pastel Squircle Tile keeping AuroraSquircleAction signature seamlessly mapped to Church style!
 */
@Composable
fun AuroraSquircleAction(
    label: String,
    icon: ImageVector,
    gradientColors: List<Color>,
    modifier: Modifier = Modifier,
    badge: String? = null,
    onClick: () -> Unit
) {
    val accent = gradientColors.firstOrNull() ?: AuroraBlue
    ChurchPastelActionTile(
        label = label,
        icon = icon,
        tintColor = accent,
        bgTop = accent.copy(alpha = 0.06f).let { Color(0xFFFFFFFF) },
        bgBottom = accent.copy(alpha = 0.14f),
        borderColor = accent.copy(alpha = 0.30f),
        modifier = modifier,
        badge = badge,
        onClick = onClick
    )
}

/**
 * Rich Frosted Pearl Card with subtle blue elevation and clean border.
 */
@Composable
fun AuroraGlassCard(
    modifier: Modifier = Modifier,
    cornerRadius: Dp = 22.dp,
    borderColor: Color = Color.White,
    containerColor: Color = Color.White,
    shadowColor: Color = Color(0xFF143278),
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val shape = RoundedCornerShape(cornerRadius)
    Card(
        modifier = modifier
            .shadow(
                elevation = 8.dp,
                shape = shape,
                spotColor = shadowColor.copy(alpha = 0.10f),
                ambientColor = Color.Black.copy(alpha = 0.03f)
            )
            .border(1.dp, AuroraBorder.copy(alpha = 0.85f), shape)
            .let { if (onClick != null) it.clip(shape).clickable { onClick() } else it },
        shape = shape,
        colors = CardDefaults.cardColors(containerColor = containerColor),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Column(content = content)
    }
}

/**
 * EXACT AlphaChurch Fixed-Header Aurora Ultra Modal Shell (matching UltraModalShell.tsx).
 */
@Composable
fun AuroraModalShell(
    title: String,
    subtitle: String? = null,
    icon: ImageVector,
    onDismiss: () -> Unit,
    headerColors: List<Color> = listOf(AuroraNavyDark, AuroraNavy, AuroraBlue),
    badgeText: String? = null,
    footer: @Composable (RowScope.() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 20.dp)
                .shadow(
                    elevation = 24.dp,
                    shape = RoundedCornerShape(28.dp),
                    spotColor = AuroraNavyDeep.copy(alpha = 0.45f)
                ),
            shape = RoundedCornerShape(28.dp),
            color = Color(0xFFF8FAFF),
            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.9f))
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 680.dp)
            ) {
                // Fixed Non-Scrolling Aurora Canopy Header
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Brush.horizontalGradient(headerColors))
                ) {
                    Canvas(modifier = Modifier.matchParentSize()) {
                        drawCircle(
                            brush = Brush.radialGradient(
                                colors = listOf(Color.White.copy(alpha = 0.16f), Color.Transparent),
                                center = Offset(size.width * 0.92f, 0f),
                                radius = size.width * 0.45f
                            ),
                            center = Offset(size.width * 0.92f, 0f),
                            radius = size.width * 0.45f
                        )
                        drawCircle(
                            brush = Brush.radialGradient(
                                colors = listOf(AuroraMint.copy(alpha = 0.22f), Color.Transparent),
                                center = Offset(size.width * 0.35f, size.height),
                                radius = size.width * 0.4f
                            ),
                            center = Offset(size.width * 0.35f, size.height),
                            radius = size.width * 0.4f
                        )
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 18.dp, vertical = 16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            modifier = Modifier.weight(1f),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(42.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(Color.White.copy(alpha = 0.16f))
                                    .border(1.dp, Color.White.copy(alpha = 0.28f), RoundedCornerShape(14.dp)),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = icon,
                                    contentDescription = title,
                                    tint = Color.White,
                                    modifier = Modifier.size(21.dp)
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        text = title,
                                        color = Color.White,
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f, fill = false)
                                    )
                                    if (!badgeText.isNullOrBlank()) {
                                        AuroraStatusBadge(
                                            text = badgeText,
                                            color = AuroraMint,
                                            darkSurface = true
                                        )
                                    }
                                }
                                if (!subtitle.isNullOrBlank()) {
                                    Text(
                                        text = subtitle,
                                        color = Color(0xFFDBEAFE),
                                        fontSize = 11.5.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.15f))
                                .border(1.dp, Color.White.copy(alpha = 0.22f), CircleShape)
                                .clickable { onDismiss() },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = "Close",
                                tint = Color.White,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }
                }

                // Scrollable Pearl Body
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState())
                        .padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    content = content
                )

                // Sticky White Action Footer
                if (footer != null) {
                    HorizontalDivider(color = AuroraBorder.copy(alpha = 0.8f), thickness = 1.dp)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color.White)
                            .padding(horizontal = 18.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        content = footer
                    )
                }
            }
        }
    }
}

/**
 * Glossy 3D Gradient Pill Button with top specular highlight sheen.
 */
@Composable
fun AuroraPillButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    enabled: Boolean = true,
    isLoading: Boolean = false,
    gradientColors: List<Color> = listOf(AuroraNavy, AuroraBlue)
) {
    val shape = RoundedCornerShape(14.dp)
    Box(
        modifier = modifier
            .height(48.dp)
            .shadow(
                elevation = if (enabled) 8.dp else 0.dp,
                shape = shape,
                spotColor = gradientColors.last().copy(alpha = 0.35f)
            )
            .clip(shape)
            .background(
                brush = if (enabled) {
                    Brush.horizontalGradient(gradientColors)
                } else {
                    Brush.horizontalGradient(listOf(Color(0xFF94A3B8), Color(0xFFCBD5E1)))
                }
            )
            .border(
                width = 1.dp,
                brush = Brush.verticalGradient(
                    listOf(Color.White.copy(alpha = 0.45f), Color.Transparent)
                ),
                shape = shape
            )
            .clickable(enabled = enabled && !isLoading) { onClick() },
        contentAlignment = Alignment.Center
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (isLoading) {
                CircularProgressIndicator(
                    modifier = Modifier.size(18.dp),
                    color = Color.White,
                    strokeWidth = 2.dp
                )
            } else if (icon != null) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = Color.White,
                    modifier = Modifier.size(18.dp)
                )
            }
            Text(
                text = text,
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

/**
 * Exact AlphaChurch Middle Widget #1: Forecourt Revenue Multi-Stop Donut + Collection Mix Legend.
 */
@Composable
fun ChurchDonutRevenueCard(
    title: String,
    centerPercent: Int,
    centerLabel: String,
    mpesaSales: Double,
    cashSales: Double,
    creditSales: Double,
    totalSales: Double,
    modifier: Modifier = Modifier
) {
    AuroraGlassCard(modifier = modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = title,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = OnSurface
                )
                AuroraStatusBadge(text = "LIVE MIX", color = AuroraEmerald, showDot = true)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                // Multi-Stop Gradient Donut Ring (matching UltraCharts.tsx)
                Box(
                    modifier = Modifier.size(116.dp),
                    contentAlignment = Alignment.Center
                ) {
                    val safeTotal = if (totalSales > 0.0) totalSales else 1.0
                    val mpesaSweep = ((mpesaSales / safeTotal).toFloat().coerceIn(0f, 1f)) * 360f
                    val cashSweep = ((cashSales / safeTotal).toFloat().coerceIn(0f, 1f)) * 360f
                    val creditSweep = ((creditSales / safeTotal).toFloat().coerceIn(0f, 1f)) * 360f

                    Canvas(modifier = Modifier.fillMaxSize()) {
                        val strokePx = 12.dp.toPx()
                        val pad = strokePx / 2f
                        val arcSize = Size(size.width - strokePx, size.height - strokePx)

                        drawArc(
                            color = Color(0xFFF1F5F9),
                            startAngle = 0f,
                            sweepAngle = 360f,
                            useCenter = false,
                            style = Stroke(width = strokePx, cap = StrokeCap.Round),
                            topLeft = Offset(pad, pad),
                            size = arcSize
                        )

                        if (totalSales > 0.0) {
                            var start = -90f
                            if (mpesaSweep > 0f) {
                                drawArc(
                                    color = AuroraEmerald,
                                    startAngle = start,
                                    sweepAngle = mpesaSweep,
                                    useCenter = false,
                                    style = Stroke(width = strokePx, cap = StrokeCap.Round),
                                    topLeft = Offset(pad, pad),
                                    size = arcSize
                                )
                                start += mpesaSweep
                            }
                            if (cashSweep > 0f) {
                                drawArc(
                                    color = AuroraAmberBright,
                                    startAngle = start,
                                    sweepAngle = cashSweep,
                                    useCenter = false,
                                    style = Stroke(width = strokePx, cap = StrokeCap.Round),
                                    topLeft = Offset(pad, pad),
                                    size = arcSize
                                )
                                start += cashSweep
                            }
                            if (creditSweep > 0f) {
                                drawArc(
                                    color = AuroraViolet,
                                    startAngle = start,
                                    sweepAngle = creditSweep,
                                    useCenter = false,
                                    style = Stroke(width = strokePx, cap = StrokeCap.Round),
                                    topLeft = Offset(pad, pad),
                                    size = arcSize
                                )
                            }
                        } else {
                            drawArc(
                                brush = Brush.sweepGradient(
                                    listOf(AuroraBlue, AuroraIndigo, AuroraCyanBright, AuroraEmerald)
                                ),
                                startAngle = -90f,
                                sweepAngle = (centerPercent.coerceIn(0, 100) / 100f) * 360f,
                                useCenter = false,
                                style = Stroke(width = strokePx, cap = StrokeCap.Round),
                                topLeft = Offset(pad, pad),
                                size = arcSize
                            )
                        }
                    }

                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            text = "${centerPercent}%",
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Bold,
                            color = OnSurface
                        )
                        Text(
                            text = centerLabel,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = TextSecondary
                        )
                    }
                }

                // Right Color Legend Breakdown
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    DonutMixRow("M-Pesa STK/Till", mpesaSales, AuroraEmerald)
                    DonutMixRow("Cash Tender", cashSales, AuroraAmberBright)
                    DonutMixRow("Fleet / Credit", creditSales, AuroraViolet)
                }
            }
        }
    }
}

@Composable
private fun DonutMixRow(label: String, amount: Double, dotColor: Color) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(Color(0xFFF8FAFF))
            .padding(horizontal = 10.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(8.dp)
                    .clip(CircleShape)
                    .background(dotColor)
            )
            Text(text = label, fontSize = 11.sp, color = TextSecondary, fontWeight = FontWeight.Medium)
        }
        Text(
            text = "KES ${String.format("%,.0f", amount)}",
            fontSize = 11.5.sp,
            fontWeight = FontWeight.Bold,
            color = OnSurface
        )
    }
}

/**
 * EXACT AlphaChurch Middle Widget #2: 4 Circular Progress Ring Gauges (matching UltraCharts.tsx right panel).
 */
data class RingMeterData(
    val label: String,
    val displayValue: String,
    val progress: Float,
    val colorStart: Color,
    val colorEnd: Color
)

@Composable
fun ChurchCircularMetersCard(
    title: String,
    badgeLabel: String,
    meters: List<RingMeterData>,
    modifier: Modifier = Modifier
) {
    AuroraGlassCard(modifier = modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = title,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = OnSurface
                )
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = Color(0xFFF0F5FC),
                    border = BorderStroke(1.dp, Color(0xFFE2ECF8))
                ) {
                    Text(
                        text = badgeLabel,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = TextSecondary,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                meters.forEach { m ->
                    Column(
                        modifier = Modifier.weight(1f),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Box(
                            modifier = Modifier.size(64.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Canvas(modifier = Modifier.fillMaxSize()) {
                                val strokePx = 6.5.dp.toPx()
                                val pad = strokePx / 2f
                                val arcSize = Size(size.width - strokePx, size.height - strokePx)
                                drawArc(
                                    color = m.colorStart.copy(alpha = 0.14f),
                                    startAngle = 0f,
                                    sweepAngle = 360f,
                                    useCenter = false,
                                    style = Stroke(width = strokePx, cap = StrokeCap.Round),
                                    topLeft = Offset(pad, pad),
                                    size = arcSize
                                )
                                drawArc(
                                    brush = Brush.sweepGradient(listOf(m.colorStart, m.colorEnd, m.colorStart)),
                                    startAngle = -90f,
                                    sweepAngle = m.progress.coerceIn(0.05f, 1f) * 360f,
                                    useCenter = false,
                                    style = Stroke(width = strokePx, cap = StrokeCap.Round),
                                    topLeft = Offset(pad, pad),
                                    size = arcSize
                                )
                            }
                            Text(
                                text = m.displayValue,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = OnSurface
                            )
                        }
                        Text(
                            text = m.label,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = TextSecondary,
                            textAlign = TextAlign.Center,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}

/**
 * Clean Pill Status Badge matching Aurora Web Pill styling.
 */
@Composable
fun AuroraStatusBadge(
    text: String,
    color: Color,
    darkSurface: Boolean = false,
    showDot: Boolean = false
) {
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = if (darkSurface) color.copy(alpha = 0.22f) else color.copy(alpha = 0.12f),
        border = BorderStroke(
            width = 1.dp,
            color = if (darkSurface) color.copy(alpha = 0.45f) else color.copy(alpha = 0.24f)
        )
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            if (showDot) {
                Box(
                    modifier = Modifier
                        .size(6.dp)
                        .clip(CircleShape)
                        .background(color)
                )
            }
            Text(
                text = text,
                fontSize = 9.5.sp,
                fontWeight = FontWeight.Bold,
                color = if (darkSurface) Color.White else color,
                maxLines = 1
            )
        }
    }
}

/**
 * Horizontal Pill Filter Bar used across dashboards, shifts, transactions, and reports.
 */
@Composable
fun AuroraPillFilterRow(
    items: List<String>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        items.forEachIndexed { index, label ->
            val selected = index == selectedIndex
            val bgColor by animateColorAsState(
                targetValue = if (selected) AuroraNavy else Color.White,
                label = "pillBg"
            )
            val textColor by animateColorAsState(
                targetValue = if (selected) Color.White else TextSecondary,
                label = "pillText"
            )
            Surface(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .clickable { onSelect(index) },
                shape = RoundedCornerShape(999.dp),
                color = bgColor,
                border = BorderStroke(1.dp, if (selected) AuroraNavy else AuroraBorder)
            ) {
                Text(
                    text = label,
                    fontSize = 12.sp,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                    color = textColor,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                    maxLines = 1
                )
            }
        }
    }
}

/**
 * Frosted Pearl Search Input Field matching AlphaChurch top search pill.
 */
@Composable
fun AuroraSearchField(
    query: String,
    onQueryChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier
) {
    OutlinedTextField(
        value = query,
        onValueChange = onQueryChange,
        placeholder = {
            Text(text = placeholder, fontSize = 13.sp, color = TextTertiary)
        },
        leadingIcon = {
            Icon(
                imageVector = Icons.Rounded.Search,
                contentDescription = "Search",
                tint = AuroraBlue,
                modifier = Modifier.size(20.dp)
            )
        },
        trailingIcon = {
            if (query.isNotEmpty()) {
                IconButton(onClick = { onQueryChange("") }) {
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Clear",
                        tint = TextSecondary,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        },
        singleLine = true,
        shape = RoundedCornerShape(999.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = Color.White,
            unfocusedContainerColor = Color(0xFFF5F8FD),
            focusedBorderColor = AuroraBlue,
            unfocusedBorderColor = AuroraBorder,
            focusedTextColor = OnSurface,
            unfocusedTextColor = OnSurface
        ),
        modifier = modifier.fillMaxWidth()
    )
}

/**
 * Crisp Section Header with left Aurora indicator bar and optional action pill.
 */
@Composable
fun AuroraSectionTitle(
    title: String,
    subtitle: String? = null,
    actionLabel: String? = null,
    onActionClick: (() -> Unit)? = null
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Box(
                modifier = Modifier
                    .width(4.dp)
                    .height(20.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(Brush.verticalGradient(listOf(AuroraBlue, AuroraEmerald)))
            )
            Column {
                Text(
                    text = title,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    color = OnSurface
                )
                if (!subtitle.isNullOrBlank()) {
                    Text(text = subtitle, fontSize = 11.sp, color = TextSecondary)
                }
            }
        }
        if (!actionLabel.isNullOrBlank() && onActionClick != null) {
            Surface(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .clickable { onActionClick() },
                shape = RoundedCornerShape(999.dp),
                color = AuroraSoftBlue,
                border = BorderStroke(1.dp, AuroraBorderBlue)
            ) {
                Text(
                    text = actionLabel,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = AuroraBlue,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                )
            }
        }
    }
}

@Composable
fun AuroraCircularGauge(
    progress: Float,
    color: Color,
    centerText: String,
    modifier: Modifier = Modifier,
    size: Dp = 64.dp,
    strokeWidth: Dp = 7.dp
) {
    val clamped = progress.coerceIn(0f, 1f)
    Box(modifier = modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val strokePx = strokeWidth.toPx()
            drawArc(
                color = color.copy(alpha = 0.14f),
                startAngle = -90f,
                sweepAngle = 360f,
                useCenter = false,
                style = Stroke(width = strokePx, cap = StrokeCap.Round),
                topLeft = Offset(strokePx / 2f, strokePx / 2f),
                size = Size(this.size.width - strokePx, this.size.height - strokePx)
            )
            drawArc(
                color = color,
                startAngle = -90f,
                sweepAngle = 360f * clamped,
                useCenter = false,
                style = Stroke(width = strokePx, cap = StrokeCap.Round),
                topLeft = Offset(strokePx / 2f, strokePx / 2f),
                size = Size(this.size.width - strokePx, this.size.height - strokePx)
            )
        }
        Text(text = centerText, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = OnSurface)
    }
}

/**
 * Custom painted Vector Forecourt Dispenser Pump Graphic (sleek crown, digital LCD screen,
 * flexible fueling hose + nozzle holster, and liquid drop core).
 */
@Composable
fun ForecourtPumpVectorGraphic(
    bodyColor: Color,
    accentColor: Color,
    isSelected: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 24.dp
) {
    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height

        // Base plinth
        drawRoundRect(
            color = bodyColor.copy(alpha = 0.92f),
            topLeft = Offset(w * 0.16f, h * 0.84f),
            size = Size(w * 0.54f, h * 0.12f),
            cornerRadius = androidx.compose.ui.geometry.CornerRadius(w * 0.06f, w * 0.06f)
        )

        // Main dispenser cabinet body
        drawRoundRect(
            color = bodyColor,
            topLeft = Offset(w * 0.20f, h * 0.14f),
            size = Size(w * 0.46f, h * 0.72f),
            cornerRadius = androidx.compose.ui.geometry.CornerRadius(w * 0.10f, w * 0.10f)
        )

        // Top dispenser crown highlight bar
        drawRoundRect(
            color = accentColor.copy(alpha = 0.95f),
            topLeft = Offset(w * 0.25f, h * 0.18f),
            size = Size(w * 0.36f, h * 0.08f),
            cornerRadius = androidx.compose.ui.geometry.CornerRadius(w * 0.04f, w * 0.04f)
        )

        // Backlit LCD display screen
        drawRoundRect(
            color = if (isSelected) Color(0xFF071B45) else Color(0xFF0F294A),
            topLeft = Offset(w * 0.26f, h * 0.30f),
            size = Size(w * 0.34f, h * 0.22f),
            cornerRadius = androidx.compose.ui.geometry.CornerRadius(w * 0.05f, w * 0.05f)
        )

        // Illuminated digital meter lines inside LCD
        drawLine(
            color = accentColor,
            start = Offset(w * 0.31f, h * 0.37f),
            end = Offset(w * 0.54f, h * 0.37f),
            strokeWidth = w * 0.05f,
            cap = StrokeCap.Round
        )
        drawLine(
            color = Color(0xFF67E8F9),
            start = Offset(w * 0.31f, h * 0.45f),
            end = Offset(w * 0.47f, h * 0.45f),
            strokeWidth = w * 0.04f,
            cap = StrokeCap.Round
        )

        // Center droplet emblem on lower cabinet
        val dropPath = Path().apply {
            moveTo(w * 0.43f, h * 0.60f)
            cubicTo(w * 0.52f, h * 0.69f, w * 0.51f, h * 0.78f, w * 0.43f, h * 0.78f)
            cubicTo(w * 0.35f, h * 0.78f, w * 0.34f, h * 0.69f, w * 0.43f, h * 0.60f)
            close()
        }
        drawPath(path = dropPath, color = accentColor.copy(alpha = 0.90f))

        // Flexible curved fuel hose + nozzle spout on right
        val hosePath = Path().apply {
            moveTo(w * 0.66f, h * 0.34f)
            cubicTo(w * 0.86f, h * 0.34f, w * 0.88f, h * 0.54f, w * 0.84f, h * 0.70f)
            cubicTo(w * 0.81f, h * 0.79f, w * 0.72f, h * 0.78f, w * 0.73f, h * 0.66f)
            lineTo(w * 0.73f, h * 0.25f)
        }
        drawPath(
            path = hosePath,
            color = bodyColor.copy(alpha = 0.96f),
            style = Stroke(width = w * 0.075f, cap = StrokeCap.Round)
        )
        // Nozzle gun tip
        drawLine(
            color = accentColor,
            start = Offset(w * 0.73f, h * 0.26f),
            end = Offset(w * 0.84f, h * 0.17f),
            strokeWidth = w * 0.085f,
            cap = StrokeCap.Round
        )
    }
}

/**
 * Shared Super-Ultra AlphaChurch Orb Dispenser Tile used across Start Shift & Shift Management.
 */
@Composable
fun SuperPumpOrbTile(
    pumpName: String,
    index: Int,
    isSelected: Boolean,
    isBusy: Boolean = false,
    subtitle: String? = null,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val paletteOrder = listOf(
        ChurchOrbVariant.BLUE,
        ChurchOrbVariant.EMERALD,
        ChurchOrbVariant.PURPLE,
        ChurchOrbVariant.CYAN,
        ChurchOrbVariant.AMBER
    )
    val variant = paletteOrder[index % paletteOrder.size]
    val style = styleFor(variant)

    Surface(
        modifier = modifier
            .shadow(
                elevation = if (isSelected) 12.dp else 4.dp,
                shape = RoundedCornerShape(18.dp),
                spotColor = if (isSelected) AuroraEmerald.copy(alpha = 0.35f) else style.shadowColor.copy(alpha = 0.16f)
            )
            .clip(RoundedCornerShape(18.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(18.dp),
        color = Color.Transparent,
        border = BorderStroke(
            width = if (isSelected) 1.8.dp else 1.dp,
            color = if (isSelected) AuroraMint else style.cardBorder
        )
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(
                    if (isSelected) {
                        Brush.linearGradient(listOf(AuroraNavyDark, AuroraNavy, AuroraBlue))
                    } else {
                        Brush.verticalGradient(listOf(style.cardTop, style.cardBottom))
                    }
                )
        ) {
            // Subtle AlphaChurch ambient corner radial glow
            Canvas(modifier = Modifier.matchParentSize()) {
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            if (isSelected) AuroraMint.copy(alpha = 0.26f) else style.orbLight.copy(alpha = 0.32f),
                            Color.Transparent
                        ),
                        center = Offset(size.width * 0.9f, size.height * 0.1f),
                        radius = size.width * 0.65f
                    ),
                    center = Offset(size.width * 0.9f, size.height * 0.1f),
                    radius = size.width * 0.65f
                )
            }

            // Top-right selection checkmark / busy beacon
            if (isSelected) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(7.dp)
                        .size(18.dp)
                        .clip(CircleShape)
                        .background(Brush.linearGradient(listOf(AuroraEmerald, AuroraMint))),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Check,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(12.dp)
                    )
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(7.dp)
            ) {
                // 3D Glossy Orbital Dispenser Sphere
                Box(
                    modifier = Modifier
                        .size(46.dp)
                        .shadow(
                            elevation = if (isSelected) 10.dp else 6.dp,
                            shape = RoundedCornerShape(15.dp),
                            spotColor = style.shadowColor.copy(alpha = 0.45f)
                        )
                        .clip(RoundedCornerShape(15.dp))
                        .background(
                            Brush.linearGradient(
                                if (isSelected) {
                                    listOf(AuroraMint, AuroraEmerald, Color(0xFF047857))
                                } else {
                                    listOf(style.orbLight, style.orbMid, style.orbDeep)
                                }
                            )
                        )
                        .border(1.dp, Color.White.copy(alpha = 0.5f), RoundedCornerShape(15.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    ForecourtPumpVectorGraphic(
                        bodyColor = Color.White,
                        accentColor = if (isSelected) Color(0xFFFDE047) else style.orbLight,
                        isSelected = isSelected,
                        size = 26.dp
                    )
                }

                Text(
                    text = pumpName,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = if (isSelected) Color.White else AuroraNavy,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    textAlign = TextAlign.Center
                )

                if (!subtitle.isNullOrBlank()) {
                    Text(
                        text = subtitle,
                        fontSize = 8.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (isSelected) Color(0xFFBFDBFE) else Color(0xFF64748B),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        textAlign = TextAlign.Center
                    )
                }

                // Micro status pill
                Surface(
                    shape = RoundedCornerShape(50),
                    color = when {
                        isSelected -> AuroraMint.copy(alpha = 0.25f)
                        isBusy -> AuroraSoftEmerald
                        else -> style.pillBg
                    },
                    border = BorderStroke(
                        0.8.dp,
                        when {
                            isSelected -> AuroraMint
                            isBusy -> Color(0xFFA7F3D0)
                            else -> style.pillBorder
                        }
                    )
                ) {
                    Text(
                        text = when {
                            isSelected -> "SELECTED"
                            isBusy -> "ACTIVE"
                            !subtitle.isNullOrBlank() -> subtitle
                            else -> "READY"
                        },
                        fontSize = 8.sp,
                        fontWeight = FontWeight.Black,
                        letterSpacing = 0.4.sp,
                        color = when {
                            isSelected -> Color(0xFFA7F3D0)
                            isBusy -> AuroraEmerald
                            else -> style.pillText
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                    )
                }
            }
        }
    }
}

/**
 * Shared AlphaChurch Glowing Shift Definition Card (Day Shift Sun Orb / Night Shift Moon Orb).
 */
@Composable
fun SuperShiftTypeTile(
    shiftName: String,
    timeWindow: String?,
    isSelected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val isNight = shiftName.contains("night", ignoreCase = true)
    val style = styleFor(if (isNight) ChurchOrbVariant.PURPLE else ChurchOrbVariant.AMBER)

    Surface(
        modifier = modifier
            .shadow(
                elevation = if (isSelected) 10.dp else 3.dp,
                shape = RoundedCornerShape(18.dp),
                spotColor = if (isSelected) style.shadowColor.copy(alpha = 0.35f) else AuroraNavy.copy(alpha = 0.08f)
            )
            .clip(RoundedCornerShape(18.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(18.dp),
        color = Color.Transparent,
        border = BorderStroke(
            width = if (isSelected) 1.8.dp else 1.dp,
            color = if (isSelected) {
                if (isNight) Color(0xFFA78BFA) else AuroraAmberBright
            } else {
                style.cardBorder
            }
        )
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(
                    if (isSelected) {
                        Brush.linearGradient(
                            if (isNight) listOf(AuroraNavyDark, AuroraNavy, AuroraViolet)
                            else listOf(AuroraNavyDark, AuroraNavy, AuroraAmber)
                        )
                    } else {
                        Brush.verticalGradient(listOf(style.cardTop, style.cardBottom))
                    }
                )
                .padding(horizontal = 12.dp, vertical = 12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(13.dp))
                        .background(
                            Brush.linearGradient(
                                if (isSelected) listOf(style.orbLight, style.orbMid)
                                else listOf(style.orbLight, style.orbMid, style.orbDeep)
                            )
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = if (isNight) Icons.Rounded.DarkMode else Icons.Rounded.WbSunny,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(21.dp)
                    )
                }

                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = shiftName,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.sp,
                        color = if (isSelected) Color.White else AuroraNavy,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (!timeWindow.isNullOrBlank()) {
                        Text(
                            text = timeWindow,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (isSelected) Color(0xFFDBEAFE) else TextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                if (isSelected) {
                    Icon(
                        imageVector = Icons.Rounded.CheckCircle,
                        contentDescription = null,
                        tint = if (isNight) Color(0xFFC4B5FD) else Color(0xFFFDE047),
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        }
    }
}
