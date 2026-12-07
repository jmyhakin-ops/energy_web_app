package com.energyapp.ui.screens.login

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import com.energyapp.ui.components.*
import com.energyapp.ui.theme.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.ui.components.ErrorDialog
import com.energyapp.ui.components.LoadingDialog
import java.util.*

/**
 * World-Class Enterprise Forecourt Petroleum POS Terminal
 * Inspired by leading Shell UK / Vivo Energy / Rubis Kenya Forecourt Systems
 * Engineered for fast pump attendants and high-security management access.
 */
@Composable
fun LoginScreen(
    viewModel: LoginViewModel,
    onLoginSuccess: (String) -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    var showPassword by remember { mutableStateOf(false) }
    val focusManager = LocalFocusManager.current
    val scrollState = rememberScrollState()

    LaunchedEffect(uiState.isSuccess) {
        if (uiState.isSuccess && uiState.user != null) {
            val roleName = uiState.user?.roleName ?: "Unknown"
            onLoginSuccess(roleName)
        }
    }

    // Time & Live Forecourt Shift Detection
    val calendar = remember { Calendar.getInstance() }
    val currentHour = remember { calendar.get(Calendar.HOUR_OF_DAY) }
    val isDayShift = currentHour in 6..17
    val shiftLabel = if (isDayShift) "DAY SHIFT (06:00 - 18:00)" else "NIGHT SHIFT (18:00 - 06:00)"

    // Aurora Ultra Palette (Deep Royal Navy Canopy + Pearl-Blue Canvas + Emerald/Blue Accents)
    val canopyGreen = AuroraNavy
    val canopyDark = AuroraNavyDark
    val accentEmerald = AuroraBlue
    val vibrantGreen = AuroraMint
    val epraGold = AuroraAmberBright
    val forecourtSlate = OnSurface
    val textPrimary = OnBackground
    val textMuted = TextSecondary
    val cardBackground = AuroraCardWhite
    val screenBackground = AuroraBgMid
    val borderLight = AuroraBorder

    AuroraScreenCanvas {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding()
        ) {
            // EXACT AlphaChurch Floating Pearl-White Navbar Card crowned with Emerald/Navy Aurora Ribbon Wave
            AuroraTopBanner(
                title = "ALPHA ENERGY",
                subtitle = if (isDayShift) "☀️ Day Shift • Forecourt POS" else "🌙 Night Shift • Forecourt POS",
                badgeText = "eTIMS LIVE",
                badgeColor = AuroraEmerald,
                extraContent = {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = Color(0xFFFFFBEB),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFFDE68A))
                        ) {
                            Text(
                                text = "PMS SUPER",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFB45309),
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = Color(0xFFECFDF5),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFA7F3D0))
                        ) {
                            Text(
                                text = "AGO DIESEL",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF047857),
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = Color(0xFFEFF6FF),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFBFDBFE))
                        ) {
                            Text(
                                text = "IK KERO",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF1D4ED8),
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }
                    }
                }
            )

        // ══════════════════════════════════════════════════════════════════
        // 2. MAIN INTERACTIVE TERMINAL BODY (COMPACT & RESPONSIVE)
        // ══════════════════════════════════════════════════════════════════
        Column(
            modifier = Modifier
                .fillMaxSize()
                .weight(1f)
                .verticalScroll(scrollState)
                .padding(horizontal = 14.dp, vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // EXACT AlphaChurch Interactive Workspace Switcher Capsule (#F4F8FF)
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = Color(0xFFF4F8FF),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE2E8F0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(6.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = "ENTER FORECOURT AS",
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 0.8.sp,
                            color = TextTertiary,
                            modifier = Modifier.padding(horizontal = 4.dp)
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            ModeTabButton(
                                title = "Attendant Quick PIN",
                                icon = Icons.Rounded.FlashOn,
                                isSelected = uiState.isAttendantMode,
                                activeColor = AuroraEmerald,
                                modifier = Modifier.weight(1f),
                                onClick = {
                                    if (!uiState.isAttendantMode) viewModel.toggleLoginMode()
                                }
                            )
                            ModeTabButton(
                                title = "Station Management",
                                icon = Icons.Rounded.AdminPanelSettings,
                                isSelected = !uiState.isAttendantMode,
                                activeColor = AuroraNavy,
                                modifier = Modifier.weight(1f),
                                onClick = {
                                    if (uiState.isAttendantMode) viewModel.toggleLoginMode()
                                }
                            )
                        }
                    }
                }

                // EXACT AlphaChurch Crystal Frosted Sign-In Card
                Surface(
                    shape = RoundedCornerShape(28.dp),
                    color = Color.White,
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color.White),
                    shadowElevation = 10.dp,
                    modifier = Modifier
                        .fillMaxWidth()
                        .shadow(
                            elevation = 16.dp,
                            shape = RoundedCornerShape(28.dp),
                            spotColor = Color(0xFF0F285A).copy(alpha = 0.14f)
                        )
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 14.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        // AlphaChurch Crest Card Header Strip
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(40.dp)
                                        .clip(RoundedCornerShape(14.dp))
                                        .background(
                                            Brush.linearGradient(
                                                if (uiState.isAttendantMode)
                                                    listOf(AuroraEmerald, AuroraCyan, AuroraNavy)
                                                else
                                                    listOf(AuroraNavy, AuroraBlue, AuroraIndigo)
                                            )
                                        ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = if (uiState.isAttendantMode) Icons.Rounded.Shield else Icons.Rounded.Security,
                                        contentDescription = null,
                                        tint = Color(0xFFFDE68A),
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                                Column {
                                    Text(
                                        text = if (uiState.isAttendantMode) "Attendant PIN Sign In" else "Station Admin Sign In",
                                        fontSize = 15.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = OnSurface
                                    )
                                    Text(
                                        text = if (uiState.isAttendantMode) "Tap 4-digit dispenser PIN" else "Authorized manager credentials",
                                        fontSize = 11.sp,
                                        color = TextSecondary
                                    )
                                }
                            }
                            AuroraStatusBadge(
                                text = "v3.5 Ultra",
                                color = AuroraEmerald
                            )
                        }

                        HorizontalDivider(color = Color(0xFFF1F5F9), thickness = 1.dp)
                        Spacer(modifier = Modifier.height(10.dp))

                        if (uiState.isAttendantMode) {
                            // ──────────────────────────────────────────────────
                            // ATTENDANT QUICK PIN ACCESS
                            // ──────────────────────────────────────────────────
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.padding(bottom = 2.dp)
                            ) {
                                Surface(
                                    shape = CircleShape,
                                    color = Color(0xFFECFDF5),
                                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFA7F3D0)),
                                    modifier = Modifier.size(28.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = Icons.Rounded.Person,
                                            contentDescription = null,
                                            tint = accentEmerald,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                }
                                Column {
                                    Text(
                                        text = "FORECOURT ATTENDANT SHIFT SIGN-IN",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = forecourtSlate,
                                        letterSpacing = 0.5.sp
                                    )
                                    Text(
                                        text = "Enter 4-digit PIN to open pump dispenser session",
                                        fontSize = 10.sp,
                                        color = textMuted
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(6.dp))

                            // 4-Digit Biometric Security Rings
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(16.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.padding(vertical = 4.dp)
                            ) {
                                for (i in 0 until 4) {
                                    val isFilled = i < uiState.pin.length
                                    Box(
                                        modifier = Modifier
                                            .size(34.dp)
                                            .clip(CircleShape)
                                            .background(
                                                if (isFilled) {
                                                    Brush.radialGradient(
                                                        listOf(Color(0xFF34D399), accentEmerald)
                                                    )
                                                } else {
                                                    Brush.radialGradient(
                                                        listOf(Color(0xFFF8FAFC), Color(0xFFF1F5F9))
                                                    )
                                                }
                                            )
                                            .border(
                                                width = if (isFilled) 2.dp else 1.5.dp,
                                                color = if (isFilled) vibrantGreen else Color(0xFFCBD5E1),
                                                shape = CircleShape
                                            ),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        if (isFilled) {
                                            Box(
                                                modifier = Modifier
                                                    .size(10.dp)
                                                    .background(Color.White, CircleShape)
                                            )
                                        }
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(8.dp))

                            // Tactile Proportional Keypad (Fits 100% on Galaxy A16 / handheld POS)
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
                                                        "C" -> {
                                                            if (uiState.pin.isNotEmpty()) {
                                                                viewModel.onPinChange("")
                                                            }
                                                        }
                                                        "⌫" -> {
                                                            if (uiState.pin.isNotEmpty()) {
                                                                viewModel.onPinChange(uiState.pin.dropLast(1))
                                                            }
                                                        }
                                                        else -> {
                                                            if (uiState.pin.length < 4) {
                                                                val nextPin = uiState.pin + key
                                                                viewModel.onPinChange(nextPin)
                                                                if (nextPin.length == 4) {
                                                                    viewModel.loginWithPin()
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            )
                                        }
                                    }
                                }
                            }

                        } else {
                            // ──────────────────────────────────────────────────
                            // STATION MANAGEMENT & SUPERVISOR LOGIN
                            // ──────────────────────────────────────────────────
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.padding(bottom = 6.dp)
                            ) {
                                Surface(
                                    shape = CircleShape,
                                    color = Color(0xFFEFF6FF),
                                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFBFDBFE)),
                                    modifier = Modifier.size(28.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = Icons.Rounded.Security,
                                            contentDescription = null,
                                            tint = Color(0xFF2563EB),
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                }
                                Column {
                                    Text(
                                        text = "STATION SUPERVISOR & AUDIT ACCESS",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = forecourtSlate,
                                        letterSpacing = 0.5.sp
                                    )
                                    Text(
                                        text = "Authorized manager credentials for shift close & reports",
                                        fontSize = 10.sp,
                                        color = textMuted
                                    )
                                }
                            }

                            Column(
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 4.dp)
                            ) {
                                // Username
                                OutlinedTextField(
                                    value = uiState.username,
                                    onValueChange = viewModel::onUsernameChange,
                                    label = { Text("Staff Username", fontSize = 12.sp) },
                                    placeholder = { Text("e.g. admin or supervisor", fontSize = 12.sp) },
                                    leadingIcon = {
                                        Icon(
                                            Icons.Rounded.Person,
                                            contentDescription = null,
                                            tint = canopyGreen,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(12.dp),
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = accentEmerald,
                                        unfocusedBorderColor = borderLight,
                                        focusedContainerColor = Color(0xFFF8FAFC),
                                        unfocusedContainerColor = Color(0xFFF8FAFC)
                                    )
                                )

                                // Password
                                OutlinedTextField(
                                    value = uiState.password,
                                    onValueChange = viewModel::onPasswordChange,
                                    label = { Text("Password", fontSize = 12.sp) },
                                    placeholder = { Text("Enter station password", fontSize = 12.sp) },
                                    leadingIcon = {
                                        Icon(
                                            Icons.Rounded.Lock,
                                            contentDescription = null,
                                            tint = canopyGreen,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    },
                                    trailingIcon = {
                                        IconButton(onClick = { showPassword = !showPassword }) {
                                            Icon(
                                                imageVector = if (showPassword) Icons.Filled.Visibility else Icons.Filled.VisibilityOff,
                                                contentDescription = null,
                                                tint = textMuted,
                                                modifier = Modifier.size(20.dp)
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
                                        focusedBorderColor = accentEmerald,
                                        unfocusedBorderColor = borderLight,
                                        focusedContainerColor = Color(0xFFF8FAFC),
                                        unfocusedContainerColor = Color(0xFFF8FAFC)
                                    )
                                )

                                // Authorize Button (Glossy AlphaChurch Gradient Pill)
                                AuroraPillButton(
                                    text = "Authorize Forecourt Session",
                                    icon = Icons.Rounded.CheckCircle,
                                    enabled = !uiState.isLoading && uiState.username.isNotEmpty() && uiState.password.isNotEmpty(),
                                    isLoading = uiState.isLoading,
                                    gradientColors = listOf(AuroraEmerald, AuroraBlue, AuroraNavy),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 4.dp),
                                    onClick = {
                                        focusManager.clearFocus()
                                        viewModel.login()
                                    }
                                )
                            }
                        }
                    }
                }
            }

            // ══════════════════════════════════════════════════════════════════
            // 3. ALPHACHURCH FEATURE PILL CARDS & FOOTER
            // ══════════════════════════════════════════════════════════════════
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = Color(0xFFECFDF5),
                        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFA7F3D0)),
                        modifier = Modifier.weight(1f)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Rounded.Wifi, null, tint = AuroraEmerald, modifier = Modifier.size(15.dp))
                            Text(
                                text = "M-Pesa STK & Till Live",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF065F46),
                                maxLines = 1
                            )
                        }
                    }
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = Color(0xFFEFF6FF),
                        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFBFDBFE)),
                        modifier = Modifier.weight(1f)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Rounded.VerifiedUser, null, tint = AuroraBlue, modifier = Modifier.size(15.dp))
                            Text(
                                text = "Support: 0720316175",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = AuroraNavy,
                                maxLines = 1
                            )
                        }
                    }
                }

                Text(
                    text = "Alpha Energy Forecourt POS v3.5 · Kenya Fuel Retail Network",
                    fontSize = 9.sp,
                    color = textMuted,
                    textAlign = TextAlign.Center
                )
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
                .padding(vertical = 7.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (isSelected) Color.White else Color(0xFF475569),
                modifier = Modifier.size(15.dp)
            )
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = title,
                fontSize = 11.5.sp,
                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.SemiBold,
                color = if (isSelected) Color.White else Color(0xFF475569)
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
            .height(48.dp)
            .shadow(
                elevation = 1.dp,
                shape = RoundedCornerShape(11.dp),
                spotColor = Color(0x1F0F172A)
            ),
        shape = RoundedCornerShape(11.dp),
        color = surfaceColor,
        border = androidx.compose.foundation.BorderStroke(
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
                    fontSize = if (isClear) 15.sp else 19.sp,
                    fontWeight = FontWeight.Bold,
                    color = textColor
                )
                if (subLetters.isNotEmpty()) {
                    Text(
                        text = subLetters,
                        fontSize = 7.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFF94A3B8),
                        letterSpacing = 0.5.sp
                    )
                }
            }
        }
    }
}

/**
 * Fuel Product Grade Chip
 */
@Composable
fun FuelTag(name: String, color: Color) {
    Surface(
        shape = RoundedCornerShape(4.dp),
        color = color.copy(alpha = 0.18f),
        border = androidx.compose.foundation.BorderStroke(0.7.dp, color.copy(alpha = 0.45f))
    ) {
        Text(
            text = name,
            fontSize = 8.5.sp,
            fontWeight = FontWeight.ExtraBold,
            color = color,
            modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.5.dp)
        )
    }
}
