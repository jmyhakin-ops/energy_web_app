package com.energyapp.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.R

/**
 * Light White -> Soft Sky-Blue Pearl screen background shared across AlphaPlus POS screens.
 */
@Composable
fun AlphaPlusPearlBackground(
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        Color.White,
                        Color(0xFFF3F8FF),
                        Color(0xFFEAF3FE)
                    )
                )
            ),
        content = content
    )
}

/**
 * Signature glossy horizontal-gradient bottom wave accent matching Record Sale & POS cards.
 */
@Composable
fun AlphaPlusBottomWaveCanvas(
    modifier: Modifier = Modifier,
    height: Dp = 14.dp,
    colors: List<Color> = listOf(
        Color(0xFFE0F2FE),
        Color(0xFF93C5FD),
        Color(0xFF3B82F6),
        Color(0xFF1D4ED8)
    )
) {
    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
    ) {
        val w = size.width
        val h = size.height
        val wavePath = Path().apply {
            moveTo(0f, h * 0.78f)
            cubicTo(w * 0.35f, h * 0.45f, w * 0.65f, h * 0.15f, w, h * 0.55f)
            lineTo(w, h)
            lineTo(0f, h)
            close()
        }
        drawPath(
            path = wavePath,
            brush = Brush.horizontalGradient(colors)
        )
    }
}

/**
 * AlphaPlus Fuel Station Canopy Header with daytime petrol station illustration,
 * signature blue bottom curve wave, 3D fuel nozzle emblem, and top utility slots.
 */
@Composable
fun AlphaPlusCanopyHeader(
    topLeftSlot: @Composable BoxScope.() -> Unit = {},
    topCenterBadge: @Composable BoxScope.() -> Unit = {}
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color.White)
            .statusBarsPadding()
    ) {
        // Right-aligned daytime AlphaPlus Petrol Station Canopy artwork
        Image(
            painter = painterResource(id = R.drawable.alphaplus_station_canopy),
            contentDescription = "AlphaPlus Station Canopy",
            contentScale = ContentScale.FillWidth,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .fillMaxWidth(0.50f)
                .height(86.dp)
                .padding(bottom = 2.dp)
        )

        // Smooth blue bottom curve wave sweeping across the header base
        Canvas(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .height(22.dp)
        ) {
            val w = size.width
            val h = size.height
            val wavePath = Path().apply {
                moveTo(0f, h * 0.72f)
                cubicTo(w * 0.28f, h * 0.10f, w * 0.62f, h * 0.56f, w, h * 0.25f)
                lineTo(w, h)
                lineTo(0f, h)
                close()
            }
            drawPath(
                path = wavePath,
                brush = Brush.horizontalGradient(
                    colors = listOf(
                        Color(0xFF0A4FD3),
                        Color(0xFF2563EB),
                        Color(0xFF38BDF8),
                        Color(0xFF1D4ED8)
                    )
                )
            )
            val glossLine = Path().apply {
                moveTo(0f, h * 0.80f)
                cubicTo(w * 0.30f, h * 0.28f, w * 0.65f, h * 0.68f, w, h * 0.42f)
            }
            drawPath(
                path = glossLine,
                color = Color(0xFF93C5FD).copy(alpha = 0.55f),
                style = Stroke(width = 2.5f)
            )
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 10.dp, end = 10.dp, top = 4.dp, bottom = 10.dp)
        ) {
            Box(modifier = Modifier.fillMaxWidth()) {
                Box(modifier = Modifier.align(Alignment.CenterStart), content = topLeftSlot)
                Box(modifier = Modifier.align(Alignment.Center), content = topCenterBadge)
            }

            Spacer(modifier = Modifier.height(4.dp))

            // Brand Lockup Row on left (3D Fuel Nozzle in blue sweep ring + AlphaPlus Fuel Station)
            Row(
                modifier = Modifier.fillMaxWidth(0.58f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Box(
                    modifier = Modifier.size(56.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        drawArc(
                            brush = Brush.sweepGradient(
                                listOf(
                                    Color(0xFF0A3D91),
                                    Color(0xFF1D4ED8),
                                    Color(0xFF38BDF8),
                                    Color(0xFF0A3D91)
                                )
                            ),
                            startAngle = 115f,
                            sweepAngle = 215f,
                            useCenter = false,
                            style = Stroke(width = 7.dp.toPx(), cap = StrokeCap.Round)
                        )
                    }
                    Image(
                        painter = painterResource(id = R.drawable.ic_nozzle_gold),
                        contentDescription = "Fuel Nozzle",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier
                            .size(46.dp)
                            .padding(start = 2.dp)
                    )
                }

                Column(verticalArrangement = Arrangement.spacedBy(0.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = "Alpha",
                            fontSize = 19.sp,
                            fontWeight = FontWeight.Black,
                            fontStyle = FontStyle.Italic,
                            color = Color(0xFF0A224E)
                        )
                        Text(
                            text = "Plus",
                            fontSize = 19.sp,
                            fontWeight = FontWeight.Black,
                            fontStyle = FontStyle.Italic,
                            color = Color(0xFF2563EB)
                        )
                    }
                    Text(
                        text = "Fuel Station",
                        fontSize = 16.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF0F2B5B),
                        lineHeight = 18.sp
                    )
                    Text(
                        text = "Fueling a Better Tomorrow",
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Medium,
                        fontStyle = FontStyle.Italic,
                        color = Color(0xFF1D4ED8),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

/**
 * Green-bordered white status pill centered cleanly at the top of the Canopy Header.
 */
@Composable
fun AlphaPlusHeaderStatusPill(
    text: String,
    leadingIcon: @Composable (() -> Unit)? = null
) {
    Surface(
        shape = RoundedCornerShape(50),
        color = Color.White,
        border = BorderStroke(1.2.dp, Color(0xFF4ADE80)),
        shadowElevation = 2.dp
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 3.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            if (leadingIcon != null) leadingIcon()
            Text(
                text = text,
                fontSize = 12.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color(0xFF15803D),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                letterSpacing = 0.4.sp
            )
        }
    }
}
