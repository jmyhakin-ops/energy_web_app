package com.energyapp.ui.screens.attendant

import androidx.activity.compose.BackHandler
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.ExitToApp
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.energyapp.data.remote.models.*
import com.energyapp.ui.components.*
import com.energyapp.ui.theme.*
import java.text.SimpleDateFormat
import java.util.*

/**
 * World-Class Enterprise Petroleum POS Attendant Dashboard
 * Inspired by leading Shell UK / Vivo Energy / Rubis Kenya Forecourt Systems
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttendantDashboardScreen(
    fullName: String,
    viewModel: AttendantDashboardViewModel,
    onNavigateToSales: () -> Unit,
    onNavigateToShiftDetails: () -> Unit,
    onLogout: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()

    LaunchedEffect(Unit) {
        viewModel.refresh()
    }

    val currentTime = remember {
        SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date())
    }
    val currentDate = remember {
        SimpleDateFormat("EEEE, dd MMM yyyy", Locale.getDefault()).format(Date())
    }

    val calendar = remember { Calendar.getInstance() }
    val currentHour = remember { calendar.get(Calendar.HOUR_OF_DAY) }
    val isDayShift = currentHour in 6..17

    val snackbarHostState = remember { SnackbarHostState() }
    LaunchedEffect(uiState.successMessage) {
        uiState.successMessage?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearSuccess()
        }
    }
    LaunchedEffect(uiState.error) {
        uiState.error?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearError()
        }
    }

    // Aurora Ultra Petroleum Palette (Deep Royal Navy Canopy + Pearl-Blue Canvas + Emerald/Blue Accents)
    val canopyDark = AuroraNavyDark
    val canopyGreen = AuroraNavy
    val forecourtEmerald = AuroraBlue
    val vibrantGreen = AuroraMint
    val epraGold = AuroraAmberBright
    val slateNavy = OnSurface
    val screenBg = AuroraBgMid
    val cardBg = AuroraCardWhite
    val borderLight = AuroraBorder
    val textMuted = TextSecondary

    BackHandler(enabled = uiState.showStartShiftDialog || uiState.showCloseShiftDialog) {
        if (uiState.showCloseShiftDialog) viewModel.hideCloseShiftDialog()
        else viewModel.hideStartShiftDialog()
    }

    AuroraScreenCanvas {
        Scaffold(
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                // EXACT AlphaChurch Floating Pearl-White Header — NEVER blocked during Start/Close Shift!
                if (uiState.showStartShiftDialog) {
                    AuroraTopBanner(
                        title = "Open Dispenser Shift",
                        subtitle = "EPRA Forecourt Session • ${uiState.assignedStationName.ifBlank { "Station" }}",
                        onNavigateBack = { viewModel.hideStartShiftDialog() },
                        badgeText = "START SHIFT",
                        badgeColor = AuroraEmerald,
                        actions = {
                            AuroraHeaderIconButton(
                                icon = Icons.Rounded.Close,
                                contentDescription = "Close Start Shift",
                                onClick = { viewModel.hideStartShiftDialog() },
                                tint = AuroraNavy,
                                containerColor = AuroraSoftBlue,
                                borderColor = AuroraBorderBlue
                            )
                        }
                    )
                } else if (uiState.showCloseShiftDialog && uiState.selectedPumpShiftToClose != null) {
                    val closingPumpName = uiState.pumps.find { it.pumpId == uiState.selectedPumpShiftToClose!!.pumpId }?.pumpName ?: "Pump"
                    AuroraTopBanner(
                        title = "Close $closingPumpName Shift",
                        subtitle = "Reconciliation & Handover • ${uiState.assignedStationName.ifBlank { "Station" }}",
                        onNavigateBack = { viewModel.hideCloseShiftDialog() },
                        badgeText = "CLOSE SHIFT",
                        badgeColor = AuroraRose,
                        actions = {
                            AuroraHeaderIconButton(
                                icon = Icons.Rounded.Close,
                                contentDescription = "Cancel Close Shift",
                                onClick = { viewModel.hideCloseShiftDialog() },
                                tint = AuroraRose,
                                containerColor = AuroraSoftRose,
                                borderColor = Color(0xFFFECDD3)
                            )
                        }
                    )
                } else {
                    AuroraTopBanner(
                        title = fullName.ifEmpty { "Attendant User" },
                        subtitle = "${if (isDayShift) "☀️ Day Shift" else "🌙 Night Shift"} • eTIMS & EPRA • $currentTime",
                        badgeText = "ON DUTY",
                        badgeColor = AuroraEmerald,
                        actions = {
                            AuroraHeaderIconButton(
                                icon = Icons.AutoMirrored.Rounded.ExitToApp,
                                contentDescription = "Sign Out",
                                onClick = onLogout,
                                tint = AuroraRose,
                                containerColor = AuroraSoftRose,
                                borderColor = Color(0xFFFECDD3)
                            )
                        }
                    )
                }
            },
            containerColor = Color.Transparent
        ) { paddingValues ->
            if (uiState.showStartShiftDialog) {
                ExecutiveStartShiftScreenContent(
                    pumps = uiState.availablePumpsForNewShift,
                    shifts = uiState.shifts,
                    selectedPumpId = uiState.selectedPumpId,
                    selectedShiftId = uiState.selectedShiftId,
                    openingReading = uiState.openingReading,
                    openingSalesReading = uiState.openingSalesReading,
                    openingDipReading = uiState.openingDipReading,
                    openingCashFloat = uiState.openingCashFloat,
                    fuelPricePerLiter = uiState.fuelPricePerLiter,
                    openingAuditNote = uiState.openingAuditNote,
                    baseline = uiState.baseline,
                    isLoadingBaseline = uiState.isLoadingBaseline,
                    customHour = uiState.customOpeningHour,
                    customMinute = uiState.customOpeningMinute,
                    isLoading = uiState.isShiftLoading,
                    errorMessage = uiState.error,
                    onPumpSelected = { viewModel.updateSelectedPump(it) },
                    onShiftSelected = { viewModel.updateSelectedShift(it) },
                    onReadingChanged = { viewModel.updateOpeningReading(it) },
                    onSalesReadingChanged = { viewModel.updateOpeningSalesReading(it) },
                    onDipReadingChanged = { viewModel.updateOpeningDipReading(it) },
                    onCashFloatChanged = { viewModel.updateOpeningCashFloat(it) },
                    onAuditNoteChanged = { viewModel.updateOpeningAuditNote(it) },
                    onSyncPhysicalToAuto = { viewModel.syncPhysicalToAuto() },
                    onTimeChanged = { h, m -> viewModel.updateCustomOpeningTime(h, m) },
                    onStart = { viewModel.startShift() },
                    onDismiss = { viewModel.hideStartShiftDialog() },
                    modifier = Modifier.padding(paddingValues)
                )
            } else if (uiState.showCloseShiftDialog && uiState.selectedPumpShiftToClose != null) {
                val pumpName = uiState.pumps.find { it.pumpId == uiState.selectedPumpShiftToClose!!.pumpId }?.pumpName ?: "Pump"
                ExecutiveCloseShiftScreenContent(
                    activeShift = uiState.selectedPumpShiftToClose!!,
                    pumpName = pumpName,
                    closingReading = uiState.closingReading,
                    closingSalesReading = uiState.closingSalesReading,
                    closingDipReading = uiState.closingDipReading,
                    closingCashFloat = uiState.closingCashFloat,
                    closeAuditNote = uiState.closeAuditNote,
                    closeBaseline = uiState.closeBaseline,
                    totalSalesAmount = uiState.totalSalesAmount,
                    amountReceived = uiState.amountReceived,
                    shiftExpenses = uiState.shiftExpenses,
                    customHour = uiState.customClosingHour,
                    customMinute = uiState.customClosingMinute,
                    mpesaSales = uiState.shiftMpesaSales,
                    creditSales = uiState.shiftCreditSales,
                    cashSales = uiState.shiftCashSales,
                    isLoadingSales = uiState.isLoadingShiftSales,
                    isLoading = uiState.isShiftLoading,
                    errorMessage = uiState.error,
                    onClosingReadingChanged = { viewModel.updateClosingReading(it) },
                    onClosingSalesReadingChanged = { viewModel.updateClosingSalesReading(it) },
                    onClosingDipReadingChanged = { viewModel.updateClosingDipReading(it) },
                    onClosingCashFloatChanged = { viewModel.updateClosingCashFloat(it) },
                    onAuditNoteChanged = { viewModel.updateCloseAuditNote(it) },
                    onSyncPhysicalToExpected = { viewModel.syncClosePhysicalToExpected() },
                    onTotalSalesChanged = { viewModel.updateTotalSalesAmount(it) },
                    onAmountReceivedChanged = { viewModel.updateAmountReceived(it) },
                    onExpensesChanged = { viewModel.updateShiftExpenses(it) },
                    onTimeChanged = { h, m -> viewModel.updateCustomClosingTime(h, m) },
                    onClose = { viewModel.closeShift() },
                    onDismiss = { viewModel.hideCloseShiftDialog() },
                    modifier = Modifier.padding(paddingValues)
                )
            } else {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // ══════════════════════════════════════════════════════════════════
                // 2. DISPENSER SHIFT STATUS HERO CARD
                // ══════════════════════════════════════════════════════════════════
                ExecutiveShiftStatusCard(
                    activeShifts = uiState.activeShifts,
                    pumps = uiState.pumps,
                    stationName = uiState.assignedStationName,
                    onStartShift = { viewModel.showStartShiftDialog() },
                    onCloseShiftForPump = { pumpShift -> viewModel.showCloseShiftDialogForPump(pumpShift) }
                )

                // ══════════════════════════════════════════════════════════════════
                // 3. MAIN HERO ACTION: RECORD SALE
                // ══════════════════════════════════════════════════════════════════
                ExecutiveRecordSaleCard(onClick = onNavigateToSales)

                // ══════════════════════════════════════════════════════════════════
                // 4. CHURCH 3D ORB + SPARKLINE SALES HERO CARDS
                // ══════════════════════════════════════════════════════════════════
                AuroraSectionTitle(
                    title = "Forecourt Sales Summary",
                    subtitle = "Live tender breakdown for your shift"
                )

                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    ChurchOrbHeroCard(
                        label = "M-Pesa STK & Till Collections",
                        value = "KES ${String.format("%,.0f", uiState.totalMpesaSales)}",
                        icon = Icons.Rounded.PhoneAndroid,
                        variant = ChurchOrbVariant.EMERALD,
                        badgeText = "INSTANT SYNC",
                        subtitle = "Session mobile money"
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        ChurchOrbHeroCard(
                            label = "Cash Tender",
                            value = "KES ${String.format("%,.0f", uiState.totalCashSales)}",
                            icon = Icons.Rounded.Payments,
                            variant = ChurchOrbVariant.AMBER,
                            badgeText = "CASH",
                            modifier = Modifier.weight(1f)
                        )
                        ChurchOrbHeroCard(
                            label = "Fleet / Credit",
                            value = "KES ${String.format("%,.0f", uiState.totalCreditSales)}",
                            icon = Icons.Rounded.CreditCard,
                            variant = ChurchOrbVariant.BLUE,
                            badgeText = "FLEET",
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                // ══════════════════════════════════════════════════════════════════
                // 5. CHURCH PASTEL QUICK TERMINAL ACTIONS
                // ══════════════════════════════════════════════════════════════════
                AuroraSectionTitle(
                    title = "Dispenser & Shift Controls",
                    subtitle = "Meters, telemetry & audit logs"
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    ChurchPastelActionTile(
                        label = "Shift Audit Logs",
                        icon = Icons.Rounded.Schedule,
                        tintColor = AuroraNavy,
                        bgTop = Color(0xFFF0F7FF),
                        bgBottom = Color(0xFFDBEAFE),
                        borderColor = Color(0xFFBFDBFE),
                        badge = "LOGS",
                        modifier = Modifier.weight(1f),
                        onClick = onNavigateToShiftDetails
                    )
                    ChurchPastelActionTile(
                        label = "Hardware Sync",
                        icon = Icons.Rounded.Speed,
                        tintColor = AuroraEmerald,
                        bgTop = Color(0xFFF0FDF4),
                        bgBottom = Color(0xFFDCFCE7),
                        borderColor = Color(0xFF86EFAC),
                        badge = "ONLINE",
                        modifier = Modifier.weight(1f),
                        onClick = { }
                    )
                }

                // ══════════════════════════════════════════════════════════════════
                // 6. FORECOURT COMPLIANCE & HARDWARE HEALTH
                // ══════════════════════════════════════════════════════════════════
                ExecutiveForecourtHealthCard(pumpsCount = uiState.pumps.size)

                Spacer(modifier = Modifier.height(14.dp))
            }
            }
        }
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// EXECUTIVE SHIFT STATUS HERO COMPONENT
// ══════════════════════════════════════════════════════════════════════════════
@Composable
fun ExecutiveShiftStatusCard(
    activeShifts: List<PumpShiftResponse>,
    pumps: List<PumpResponse>,
    stationName: String,
    onStartShift: () -> Unit,
    onCloseShiftForPump: (PumpShiftResponse) -> Unit
) {
    val hasActiveShifts = activeShifts.isNotEmpty()
    val activePumpIds = activeShifts.map { it.pumpId }.toSet()
    val availablePumps = pumps.filter { it.pumpId !in activePumpIds }

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = Color.White,
        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE2E8F0)),
        shadowElevation = 3.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Header Bar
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
                            .size(10.dp)
                            .background(
                                color = if (hasActiveShifts) Color(0xFF10B981) else Color(0xFFF59E0B),
                                shape = CircleShape
                            )
                    )
                    Text(
                        text = if (hasActiveShifts) "${activeShifts.size} ACTIVE DISPENSER SHIFT(S)" else "NO ACTIVE SHIFT SESSION",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = if (hasActiveShifts) Color(0xFF065F46) else Color(0xFF92400E),
                        letterSpacing = 0.5.sp
                    )
                }

                if (stationName.isNotEmpty()) {
                    Text(
                        text = "📍 $stationName",
                        fontSize = 10.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFF64748B)
                    )
                }
            }

            // Active Pump Chips List
            if (hasActiveShifts) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    activeShifts.forEach { shift ->
                        val pumpName = pumps.find { it.pumpId == shift.pumpId }?.pumpName ?: "Pump ${shift.pumpId}"
                        val durationMs = System.currentTimeMillis() - try {
                            SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply {
                                timeZone = TimeZone.getTimeZone("UTC")
                            }.parse(shift.openingTime.take(19))?.time ?: 0L
                        } catch (e: Exception) { 0L }
                        val hours = (durationMs / (1000 * 60 * 60)).toInt()
                        val minutes = ((durationMs % (1000 * 60 * 60)) / (1000 * 60)).toInt()

                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFF8FAFC),
                            border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = Color(0xFFECFDF5),
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Icon(
                                                Icons.Rounded.LocalGasStation,
                                                null,
                                                tint = Color(0xFF059669),
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }
                                    }

                                    Column {
                                        Text(
                                            text = pumpName,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 13.sp,
                                            color = Color(0xFF0F172A)
                                        )
                                        Text(
                                            text = "Meter: ${String.format("%,.2f", shift.openingReading)} L • ${hours}h ${minutes}m elapsed",
                                            fontSize = 10.sp,
                                            color = Color(0xFF64748B)
                                        )
                                    }
                                }

                                Button(
                                    onClick = { onCloseShiftForPump(shift) },
                                    shape = RoundedCornerShape(8.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                    modifier = Modifier.height(30.dp)
                                ) {
                                    Icon(Icons.Rounded.Stop, null, modifier = Modifier.size(12.dp))
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text("Close", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }

            // Start Shift Primary Button
            if (availablePumps.isNotEmpty()) {
                Button(
                    onClick = onStartShift,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(44.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = AuroraNavy),
                    elevation = ButtonDefaults.buttonElevation(defaultElevation = 2.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.PlayArrow,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                        tint = Color(0xFFF59E0B)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "Start Shift (${availablePumps.size} pump${if (availablePumps.size > 1) "s" else ""} available)",
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.5.sp,
                        color = Color.White
                    )
                }
            } else if (pumps.isNotEmpty()) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = Color(0xFFECFDF5),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFA7F3D0)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(vertical = 8.dp, horizontal = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Icon(Icons.Rounded.CheckCircle, null, tint = Color(0xFF059669), modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = "All ${pumps.size} forecourt dispensers have active shifts",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF065F46)
                        )
                    }
                }
            }
        }
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// RECORD SALE HERO COMPONENT
// ══════════════════════════════════════════════════════════════════════════════
@Composable
fun ExecutiveRecordSaleCard(onClick: () -> Unit) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .height(130.dp)
            .clickable { onClick() },
        shape = RoundedCornerShape(20.dp),
        shadowElevation = 6.dp,
        color = Color.Transparent
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    brush = Brush.linearGradient(
                        colors = listOf(
                            AuroraNavyDark,
                            AuroraNavy,
                            AuroraBlue
                        )
                    )
                )
                .padding(horizontal = 18.dp, vertical = 14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxSize(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(
                    verticalArrangement = Arrangement.Center,
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = "RECORD SALE",
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Black,
                        color = Color.White,
                        letterSpacing = 1.sp
                    )
                    Text(
                        text = "M-Pesa STK Push, Cash & Credit Dispenser Checkout",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = Color(0xFFA7F3D0),
                        modifier = Modifier.padding(top = 2.dp, bottom = 8.dp)
                    )

                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = Color.White.copy(alpha = 0.2f),
                        border = androidx.compose.foundation.BorderStroke(1.dp, Color.White.copy(alpha = 0.35f))
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Rounded.PointOfSale, null, tint = Color.White, modifier = Modifier.size(14.dp))
                            Text(
                                text = "TAP TO DISPENSE →",
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color.White,
                                letterSpacing = 0.8.sp
                            )
                        }
                    }
                }

                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = Color.White.copy(alpha = 0.15f),
                    border = androidx.compose.foundation.BorderStroke(1.5.dp, Color.White.copy(alpha = 0.3f)),
                    modifier = Modifier.size(62.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Rounded.LocalGasStation,
                            contentDescription = "Dispenser",
                            tint = Color.White,
                            modifier = Modifier.size(36.dp)
                        )
                    }
                }
            }
        }
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// EXECUTIVE SALES SUMMARY TILE
// ══════════════════════════════════════════════════════════════════════════════
@Composable
fun ExecutiveSalesTile(
    title: String,
    amount: Double,
    icon: ImageVector,
    accentColor: Color,
    bgColor: Color,
    borderColor: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier.height(95.dp),
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE2E8F0)),
        shadowElevation = 2.dp
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(10.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = title,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF475569)
                )
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = bgColor,
                    border = androidx.compose.foundation.BorderStroke(0.8.dp, borderColor),
                    modifier = Modifier.size(24.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = icon,
                            contentDescription = null,
                            tint = accentColor,
                            modifier = Modifier.size(14.dp)
                        )
                    }
                }
            }

            Column {
                Text(
                    text = "KES ${String.format("%,.0f", amount)}",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Black,
                    color = Color(0xFF0F172A)
                )
                Text(
                    text = "Session total",
                    fontSize = 9.sp,
                    color = Color(0xFF94A3B8)
                )
            }
        }
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// EXECUTIVE ACTION TILE
// ══════════════════════════════════════════════════════════════════════════════
@Composable
fun ExecutiveActionTile(
    title: String,
    subtitle: String,
    icon: ImageVector,
    accentColor: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Surface(
        modifier = modifier
            .height(72.dp)
            .clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE2E8F0)),
        shadowElevation = 2.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = accentColor.copy(alpha = 0.12f),
                modifier = Modifier.size(38.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(icon, null, tint = accentColor, modifier = Modifier.size(20.dp))
                }
            }

            Column {
                Text(
                    text = title,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF0F172A)
                )
                Text(
                    text = subtitle,
                    fontSize = 9.5.sp,
                    color = Color(0xFF64748B)
                )
            }
        }
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// FORECOURT HEALTH CARD
// ══════════════════════════════════════════════════════════════════════════════
@Composable
fun ExecutiveForecourtHealthCard(pumpsCount: Int) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE2E8F0)),
        shadowElevation = 1.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Surface(
                    shape = CircleShape,
                    color = Color(0xFFECFDF5),
                    modifier = Modifier.size(28.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Rounded.Verified,
                            contentDescription = null,
                            tint = Color(0xFF059669),
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }
                Column {
                    Text(
                        text = "Forecourt Dispeners ($pumpsCount Calibrated)",
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF0F172A)
                    )
                    Text(
                        text = "EPRA Kenya weights & measures certified",
                        fontSize = 9.5.sp,
                        color = Color(0xFF64748B)
                    )
                }
            }

            Surface(
                color = Color(0xFFECFDF5),
                shape = RoundedCornerShape(6.dp),
                border = androidx.compose.foundation.BorderStroke(0.8.dp, Color(0xFFA7F3D0))
            ) {
                Text(
                    text = "ONLINE",
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF059669)
                )
            }
        }
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// SUPER-ULTRA START SHIFT SCREEN (NON-BLOCKING ALPHA-CHURCH PEARL EXPERIENCE)
// ══════════════════════════════════════════════════════════════════════════════
@Composable
fun ExecutiveStartShiftScreenContent(
    pumps: List<PumpResponse>,
    shifts: List<ShiftResponse>,
    selectedPumpId: Int,
    selectedShiftId: Int,
    openingReading: String,
    openingSalesReading: String = "",
    openingDipReading: String = "",
    openingCashFloat: String = "0",
    fuelPricePerLiter: Double = 0.0,
    openingAuditNote: String = "",
    baseline: StartShiftBaseline? = null,
    isLoadingBaseline: Boolean = false,
    customHour: Int,
    customMinute: Int,
    isLoading: Boolean,
    errorMessage: String? = null,
    onPumpSelected: (Int) -> Unit,
    onShiftSelected: (Int) -> Unit,
    onReadingChanged: (String) -> Unit,
    onSalesReadingChanged: (String) -> Unit = {},
    onDipReadingChanged: (String) -> Unit = {},
    onCashFloatChanged: (String) -> Unit = {},
    onAuditNoteChanged: (String) -> Unit = {},
    onSyncPhysicalToAuto: () -> Unit = {},
    onTimeChanged: (Int, Int) -> Unit,
    onStart: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val selectedPump = pumps.find { it.pumpId == selectedPumpId }
    val selectedShift = shifts.find { it.shiftId == selectedShiftId }

    Column(
        modifier = modifier
            .fillMaxSize()
            .imePadding()
    ) {
        // Scrollable Pearl Canvas Content
        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Top Live Activation Telemetry Strip
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = Color.Transparent,
                border = BorderStroke(1.dp, AuroraMint.copy(alpha = 0.45f)),
                shadowElevation = 6.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Brush.horizontalGradient(listOf(AuroraNavyDark, AuroraNavy, AuroraBlue)))
                        .padding(horizontal = 16.dp, vertical = 14.dp),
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
                                .size(44.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(Brush.linearGradient(listOf(AuroraEmerald, AuroraMint))),
                            contentAlignment = Alignment.Center
                        ) {
                            ForecourtPumpVectorGraphic(
                                bodyColor = Color.White,
                                accentColor = Color(0xFFFDE047),
                                isSelected = true,
                                size = 25.dp
                            )
                        }
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = selectedPump?.pumpName ?: "Select a Dispenser Pump",
                                color = Color.White,
                                fontSize = 15.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text(
                                text = selectedShift?.let { "${it.shiftName} • ${it.startTime} - ${it.endTime}" }
                                    ?: "Choose shift schedule & opening totalizers",
                                color = Color(0xFFBAE6FD),
                                fontSize = 11.sp
                            )
                        }
                    }

                    AuroraStatusBadge(
                        text = "${pumps.size} PUMPS",
                        color = AuroraMint,
                        darkSurface = true
                    )
                }
            }

            // Error message banner if any
            if (!errorMessage.isNullOrBlank()) {
                Surface(
                    color = AuroraSoftRose,
                    shape = RoundedCornerShape(16.dp),
                    border = BorderStroke(1.dp, AuroraRose.copy(alpha = 0.5f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(
                            Icons.Rounded.Warning,
                            contentDescription = null,
                            tint = AuroraRose,
                            modifier = Modifier.size(20.dp)
                        )
                        Text(
                            text = errorMessage,
                            color = AuroraRose,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }

            // STEP 1: SELECT SHIFT DEFINITION
            AuroraGlassCard(modifier = Modifier.fillMaxWidth(), cornerRadius = 22.dp) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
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
                            AuroraStatusBadge(text = "STEP 1", color = AuroraAmber)
                            Text(
                                text = "Select Shift Definition",
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 14.5.sp,
                                color = AuroraNavy
                            )
                        }
                        Text(
                            text = "${shifts.size} shifts",
                            fontSize = 11.sp,
                            color = TextSecondary,
                            fontWeight = FontWeight.SemiBold
                        )
                    }

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        for (shift in shifts) {
                            SuperShiftTypeTile(
                                shiftName = shift.shiftName,
                                timeWindow = "${shift.startTime} - ${shift.endTime}",
                                isSelected = selectedShiftId == shift.shiftId,
                                onClick = { onShiftSelected(shift.shiftId) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }

            // STEP 2: ASSIGN FORECOURT PUMP (SUPER-ULTRA 3D PUMP ORB CARDS)
            AuroraGlassCard(modifier = Modifier.fillMaxWidth(), cornerRadius = 22.dp) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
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
                            AuroraStatusBadge(text = "STEP 2", color = AuroraBlue)
                            Text(
                                text = "Assign Forecourt Pump",
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 14.5.sp,
                                color = AuroraNavy
                            )
                        }
                        AuroraStatusBadge(
                            text = if (selectedPump != null) selectedPump.pumpName else "Required",
                            color = if (selectedPump != null) AuroraEmerald else AuroraAmber
                        )
                    }

                    val pumpRows = pumps.chunked(3)
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        pumpRows.forEachIndexed { rowIdx, row ->
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                row.forEachIndexed { colIdx, pump ->
                                    SuperPumpOrbTile(
                                        pumpName = pump.pumpName,
                                        index = rowIdx * 3 + colIdx,
                                        isSelected = selectedPumpId == pump.pumpId,
                                        onClick = { onPumpSelected(pump.pumpId) },
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                                repeat(3 - row.size) {
                                    Spacer(modifier = Modifier.weight(1f))
                                }
                            }
                        }
                    }
                }
            }

            // STEP 3: AUTOMATIC SYSTEM VS PHYSICAL READINGS & LIVE VARIANCE
            AuroraGlassCard(modifier = Modifier.fillMaxWidth(), cornerRadius = 22.dp) {
                val physMeter = openingReading.toDoubleOrNull() ?: 0.0
                val autoMeter = baseline?.autoOpeningMeter ?: 0.0
                val meterDiff = if (baseline != null) physMeter - autoMeter else 0.0

                val physDip = openingDipReading.toDoubleOrNull() ?: 0.0
                val autoDip = baseline?.autoOpeningDipLiters ?: 0.0
                val dipDiff = if (baseline != null) physDip - autoDip else 0.0

                val physFloat = openingCashFloat.toDoubleOrNull() ?: 0.0
                val autoFloat = baseline?.autoCashFloat ?: 0.0
                val floatDiff = if (baseline != null) physFloat - autoFloat else 0.0

                val rate = fuelPricePerLiter.takeIf { it > 0.0 } ?: (baseline?.exactFuelPrice ?: 0.0)

                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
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
                            AuroraStatusBadge(text = "STEP 3", color = AuroraEmerald)
                            Text(
                                text = "Auto vs Physical & Diff",
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 14.5.sp,
                                color = AuroraNavy
                            )
                        }
                        if (isLoadingBaseline) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = AuroraBlue)
                        } else if (baseline != null) {
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = AuroraSoftBlue,
                                border = BorderStroke(1.dp, AuroraBorderBlue),
                                modifier = Modifier.clickable { onSyncPhysicalToAuto() }
                            ) {
                                Text(
                                    text = "↻ Sync Auto",
                                    fontSize = 10.5.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = AuroraBlue,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                            }
                        }
                    }

                    // Live Underground Tank & Refill Supply Telemetry Banner
                    if (baseline != null) {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = Color.Transparent,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(Brush.horizontalGradient(listOf(AuroraNavyDark, AuroraNavy, Color(0xFF065F46))))
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Tank & Refill Telemetry",
                                        color = Color.White,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 12.sp
                                    )
                                    Text(
                                        text = baseline.latestRefillCode?.let { "$it (+${String.format("%,.0f", baseline.latestRefillLiters)} L)" }
                                            ?: formatExactPriceKes(rate) + "/L",
                                        color = Color(0xFFA7F3D0),
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 10.5.sp
                                    )
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Surface(
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(10.dp),
                                        color = Color.White.copy(alpha = 0.12f)
                                    ) {
                                        Column(Modifier.padding(7.dp)) {
                                            Text("Base Dip", color = Color(0xFFBAE6FD), fontSize = 9.sp)
                                            Text("${String.format("%,.0f", baseline.dipAnchorLiters)} L", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                        }
                                    }
                                    Surface(
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(10.dp),
                                        color = Color.White.copy(alpha = 0.12f)
                                    ) {
                                        Column(Modifier.padding(7.dp)) {
                                            Text("+ Refills", color = Color(0xFFA7F3D0), fontSize = 9.sp)
                                            Text("+${String.format("%,.0f", baseline.refillsSinceAnchor)} L", color = Color(0xFF6EE7B7), fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                        }
                                    }
                                    Surface(
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(10.dp),
                                        color = Color.White.copy(alpha = 0.12f)
                                    ) {
                                        Column(Modifier.padding(7.dp)) {
                                            Text("− Sales", color = Color(0xFFFDE68A), fontSize = 9.sp)
                                            Text("−${String.format("%,.0f", baseline.salesSinceAnchor)} L", color = Color(0xFFFCD34D), fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                        }
                                    }
                                    Surface(
                                        modifier = Modifier.weight(1.1f),
                                        shape = RoundedCornerShape(10.dp),
                                        color = Color(0xFF10B981).copy(alpha = 0.35f)
                                    ) {
                                        Column(Modifier.padding(7.dp)) {
                                            Text("Expected", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                                            Text("${String.format("%,.1f", baseline.autoOpeningDipLiters)} L", color = Color.White, fontWeight = FontWeight.Black, fontSize = 11.sp)
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 1. Dispenser Meter: Auto vs Physical + Diff
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = Color(0xFFF8FAFF),
                        border = BorderStroke(1.dp, AuroraBorderBlue),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("1. Pump Meter Reading (L)", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp, color = AuroraNavy)
                                val meterDiffColor = when {
                                    kotlin.math.abs(meterDiff) < 0.01 -> AuroraEmerald
                                    kotlin.math.abs(meterDiff) < 5.0 -> AuroraAmber
                                    else -> AuroraRose
                                }
                                AuroraStatusBadge(
                                    text = if (baseline == null) "AUTO READY"
                                    else "DIFF: ${if (meterDiff >= 0) "+" else ""}${String.format("%.2f", meterDiff)} L",
                                    color = meterDiffColor
                                )
                            }
                            if (baseline != null) {
                                Text(
                                    text = "Auto Close Reading: ${String.format("%,.2f", autoMeter)} L (${baseline.meterSourceLabel})",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = TextSecondary
                                )
                            }
                            OutlinedTextField(
                                value = openingReading,
                                onValueChange = onReadingChanged,
                                modifier = Modifier.fillMaxWidth(),
                                label = { Text("Physical Meter Totalizer Reading *", fontSize = 11.5.sp) },
                                placeholder = { Text("0.00", fontSize = 12.sp) },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                shape = RoundedCornerShape(12.dp),
                                singleLine = true,
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = AuroraEmerald,
                                    unfocusedBorderColor = AuroraBorderBlue,
                                    focusedContainerColor = Color.White,
                                    unfocusedContainerColor = Color.White
                                )
                            )
                        }
                    }

                    // 2. Tank Dipstick Level: Auto vs Physical + Diff
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = Color(0xFFF0FDF4),
                        border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("2. Tank Dipstick Level (L)", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp, color = Color(0xFF065F46))
                                val dipBadgeText = when {
                                    baseline == null -> "TANK READY"
                                    kotlin.math.abs(dipDiff) < 1.0 -> "BALANCED 0.00 L"
                                    dipDiff > 0 -> "SURPLUS +${String.format("%.2f", dipDiff)} L"
                                    else -> "SHORTAGE ${String.format("%.2f", dipDiff)} L"
                                }
                                val dipDiffColor = when {
                                    kotlin.math.abs(dipDiff) < 1.0 -> AuroraEmerald
                                    dipDiff > 0 -> AuroraBlue
                                    else -> AuroraRose
                                }
                                AuroraStatusBadge(text = dipBadgeText, color = dipDiffColor)
                            }
                            if (baseline != null) {
                                val diffKes = if (rate > 0.0) dipDiff * rate else 0.0
                                Text(
                                    text = "Auto Expected: ${String.format("%,.2f", autoDip)} L • Impact: ${if (diffKes >= 0) "+" else "-"}${formatExactPriceKes(kotlin.math.abs(diffKes))}",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Color(0xFF047857)
                                )
                            }
                            OutlinedTextField(
                                value = openingDipReading,
                                onValueChange = onDipReadingChanged,
                                modifier = Modifier.fillMaxWidth(),
                                label = { Text("Physical Tank Dipstick Reading (L)", fontSize = 11.5.sp) },
                                placeholder = { Text("Enter physical dip rod measurement", fontSize = 12.sp) },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                shape = RoundedCornerShape(12.dp),
                                singleLine = true,
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = AuroraEmerald,
                                    unfocusedBorderColor = Color(0xFFA7F3D0),
                                    focusedContainerColor = Color.White,
                                    unfocusedContainerColor = Color.White
                                )
                            )
                        }
                    }

                    // 3. Cash Float & Sales Display & Locked Exact Fuel Tariff
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = openingCashFloat,
                            onValueChange = onCashFloatChanged,
                            modifier = Modifier.weight(1f),
                            label = { Text("Physical Float (Auto ${String.format("%,.0f", autoFloat)})", fontSize = 10.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(12.dp),
                            singleLine = true,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = AuroraBlue,
                                unfocusedBorderColor = AuroraBorderBlue,
                                focusedContainerColor = Color.White,
                                unfocusedContainerColor = Color(0xFFF8FAFF)
                            )
                        )
                        OutlinedTextField(
                            value = openingSalesReading,
                            onValueChange = onSalesReadingChanged,
                            modifier = Modifier.weight(1f),
                            label = { Text("Sales Display (KES)", fontSize = 10.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(12.dp),
                            singleLine = true,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = AuroraBlue,
                                unfocusedBorderColor = AuroraBorderBlue,
                                focusedContainerColor = Color.White,
                                unfocusedContainerColor = Color(0xFFF8FAFF)
                            )
                        )
                    }

                    if (rate > 0.0) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFF0FDF4),
                            border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Locked Pump Tariff (No Rounding)", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Color(0xFF065F46))
                                Text("${formatExactPriceKes(rate)}/L", fontSize = 12.5.sp, fontWeight = FontWeight.Black, color = Color(0xFF047857))
                            }
                        }
                    }

                    if (floatDiff != 0.0) {
                        Text(
                            text = "Float Variance: ${if (floatDiff >= 0) "+" else ""}KES ${String.format("%,.0f", floatDiff)}",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (floatDiff < 0) AuroraRose else AuroraBlue
                        )
                    }

                    OutlinedTextField(
                        value = openingAuditNote,
                        onValueChange = onAuditNoteChanged,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Opening Variance Remark (Optional)", fontSize = 11.sp) },
                        placeholder = { Text("e.g., Meter seal & dip rod checked", fontSize = 11.5.sp) },
                        shape = RoundedCornerShape(12.dp),
                        singleLine = true,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = AuroraBlue,
                            unfocusedBorderColor = AuroraBorderBlue,
                            focusedContainerColor = Color.White,
                            unfocusedContainerColor = Color(0xFFF8FAFF)
                        )
                    )

                    // Opening Time Selector Card
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                android.app.TimePickerDialog(
                                    context,
                                    { _, h, m -> onTimeChanged(h, m) },
                                    customHour.coerceAtLeast(0),
                                    customMinute.coerceAtLeast(0),
                                    false
                                ).show()
                            },
                        shape = RoundedCornerShape(16.dp),
                        color = Color(0xFFF4F8FF),
                        border = BorderStroke(1.dp, AuroraBorderBlue)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(36.dp)
                                        .clip(RoundedCornerShape(11.dp))
                                        .background(Brush.linearGradient(listOf(AuroraNavy, AuroraViolet))),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Rounded.Schedule, null, tint = Color.White, modifier = Modifier.size(19.dp))
                                }
                                Column {
                                    Text("Opening Shift Time", fontSize = 11.sp, color = TextSecondary, fontWeight = FontWeight.Medium)
                                    val h = customHour.coerceAtLeast(0)
                                    val m = customMinute.coerceAtLeast(0)
                                    val ampm = if (h < 12) "AM" else "PM"
                                    val h12 = if (h == 0) 12 else if (h > 12) h - 12 else h
                                    Text(
                                        text = "${h12}:${m.toString().padStart(2, '0')} $ampm",
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 15.sp,
                                        color = AuroraNavy
                                    )
                                }
                            }
                            AuroraStatusBadge(text = "ADJUST", color = AuroraBlue)
                        }
                    }
                }
            }
        }

        // Sticky Frosted Pearl Action Footer (Always visible without scrolling past 17 pumps!)
        HorizontalDivider(color = AuroraBorderBlue, thickness = 1.dp)
        Surface(
            color = Color.White.copy(alpha = 0.96f),
            shadowElevation = 10.dp,
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 12.dp)
            ) {
                OutlinedButton(
                    onClick = onDismiss,
                    modifier = Modifier
                        .weight(0.9f)
                        .height(48.dp),
                    shape = RoundedCornerShape(50),
                    border = BorderStroke(1.2.dp, AuroraBorder)
                ) {
                    Text("Cancel", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = TextSecondary)
                }

                AuroraPillButton(
                    text = if (isLoading) "Opening Shift..." else "Confirm Shift Open",
                    onClick = onStart,
                    icon = Icons.Rounded.CheckCircle,
                    enabled = !isLoading && selectedPumpId != 0 && selectedShiftId != 0 && openingReading.isNotEmpty(),
                    isLoading = isLoading,
                    gradientColors = listOf(AuroraNavy, AuroraEmerald),
                    modifier = Modifier.weight(1.45f)
                )
            }
        }
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// SUPER-ULTRA CLOSE SHIFT SCREEN (MATCHING START SHIFT AUTO VS PHYSICAL ENGINE)
// ══════════════════════════════════════════════════════════════════════════════
@Composable
fun ExecutiveCloseShiftScreenContent(
    activeShift: PumpShiftResponse,
    pumpName: String = "Pump",
    closingReading: String,
    closingSalesReading: String = "",
    closingDipReading: String = "",
    closingCashFloat: String = "0",
    closeAuditNote: String = "",
    closeBaseline: CloseShiftBaseline? = null,
    totalSalesAmount: String,
    amountReceived: String,
    shiftExpenses: String,
    customHour: Int,
    customMinute: Int,
    mpesaSales: Double,
    creditSales: Double,
    cashSales: Double = 0.0,
    isLoadingSales: Boolean,
    isLoading: Boolean,
    errorMessage: String? = null,
    onClosingReadingChanged: (String) -> Unit,
    onClosingSalesReadingChanged: (String) -> Unit = {},
    onClosingDipReadingChanged: (String) -> Unit = {},
    onClosingCashFloatChanged: (String) -> Unit = {},
    onAuditNoteChanged: (String) -> Unit = {},
    onSyncPhysicalToExpected: () -> Unit = {},
    onTotalSalesChanged: (String) -> Unit,
    onAmountReceivedChanged: (String) -> Unit,
    onExpensesChanged: (String) -> Unit,
    onTimeChanged: (Int, Int) -> Unit,
    onClose: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val exactPrice = closeBaseline?.exactFuelPrice?.takeIf { it > 0.0 } ?: (activeShift.fuelPricePerLiter ?: 0.0)
    val closingReadingVal = closingReading.toDoubleOrNull() ?: activeShift.openingReading
    val totalLiters = maxOf(0.0, closingReadingVal - activeShift.openingReading)
    val estimatedMeterValue = if (totalLiters > 0 && exactPrice > 0) totalLiters * exactPrice else 0.0

    val posLiters = closeBaseline?.posRecordedLiters ?: 0.0
    val autoCloseMeter = closeBaseline?.autoClosingMeter ?: (activeShift.openingReading + posLiters)
    val meterDiffFromAuto = closingReadingVal - autoCloseMeter
    val meterVsPosDiff = totalLiters - posLiters

    val openDip = activeShift.openingDipstickReading ?: 0.0
    val midRefills = closeBaseline?.midShiftRefillsLiters ?: 0.0
    val expectedCloseDip = if (openDip > 0.0 || midRefills > 0.0) maxOf(0.0, openDip + midRefills - totalLiters) else 0.0
    val physCloseDip = closingDipReading.toDoubleOrNull() ?: 0.0
    val hasDipVar = physCloseDip > 0.0 && (openDip > 0.0 || midRefills > 0.0)
    val tankVariance = if (hasDipVar) physCloseDip - expectedCloseDip else 0.0

    val autoCloseFloat = activeShift.openingCashFloat ?: 0.0
    val physCloseFloat = closingCashFloat.toDoubleOrNull() ?: autoCloseFloat
    val closeFloatDiff = physCloseFloat - autoCloseFloat

    val posTotalSales = closeBaseline?.posTotalAmount ?: 0.0
    val declaredSalesVal = totalSalesAmount.toDoubleOrNull() ?: 0.0
    val salesVsPosDiff = declaredSalesVal - posTotalSales
    val expensesVal = shiftExpenses.toDoubleOrNull() ?: 0.0
    val expectedCashHandover = maxOf(0.0, declaredSalesVal - mpesaSales - creditSales - expensesVal)
    val amountReceivedVal = amountReceived.toDoubleOrNull() ?: 0.0
    val cashVariance = amountReceivedVal - expectedCashHandover

    val durationMs = System.currentTimeMillis() - try {
        SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }.parse(activeShift.openingTime.take(19))?.time ?: 0L
    } catch (e: Exception) { 0L }
    val hours = (durationMs / (1000 * 60 * 60)).toInt()
    val minutes = ((durationMs % (1000 * 60 * 60)) / (1000 * 60)).toInt()

    Column(
        modifier = modifier
            .fillMaxSize()
            .imePadding()
    ) {
        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Top Dark Navy -> Rose Reconciliation Telemetry Strip
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = Color.Transparent,
                border = BorderStroke(1.dp, Color(0xFFFCA5A5).copy(alpha = 0.5f)),
                shadowElevation = 6.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Brush.horizontalGradient(listOf(AuroraNavyDark, AuroraNavy, Color(0xFF881337))))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "$pumpName · Shift #${activeShift.pumpShiftId}",
                                color = Color.White,
                                fontWeight = FontWeight.Black,
                                fontSize = 15.sp
                            )
                            Text(
                                text = "Duration: ${hours}h ${minutes}m • Rate: ${formatExactPriceKes(exactPrice)}/L",
                                color = Color(0xFFFECDD3),
                                fontSize = 11.sp
                            )
                        }
                        if (closeBaseline != null) {
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = Color.White.copy(alpha = 0.16f),
                                modifier = Modifier.clickable { onSyncPhysicalToExpected() }
                            ) {
                                Text(
                                    text = "↻ Sync Expected",
                                    color = Color.White,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                            }
                        }
                    }

                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Surface(Modifier.weight(1f), shape = RoundedCornerShape(10.dp), color = Color.White.copy(alpha = 0.12f)) {
                            Column(Modifier.padding(7.dp)) {
                                Text("Open Dip", color = Color(0xFFBAE6FD), fontSize = 9.sp)
                                Text("${String.format("%,.0f", openDip)} L", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                            }
                        }
                        Surface(Modifier.weight(1f), shape = RoundedCornerShape(10.dp), color = Color.White.copy(alpha = 0.12f)) {
                            Column(Modifier.padding(7.dp)) {
                                Text("+ Refills", color = Color(0xFFA7F3D0), fontSize = 9.sp)
                                Text("+${String.format("%,.0f", midRefills)} L", color = Color(0xFF6EE7B7), fontWeight = FontWeight.Bold, fontSize = 11.sp)
                            }
                        }
                        Surface(Modifier.weight(1f), shape = RoundedCornerShape(10.dp), color = Color.White.copy(alpha = 0.12f)) {
                            Column(Modifier.padding(7.dp)) {
                                Text("− Meter L", color = Color(0xFFFDE68A), fontSize = 9.sp)
                                Text("−${String.format("%,.1f", totalLiters)} L", color = Color(0xFFFCD34D), fontWeight = FontWeight.Bold, fontSize = 11.sp)
                            }
                        }
                        Surface(Modifier.weight(1.1f), shape = RoundedCornerShape(10.dp), color = Color(0xFF10B981).copy(alpha = 0.35f)) {
                            Column(Modifier.padding(7.dp)) {
                                Text("Exp Close", color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                                Text("${String.format("%,.1f", expectedCloseDip)} L", color = Color.White, fontWeight = FontWeight.Black, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }

            if (!errorMessage.isNullOrBlank()) {
                Surface(
                    color = AuroraSoftRose,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, AuroraRose.copy(alpha = 0.5f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(errorMessage, color = AuroraRose, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(12.dp))
                }
            }

            // STEP 1: CLOSING METER (AUTO POS VS PHYSICAL DISPENSER)
            AuroraGlassCard(modifier = Modifier.fillMaxWidth(), cornerRadius = 20.dp) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            AuroraStatusBadge(text = "STEP 1", color = AuroraBlue)
                            Text("Closing Meter (Auto vs Physical)", fontWeight = FontWeight.ExtraBold, fontSize = 13.5.sp, color = AuroraNavy)
                        }
                        AuroraStatusBadge(
                            text = "vs POS: ${if (meterVsPosDiff >= 0) "+" else ""}${String.format("%.2f", meterVsPosDiff)} L",
                            color = if (kotlin.math.abs(meterVsPosDiff) < 0.5) AuroraEmerald else AuroraAmber
                        )
                    }

                    Text(
                        text = "Open: ${String.format("%,.2f", activeShift.openingReading)} L • Auto Close: ${String.format("%,.2f", autoCloseMeter)} L • Meter Diff: ${if (meterDiffFromAuto >= 0) "+" else ""}${String.format("%.2f", meterDiffFromAuto)} L",
                        fontSize = 11.sp,
                        color = if (kotlin.math.abs(meterDiffFromAuto) < 0.01) Color(0xFF047857) else AuroraAmber,
                        fontWeight = FontWeight.SemiBold
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = closingReading,
                            onValueChange = onClosingReadingChanged,
                            modifier = Modifier.weight(1f),
                            label = { Text("Physical Close Meter *", fontSize = 11.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(12.dp),
                            singleLine = true
                        )
                        OutlinedTextField(
                            value = closingSalesReading,
                            onValueChange = onClosingSalesReadingChanged,
                            modifier = Modifier.weight(1f),
                            label = { Text("Display Sales (KES)", fontSize = 11.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(12.dp),
                            singleLine = true
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Surface(Modifier.weight(1f), shape = RoundedCornerShape(12.dp), color = AuroraSoftBlue) {
                            Column(Modifier.padding(10.dp)) {
                                Text("Meter Volume Sold", color = AuroraBlue, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                Text(String.format("%,.2f L", totalLiters), color = AuroraNavy, fontWeight = FontWeight.Black, fontSize = 14.sp)
                            }
                        }
                        Surface(
                            Modifier
                                .weight(1.2f)
                                .clickable(enabled = estimatedMeterValue > 0.0) {
                                    onTotalSalesChanged(String.format(Locale.US, "%.2f", estimatedMeterValue))
                                },
                            shape = RoundedCornerShape(12.dp),
                            color = AuroraSoftEmerald
                        ) {
                            Column(Modifier.padding(10.dp)) {
                                Text("Tap to Apply Meter Value", color = AuroraEmerald, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                Text(formatExactPriceKes(estimatedMeterValue), color = Color(0xFF065F46), fontWeight = FontWeight.Black, fontSize = 14.sp)
                            }
                        }
                    }
                }
            }

            // STEP 2: CLOSING TANK DIPSTICK & FLOAT VARIANCE
            AuroraGlassCard(modifier = Modifier.fillMaxWidth(), cornerRadius = 20.dp) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            AuroraStatusBadge(text = "STEP 2", color = AuroraEmerald)
                            Text("Closing Dipstick & Float", fontWeight = FontWeight.ExtraBold, fontSize = 13.5.sp, color = AuroraNavy)
                        }
                        if (hasDipVar) {
                            AuroraStatusBadge(
                                text = "${if (tankVariance >= 0) "SURPLUS +" else "SHORTAGE "}${String.format("%.2f", tankVariance)} L",
                                color = if (kotlin.math.abs(tankVariance) < 5.0) AuroraEmerald else AuroraRose
                            )
                        }
                    }

                    if (openDip > 0.0 || midRefills > 0.0 || autoCloseFloat > 0.0) {
                        val impactKes = kotlin.math.abs(tankVariance) * exactPrice
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            if (openDip > 0.0 || midRefills > 0.0) {
                                Text(
                                    text = "Auto Close Dip: ${String.format("%,.2f", expectedCloseDip)} L${if (hasDipVar) " • Diff: ${if (tankVariance >= 0) "+" else ""}${String.format("%.2f", tankVariance)} L (${if (tankVariance >= 0) "+" else "-"}${formatExactPriceKes(impactKes)})" else ""}",
                                    fontSize = 11.sp,
                                    color = if (!hasDipVar || kotlin.math.abs(tankVariance) < 5.0) Color(0xFF047857) else AuroraRose,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                            Text(
                                text = "Open Float: ${formatExactPriceKes(autoCloseFloat)} • Float Diff: ${if (closeFloatDiff >= 0) "+" else "-"}${formatExactPriceKes(kotlin.math.abs(closeFloatDiff))}",
                                fontSize = 10.5.sp,
                                color = if (kotlin.math.abs(closeFloatDiff) < 1.0) TextSecondary else AuroraRose,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = closingDipReading,
                            onValueChange = onClosingDipReadingChanged,
                            modifier = Modifier.weight(1f),
                            label = { Text("Physical Close Dip (L)", fontSize = 11.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(12.dp),
                            singleLine = true
                        )
                        OutlinedTextField(
                            value = closingCashFloat,
                            onValueChange = onClosingCashFloatChanged,
                            modifier = Modifier.weight(1f),
                            label = { Text("Closing Float (KES)", fontSize = 11.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(12.dp),
                            singleLine = true
                        )
                    }
                }
            }

            // STEP 3: TENDER BREAKDOWN, EXPENSES, CASH HANDOVER & TIME
            AuroraGlassCard(modifier = Modifier.fillMaxWidth(), cornerRadius = 20.dp) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            AuroraStatusBadge(text = "STEP 3", color = AuroraAmber)
                            Text("Sales & Cash Reconciliation", fontWeight = FontWeight.ExtraBold, fontSize = 13.5.sp, color = AuroraNavy)
                        }
                        if (isLoadingSales) {
                            CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = AuroraBlue)
                        }
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        ExecutiveBreakdownRow("M-Pesa Sales (${closeBaseline?.posSalesCount ?: 0} tx)", mpesaSales, AuroraEmerald)
                        ExecutiveBreakdownRow("Credit / Fleet Sales", creditSales, AuroraBlue)
                        ExecutiveBreakdownRow("POS Cash Recorded", cashSales, Color(0xFFD97706))
                        ExecutiveBreakdownRow("Expected Cash Handover", expectedCashHandover, AuroraNavy)
                    }

                    if (posTotalSales > 0.0) {
                        Text(
                            text = "Auto POS Sales: ${formatExactPriceKes(posTotalSales)} • Declared Diff: ${if (salesVsPosDiff >= 0) "+" else "-"}${formatExactPriceKes(kotlin.math.abs(salesVsPosDiff))}",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (kotlin.math.abs(salesVsPosDiff) < 1.0) Color(0xFF047857) else AuroraAmber
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = totalSalesAmount,
                            onValueChange = onTotalSalesChanged,
                            modifier = Modifier.weight(1f),
                            label = { Text("Declared Total Sales *", fontSize = 11.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(12.dp),
                            singleLine = true
                        )
                        OutlinedTextField(
                            value = shiftExpenses,
                            onValueChange = onExpensesChanged,
                            modifier = Modifier.weight(1f),
                            label = { Text("Expenses (KES)", fontSize = 11.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(12.dp),
                            singleLine = true
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Physical Cash Handed In *", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = AuroraNavy)
                        if (expectedCashHandover > 0.0) {
                            Text(
                                text = "Match ${formatExactPriceKes(expectedCashHandover)}",
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = AuroraEmerald,
                                modifier = Modifier.clickable {
                                    onAmountReceivedChanged(String.format(Locale.US, "%.2f", expectedCashHandover))
                                }
                            )
                        }
                    }

                    OutlinedTextField(
                        value = amountReceived,
                        onValueChange = onAmountReceivedChanged,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Actual Physical Cash Counted (KES)", fontSize = 11.sp) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        shape = RoundedCornerShape(12.dp),
                        singleLine = true
                    )

                    if (amountReceivedVal > 0) {
                        val isShortage = cashVariance < -0.5
                        val isSurplus = cashVariance > 0.5
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                            color = if (isShortage) Color(0xFFFEF2F2) else if (isSurplus) Color(0xFFEFF6FF) else Color(0xFFF0FDF4),
                            border = BorderStroke(1.dp, if (isShortage) Color(0xFFFECACA) else if (isSurplus) Color(0xFFBFDBFE) else Color(0xFFBBF7D0))
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = if (isShortage) "Cash Shortage" else if (isSurplus) "Cash Surplus" else "Exact Cash Matched",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.5.sp,
                                    color = if (isShortage) AuroraRose else if (isSurplus) AuroraBlue else AuroraEmerald
                                )
                                Text(
                                    text = "${if (cashVariance >= 0) "+" else "-"}${formatExactPriceKes(kotlin.math.abs(cashVariance))}",
                                    fontWeight = FontWeight.Black,
                                    fontSize = 12.5.sp,
                                    color = if (isShortage) AuroraRose else if (isSurplus) AuroraBlue else AuroraEmerald
                                )
                            }
                        }
                    }

                    // Closing Time Selector
                    Surface(
                        modifier = Modifier.fillMaxWidth().clickable {
                            android.app.TimePickerDialog(
                                context,
                                { _, h, m -> onTimeChanged(h, m) },
                                customHour.coerceAtLeast(0),
                                customMinute.coerceAtLeast(0),
                                false
                            ).show()
                        },
                        shape = RoundedCornerShape(12.dp),
                        color = Color(0xFFF4F8FF),
                        border = BorderStroke(1.dp, AuroraBorderBlue)
                    ) {
                        val h = customHour.coerceAtLeast(0)
                        val m = customMinute.coerceAtLeast(0)
                        val ampm = if (h < 12) "AM" else "PM"
                        val h12 = if (h == 0) 12 else if (h > 12) h - 12 else h
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Closing Time: $h12:${m.toString().padStart(2, '0')} $ampm", fontWeight = FontWeight.Bold, fontSize = 12.sp, color = AuroraNavy)
                            AuroraStatusBadge(text = "ADJUST", color = AuroraBlue)
                        }
                    }

                    OutlinedTextField(
                        value = closeAuditNote,
                        onValueChange = onAuditNoteChanged,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Handover Notes & Variance Justification", fontSize = 11.sp) },
                        shape = RoundedCornerShape(12.dp),
                        singleLine = true
                    )
                }
            }
        }

        // Sticky Frosted Action Footer
        HorizontalDivider(color = AuroraBorderBlue, thickness = 1.dp)
        Surface(color = Color.White.copy(alpha = 0.96f), shadowElevation = 10.dp, modifier = Modifier.fillMaxWidth()) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp)
            ) {
                OutlinedButton(
                    onClick = onDismiss,
                    modifier = Modifier.weight(0.9f).height(48.dp),
                    shape = RoundedCornerShape(50),
                    border = BorderStroke(1.2.dp, AuroraBorder)
                ) {
                    Text("Cancel", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = TextSecondary)
                }

                AuroraPillButton(
                    text = if (isLoading) "Closing Shift..." else "Confirm Close Shift",
                    onClick = onClose,
                    icon = Icons.Rounded.Stop,
                    enabled = !isLoading,
                    isLoading = isLoading,
                    gradientColors = listOf(Color(0xFF991B1B), AuroraRose),
                    modifier = Modifier.weight(1.45f)
                )
            }
        }
    }
}

@Composable
fun ExecutiveBreakdownRow(label: String, amount: Double, color: Color) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(8.dp),
        color = Color(0xFFF8FAFC)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(label, fontSize = 11.sp, color = Color(0xFF475569), fontWeight = FontWeight.Medium)
            Text(
                "KES ${String.format("%,.0f", amount)}",
                fontSize = 12.sp,
                color = color,
                fontWeight = FontWeight.Bold
            )
        }
    }
}
