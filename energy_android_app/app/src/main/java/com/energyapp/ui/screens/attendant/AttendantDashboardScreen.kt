package com.energyapp.ui.screens.attendant

import androidx.activity.compose.BackHandler
import androidx.compose.animation.*
import androidx.compose.animation.core.*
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.ExitToApp
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.energyapp.R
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
    onNavigateToLubes: () -> Unit = {},
    onNavigateToGases: () -> Unit = {},
    onNavigateToShiftDetails: () -> Unit,
    onNavigateToCashDrops: () -> Unit = {},
    onNavigateToReturnFuel: () -> Unit = {},
    onNavigateToExpenses: () -> Unit = {},
    onLogout: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()

    LaunchedEffect(Unit) {
        viewModel.refresh()
    }

    val currentTime = remember {
        SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date())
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

    // Exact same White → Soft Sky-Blue Pearl Canvas as Record Sale (SalesScreen)
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        Color.White,
                        Color(0xFFF3F8FF),
                        Color(0xFFEAF3FE)
                    )
                )
            )
    ) {
        Scaffold(
            modifier = Modifier.fillMaxSize(),
            snackbarHost = { SnackbarHost(snackbarHostState) },
            containerColor = Color.Transparent,
            topBar = {
                AlphaPlusAttendantHeader(
                    attendantName = fullName.ifBlank { "ATTENDANT" },
                    onLogout = onLogout
                )
            }
        ) { paddingValues ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .padding(start = 12.dp, end = 12.dp, top = 6.dp, bottom = 10.dp)
            ) {
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(9.dp)
                ) {
                    // 1. Compact Station & Dispenser Telemetry Pill Strip (matches Pump/Rate pill in Record Sale)
                    AlphaPlusStationTelemetryStrip(
                        stationName = uiState.assignedStationName,
                        pumps = uiState.pumps,
                        activeShifts = uiState.activeShifts,
                        shiftLabel = if (isDayShift) "Day Shift" else "Night Shift",
                        currentTime = currentTime,
                        onOpenShiftClick = { viewModel.showStartShiftDialog() },
                        onCloseShiftClick = { shift -> viewModel.showCloseShiftDialogForPump(shift) }
                    )

                    // 2. Quick POS Launcher Cards (Fuel, Lubricants & LPG Gases with Curved Wave & 3D Artwork)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        AlphaPlusQuickLaunchCard(
                            title = "Fuel POS",
                            subtitle = "M-Pesa C2B & Cash",
                            drawableRes = R.drawable.ic_nozzle_gold,
                            onClick = onNavigateToSales,
                            modifier = Modifier.weight(1f)
                        )
                        AlphaPlusQuickLaunchCard(
                            title = "Lubricants",
                            subtitle = "Multi-SKU Cart",
                            drawableRes = R.drawable.ic_lubes_bottles,
                            onClick = onNavigateToLubes,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    AlphaPlusQuickLaunchCard(
                        title = "LPG Gases POS",
                        subtitle = "6kg / 13kg Refill & Cylinders • M-Pesa C2B",
                        drawableRes = R.drawable.ic_gas_cylinder,
                        onClick = onNavigateToGases,
                        modifier = Modifier.fillMaxWidth()
                    )

                    // 3. Forecourt Collections Section Header
                    AlphaPlusSectionHeader(
                        title = "Forecourt Collections",
                        subtitle = "M-Pesa, Cash, Gases, Lubes, Visa & Credit"
                    )

                    // Featured Full-Width M-Pesa Collections Card (White + Sky Border + Signature Curve Wave)
                    AlphaPlusMpesaCollectionsCard(
                        amount = uiState.totalMpesaSales
                    )

                    // Row 1: Cash Tender + Total Collections
                    val grandTotal = uiState.totalMpesaSales +
                        uiState.totalCashSales +
                        uiState.totalVisaCardSales +
                        uiState.totalCreditSales +
                        uiState.totalLubesSold +
                        uiState.totalGasesSold
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        AlphaPlusSummaryMiniCard(
                            title = "Cash Tender",
                            badge = "CASH",
                            amount = uiState.totalCashSales,
                            icon = Icons.Rounded.AccountBalanceWallet,
                            iconBg = Color(0xFFFFFBEB),
                            iconTint = Color(0xFFD97706),
                            badgeBg = Color(0xFFFEF3C7),
                            badgeText = Color(0xFFB45309),
                            borderColor = Color(0xFFFDE68A),
                            waveColors = listOf(Color(0xFFFEF3C7), Color(0xFFFCD34D), Color(0xFFD97706)),
                            modifier = Modifier.weight(1f)
                        )
                        AlphaPlusSummaryMiniCard(
                            title = "Total Sales",
                            badge = "LIVE",
                            amount = grandTotal,
                            icon = Icons.Rounded.PointOfSale,
                            iconBg = Color(0xFFEFF6FF),
                            iconTint = Color(0xFF1D4ED8),
                            badgeBg = Color(0xFFDCEBFF),
                            badgeText = Color(0xFF1D4ED8),
                            borderColor = Color(0xFF93C5FD),
                            waveColors = listOf(Color(0xFFE0F2FE), Color(0xFF93C5FD), Color(0xFF1D4ED8)),
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // Row 2: Gases Sold + Lubes Sold
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        AlphaPlusSummaryMiniCard(
                            title = "Gases Sold (${uiState.totalGasesUnits} cyl)",
                            badge = "LPG",
                            amount = uiState.totalGasesSold,
                            icon = Icons.Rounded.LocalFireDepartment,
                            iconBg = Color(0xFFF0F9FF),
                            iconTint = Color(0xFF0284C7),
                            badgeBg = Color(0xFFE0F2FE),
                            badgeText = Color(0xFF0369A1),
                            borderColor = Color(0xFF7DD3FC),
                            waveColors = listOf(Color(0xFFE0F2FE), Color(0xFF38BDF8), Color(0xFF0284C7)),
                            onClick = onNavigateToGases,
                            modifier = Modifier.weight(1f)
                        )
                        AlphaPlusSummaryMiniCard(
                            title = "Lubes Sold (${uiState.totalLubesUnits} pcs)",
                            badge = "LUBES",
                            amount = uiState.totalLubesSold,
                            icon = Icons.Rounded.WaterDrop,
                            iconBg = Color(0xFFFFF7ED),
                            iconTint = Color(0xFFEA580C),
                            badgeBg = Color(0xFFFFEDD5),
                            badgeText = Color(0xFFC2410C),
                            borderColor = Color(0xFFFDBA74),
                            waveColors = listOf(Color(0xFFFFEDD5), Color(0xFFFB923C), Color(0xFFEA580C)),
                            onClick = onNavigateToLubes,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // Row 3: Visa Card Amounts + Credit Sales
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        AlphaPlusSummaryMiniCard(
                            title = "Visa / Card",
                            badge = if (uiState.totalVisaCardCount > 0) "${uiState.totalVisaCardCount} TX" else "VISA",
                            amount = uiState.totalVisaCardSales,
                            icon = Icons.Rounded.CreditCard,
                            iconBg = Color(0xFFEEF2FF),
                            iconTint = Color(0xFF4338CA),
                            badgeBg = Color(0xFFE0E7FF),
                            badgeText = Color(0xFF3730A3),
                            borderColor = Color(0xFFA5B4FC),
                            waveColors = listOf(Color(0xFFE0E7FF), Color(0xFF818CF8), Color(0xFF4338CA)),
                            modifier = Modifier.weight(1f)
                        )
                        AlphaPlusSummaryMiniCard(
                            title = "Credit Sales",
                            badge = if (uiState.totalCreditCount > 0) "${uiState.totalCreditCount} CR" else "CREDIT",
                            amount = uiState.totalCreditSales,
                            icon = Icons.Rounded.ReceiptLong,
                            iconBg = Color(0xFFFAF5FF),
                            iconTint = Color(0xFF7C3AED),
                            badgeBg = Color(0xFFF3E8FF),
                            badgeText = Color(0xFF6D28D9),
                            borderColor = Color(0xFFD8B4FE),
                            waveColors = listOf(Color(0xFFF3E8FF), Color(0xFFC084FC), Color(0xFF7C3AED)),
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // Cash Drops & Close-Shift Helper Card (separate page for drops + remaining cash totals)
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .clickable { onNavigateToCashDrops() },
                        shape = RoundedCornerShape(16.dp),
                        color = Color.White,
                        border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                        shadowElevation = 1.5.dp
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Color(0xFFECFDF5),
                                modifier = Modifier.size(40.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Rounded.Savings,
                                        contentDescription = null,
                                        tint = Color(0xFF059669),
                                        modifier = Modifier.size(21.dp)
                                    )
                                }
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = "Cash Drops & Close Helper",
                                        fontSize = 12.5.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color(0xFF0A224E)
                                    )
                                    Surface(
                                        shape = RoundedCornerShape(6.dp),
                                        color = Color(0xFFD1FAE5)
                                    ) {
                                        Text(
                                            text = "${uiState.cashDropsToday.size} DROPS",
                                            fontSize = 9.sp,
                                            fontWeight = FontWeight.Black,
                                            color = Color(0xFF065F46),
                                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 1.dp)
                                        )
                                    }
                                }
                                Text(
                                    text = String.format(
                                        Locale.US,
                                        "Dropped Safe KES %,.0f • Left w/ You KES %,.0f",
                                        uiState.totalCashDroppedToday,
                                        uiState.remainingCashWithAttendant
                                    ),
                                    fontSize = 10.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = Color(0xFF047857),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                                contentDescription = null,
                                tint = Color(0xFF059669)
                            )
                        }
                    }

                    // Return Fuel (RTT: Pump Test & Excess Fueling) + Shift Petty Cash Expenses Cards
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        AlphaPlusToolCard(
                            title = "Return Fuel",
                            subtitle = if (uiState.totalRttLitersToday > 0.0) {
                                String.format(
                                    Locale.US,
                                    "%.1f L • KES %,.0f",
                                    uiState.totalRttLitersToday,
                                    uiState.totalRttAmountToday
                                )
                            } else {
                                "Pump test & excess fuel"
                            },
                            badge = "RTT",
                            icon = Icons.Rounded.Undo,
                            accentColor = Color(0xFFEA580C),
                            iconBg = Color(0xFFFFF7ED),
                            onClick = onNavigateToReturnFuel,
                            modifier = Modifier.weight(1f)
                        )
                        AlphaPlusToolCard(
                            title = "Shift Expenses",
                            subtitle = if (uiState.totalExpensesToday > 0.0) {
                                String.format(
                                    Locale.US,
                                    "%d bills • KES %,.0f",
                                    uiState.expensesToday.size,
                                    uiState.totalExpensesToday
                                )
                            } else {
                                "Capture petty cash"
                            },
                            badge = "OPEX",
                            icon = Icons.Rounded.Receipt,
                            accentColor = Color(0xFFE11D48),
                            iconBg = Color(0xFFFFF1F2),
                            onClick = onNavigateToExpenses,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // 4. Station & Audit Controls
                    AlphaPlusSectionHeader(
                        title = "Dispenser & Audit Tools",
                        subtitle = "Shift meters, logs & live refresh"
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        AlphaPlusToolCard(
                            title = "Shift Logs",
                            subtitle = "View meters & history",
                            badge = "AUDIT",
                            icon = Icons.Rounded.Schedule,
                            accentColor = Color(0xFF1D4ED8),
                            iconBg = Color(0xFFEFF6FF),
                            onClick = onNavigateToShiftDetails,
                            modifier = Modifier.weight(1f)
                        )
                        AlphaPlusToolCard(
                            title = "Sync Forecourt",
                            subtitle = "Reload pumps & sales",
                            badge = "ONLINE",
                            icon = Icons.Rounded.Sync,
                            accentColor = Color(0xFF16A34A),
                            iconBg = Color(0xFFECFDF5),
                            onClick = { viewModel.refresh() },
                            modifier = Modifier.weight(1f)
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        AlphaPlusToolCard(
                            title = "58mm X-Report",
                            subtitle = if (uiState.printer.isPrintingReceipt) "Printing P58E..." else "Print live shift audit",
                            badge = "PRINT",
                            icon = Icons.Rounded.Print,
                            accentColor = Color(0xFF0F766E),
                            iconBg = Color(0xFFF0FDFA),
                            onClick = {
                                if (!uiState.printer.isPrintingReceipt) {
                                    viewModel.printShiftXReport58mm(fullName)
                                }
                            },
                            modifier = Modifier.weight(1f)
                        )
                        AlphaPlusToolCard(
                            title = "P58E Printer",
                            subtitle = uiState.printer.savedPrinterName ?: "Tap to select printer",
                            badge = "BT",
                            icon = Icons.Rounded.Bluetooth,
                            accentColor = Color(0xFF0369A1),
                            iconBg = Color(0xFFF0F9FF),
                            onClick = { viewModel.openPrinterPicker() },
                            modifier = Modifier.weight(1f)
                        )
                    }

                    PrinterStatusBanner(
                        message = uiState.printer.statusMessage,
                        isError = uiState.printer.statusIsError,
                        onDismiss = viewModel::dismissPrinterStatus,
                        onOpenPrinterPicker = viewModel::openPrinterPicker
                    )

                    // 5. Sleek Compact EPRA Status Strip
                    AlphaPlusComplianceStrip(
                        pumpsCount = uiState.pumps.size,
                        stationName = uiState.assignedStationName
                    )
                }

                // 6. Signature Glossy Navy Capsule CTA (exact match to Record Sale Screen)
                Spacer(modifier = Modifier.height(8.dp))
                RecordSaleCapsuleButton(
                    text = "Record Sale",
                    isLoading = uiState.isLoading,
                    enabled = true,
                    onClick = onNavigateToSales
                )
            }
        }

        // Native Executive Start Shift Dialog (supports multi-pump dual-nozzle opening)
        if (uiState.showStartShiftDialog) {
            val openNow = remember { Calendar.getInstance() }
            Dialog(
                onDismissRequest = { viewModel.hideStartShiftDialog() },
                properties = DialogProperties(
                    usePlatformDefaultWidth = false,
                    decorFitsSystemWindows = false
                )
            ) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = Color(0xFFF3F8FF)
                ) {
                    ExecutiveStartShiftScreenContent(
                        pumps = uiState.availablePumpsForNewShift,
                        shifts = uiState.shifts,
                        selectedPumpId = uiState.selectedPumpId,
                        selectedShiftId = uiState.selectedShiftId,
                        openingReading = uiState.openingReading,
                        openingNozzle1Reading = uiState.openingNozzle1Reading,
                        openingNozzle2Reading = uiState.openingNozzle2Reading,
                        assignNozzleA = uiState.assignNozzleA,
                        assignNozzleB = uiState.assignNozzleB,
                        openingSalesReading = uiState.openingSalesReading,
                        openingDipReading = uiState.openingDipReading,
                        openingCashFloat = uiState.openingCashFloat,
                        fuelPricePerLiter = uiState.fuelPricePerLiter,
                        openingAuditNote = uiState.openingAuditNote,
                        baseline = uiState.baseline,
                        isLoadingBaseline = uiState.isLoadingBaseline,
                        customHour = uiState.customOpeningHour.takeIf { it >= 0 }
                            ?: openNow.get(Calendar.HOUR_OF_DAY),
                        customMinute = uiState.customOpeningMinute.takeIf { it >= 0 }
                            ?: openNow.get(Calendar.MINUTE),
                        isLoading = uiState.isShiftLoading,
                        errorMessage = uiState.error,
                        onPumpSelected = viewModel::updateSelectedPump,
                        onShiftSelected = viewModel::updateSelectedShift,
                        onReadingChanged = viewModel::updateOpeningReading,
                        onNozzle1ReadingChanged = viewModel::updateOpeningNozzle1Reading,
                        onNozzle2ReadingChanged = viewModel::updateOpeningNozzle2Reading,
                        onToggleNozzleA = { viewModel.toggleAssignNozzle("A") },
                        onToggleNozzleB = { viewModel.toggleAssignNozzle("B") },
                        onSalesReadingChanged = viewModel::updateOpeningSalesReading,
                        onDipReadingChanged = viewModel::updateOpeningDipReading,
                        onCashFloatChanged = viewModel::updateOpeningCashFloat,
                        onAuditNoteChanged = viewModel::updateOpeningAuditNote,
                        onSyncPhysicalToAuto = viewModel::syncPhysicalToAuto,
                        onTimeChanged = viewModel::updateCustomOpeningTime,
                        onStart = viewModel::startShift,
                        onDismiss = viewModel::hideStartShiftDialog
                    )
                }
            }
        }

        // Native Executive Close Shift Dialog (per pump shift with auto baseline & reconciliation)
        val shiftToClose = uiState.selectedPumpShiftToClose
        if (uiState.showCloseShiftDialog && shiftToClose != null) {
            val closeNow = remember { Calendar.getInstance() }
            val pumpNameToClose = uiState.pumps.find { it.pumpId == shiftToClose.pumpId }?.pumpName
                ?: "Pump ${shiftToClose.pumpId}"
            Dialog(
                onDismissRequest = { viewModel.hideCloseShiftDialog() },
                properties = DialogProperties(
                    usePlatformDefaultWidth = false,
                    decorFitsSystemWindows = false
                )
            ) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = Color(0xFFF3F8FF)
                ) {
                    ExecutiveCloseShiftScreenContent(
                        activeShift = shiftToClose,
                        pumpName = pumpNameToClose,
                        closingReading = uiState.closingReading,
                        closingNozzle1Reading = uiState.closingNozzle1Reading,
                        closingNozzle2Reading = uiState.closingNozzle2Reading,
                        closingSalesReading = uiState.closingSalesReading,
                        closingDipReading = uiState.closingDipReading,
                        closingCashFloat = uiState.closingCashFloat,
                        closeAuditNote = uiState.closeAuditNote,
                        closeBaseline = uiState.closeBaseline,
                        totalSalesAmount = uiState.totalSalesAmount,
                        amountReceived = uiState.amountReceived,
                        shiftExpenses = uiState.shiftExpenses,
                        customHour = uiState.customClosingHour.takeIf { it >= 0 }
                            ?: closeNow.get(Calendar.HOUR_OF_DAY),
                        customMinute = uiState.customClosingMinute.takeIf { it >= 0 }
                            ?: closeNow.get(Calendar.MINUTE),
                        mpesaSales = uiState.shiftMpesaSales,
                        creditSales = uiState.shiftCreditSales,
                        cashSales = uiState.shiftCashSales,
                        closingRttLiters = uiState.closingRttLiters,
                        onClosingRttLitersChanged = viewModel::updateClosingRttLiters,
                        isLoadingSales = uiState.isLoadingShiftSales,
                        isLoading = uiState.isShiftLoading,
                        errorMessage = uiState.error,
                        onClosingReadingChanged = viewModel::updateClosingReading,
                        onClosingNozzle1Changed = viewModel::updateClosingNozzle1Reading,
                        onClosingNozzle2Changed = viewModel::updateClosingNozzle2Reading,
                        onClosingSalesReadingChanged = viewModel::updateClosingSalesReading,
                        onClosingDipReadingChanged = viewModel::updateClosingDipReading,
                        onClosingCashFloatChanged = viewModel::updateClosingCashFloat,
                        onAuditNoteChanged = viewModel::updateCloseAuditNote,
                        onSyncPhysicalToExpected = viewModel::syncClosePhysicalToExpected,
                        onTotalSalesChanged = viewModel::updateTotalSalesAmount,
                        onAmountReceivedChanged = viewModel::updateAmountReceived,
                        onExpensesChanged = viewModel::updateShiftExpenses,
                        onTimeChanged = viewModel::updateCustomClosingTime,
                        onClose = viewModel::closeShift,
                        onDismiss = viewModel::hideCloseShiftDialog
                    )
                }
            }
        }

        P58EPrinterDialogHost(
            printerState = uiState.printer,
            requiredPermissions = viewModel.requiredBluetoothPermissions(),
            onPermissionResult = viewModel::onBluetoothPermissionResult,
            onSelectPrinter = viewModel::selectPrinterAndPrintXReport,
            onRefresh = viewModel::refreshPairedPrinters,
            onTestPrint = viewModel::testPrintP58E,
            onClearSaved = viewModel::clearSavedPrinter,
            onDismiss = viewModel::closePrinterPicker
        )
    }
}

