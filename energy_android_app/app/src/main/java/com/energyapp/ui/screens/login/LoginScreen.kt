package com.energyapp.ui.screens.login

import android.app.Activity
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import com.energyapp.R
import com.energyapp.ui.components.AuroraTopBanner
import com.energyapp.ui.components.ErrorDialog
import com.energyapp.ui.components.LoadingDialog
import com.energyapp.ui.theme.*
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.*

/**
 * AlphaEnergy Enterprise POS Sign-In Screen
 * Matches the web POS theme: deep PosLoginNavy (#071426) stage, petrol station forecourt artwork
 * framed with Emerald + Gold swoosh arcs, crisp white "Welcome back" card, and flush #060F1E
 * live status taskbar — with both Attendant Quick PIN & Station Management authentication.
 */
@Composable
fun LoginScreen(
    viewModel: LoginViewModel,
    onLoginSuccess: (String) -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    var showPassword by remember { mutableStateOf(false) }
    var showForgotHelp by remember { mutableStateOf(false) }
    val focusManager = LocalFocusManager.current
    val scrollState = rememberScrollState()

    // Live Nairobi clock for flush bottom taskbar
    var clockTime by remember { mutableStateOf("") }
    var clockDate by remember { mutableStateOf("") }
    LaunchedEffect(Unit) {
        val eatTz = TimeZone.getTimeZone("Africa/Nairobi")
        val timeFmt = SimpleDateFormat("hh:mm a", Locale.US).apply { timeZone = eatTz }
        val dateFmt = SimpleDateFormat("EEE, d MMM yyyy", Locale.ENGLISH).apply { timeZone = eatTz }
        while (true) {
            val now = Date()
            clockTime = timeFmt.format(now)
            clockDate = dateFmt.format(now)
            delay(15_000L)
        }
    }

    val isDayShift = remember {
        val hour = Calendar.getInstance(TimeZone.getTimeZone("Africa/Nairobi")).get(Calendar.HOUR_OF_DAY)
        hour in 6..17
    }

    // Status bar blends cleanly into AuroraBgTop curved banner sky; nav bar matches flush #060F1E POS taskbar
    val view = LocalView.current
    if (!view.isInEditMode) {
        DisposableEffect(view) {
            val window = (view.context as? Activity)?.window
            val prevStatusColor = window?.statusBarColor ?: AuroraBgTop.toArgb()
            val prevNavColor = window?.navigationBarColor ?: AuroraBgTop.toArgb()
            val insetsController = window?.let { WindowCompat.getInsetsController(it, view) }
            val prevLightStatus = insetsController?.isAppearanceLightStatusBars ?: true
            val prevLightNav = insetsController?.isAppearanceLightNavigationBars ?: true
            if (window != null) {
                window.statusBarColor = AuroraBgTop.toArgb()
                window.navigationBarColor = PosTaskbarNavy.toArgb()
                insetsController?.isAppearanceLightStatusBars = true
                insetsController?.isAppearanceLightNavigationBars = false
            }
            onDispose {
                if (window != null) {
                    window.statusBarColor = prevStatusColor
                    window.navigationBarColor = prevNavColor
                    insetsController?.isAppearanceLightStatusBars = prevLightStatus
                    insetsController?.isAppearanceLightNavigationBars = prevLightNav
                }
            }
        }
    }

    LaunchedEffect(uiState.isSuccess) {
        if (uiState.isSuccess && uiState.user != null) {
            onLoginSuccess(uiState.user?.roleName ?: "Unknown")
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(PosLoginNavy)
    ) {
        // Background Modern Petrol Station Artwork anchored below the Curved Aurora Top Header
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 86.dp)
                .height(255.dp)
                .align(Alignment.TopCenter)
        ) {
            Image(
                painter = painterResource(id = R.drawable.petrol_station_hero),
                contentDescription = "AlphaEnergy Station Forecourt",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxSize()
                    .align(Alignment.CenterEnd)
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.horizontalGradient(
                            0.0f to PosLoginNavy,
                            0.42f to PosLoginNavy.copy(alpha = 0.88f),
                            0.78f to PosLoginNavy.copy(alpha = 0.48f),
                            1.0f to PosLoginNavy.copy(alpha = 0.72f)
                        )
                    )
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            0.0f to Color.Transparent,
                            0.65f to PosLoginNavy.copy(alpha = 0.35f),
                            1.0f to PosLoginNavy
                        )
                    )
            )
            Canvas(modifier = Modifier.fillMaxSize()) {
                val w = size.width
                val h = size.height
                val goldArc = Path().apply {
                    moveTo(w * 0.42f, -h * 0.1f)
                    cubicTo(w * 0.28f, h * 0.35f, w * 0.42f, h * 0.92f, w * 0.98f, h * 0.88f)
                }
                drawPath(
                    path = goldArc,
                    brush = Brush.linearGradient(listOf(Color(0xFFFBBF24), Color(0xFFD97706))),
                    style = Stroke(width = 16f, cap = StrokeCap.Round)
                )
                val emeraldArc = Path().apply {
                    moveTo(w * 0.47f, -h * 0.12f)
                    cubicTo(w * 0.32f, h * 0.38f, w * 0.48f, h * 0.88f, w * 1.03f, h * 0.72f)
                }
                drawPath(
                    path = emeraldArc,
                    brush = Brush.linearGradient(listOf(AuroraMint, AuroraEmerald, Color(0xFF22C55E))),
                    style = Stroke(width = 24f, cap = StrokeCap.Round)
                )
            }
        }

        Column(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            // ══════════════════════════════════════════════════════════════════
            // 0. MATCHING CURVED AURORA TOP HEADER + ORGANIC WAVE TRANSITION
            // ══════════════════════════════════════════════════════════════════
            Box(modifier = Modifier.fillMaxWidth()) {
                Canvas(modifier = Modifier.matchParentSize()) {
                    val w = size.width
                    val h = size.height
                    val leftY = (h - 14.dp.toPx()).coerceAtLeast(0f)
                    val rightY = (h - 12.dp.toPx()).coerceAtLeast(0f)
                    val ctrlY1 = (h - 24.dp.toPx()).coerceAtLeast(0f)
                    val skyWave = Path().apply {
                        moveTo(0f, 0f)
                        lineTo(w, 0f)
                        lineTo(w, rightY)
                        cubicTo(w * 0.72f, h, w * 0.28f, ctrlY1, 0f, leftY)
                        close()
                    }
                    drawPath(
                        path = skyWave,
                        brush = Brush.verticalGradient(
                            colors = listOf(AuroraBgTop, AuroraBgMid, AuroraBgMid.copy(alpha = 0.96f))
                        )
                    )
                    val waveTrim = Path().apply {
                        moveTo(0f, leftY)
                        cubicTo(w * 0.28f, ctrlY1, w * 0.72f, h, w, rightY)
                    }
                    drawPath(
                        path = waveTrim,
                        brush = Brush.horizontalGradient(
                            listOf(
                                AuroraEmerald.copy(alpha = 0.75f),
                                AuroraMint,
                                Color(0xFFFBBF24).copy(alpha = 0.65f)
                            )
                        ),
                        style = Stroke(width = 2.8.dp.toPx(), cap = StrokeCap.Round)
                    )
                }

                Column(modifier = Modifier.fillMaxWidth()) {
                    AuroraTopBanner(
                        title = "ALPHA ENERGY",
                        subtitle = if (isDayShift) "☀️ Day Shift • Forecourt POS" else "🌙 Night Shift • Forecourt POS",
                        badgeText = "eTIMS LIVE",
                        badgeColor = AuroraEmerald,
                        actions = {
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = AuroraSoftEmerald,
                                border = BorderStroke(1.dp, AuroraEmerald.copy(alpha = 0.28f))
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(6.dp)
                                            .clip(CircleShape)
                                            .background(AuroraMint)
                                    )
                                    Text(
                                        text = "C2B Live",
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = AuroraEmerald
                                    )
                                }
                            }
                        }
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                }
            }

            // Main Responsive Scrollable Center Body
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .verticalScroll(scrollState)
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // ══════════════════════════════════════════════════════════════════
                // 1. HERO POS PITCH + FEATURE HIGHLIGHTS (NO METRIC CARDS)
                // ══════════════════════════════════════════════════════════════════
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(24.dp)
                                .clip(RoundedCornerShape(7.dp))
                                .background(
                                    Brush.linearGradient(listOf(Color(0xFF34D399), AuroraMint, AuroraEmerald))
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.LocalGasStation,
                                contentDescription = "AlphaEnergy",
                                tint = PosLoginNavy,
                                modifier = Modifier.size(14.dp)
                            )
                        }
                        Text(
                            text = "ENTERPRISE FUEL POS SYSTEM",
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 1.2.sp,
                            color = AuroraMint
                        )
                    }
                    Text(
                        text = "Everything You Need to Run Your Stations.",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Black,
                        color = Color.White,
                        lineHeight = 22.sp
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        HeroCheckBullet("Pump & Shift Control", Modifier.weight(1f))
                        HeroCheckBullet("Live C2B & Receipts", Modifier.weight(1f))
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        HeroCheckBullet("Tank Dips & Refills", Modifier.weight(1f))
                        HeroCheckBullet("Creditors & Payroll", Modifier.weight(1f))
                    }
                    Text(
                        text = "Smart Stations... Better Tomorrow!",
                        fontSize = 14.5.sp,
                        fontStyle = FontStyle.Italic,
                        fontFamily = FontFamily.Serif,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFF6EE7B7)
                    )
                }

                // ══════════════════════════════════════════════════════════════════
                // 2. CRISP WHITE FLOATING "WELCOME BACK" SIGN-IN CARD
                // ══════════════════════════════════════════════════════════════════
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, Color.White),
                    shadowElevation = 14.dp,
                    modifier = Modifier
                        .fillMaxWidth()
                        .shadow(
                            elevation = 20.dp,
                            shape = RoundedCornerShape(24.dp),
                            spotColor = Color.Black.copy(alpha = 0.45f)
                        )
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 18.dp, vertical = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        // Top SECURE ACCESS Mini Lockup
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(38.dp)
                                    .clip(RoundedCornerShape(11.dp))
                                    .background(Color(0xFF0B1F3B)),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Lock,
                                    contentDescription = null,
                                    tint = Color(0xFF6EE7B7),
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                            Column {
                                Text(
                                    text = "SECURE ACCESS",
                                    fontSize = 9.5.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    letterSpacing = 1.0.sp,
                                    color = AuroraEmerald
                                )
                                Text(
                                    text = "Sign in to your AlphaEnergy account",
                                    fontSize = 11.sp,
                                    color = TextSecondary
                                )
                            }
                        }

                        Column {
                            Text(
                                text = "Welcome back",
                                fontSize = 22.sp,
                                fontWeight = FontWeight.Black,
                                color = OnSurface
                            )
                            Text(
                                text = "Sign in to continue to AlphaEnergy POS",
                                fontSize = 12.sp,
                                color = TextSecondary
                            )
                        }

                        // Compact Role Mode Switcher Pill (Attendant PIN vs Station Management)
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color(0xFFF1F5F9),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(4.dp),
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                ModeTabButton(
                                    title = "Attendant Quick PIN",
                                    icon = Icons.Rounded.FlashOn,
                                    isSelected = uiState.isAttendantMode,
                                    activeColor = AuroraEmerald,
                                    modifier = Modifier.weight(1f),
                                    onClick = { if (!uiState.isAttendantMode) viewModel.toggleLoginMode() }
                                )
                                ModeTabButton(
                                    title = "Management Login",
                                    icon = Icons.Rounded.AdminPanelSettings,
                                    isSelected = !uiState.isAttendantMode,
                                    activeColor = PosButtonNavy,
                                    modifier = Modifier.weight(1f),
                                    onClick = { if (uiState.isAttendantMode) viewModel.toggleLoginMode() }
                                )
                            }
                        }

                        if (uiState.isAttendantMode) {
                            // ── Attendant 4-Digit Quick PIN Flow ──
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = "Enter 4-Digit Attendant PIN",
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = OnSurface
                                )

                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    for (i in 0 until 4) {
                                        val isFilled = i < uiState.pin.length
                                        Box(
                                            modifier = Modifier
                                                .size(32.dp)
                                                .clip(CircleShape)
                                                .background(
                                                    if (isFilled) Brush.radialGradient(listOf(AuroraMint, AuroraEmerald))
                                                    else Brush.radialGradient(listOf(Color(0xFFF8FAFC), Color(0xFFF1F5F9)))
                                                )
                                                .border(
                                                    width = if (isFilled) 2.dp else 1.5.dp,
                                                    color = if (isFilled) AuroraMint else Color(0xFFCBD5E1),
                                                    shape = CircleShape
                                                ),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            if (isFilled) {
                                                Box(
                                                    modifier = Modifier
                                                        .size(9.dp)
                                                        .background(Color.White, CircleShape)
                                                )
                                            }
                                        }
                                    }
                                }

                                val keypadLayout = listOf(
                                    listOf("1", "2", "3"),
                                    listOf("4", "5", "6"),
                                    listOf("7", "8", "9"),
                                    listOf("C", "0", "⌫")
                                )
                                Column(
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    for (row in keypadLayout) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            for (key in row) {
                                                KeypadTouchButton(
                                                    label = key,
                                                    modifier = Modifier.weight(1f),
                                                    enabled = !uiState.isLoading,
                                                    onClick = {
                                                        when (key) {
                                                            "C" -> if (uiState.pin.isNotEmpty()) viewModel.onPinChange("")
                                                            "⌫" -> if (uiState.pin.isNotEmpty()) viewModel.onPinChange(uiState.pin.dropLast(1))
                                                            else -> if (uiState.pin.length < 4) {
                                                                val nextPin = uiState.pin + key
                                                                viewModel.onPinChange(nextPin)
                                                                if (nextPin.length == 4) viewModel.loginWithPin()
                                                            }
                                                        }
                                                    }
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        } else {
                            // ── Username + Password / PIN Flow ──
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                OutlinedTextField(
                                    value = uiState.username,
                                    onValueChange = viewModel::onUsernameChange,
                                    label = { Text("Username", fontSize = 12.sp) },
                                    placeholder = { Text("Enter your username", fontSize = 12.sp) },
                                    leadingIcon = {
                                        Icon(
                                            Icons.Rounded.Person,
                                            contentDescription = null,
                                            tint = TextSecondary,
                                            modifier = Modifier.size(19.dp)
                                        )
                                    },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(12.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = AuroraEmerald,
                                        unfocusedBorderColor = AuroraBorder,
                                        focusedContainerColor = Color.White,
                                        unfocusedContainerColor = Color(0xFFF8FAFC)
                                    )
                                )

                                OutlinedTextField(
                                    value = uiState.password,
                                    onValueChange = viewModel::onPasswordChange,
                                    label = { Text("Password or PIN", fontSize = 12.sp) },
                                    placeholder = { Text("Enter your password or PIN", fontSize = 12.sp) },
                                    leadingIcon = {
                                        Icon(
                                            Icons.Rounded.Lock,
                                            contentDescription = null,
                                            tint = TextSecondary,
                                            modifier = Modifier.size(19.dp)
                                        )
                                    },
                                    trailingIcon = {
                                        IconButton(onClick = { showPassword = !showPassword }) {
                                            Icon(
                                                imageVector = if (showPassword) Icons.Filled.Visibility else Icons.Filled.VisibilityOff,
                                                contentDescription = null,
                                                tint = TextSecondary,
                                                modifier = Modifier.size(19.dp)
                                            )
                                        }
                                    },
                                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                                    keyboardActions = KeyboardActions(onDone = {
                                        focusManager.clearFocus()
                                        if (uiState.username.isNotEmpty() && uiState.password.isNotEmpty()) {
                                            viewModel.login()
                                        }
                                    }),
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(12.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = AuroraEmerald,
                                        unfocusedBorderColor = AuroraBorder,
                                        focusedContainerColor = Color.White,
                                        unfocusedContainerColor = Color(0xFFF8FAFC)
                                    )
                                )

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.End
                                ) {
                                    Text(
                                        text = "Forgot password?",
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = AuroraBlue,
                                        modifier = Modifier
                                            .clickable { showForgotHelp = !showForgotHelp }
                                            .padding(vertical = 2.dp)
                                    )
                                }

                                if (showForgotHelp) {
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = AuroraSoftBlue,
                                        border = BorderStroke(1.dp, AuroraBorderBlue),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text(
                                            text = "Contact Station Manager or Support (+254 720 316 175) to reset credentials.",
                                            fontSize = 11.sp,
                                            color = AuroraNavy,
                                            modifier = Modifier.padding(10.dp)
                                        )
                                    }
                                }

                                Button(
                                    onClick = {
                                        focusManager.clearFocus()
                                        viewModel.login()
                                    },
                                    enabled = !uiState.isLoading && uiState.username.isNotEmpty() && uiState.password.isNotEmpty(),
                                    shape = RoundedCornerShape(14.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = PosButtonNavy,
                                        contentColor = Color.White
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.ArrowForward,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = "Sign In",
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                }
                            }
                        }

                        // Card Security & Footer Line (matching Web Sign-In Card)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.VerifiedUser,
                                contentDescription = null,
                                tint = AuroraEmerald,
                                modifier = Modifier.size(14.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = "Your data is protected and secure",
                                fontSize = 11.sp,
                                color = TextSecondary,
                                fontWeight = FontWeight.Medium
                            )
                        }

                        HorizontalDivider(color = Color(0xFFF1F5F9), thickness = 1.dp)

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "© 2026 AlphaEnergy POS v3.8",
                                fontSize = 10.sp,
                                color = TextTertiary,
                                fontWeight = FontWeight.SemiBold
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(6.dp)
                                        .clip(CircleShape)
                                        .background(AuroraMint)
                                )
                                Text(
                                    text = "Online",
                                    fontSize = 10.sp,
                                    color = AuroraEmerald,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "|",
                                    fontSize = 10.sp,
                                    color = TextTertiary
                                )
                                Text(
                                    text = "Enterprise Ready",
                                    fontSize = 10.sp,
                                    color = TextTertiary,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                }
            }

            // ══════════════════════════════════════════════════════════════════
            // 3. FLUSH DARK BOTTOM POS STATUS TASKBAR (MATCHING WEB TASKBAR)
            // ══════════════════════════════════════════════════════════════════
            Surface(
                color = PosTaskbarNavy,
                border = BorderStroke(0.8.dp, Color.White.copy(alpha = 0.10f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .padding(horizontal = 12.dp, vertical = 9.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(AuroraMint)
                        )
                        Text(
                            text = "${clockTime.ifBlank { "--:--" }} · ${clockDate.ifBlank { "Kenya EAT" }}",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = AuroraMint,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(text = "|", fontSize = 10.sp, color = Color.White.copy(alpha = 0.2f))
                        Icon(
                            imageVector = Icons.Rounded.HeadsetMic,
                            contentDescription = "24/7 Support",
                            tint = Color(0xFF94A3B8),
                            modifier = Modifier.size(13.dp)
                        )
                        Text(
                            text = "24/7",
                            fontSize = 10.sp,
                            color = Color(0xFFCBD5E1),
                            fontWeight = FontWeight.Medium,
                            maxLines = 1
                        )
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Text(
                            text = buildAnnotatedString {
                                withStyle(SpanStyle(color = Color.White, fontWeight = FontWeight.Black)) {
                                    append("Alpha")
                                }
                                withStyle(SpanStyle(color = AuroraMint, fontWeight = FontWeight.Black)) {
                                    append("Energy")
                                }
                            },
                            fontSize = 10.5.sp
                        )
                    }
                }
            }
        }
    }

    if (uiState.isLoading) {
        LoadingDialog(message = "Verifying Forecourt Authorization...")
    }

    if (uiState.error != null) {
        ErrorDialog(
            message = uiState.error!!,
            onDismiss = viewModel::clearError
        )
    }
}

