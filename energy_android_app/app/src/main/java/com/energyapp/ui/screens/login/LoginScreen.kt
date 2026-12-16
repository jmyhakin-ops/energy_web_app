package com.energyapp.ui.screens.login

import android.app.Activity
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.automirrored.rounded.Login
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
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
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
import com.energyapp.ui.components.AlphaPlusBottomWaveCanvas
import com.energyapp.ui.components.AlphaPlusCanopyHeader
import com.energyapp.ui.components.AlphaPlusHeaderStatusPill
import com.energyapp.ui.components.AlphaPlusPearlBackground
import com.energyapp.ui.components.ErrorDialog
import com.energyapp.ui.components.LoadingDialog
import com.energyapp.ui.screens.attendant.RecordSaleCapsuleButton
import com.energyapp.ui.theme.*
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.*

/**
 * AlphaPlus Fuel Station Enterprise POS Sign-In Screen.
 * Styled to match the Record Sale & Pump Attendant light pearl-blue AlphaPlus theme:
 * - Daytime petrol station canopy header + glossy curved blue bottom wave
 * - Light White -> Soft Sky-Blue canvas
 * - Floating AlphaPlus "Welcome back" card with Quick PIN & Management Login tabs
 * - Signature glossy dark-navy capsule Sign In button & live Nairobi status footer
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

    // Match light white top canopy header and pearl-blue navigation bar of Record Sale
    val view = LocalView.current
    if (!view.isInEditMode) {
        DisposableEffect(view) {
            val window = (view.context as? Activity)?.window
            val prevStatusColor = window?.statusBarColor ?: Color.White.toArgb()
            val prevNavColor = window?.navigationBarColor ?: Color(0xFFEAF3FE).toArgb()
            val insetsController = window?.let { WindowCompat.getInsetsController(it, view) }
            val prevLightStatus = insetsController?.isAppearanceLightStatusBars ?: true
            val prevLightNav = insetsController?.isAppearanceLightNavigationBars ?: true
            if (window != null) {
                window.statusBarColor = Color.White.toArgb()
                window.navigationBarColor = Color.White.toArgb()
                insetsController?.isAppearanceLightStatusBars = true
                insetsController?.isAppearanceLightNavigationBars = true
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

    AlphaPlusPearlBackground {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .imePadding(),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            // 1. AlphaPlus Daytime Petrol Station Canopy Header + Glossy Curved Blue Wave
            AlphaPlusCanopyHeader(
                topLeftSlot = {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = Color(0xFFF3F8FF),
                        border = BorderStroke(1.dp, Color(0xFFBFDBFE))
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = if (isDayShift) Icons.Rounded.WbSunny else Icons.Rounded.NightsStay,
                                contentDescription = null,
                                tint = if (isDayShift) Color(0xFFD97706) else Color(0xFF1D4ED8),
                                modifier = Modifier.size(12.dp)
                            )
                            Text(
                                text = if (isDayShift) "Day Shift" else "Night Shift",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0A224E)
                            )
                        }
                    }
                },
                topCenterBadge = {
                    AlphaPlusHeaderStatusPill(
                        text = "POS LIVE",
                        leadingIcon = {
                            Box(
                                modifier = Modifier
                                    .size(7.dp)
                                    .clip(CircleShape)
                                    .background(Color(0xFF16A34A))
                            )
                        }
                    )
                }
            )

            // 2. Scrollable Main Center Stage (Feature Pill + Floating Welcome Back Card)
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .verticalScroll(scrollState)
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Compact Capability Pill Strip (matching Record Sale rounded pill bar)
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, Color(0xFFD0E2FA)),
                    shadowElevation = 2.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceEvenly,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        AlphaPlusCapabilityChip("Fuel & Pumps")
                        AlphaPlusCapabilityChip("M-Pesa C2B")
                        AlphaPlusCapabilityChip("Lubes & Shifts")
                    }
                }

                // Floating White AlphaPlus "Welcome back" Sign-In Card with Bottom Curved Wave
                Surface(
                    shape = RoundedCornerShape(22.dp),
                    color = Color.White,
                    border = BorderStroke(1.2.dp, Color(0xFF93C5FD)),
                    shadowElevation = 6.dp,
                    modifier = Modifier
                        .fillMaxWidth()
                        .shadow(10.dp, RoundedCornerShape(22.dp), spotColor = Color(0xFF0A3D91).copy(alpha = 0.14f))
                ) {
                    Box(modifier = Modifier.fillMaxWidth()) {
                        AlphaPlusBottomWaveCanvas(
                            modifier = Modifier.align(Alignment.BottomCenter),
                            height = 14.dp
                        )

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(start = 18.dp, end = 18.dp, top = 16.dp, bottom = 22.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            // Top Secure Forecourt Access Badge Row
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(12.dp),
                                        color = Color(0xFF0A224E),
                                        shadowElevation = 2.dp,
                                        modifier = Modifier.size(38.dp)
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Icon(
                                                imageVector = Icons.Rounded.Lock,
                                                contentDescription = null,
                                                tint = Color(0xFF60A5FA),
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }
                                    }
                                    Column {
                                        Text(
                                            text = "SECURE FORECOURT ACCESS",
                                            fontSize = 9.5.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            letterSpacing = 0.9.sp,
                                            color = Color(0xFF1D4ED8)
                                        )
                                        Text(
                                            text = "Welcome back",
                                            fontSize = 21.sp,
                                            fontWeight = FontWeight.Black,
                                            color = Color(0xFF0A224E),
                                            lineHeight = 23.sp
                                        )
                                    }
                                }

                                Surface(
                                    shape = RoundedCornerShape(50),
                                    color = Color(0xFFECFDF5),
                                    border = BorderStroke(1.dp, Color(0xFF86EFAC))
                                ) {
                                    Text(
                                        text = "eTIMS",
                                        fontSize = 9.5.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color(0xFF15803D),
                                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
                                    )
                                }
                            }

                            // Mode Switcher Pill (Attendant Quick PIN vs Management Login)
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = Color(0xFFF1F7FF),
                                border = BorderStroke(1.dp, Color(0xFFBFDBFE)),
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
                                        activeColor = Color(0xFF1D4ED8),
                                        modifier = Modifier.weight(1f),
                                        onClick = { if (!uiState.isAttendantMode) viewModel.toggleLoginMode() }
                                    )
                                    ModeTabButton(
                                        title = "Management Login",
                                        icon = Icons.Rounded.AdminPanelSettings,
                                        isSelected = !uiState.isAttendantMode,
                                        activeColor = Color(0xFF0A224E),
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
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Text(
                                        text = "Enter 4-Digit Attendant PIN",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF0A224E)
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
                                                        if (isFilled) {
                                                            Brush.radialGradient(listOf(Color(0xFF3B82F6), Color(0xFF0A224E)))
                                                        } else {
                                                            Brush.radialGradient(listOf(Color(0xFFF8FBFF), Color(0xFFEFF6FF)))
                                                        }
                                                    )
                                                    .border(
                                                        width = if (isFilled) 2.dp else 1.5.dp,
                                                        color = if (isFilled) Color(0xFF2563EB) else Color(0xFF93C5FD),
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
                                        verticalArrangement = Arrangement.spacedBy(7.dp),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        for (row in keypadLayout) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.spacedBy(7.dp)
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
                                                tint = Color(0xFF1D4ED8),
                                                modifier = Modifier.size(19.dp)
                                            )
                                        },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(14.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = Color(0xFF2563EB),
                                            unfocusedBorderColor = Color(0xFFBFDBFE),
                                            focusedContainerColor = Color.White,
                                            unfocusedContainerColor = Color(0xFFF8FBFF),
                                            focusedLabelColor = Color(0xFF1D4ED8)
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
                                                tint = Color(0xFF1D4ED8),
                                                modifier = Modifier.size(19.dp)
                                            )
                                        },
                                        trailingIcon = {
                                            IconButton(onClick = { showPassword = !showPassword }) {
                                                Icon(
                                                    imageVector = if (showPassword) Icons.Filled.Visibility else Icons.Filled.VisibilityOff,
                                                    contentDescription = null,
                                                    tint = Color(0xFF64748B),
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
                                        shape = RoundedCornerShape(14.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = Color(0xFF2563EB),
                                            unfocusedBorderColor = Color(0xFFBFDBFE),
                                            focusedContainerColor = Color.White,
                                            unfocusedContainerColor = Color(0xFFF8FBFF),
                                            focusedLabelColor = Color(0xFF1D4ED8)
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
                                            color = Color(0xFF1D4ED8),
                                            modifier = Modifier
                                                .clickable { showForgotHelp = !showForgotHelp }
                                                .padding(vertical = 2.dp)
                                        )
                                    }

                                    if (showForgotHelp) {
                                        Surface(
                                            shape = RoundedCornerShape(12.dp),
                                            color = Color(0xFFEFF6FF),
                                            border = BorderStroke(1.dp, Color(0xFF93C5FD)),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Text(
                                                text = "Contact Station Manager or Support (+254 720 316 175) to reset credentials.",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Medium,
                                                color = Color(0xFF0A224E),
                                                modifier = Modifier.padding(10.dp)
                                            )
                                        }
                                    }

                                    // Signature Glossy Navy Capsule Sign In CTA matching Record Sale
                                    RecordSaleCapsuleButton(
                                        text = if (uiState.isLoading) "Signing In..." else "Sign In",
                                        isLoading = uiState.isLoading,
                                        enabled = !uiState.isLoading && uiState.username.isNotEmpty() && uiState.password.isNotEmpty(),
                                        icon = Icons.AutoMirrored.Rounded.Login,
                                        onClick = {
                                            focusManager.clearFocus()
                                            viewModel.login()
                                        }
                                    )
                                }
                            }

                            HorizontalDivider(color = Color(0xFFE2E8F0), thickness = 1.dp)

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.VerifiedUser,
                                        contentDescription = null,
                                        tint = Color(0xFF16A34A),
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Text(
                                        text = "Protected & eTIMS Ready",
                                        fontSize = 10.sp,
                                        color = Color(0xFF475569),
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                                Text(
                                    text = "POS v4.0",
                                    fontSize = 10.sp,
                                    color = Color(0xFF1D4ED8),
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }
            }

            // 3. Light Frosted AlphaPlus Footer Status Strip
            Surface(
                color = Color.White,
                border = BorderStroke(1.dp, Color(0xFFBFDBFE)),
                shadowElevation = 2.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .padding(horizontal = 14.dp, vertical = 9.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(Color(0xFF16A34A))
                        )
                        Text(
                            text = "${clockTime.ifBlank { "--:--" }} · ${clockDate.ifBlank { "Kenya EAT" }}",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF0A224E),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Text(
                        text = buildAnnotatedString {
                            withStyle(SpanStyle(color = Color(0xFF0A224E), fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic)) {
                                append("Alpha")
                            }
                            withStyle(SpanStyle(color = Color(0xFF2563EB), fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic)) {
                                append("Plus ")
                            }
                            withStyle(SpanStyle(color = Color(0xFF64748B), fontWeight = FontWeight.SemiBold)) {
                                append("• 24/7")
                            }
                        },
                        fontSize = 10.5.sp
                    )

                    Spacer(modifier = Modifier.width(6.dp))

                    var showSchemaDialog by remember { mutableStateOf(false) }
                    Surface(
                        onClick = { showSchemaDialog = true },
                        shape = RoundedCornerShape(50),
                        color = if (uiState.dbSchema != "public") Color(0xFFEFF6FF) else Color(0xFFF8FAFC),
                        border = BorderStroke(
                            1.dp,
                            if (uiState.dbSchema != "public") Color(0xFF2563EB) else Color(0xFFCBD5E1)
                        )
                    ) {
                        Text(
                            text = "DB: ${uiState.dbSchema}",
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (uiState.dbSchema != "public") Color(0xFF1D4ED8) else Color(0xFF475569),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    if (showSchemaDialog) {
                        var schemaInput by remember(uiState.dbSchema) { mutableStateOf(uiState.dbSchema) }
                        androidx.compose.ui.window.Dialog(onDismissRequest = { showSchemaDialog = false }) {
                            Surface(
                                shape = RoundedCornerShape(22.dp),
                                color = Color.White,
                                border = BorderStroke(1.5.dp, Color(0xFF93C5FD)),
                                shadowElevation = 10.dp
                            ) {
                                Column(
                                    modifier = Modifier.padding(18.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Text(
                                        text = "Customer DB Schema",
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.Black,
                                        color = Color(0xFF0A224E)
                                    )
                                    Text(
                                        text = "Use 'public' for default stations, or enter an isolated customer schema slug (e.g. stn_eldoret) inside the same Supabase project.",
                                        fontSize = 11.5.sp,
                                        color = Color(0xFF475569)
                                    )
                                    OutlinedTextField(
                                        value = schemaInput,
                                        onValueChange = { schemaInput = it },
                                        singleLine = true,
                                        label = { Text("Schema Slug", fontSize = 12.sp) },
                                        placeholder = { Text("public or stn_eldoret", fontSize = 12.sp) },
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(14.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedBorderColor = Color(0xFF2563EB),
                                            unfocusedBorderColor = Color(0xFFBFDBFE)
                                        )
                                    )
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Surface(
                                            onClick = {
                                                viewModel.setDbSchema("public")
                                                showSchemaDialog = false
                                            },
                                            shape = RoundedCornerShape(50),
                                            color = Color(0xFFF1F5F9),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            Text(
                                                text = "Reset Public",
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = Color(0xFF334155),
                                                modifier = Modifier.padding(vertical = 10.dp),
                                                textAlign = androidx.compose.ui.text.style.TextAlign.Center
                                            )
                                        }
                                        Surface(
                                            onClick = {
                                                viewModel.setDbSchema(schemaInput)
                                                showSchemaDialog = false
                                            },
                                            shape = RoundedCornerShape(50),
                                            color = Color(0xFF0A224E),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            Text(
                                                text = "Apply Schema",
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = Color.White,
                                                modifier = Modifier.padding(vertical = 10.dp),
                                                textAlign = androidx.compose.ui.text.style.TextAlign.Center
                                            )
                                        }
                                    }
                                }
                            }
                        }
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
private fun AlphaPlusCapabilityChip(label: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Box(
            modifier = Modifier
                .size(15.dp)
                .clip(CircleShape)
                .background(Color(0xFFEFF6FF))
                .border(1.dp, Color(0xFF93C5FD), CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = Icons.Rounded.Check,
                contentDescription = null,
                tint = Color(0xFF1D4ED8),
                modifier = Modifier.size(10.dp)
            )
        }
        Text(
            text = label,
            fontSize = 10.5.sp,
            fontWeight = FontWeight.Bold,
            color = Color(0xFF0A224E),
            maxLines = 1
        )
    }
}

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
        isBackspace -> Color(0xFFEFF6FF)
        else -> Color.White
    }

    val textColor = when {
        isClear -> Color(0xFFDC2626)
        isBackspace -> Color(0xFF1D4ED8)
        else -> Color(0xFF0A224E)
    }

    val borderColor = when {
        isClear -> Color(0xFFFECACA)
        isBackspace -> Color(0xFF93C5FD)
        else -> Color(0xFFBFDBFE)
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
            .shadow(1.dp, RoundedCornerShape(12.dp), spotColor = Color(0xFF0A3D91).copy(alpha = 0.10f)),
        shape = RoundedCornerShape(12.dp),
        color = surfaceColor,
        border = BorderStroke(1.dp, borderColor),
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
                    fontWeight = FontWeight.ExtraBold,
                    color = textColor
                )
                if (subLetters.isNotEmpty()) {
                    Text(
                        text = subLetters,
                        fontSize = 7.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFF64748B),
                        letterSpacing = 0.5.sp
                    )
                }
            }
        }
    }
}