// ══════════════════════════════════════════════════════════════════════════════
// ALPHAPULS FORECOURT CANOPY HEADER (Exact match to Record Sale Screen)
// ══════════════════════════════════════════════════════════════════════════════
@Composable
private fun AlphaPlusAttendantHeader(
    attendantName: String,
    onLogout: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color.White)
            .statusBarsPadding()
    ) {
        // Right-aligned daytime AlphaPlus Petrol Station Canopy Illustration
        Image(
            painter = painterResource(id = R.drawable.alphaplus_station_canopy),
            contentDescription = "AlphaPlus Fuel Station Canopy",
            contentScale = ContentScale.FillWidth,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .fillMaxWidth(0.50f)
                .height(86.dp)
                .padding(bottom = 2.dp)
        )

        // Signature smooth blue bottom curve wave sweeping across the header base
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
            // Top bar: Compact Sign Out left (keeps Canopy crisp on right) + Centered Green Attendant Pill
            Box(modifier = Modifier.fillMaxWidth()) {
                Surface(
                    shape = CircleShape,
                    color = Color.White.copy(alpha = 0.94f),
                    border = BorderStroke(1.dp, Color(0xFFFECDD3)),
                    modifier = Modifier
                        .align(Alignment.CenterStart)
                        .size(28.dp)
                        .clip(CircleShape)
                        .clickable { onLogout() }
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ExitToApp,
                            contentDescription = "Sign Out",
                            tint = Color(0xFFDC2626),
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }

                Surface(
                    shape = RoundedCornerShape(50),
                    color = Color.White,
                    border = BorderStroke(1.2.dp, Color(0xFF4ADE80)),
                    shadowElevation = 2.dp,
                    modifier = Modifier.align(Alignment.Center)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Person,
                            contentDescription = null,
                            tint = Color(0xFF15803D),
                            modifier = Modifier.size(15.dp)
                        )
                        Text(
                            text = attendantName.uppercase(Locale.US),
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFF15803D),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            letterSpacing = 0.4.sp
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(4.dp))

            // Brand Lockup Row on left (3D Fuel Nozzle emblem in blue arc ring + AlphaPlus Fuel Station)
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

@Composable
private fun AlphaPlusStationTelemetryStrip(
    stationName: String,
    pumps: List<PumpResponse>,
    activeShifts: List<PumpShiftResponse>,
    shiftLabel: String,
    currentTime: String,
    onOpenShiftClick: () -> Unit,
    onCloseShiftClick: (PumpShiftResponse) -> Unit
) {
    val activePumpIds = activeShifts.map { it.pumpId }.toSet()
    val hasAvailablePumpToOpen = pumps.any { it.pumpId !in activePumpIds }
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFFD0E2FA)),
        shadowElevation = 2.dp
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 9.dp),
            verticalArrangement = Arrangement.spacedBy(if (activeShifts.isNotEmpty()) 7.dp else 0.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.LocalGasStation,
                        contentDescription = null,
                        tint = Color(0xFFDC2626),
                        modifier = Modifier.size(18.dp)
                    )
                    val title = listOfNotNull(
                        stationName.takeIf { it.isNotBlank() } ?: "Station Forecourt",
                        shiftLabel,
                        currentTime
                    ).joinToString(" • ")
                    Text(
                        text = title,
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF0A224E),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (hasAvailablePumpToOpen) {
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = Color(0xFFEFF6FF),
                            border = BorderStroke(1.dp, Color(0xFF93C5FD)),
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .clickable { onOpenShiftClick() }
                        ) {
                            Text(
                                text = "+ Open Shift",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color(0xFF1D4ED8),
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
                            )
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(50),
                        color = Color(0xFFECFDF5),
                        border = BorderStroke(1.dp, Color(0xFF86EFAC))
                    ) {
                        Text(
                            text = if (activeShifts.isNotEmpty()) "${activeShifts.size} Active" else "${pumps.size} Ready",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFF15803D),
                            maxLines = 1,
                            softWrap = false,
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
                        )
                    }
                }
            }

            if (activeShifts.isNotEmpty()) {
                activeShifts.chunked(2).forEach { rowShifts ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        rowShifts.forEach { shift ->
                            val pumpName = pumps.find { it.pumpId == shift.pumpId }?.pumpName ?: "Pump ${shift.pumpId}"
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = Color(0xFFF3F8FF),
                                border = BorderStroke(0.9.dp, Color(0xFFBFDBFE)),
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable { onCloseShiftClick(shift) }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(7.dp)
                                            .background(Color(0xFF16A34A), CircleShape)
                                    )
                                    Text(
                                        text = "$pumpName • ${String.format("%,.0f", shift.openingReading)} L • Close",
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF0A224E),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                        if (rowShifts.size == 1) {
                            Spacer(modifier = Modifier.weight(1f))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AlphaPlusQuickLaunchCard(
    title: String,
    subtitle: String,
    drawableRes: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .height(64.dp)
            .clip(RoundedCornerShape(14.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFF93C5FD)),
        shadowElevation = 2.dp
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            Canvas(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(14.dp)
            ) {
                val w = size.width
                val h = size.height
                val path = Path().apply {
                    moveTo(0f, h * 0.78f)
                    cubicTo(w * 0.35f, h * 0.45f, w * 0.65f, h * 0.15f, w, h * 0.55f)
                    lineTo(w, h)
                    lineTo(0f, h)
                    close()
                }
                drawPath(
                    path = path,
                    brush = Brush.horizontalGradient(
                        listOf(Color(0xFFE0F2FE), Color(0xFF93C5FD), Color(0xFF3B82F6), Color(0xFF1D4ED8))
                    )
                )
            }

            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Image(
                    painter = painterResource(id = drawableRes),
                    contentDescription = title,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.size(38.dp)
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        fontSize = 13.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color(0xFF0A224E),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = subtitle,
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFF1D4ED8),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Surface(
                    shape = CircleShape,
                    color = Color(0xFF0A367E),
                    modifier = Modifier.requiredSize(22.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AlphaPlusSectionHeader(
    title: String,
    subtitle: String
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 2.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Box(
                modifier = Modifier
                    .width(3.5.dp)
                    .height(18.dp)
                    .background(
                        Brush.verticalGradient(listOf(Color(0xFF1D4ED8), Color(0xFF38BDF8))),
                        RoundedCornerShape(2.dp)
                    )
            )
            Column {
                Text(
                    text = title,
                    fontSize = 13.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF0A224E)
                )
                Text(
                    text = subtitle,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Medium,
                    color = Color(0xFF64748B)
                )
            }
        }
    }
}

@Composable
private fun AlphaPlusMpesaCollectionsCard(amount: Double) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFF86EFAC)),
        shadowElevation = 2.dp
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            Canvas(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(14.dp)
            ) {
                val w = size.width
                val h = size.height
                val path = Path().apply {
                    moveTo(0f, h * 0.78f)
                    cubicTo(w * 0.34f, h * 0.40f, w * 0.68f, h * 0.14f, w, h * 0.56f)
                    lineTo(w, h)
                    lineTo(0f, h)
                    close()
                }
                drawPath(
                    path = path,
                    brush = Brush.horizontalGradient(
                        listOf(Color(0xFFDCFCE7), Color(0xFF86EFAC), Color(0xFF22C55E), Color(0xFF15803D))
                    )
                )
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = Color(0xFF16A34A),
                        shadowElevation = 2.dp,
                        modifier = Modifier.size(44.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Rounded.PhoneAndroid,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(24.dp)
                            )
                        }
                    }

                    Column {
                        Text(
                            text = "KES ${String.format(Locale.US, "%,.0f", amount)}",
                            fontSize = 21.sp,
                            fontWeight = FontWeight.Black,
                            color = Color(0xFF0A224E)
                        )
                        Text(
                            text = "M-Pesa C2B & STK Collections",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF475569)
                        )
                    }
                }

                Surface(
                    shape = RoundedCornerShape(50),
                    color = Color(0xFFECFDF5),
                    border = BorderStroke(1.dp, Color(0xFF4ADE80))
                ) {
                    Text(
                        text = "INSTANT SYNC",
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color(0xFF15803D),
                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun AlphaPlusSummaryMiniCard(
    title: String,
    badge: String,
    amount: Double,
    icon: ImageVector,
    iconBg: Color,
    iconTint: Color,
    badgeBg: Color,
    badgeText: Color,
    borderColor: Color,
    waveColors: List<Color>,
    onClick: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .height(86.dp)
            .let { base ->
                if (onClick != null) base.clip(RoundedCornerShape(14.dp)).clickable { onClick() } else base
            },
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, borderColor),
        shadowElevation = 2.dp
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            Canvas(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(11.dp)
            ) {
                val w = size.width
                val h = size.height
                val path = Path().apply {
                    moveTo(0f, h * 0.78f)
                    cubicTo(w * 0.35f, h * 0.45f, w * 0.65f, h * 0.15f, w, h * 0.55f)
                    lineTo(w, h)
                    lineTo(0f, h)
                    close()
                }
                drawPath(path = path, brush = Brush.horizontalGradient(waveColors))
            }

            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = iconBg,
                        modifier = Modifier.size(26.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(16.dp))
                        }
                    }
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = badgeBg
                    ) {
                        Text(
                            text = badge,
                            fontSize = 8.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = badgeText,
                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                        )
                    }
                }

                Column {
                    Text(
                        text = "KES ${String.format(Locale.US, "%,.0f", amount)}",
                        fontSize = 15.5.sp,
                        fontWeight = FontWeight.Black,
                        color = Color(0xFF0A224E),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = title,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color(0xFF64748B),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
private fun AlphaPlusToolCard(
    title: String,
    subtitle: String,
    badge: String,
    icon: ImageVector,
    accentColor: Color,
    iconBg: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .height(64.dp)
            .clip(RoundedCornerShape(14.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFFBFDBFE)),
        shadowElevation = 1.5.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = iconBg,
                modifier = Modifier.size(36.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(icon, contentDescription = null, tint = accentColor, modifier = Modifier.size(19.dp))
                }
            }

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF0A224E),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = subtitle,
                    fontSize = 9.5.sp,
                    color = Color(0xFF64748B),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun AlphaPlusComplianceStrip(
    pumpsCount: Int,
    stationName: String
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFFD0E2FA)),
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
                    modifier = Modifier.size(26.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Rounded.Verified,
                            contentDescription = null,
                            tint = Color(0xFF16A34A),
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }
                Column {
                    Text(
                        text = "${stationName.ifBlank { "Forecourt" }} Dispensers ($pumpsCount Ready)",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF0A224E)
                    )
                    Text(
                        text = "eTIMS & EPRA Kenya weights & measures",
                        fontSize = 9.5.sp,
                        color = Color(0xFF64748B)
                    )
                }
            }

            Surface(
                color = Color(0xFFECFDF5),
                shape = RoundedCornerShape(50),
                border = BorderStroke(0.8.dp, Color(0xFF86EFAC))
            ) {
                Text(
                    text = "ONLINE",
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF15803D)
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
    openingNozzle1Reading: String = "",
    openingNozzle2Reading: String = "",
    assignNozzleA: Boolean = true,
    assignNozzleB: Boolean = true,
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
    onNozzle1ReadingChanged: ((String) -> Unit)? = null,
    onNozzle2ReadingChanged: ((String) -> Unit)? = null,
    onToggleNozzleA: (() -> Unit)? = null,
    onToggleNozzleB: (() -> Unit)? = null,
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
                                        subtitle = "Nozzle A & B",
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
                            val startPumpLabel = selectedPump?.pumpName ?: "Pump"
                            if (baseline != null) {
                                Text(
                                    text = "Auto Close Reading: ${String.format("%,.2f", autoMeter)} L • $startPumpLabel A ${String.format("%,.2f", baseline.autoOpeningNozzle1)} + B ${String.format("%,.2f", baseline.autoOpeningNozzle2)} (${baseline.meterSourceLabel})",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = TextSecondary
                                )
                            }
                            if (onNozzle1ReadingChanged != null && onNozzle2ReadingChanged != null) {
                                if (onToggleNozzleA != null && onToggleNozzleB != null) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = if (assignNozzleA) AuroraEmerald.copy(alpha = 0.14f) else Color(0xFFF1F5F9),
                                            border = BorderStroke(1.dp, if (assignNozzleA) AuroraEmerald else Color(0xFFCBD5E1)),
                                            modifier = Modifier.weight(1f).clickable { onToggleNozzleA() }
                                        ) {
                                            Text(
                                                text = if (assignNozzleA) "✓ Link Nozzle A" else "Nozzle A Unlinked",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = if (assignNozzleA) AuroraEmerald else TextSecondary,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                                maxLines = 1
                                            )
                                        }
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = if (assignNozzleB) AuroraEmerald.copy(alpha = 0.14f) else Color(0xFFF1F5F9),
                                            border = BorderStroke(1.dp, if (assignNozzleB) AuroraEmerald else Color(0xFFCBD5E1)),
                                            modifier = Modifier.weight(1f).clickable { onToggleNozzleB() }
                                        ) {
                                            Text(
                                                text = if (assignNozzleB) "✓ Link Nozzle B" else "Nozzle B Unlinked",
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = if (assignNozzleB) AuroraEmerald else TextSecondary,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                                maxLines = 1
                                            )
                                        }
                                    }
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedTextField(
                                        value = if (assignNozzleA) openingNozzle1Reading else "",
                                        onValueChange = onNozzle1ReadingChanged,
                                        enabled = assignNozzleA,
                                        modifier = Modifier.weight(1f),
                                        label = { Text("$startPumpLabel Nozzle A *", fontSize = 10.5.sp, maxLines = 1) },
                                        placeholder = { Text(if (assignNozzleA) "Nozzle A Start (L)" else "Unlinked", fontSize = 11.sp) },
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
                                    OutlinedTextField(
                                        value = if (assignNozzleB) openingNozzle2Reading else "",
                                        onValueChange = onNozzle2ReadingChanged,
                                        enabled = assignNozzleB,
                                        modifier = Modifier.weight(1f),
                                        label = { Text("$startPumpLabel Nozzle B", fontSize = 10.5.sp, maxLines = 1) },
                                        placeholder = { Text(if (assignNozzleB) "Nozzle B Start (L)" else "Unlinked", fontSize = 11.sp) },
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
                                Text(
                                    text = "Combined $startPumpLabel (Nozzle A + B): ${openingReading.ifBlank { "0.00" }} L",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = AuroraNavy
                                )
                            } else {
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
    closingNozzle1Reading: String = "",
    closingNozzle2Reading: String = "",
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
    closingRttLiters: String = "0",
    onClosingRttLitersChanged: (String) -> Unit = {},
    isLoadingSales: Boolean,
    isLoading: Boolean,
    errorMessage: String? = null,
    onClosingReadingChanged: (String) -> Unit,
    onClosingNozzle1Changed: ((String) -> Unit)? = null,
    onClosingNozzle2Changed: ((String) -> Unit)? = null,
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
    val rttLitersVal = closingRttLiters.toDoubleOrNull() ?: (closeBaseline?.rttLiters ?: 0.0)
    val rttAmountVal = rttLitersVal * exactPrice
    val rttTankBackVal = closeBaseline?.rttReturnToTankLiters?.takeIf { it > 0.0 } ?: rttLitersVal
    val expectedCloseDip = if (openDip > 0.0 || midRefills > 0.0) maxOf(0.0, openDip + midRefills - totalLiters + rttTankBackVal) else 0.0
    val physCloseDip = closingDipReading.toDoubleOrNull() ?: 0.0
    val hasDipVar = physCloseDip > 0.0 && (openDip > 0.0 || midRefills > 0.0)
    val tankVariance = if (hasDipVar) physCloseDip - expectedCloseDip else 0.0

    val autoCloseFloat = activeShift.openingCashFloat ?: 0.0
    val physCloseFloat = closingCashFloat.toDoubleOrNull() ?: autoCloseFloat
    val closeFloatDiff = physCloseFloat - autoCloseFloat

    val posTotalSales = closeBaseline?.posTotalAmount ?: 0.0
    val declaredSalesVal = totalSalesAmount.toDoubleOrNull() ?: 0.0
    val netSalesAfterRtt = maxOf(0.0, declaredSalesVal - rttAmountVal)
    val salesVsPosDiff = netSalesAfterRtt - posTotalSales
    val expensesVal = shiftExpenses.toDoubleOrNull() ?: 0.0
    val expectedCashHandover = maxOf(0.0, netSalesAfterRtt - mpesaSales - creditSales - expensesVal)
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

                    if (onClosingNozzle1Changed != null && onClosingNozzle2Changed != null) {
                        val openN1 = closeBaseline?.openingNozzle1 ?: activeShift.openingReading
                        val openN2 = closeBaseline?.openingNozzle2 ?: 0.0
                        val n1Sold = maxOf(0.0, (closingNozzle1Reading.toDoubleOrNull() ?: openN1) - openN1)
                        val n2Sold = maxOf(0.0, (closingNozzle2Reading.toDoubleOrNull() ?: openN2) - openN2)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = closingNozzle1Reading,
                                onValueChange = onClosingNozzle1Changed,
                                modifier = Modifier.weight(1f),
                                label = { Text("$pumpName Nozzle A (${String.format("%.1f", n1Sold)} L)", fontSize = 10.sp, maxLines = 1) },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                shape = RoundedCornerShape(12.dp),
                                singleLine = true
                            )
                            OutlinedTextField(
                                value = closingNozzle2Reading,
                                onValueChange = onClosingNozzle2Changed,
                                modifier = Modifier.weight(1f),
                                label = { Text("$pumpName Nozzle B (${String.format("%.1f", n2Sold)} L)", fontSize = 10.sp, maxLines = 1) },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                shape = RoundedCornerShape(12.dp),
                                singleLine = true
                            )
                        }
                        OutlinedTextField(
                            value = closingSalesReading,
                            onValueChange = onClosingSalesReadingChanged,
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text("Display Sales (KES) • $pumpName A+B Close: ${closingReading.ifBlank { "0.00" }} L", fontSize = 10.5.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(12.dp),
                            singleLine = true
                        )
                    } else {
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

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = closingRttLiters,
                            onValueChange = onClosingRttLitersChanged,
                            modifier = Modifier.weight(1f),
                            label = { Text("Return Fuel RTT (L)", fontSize = 10.5.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(12.dp),
                            singleLine = true
                        )
                        Surface(
                            modifier = Modifier.weight(1.1f),
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFFFF7ED),
                            border = BorderStroke(1.dp, Color(0xFFFDBA74))
                        ) {
                            Column(Modifier.padding(horizontal = 10.dp, vertical = 8.dp)) {
                                Text("RTT Deduct (−Sales)", fontSize = 9.5.sp, fontWeight = FontWeight.Bold, color = Color(0xFFC2410C))
                                Text(
                                    text = "−${formatExactPriceKes(rttAmountVal)}",
                                    fontSize = 12.5.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color(0xFF9A3412)
                                )
                            }
                        }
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