@Composable
private fun HeroCheckBullet(text: String, modifier: Modifier = Modifier) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Box(
            modifier = Modifier
                .size(17.dp)
                .clip(CircleShape)
                .background(AuroraMint.copy(alpha = 0.22f))
                .border(1.dp, AuroraMint.copy(alpha = 0.55f), CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Rounded.Check,
                contentDescription = null,
                tint = AuroraMint,
                modifier = Modifier.size(11.dp)
            )
        }
        Text(
            text = text,
            fontSize = 11.5.sp,
            fontWeight = FontWeight.Bold,
            color = Color(0xFFF1F5F9),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/**
 * Modern Segmented Tab Button
 */
@Composable
fun ModeTabButton(
    title: String,
    icon: ImageVector,
    isSelected: Boolean,
    activeColor: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = if (isSelected) activeColor else Color.Transparent,
        modifier = modifier.clickable { onClick() },
        shadowElevation = if (isSelected) 2.dp else 0.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 8.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (isSelected) Color.White else Color(0xFF475569),
                modifier = Modifier.size(14.dp)
            )
            Spacer(modifier = Modifier.width(5.dp))
            Text(
                text = title,
                fontSize = 11.sp,
                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.SemiBold,
                color = if (isSelected) Color.White else Color(0xFF475569),
                maxLines = 1
            )
        }
    }
}

/**
 * Tactile Ergonomic POS Keypad Button (Calibrated for rapid touchscreen forecourt use)
 */
@Composable
fun KeypadTouchButton(
    label: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onClick: () -> Unit
) {
    val isClear = label == "C"
    val isBackspace = label == "⌫"

    val surfaceColor = when {
        isClear -> Color(0xFFFEF2F2)
        isBackspace -> Color(0xFFF1F5F9)
        else -> Color.White
    }

    val textColor = when {
        isClear -> Color(0xFFDC2626)
        isBackspace -> Color(0xFF334155)
        else -> Color(0xFF0F172A)
    }

    val subLetters = when (label) {
        "2" -> "ABC"
        "3" -> "DEF"
        "4" -> "GHI"
        "5" -> "JKL"
        "6" -> "MNO"
        "7" -> "PQRS"
        "8" -> "TUV"
        "9" -> "WXYZ"
        else -> ""
    }

    Surface(
        modifier = modifier
            .height(46.dp)
            .shadow(
                elevation = 1.dp,
                shape = RoundedCornerShape(11.dp),
                spotColor = Color(0x1F0F172A)
            ),
        shape = RoundedCornerShape(11.dp),
        color = surfaceColor,
        border = BorderStroke(
            1.dp,
            if (isClear) Color(0xFFFECACA) else Color(0xFFE2E8F0)
        ),
        enabled = enabled,
        onClick = onClick
    ) {
        Column(
            modifier = Modifier.fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            if (isBackspace) {
                Icon(
                    imageVector = Icons.Rounded.Backspace,
                    contentDescription = "Backspace",
                    tint = textColor,
                    modifier = Modifier.size(18.dp)
                )
            } else {
                Text(
                    text = label,
                    fontSize = if (isClear) 15.sp else 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = textColor
                )
                if (subLetters.isNotEmpty()) {
                    Text(
                        text = subLetters,
                        fontSize = 7.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFF94A3B8),
                        letterSpacing = 0.5.sp
                    )
                }
            }
        }
    }
}
