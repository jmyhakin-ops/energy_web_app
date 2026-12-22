package com.energyapp.ui.screens.attendant

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.*
import androidx.compose.ui.draw.alpha
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.filled.*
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import com.energyapp.R
import com.energyapp.ui.components.ErrorDialog
import com.energyapp.ui.components.LoadingDialog
import com.energyapp.ui.theme.*
import com.energyapp.ui.components.*
import com.energyapp.data.remote.models.NozzleMeterSnapshot
import com.energyapp.data.remote.models.PumpShiftResponse
import com.energyapp.data.remote.models.StartShiftBaseline
import com.energyapp.data.remote.models.formatExactPriceKes
import com.energyapp.data.remote.C2BTransactionResponse
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

/**
 * Sales Screen - Modern Light Professional 2024 Design
 * Features:
 * - LIGHT gradient colors matching main screen
 * - Cash + M-Pesa payment options
 * - Auto-calculate liters from amount
 * - Receipt number like web app (RCP-XXXXX)
 * - Keyboard-aware scrolling (imePadding)
 * - User and Shift info display
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SalesScreen(
    viewModel: SalesViewModel,
    onNavigateBack: () -> Unit,
    onNavigateToLubes: () -> Unit = {},
    onNavigateToGases: () -> Unit = {}
) {
    val uiState by viewModel.uiState.collectAsState()
    val scrollState = rememberScrollState()
    val coroutineScope = rememberCoroutineScope()
    var pumpExpandTrigger by remember { mutableIntStateOf(0) }

    val bluetoothPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val allGranted = results.values.all { it }
        viewModel.onBluetoothPermissionResult(allGranted)
    }

    LaunchedEffect(uiState.needsBluetoothPermission) {
        if (uiState.needsBluetoothPermission) {
            bluetoothPermissionLauncher.launch(viewModel.requiredBluetoothPermissions())
        }
    }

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
            containerColor = Color.Transparent,
            topBar = {
                val activePumpNozzleLabel = uiState.selectedPump?.let { "${it.pumpName} Nozzle ${uiState.selectedNozzle}" } ?: ""
                LightHeader(
                    receiptNumber = uiState.receiptNumber,
                    userName = uiState.loggedInUserName,
                    shiftName = uiState.currentShiftName,
                    pumpName = activePumpNozzleLabel,
                    stationName = uiState.assignedStationName,
                    onNavigateBack = onNavigateBack,
                    onNavigateToLubes = onNavigateToLubes
                )
            }
        ) { paddingValues ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .imePadding()
                    .padding(start = 12.dp, end = 12.dp, top = 6.dp, bottom = 10.dp)
            ) {
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(scrollState),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (uiState.pendingTransactions.isNotEmpty()) {
                        PendingTransactionsBadge(
                            pendingCount = uiState.pendingTransactions.count {
                                it.status == PendingStatus.WAITING_FOR_PIN || it.status == PendingStatus.PROCESSING
                            },
                            completedCount = uiState.pendingTransactions.count { it.status == PendingStatus.COMPLETED },
                            onClick = { viewModel.togglePendingDialog() }
                        )
                    }

                    // 1. Slim One-Line Pump Dropdown (>1 pump) + Live Start/Running Meter + Direct Nozzle [A] [B] Toggle Bar
                    val activeTank = uiState.selectedPump?.fuelTypeId?.let { uiState.tankStockByFuelType[it] }
                    val activeNozzleMeter = uiState.selectedPump?.let { uiState.nozzleMetersByPumpId[it.pumpId] }
                    FuelTypePumpSwitcher(
                        pumps = uiState.pumps,
                        selectedPump = uiState.selectedPump,
                        selectedNozzle = uiState.selectedNozzle,
                        tankStock = activeTank,
                        nozzleMeter = activeNozzleMeter,
                        isLoading = uiState.isLoadingPumps,
                        isPumpLocked = uiState.isPumpLocked,
                        hasReconcileLockedShift = uiState.hasReconcileLockedShift,
                        expandSignal = pumpExpandTrigger,
                        onRefreshPumps = { viewModel.loadPumps() },
                        onRefreshNozzleMeter = { viewModel.refreshActiveNozzleMeters() },
                        onPumpSelect = { viewModel.selectPump(it) },
                        onNozzleSelect = { viewModel.selectNozzle(it) }
                    )

                    if (uiState.hasReconcileLockedShift) {
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp),
                            color = Color(0xFFEEF2FF),
                            border = BorderStroke(1.2.dp, Color(0xFF818CF8))
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 9.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Lock,
                                    contentDescription = null,
                                    tint = Color(0xFF4338CA),
                                    modifier = Modifier.size(20.dp)
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "Shift Handover Sales-Locked (${uiState.lockedReconShiftLabel.ifBlank { "Open for Reconcile" }})",
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color(0xFF1E1B4B)
                                    )
                                    Text(
                                        text = "New sales blocked so next attendant can run. Tap Reconcile to link >3 min M-Pesa.",
                                        fontSize = 10.sp,
                                        color = Color(0xFF3730A3)
                                    )
                                }
                                Surface(
                                    onClick = { viewModel.openReconcileDialog() },
                                    shape = RoundedCornerShape(50),
                                    color = Color(0xFF4F46E5)
                                ) {
                                    Text(
                                        text = "Reconcile",
                                        fontSize = 10.5.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color.White,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                    )
                                }
                            }
                        }
                    }

                    // 2. Live M-Pesa Till Header Strip + Direct LINK Cards
                    val splitTotalVal = uiState.combinedGrandTotal
                    val splitCashVal = uiState.splitCashVal
                    val awaitingMpesaAmt = if (
                        uiState.isSplitPaymentMode &&
                        splitTotalVal > 0.0 &&
                        splitCashVal > 0.0 &&
                        splitCashVal < splitTotalVal - 0.01
                    ) {
                        uiState.splitAwaitingMpesaVal
                    } else null

                    C2BTransactionGrid(
                        transactions = uiState.c2bTransactions,
                        selectedTransaction = uiState.selectedC2BTransaction,
                        isLoading = uiState.isLoadingC2B,
                        error = uiState.c2bError,
                        onTransactionSelect = viewModel::selectC2BTransaction,
                        onRefresh = viewModel::refreshC2BTransactions,
                        onLinkPayment = { viewModel.linkC2BPayment(print58mmAfter = false) },
                        isProcessing = uiState.isProcessing,
                        tillNumber = uiState.assignedMpesaTill.ifBlank { uiState.assignedMpesaShortcode },
                        onLinkAndPrintPayment = null,
                        onOpenReconcile = { viewModel.openReconcileDialog() },
                        awaitingMatchAmount = awaitingMpesaAmt,
                        remoteSearchQuery = uiState.c2bSearchQuery,
                        onRemoteSearchQueryChange = viewModel::onC2BSearchQueryChange,
                        remoteSearchResults = uiState.c2bSearchResults,
                        isSearchingRemote = uiState.isSearchingC2B,
                        expiryWindowMs = uiState.c2bVisibilityWindowMs
                    )

                    // 3. Amount (KES) & Volume (Litres) Dual Card + Denominations + Split (Cash + M-Pesa C2B)
                    AmountLitersSection(
                        amount = uiState.amount,
                        onAmountChange = viewModel::onAmountChange,
                        litersSold = uiState.litersSold,
                        enabled = !uiState.isProcessing,
                        onAddDenomination = viewModel::addCashDenomination,
                        isSplitPaymentMode = uiState.isSplitPaymentMode,
                        onToggleSplitMode = viewModel::toggleSplitPaymentMode,
                        splitCashAmountText = uiState.splitCashAmountText,
                        onSplitCashAmountChange = viewModel::onSplitCashAmountChange,
                        combinedGrandTotal = uiState.combinedGrandTotal,
                        hasCombinedItems = uiState.hasCombinedItems
                    )

                    // 3b. Combined Multi-Item Sale Provision (Fuel + Lubes + LPG Gases in ONE transaction)
                    CombinedMultiItemBasketCard(
                        fuelAmount = uiState.fuelAmountValue,
                        fuelLabel = uiState.selectedPump?.let { "${it.pumpName} Nozzle ${uiState.selectedNozzle}" } ?: "Fuel",
                        lubeItems = uiState.cartLubeItems,
                        gasItems = uiState.cartGasItems,
                        grandTotal = uiState.combinedGrandTotal,
                        enabled = !uiState.isProcessing,
                        onAddLube = { viewModel.toggleAddLubesDialog(true) },
                        onAddGas = { viewModel.toggleAddGasesDialog(true) },
                        onIncrementLube = viewModel::incrementCartLube,
                        onDecrementLube = viewModel::decrementCartLube,
                        onRemoveLube = viewModel::removeCartLube,
                        onIncrementGas = viewModel::incrementCartGas,
                        onDecrementGas = viewModel::decrementCartGas,
                        onRemoveGas = viewModel::removeCartGas,
                        onClearBasket = viewModel::clearCombinedBasket
                    )

                    // Validation Error Banner
                    uiState.validationError?.let { error ->
                        ErrorBanner(error)
                    }

                    // 4. Fuel > , Lubes > & Gases > Quick Mode Cards
                    DualFuelLubesCardsRow(
                        onSelectFuel = {
                            if (!uiState.isPumpLocked && uiState.pumps.size > 1) {
                                pumpExpandTrigger++
                            }
                            coroutineScope.launch { scrollState.animateScrollTo(0) }
                        },
                        onNavigateToLubes = onNavigateToLubes,
                        onNavigateToGases = onNavigateToGases
                    )
                }

                // 5. Pinned Glossy Navy Capsule CTA: Record Sale + 58mm P58E Print + Printer Setup
                PrinterStatusBanner(
                    message = uiState.printerStatusMessage,
                    isError = uiState.printerStatusIsError,
                    onDismiss = viewModel::dismissPrinterStatus,
                    onOpenPrinterPicker = viewModel::openPrinterPicker
                )
                Spacer(modifier = Modifier.height(6.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    val btnTotalAmt = uiState.combinedGrandTotal
                    val btnCashAmt = uiState.splitCashVal
                    val btnAwaitMpesa = uiState.splitAwaitingMpesaVal
                    val salesLockedNoLiveShift = uiState.hasReconcileLockedShift && uiState.pumps.none { it.currentShiftId != null }
                    RecordSaleCapsuleButton(
                        text = when {
                            salesLockedNoLiveShift -> "Sales Locked 🔒"
                            uiState.isProcessing -> "Saving..."
                            uiState.isSplitPaymentMode -> when {
                                btnTotalAmt <= 0.0 -> "Enter Total First"
                                btnCashAmt <= 0.0 || btnCashAmt >= btnTotalAmt -> "Enter Cash First"
                                else -> "Await Link (KES ${String.format(java.util.Locale.US, "%,.0f", btnAwaitMpesa)})"
                            }
                            uiState.selectedC2BTransaction != null -> "Link (${uiState.selectedC2BTransaction?.displayAmount})"
                            uiState.hasCombinedItems -> "Record Combo (${String.format(java.util.Locale.US, "%,.0f", btnTotalAmt)})"
                            else -> "Record Sale"
                        },
                        isLoading = uiState.isProcessing,
                        enabled = !uiState.isProcessing && !salesLockedNoLiveShift,
                        onClick = {
                            if (uiState.isSplitPaymentMode || uiState.hasCombinedItems) {
                                viewModel.setPaymentMethod(PaymentMethod.CASH)
                                viewModel.processPayment(print58mmAfter = false)
                            } else if (uiState.selectedC2BTransaction != null) {
                                viewModel.linkC2BPayment(print58mmAfter = false)
                            } else {
                                viewModel.setPaymentMethod(PaymentMethod.CASH)
                                viewModel.processPayment(print58mmAfter = false)
                            }
                        },
                        modifier = Modifier.weight(1f)
                    )
                    // Card / Visa (PDQ) Payment — direct save just like Cash (icon only to keep bar slim)
                    Surface(
                        onClick = {
                            if (!uiState.isProcessing && !salesLockedNoLiveShift) {
                                viewModel.setPaymentMethod(PaymentMethod.CARD)
                                viewModel.processPayment(print58mmAfter = false)
                            }
                        },
                        modifier = Modifier.size(42.dp),
                        shape = CircleShape,
                        color = Color.Transparent,
                        shadowElevation = 5.dp
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(
                                    Brush.linearGradient(
                                        listOf(Color(0xFF0284C7), Color(0xFF2563EB))
                                    )
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.CreditCard,
                                contentDescription = "Record Card / Visa Payment",
                                tint = Color.White,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                    // Credit Sale (Customers Icon Only — zero text to keep bar compact)
                    Surface(
                        onClick = {
                            if (!uiState.isProcessing) {
                                viewModel.setPaymentMethod(PaymentMethod.CREDIT)
                                viewModel.toggleCreditDialog()
                            }
                        },
                        modifier = Modifier.size(42.dp),
                        shape = CircleShape,
                        color = Color.Transparent,
                        shadowElevation = 5.dp
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(
                                    Brush.linearGradient(
                                        listOf(Color(0xFF0A224E), Color(0xFF1E40AF))
                                    )
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Groups,
                                contentDescription = "Record Credit Sale",
                                tint = Color.White,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                    Print58mmCompanionButton(
                        enabled = !uiState.isProcessing,
                        isPrinting = uiState.isPrintingReceipt,
                        label = "58mm",
                        onClick = {
                            if (uiState.isSplitPaymentMode || uiState.hasCombinedItems) {
                                viewModel.setPaymentMethod(PaymentMethod.CASH)
                                viewModel.processPayment(print58mmAfter = true)
                            } else if (uiState.selectedC2BTransaction != null) {
                                viewModel.linkC2BPayment(print58mmAfter = true)
                            } else {
                                viewModel.setPaymentMethod(PaymentMethod.CASH)
                                viewModel.processPayment(print58mmAfter = true)
                            }
                        }
                    )
                    Surface(
                        onClick = viewModel::openPrinterPicker,
                        modifier = Modifier.size(46.dp),
                        shape = CircleShape,
                        color = if (!uiState.savedPrinterName.isNullOrBlank()) Color(0xFFECFDF5) else Color.White,
                        border = BorderStroke(
                            1.2.dp,
                            if (!uiState.savedPrinterName.isNullOrBlank()) Color(0xFF10B981) else Color(0xFFCBD5E1)
                        ),
                        shadowElevation = 4.dp
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Rounded.Bluetooth,
                                contentDescription = "P58E Printer Settings",
                                tint = if (!uiState.savedPrinterName.isNullOrBlank()) Color(0xFF047857) else Color(0xFF1D4ED8),
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }
            }
        }
    }


    // Processing Dialog with Move to Background
    if (uiState.isProcessing && uiState.paymentMethod == PaymentMethod.MPESA) {
        MpesaProcessingDialog(
            pollingAttempt = uiState.pollingAttempt,
            maxAttempts = uiState.maxPollingAttempts,
            onMoveToBackground = viewModel::moveToBackground
        )
    }
    
    // Pending Transactions Dialog
    if (uiState.showPendingDialog) {
        PendingTransactionsDialog(
            transactions = uiState.pendingTransactions,
            onDismiss = { viewModel.togglePendingDialog() },
            onResend = { viewModel.resendStkPush(it) },
            onRemove = { viewModel.removePendingTransaction(it.checkoutRequestId) }
        )
    }

    // Error Dialog
    uiState.error?.let { error ->
        ErrorDialog(
            message = error,
            onDismiss = viewModel::clearMessages
        )
    }

    // Success Dialog — pause auto-dismiss while P58E print is running
    uiState.successMessage?.let { message ->
        LaunchedEffect(message, uiState.isPrintingReceipt) {
            if (!uiState.isPrintingReceipt) {
                kotlinx.coroutines.delay(1800L)
                viewModel.clearMessages()
                viewModel.clearForm()
            }
        }
        SuccessDialog(
            message = message,
            receipt = uiState.mpesaReceipt,
            receiptNumber = uiState.receiptNumber,
            paymentMethod = uiState.paymentMethod,
            onDismiss = {
                viewModel.clearMessages()
                viewModel.clearForm()
            },
            onPrintReceipt58mm = if (uiState.lastPrintableReceipt != null) {
                { viewModel.reprintLastReceipt58mm() }
            } else null,
            isPrintingReceipt = uiState.isPrintingReceipt
        )
    }

    if (uiState.showCreditDialog) {
        val grossTotal = if (uiState.hasCombinedItems) uiState.combinedGrandTotal else (uiState.amount.toDoubleOrNull() ?: 0.0)
        com.energyapp.ui.components.EnterpriseCreditSaleModal(
            title = "Customer Credit Sale",
            subtitle = if (uiState.hasCombinedItems) "Dispatch Fuel + Lubes + Gas on credit" else "Record fuel issued on customer credit",
            customerName = uiState.creditCustomerName,
            selectedCustomerId = uiState.selectedCreditCustomerId,
            onCustomerNameChange = viewModel::onCreditCustomerNameChange,
            creditCustomers = uiState.creditCustomers,
            onSelectCustomer = viewModel::selectCreditCustomer,
            amountText = uiState.amount,
            onAmountChange = viewModel::onAmountChange,
            amountEditable = !uiState.hasCombinedItems,
            rightSummaryLabel = if (uiState.hasCombinedItems) "Combo Total" else "Volume",
            rightSummaryValue = if (uiState.hasCombinedItems) {
                "KES ${String.format(java.util.Locale.US, "%,.0f", uiState.combinedGrandTotal)}"
            } else {
                "${String.format(java.util.Locale.US, "%.2f", uiState.litersSold)} L"
            },
            grossTotalAmount = grossTotal,
            paidUpfrontText = uiState.creditPaidUpfrontText,
            onPaidUpfrontChange = viewModel::onCreditPaidUpfrontChange,
            upfrontMethod = uiState.creditUpfrontMethod,
            onUpfrontMethodChange = viewModel::onCreditUpfrontMethodChange,
            upfrontMpesaCode = uiState.creditUpfrontMpesaCode,
            onUpfrontMpesaCodeChange = viewModel::onCreditUpfrontMpesaCodeChange,
            vehicleReg = uiState.creditVehicleReg,
            onVehicleRegChange = viewModel::onCreditVehicleRegChange,
            driverOrLpo = uiState.creditDriverOrLpo,
            onDriverOrLpoChange = viewModel::onCreditDriverOrLpoChange,
            allowOverLimitOverride = uiState.allowOverCreditLimitOverride,
            onToggleOverLimitOverride = viewModel::toggleAllowOverCreditLimit,
            hideSensitiveCustomerInfo = uiState.isAttendantUser,
            isProcessing = uiState.isProcessing,
            onConfirm = { viewModel.processCreditPayment(print58mmAfter = false) },
            onConfirmAndPrint = { viewModel.processCreditPayment(print58mmAfter = true) },
            onDismiss = viewModel::toggleCreditDialog
        )
    }

    if (uiState.showAddLubesDialog) {
        CombinedLubePickerDialog(
            lubricants = uiState.lubricants,
            cartItems = uiState.cartLubeItems,
            onAdd = viewModel::addOrIncrementCartLube,
            onDecrement = viewModel::decrementCartLube,
            onDismiss = { viewModel.toggleAddLubesDialog(false) }
        )
    }

    if (uiState.showAddGasesDialog) {
        CombinedGasPickerDialog(
            gases = uiState.gases,
            cartItems = uiState.cartGasItems,
            onAdd = viewModel::addOrIncrementCartGas,
            onDecrement = viewModel::decrementCartGas,
            onDismiss = { viewModel.toggleAddGasesDialog(false) }
        )
    }

    uiState.combinedPendingReconciliation?.let { pending ->
        CombinedC2BSplitDialog(
            pending = pending,
            fuelAmount = uiState.fuelAmountValue,
            lubesTotal = uiState.cartLubesTotal,
            gasesTotal = uiState.cartGasesTotal,
            isProcessing = uiState.isProcessing,
            onConfirmSplit = viewModel::confirmCombinedPendingSplit,
            onDismiss = viewModel::dismissCombinedPendingSplit
        )
    }

    if (uiState.showPrinterPickerDialog) {
        P58EPrinterPickerDialog(
            printers = uiState.pairedPrinters,
            savedPrinterName = uiState.savedPrinterName,
            statusMessage = uiState.printerStatusMessage,
            isPrinting = uiState.isPrintingReceipt,
            onSelectPrinter = viewModel::selectPrinterAndPrint,
            onRefresh = viewModel::refreshPairedPrinters,
            onTestPrint = viewModel::testPrintP58E,
            onClearSaved = viewModel::clearSavedPrinter,
            onDismiss = viewModel::closePrinterPicker
        )
    }

    // Reconcile Dialog
    if (uiState.showReconcileDialog) {
        ReconcileDialog(
            unlinkedC2B = uiState.reconcileUnlinkedC2B,
            pastShifts = uiState.reconcilePastShifts,
            selectedC2B = uiState.reconcileSelectedC2B,
            selectedShift = uiState.reconcileSelectedShift,
            isLoading = uiState.isLoadingReconcile,
            isReconciling = uiState.isReconciling,
            errorMessage = uiState.reconcileError,
            successMessage = uiState.reconcileSuccess,
            onSelectC2B = viewModel::selectReconcileC2B,
            onSelectShift = viewModel::selectReconcileShift,
            onConfirm = viewModel::confirmReconcile,
            onDismiss = viewModel::closeReconcileDialog
        )
    }
}

// ==================== EXECUTIVE FORECOURT CANOPY HEADER ====================

@Composable
fun LightHeader(
    receiptNumber: String,
    userName: String = "",
    shiftName: String = "",
    pumpName: String = "",
    stationName: String = "",
    onNavigateBack: () -> Unit,
    onNavigateToLubes: () -> Unit = {}
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color.White)
            .statusBarsPadding()
    ) {
        // Right-aligned daytime AlphaPlus station canopy illustration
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
                cubicTo(
                    w * 0.28f, h * 0.10f,
                    w * 0.62f, h * 0.56f,
                    w, h * 0.25f
                )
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
            // Soft pearl highlight curve under the canopy
            val glossLine = Path().apply {
                moveTo(0f, h * 0.80f)
                cubicTo(
                    w * 0.30f, h * 0.28f,
                    w * 0.65f, h * 0.68f,
                    w, h * 0.42f
                )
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
            // Top bar: Back button left + Centered Attendant Name (no border line)
            Box(
                modifier = Modifier.fillMaxWidth()
            ) {
                Surface(
                    shape = CircleShape,
                    color = Color.White.copy(alpha = 0.92f),
                    border = BorderStroke(1.dp, Color(0xFFCBD5E1)),
                    modifier = Modifier
                        .align(Alignment.CenterStart)
                        .size(28.dp)
                        .clip(CircleShape)
                        .clickable { onNavigateBack() }
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "Back",
                            tint = Color(0xFF0F294A),
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }

                Text(
                    text = userName.ifBlank { "ATTENDANT" }.uppercase(java.util.Locale.US),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF15803D),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    letterSpacing = 0.5.sp,
                    modifier = Modifier
                        .align(Alignment.Center)
                        .padding(horizontal = 36.dp)
                )
            }

            Spacer(modifier = Modifier.height(4.dp))

            // Brand Lockup Row on left (Nozzle emblem + AlphaPlus Fuel Station + Tagline)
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
fun DualFuelLubesCardsRow(
    onSelectFuel: () -> Unit,
    onNavigateToLubes: () -> Unit,
    onNavigateToGases: () -> Unit = {}
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        ModeVisualCard(
            title = "Fuel",
            drawableRes = R.drawable.ic_nozzle_gold,
            onClick = onSelectFuel,
            modifier = Modifier.weight(1f)
        )
        ModeVisualCard(
            title = "Lubes",
            drawableRes = R.drawable.ic_lubes_bottles,
            onClick = onNavigateToLubes,
            modifier = Modifier.weight(1f)
        )
        ModeVisualCard(
            title = "Gases",
            drawableRes = R.drawable.ic_gas_cylinder,
            onClick = onNavigateToGases,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun ModeVisualCard(
    title: String,
    drawableRes: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .height(54.dp)
            .clip(RoundedCornerShape(14.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFFBFDBFE)),
        shadowElevation = 2.dp
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            // Subtle curved blue accent wave along the card bottom matching mockup
            Canvas(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(13.dp)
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
                        listOf(
                            Color(0xFFE0F2FE),
                            Color(0xFF93C5FD),
                            Color(0xFF3B82F6),
                            Color(0xFF1D4ED8)
                        )
                    )
                )
            }

            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 6.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Image(
                    painter = painterResource(id = drawableRes),
                    contentDescription = title,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.size(26.dp)
                )
                Text(
                    text = title,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF0A224E),
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Surface(
                    shape = CircleShape,
                    color = Color(0xFF0A367E),
                    modifier = Modifier.requiredSize(18.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(12.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun RecordSaleCapsuleButton(
    text: String,
    isLoading: Boolean,
    enabled: Boolean,
    icon: ImageVector = Icons.Rounded.CheckCircle,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .height(48.dp)
            .shadow(6.dp, RoundedCornerShape(24.dp), spotColor = Color(0xFF071B45).copy(alpha = 0.35f))
            .clip(RoundedCornerShape(24.dp))
            .clickable(enabled = enabled) { onClick() },
        shape = RoundedCornerShape(24.dp),
        color = Color.Transparent
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.horizontalGradient(
                        listOf(
                            Color(0xFF042254),
                            Color(0xFF0B46A2),
                            Color(0xFF0F56C2),
                            Color(0xFF042254)
                        )
                    )
                ),
            contentAlignment = Alignment.Center
        ) {
            // Diagonal glossy sky-blue side streaks on both capsule ends matching mockup
            Canvas(modifier = Modifier.fillMaxSize()) {
                val w = size.width
                val h = size.height
                val leftStripe1 = Path().apply {
                    moveTo(w * 0.04f, h)
                    lineTo(w * 0.09f, 0f)
                    lineTo(w * 0.14f, 0f)
                    lineTo(w * 0.09f, h)
                    close()
                }
                val leftStripe2 = Path().apply {
                    moveTo(w * 0.11f, h)
                    lineTo(w * 0.16f, 0f)
                    lineTo(w * 0.21f, 0f)
                    lineTo(w * 0.16f, h)
                    close()
                }
                val rightStripe1 = Path().apply {
                    moveTo(w * 0.79f, 0f)
                    lineTo(w * 0.84f, 0f)
                    lineTo(w * 0.89f, h)
                    lineTo(w * 0.84f, h)
                    close()
                }
                val rightStripe2 = Path().apply {
                    moveTo(w * 0.86f, 0f)
                    lineTo(w * 0.91f, 0f)
                    lineTo(w * 0.96f, h)
                    lineTo(w * 0.91f, h)
                    close()
                }
                drawPath(leftStripe1, color = Color(0xFF38BDF8).copy(alpha = 0.36f))
                drawPath(leftStripe2, color = Color(0xFF60A5FA).copy(alpha = 0.22f))
                drawPath(rightStripe1, color = Color(0xFF60A5FA).copy(alpha = 0.22f))
                drawPath(rightStripe2, color = Color(0xFF38BDF8).copy(alpha = 0.36f))
            }

            Row(
                modifier = Modifier.padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (isLoading) {
                    CircularProgressIndicator(
                        color = Color.White,
                        strokeWidth = 2.5.dp,
                        modifier = Modifier.size(18.dp)
                    )
                } else {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(18.dp)
                    )
                }
                Text(
                    text = text,
                    fontSize = if (text.length > 16) 12.5.sp else 14.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.White,
                    letterSpacing = 0.1.sp,
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}
// ==================== ATTENDANT INFO CARD ====================

@Composable
fun AttendantInfoCard(
    userName: String,
    shiftName: String,
    pumpName: String,
    stationName: String = ""
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(42.dp)
                            .background(Color(0xFF10B981).copy(alpha = 0.1f), RoundedCornerShape(12.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("👤", fontSize = 20.sp)
                    }
                    Column {
                        Text(
                            text = if (userName.isNotEmpty()) userName else "Attendant",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF1E293B)
                        )
                        if (pumpName.isNotEmpty()) {
                            Text(
                                text = "⛽ $pumpName",
                                fontSize = 12.sp,
                                color = Color(0xFF64748B)
                            )
                        }
                    }
                }
                
                if (shiftName.isNotEmpty()) {
                    Box(
                        modifier = Modifier
                            .background(
                                color = Color(0xFF0EA5E9).copy(alpha = 0.1f),
                                shape = RoundedCornerShape(10.dp)
                            )
                            .padding(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Text(
                            text = "🕐 $shiftName",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFF0284C7)
                        )
                    }
                }
            }
            
            // Station Info Row
            if (stationName.isNotEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            color = Color(0xFFF59E0B).copy(alpha = 0.1f),
                            shape = RoundedCornerShape(8.dp)
                        )
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text("🏪", fontSize = 16.sp)
                    Text(
                        text = stationName,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = Color(0xFFB45309)
                    )
                }
            }
        }
    }
}

// ==================== PUMP SELECTOR ====================

@Composable
fun PumpSelectorCard(
    pumps: List<Pump>,
    selectedPump: Pump?,
    onPumpSelect: (Pump) -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                "⛽ Select Pump",
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF334155)
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                pumps.forEach { pump ->
                    PumpChipModern(
                        pump = pump,
                        isSelected = selectedPump?.pumpId == pump.pumpId,
                        onClick = { onPumpSelect(pump) }
                    )
                }
            }
        }
    }
}

@Composable
fun PumpChipModern(
    pump: Pump,
    isSelected: Boolean,
    onClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(12.dp))
            .then(
                if (isSelected) {
                    Modifier.background(
                        brush = Brush.horizontalGradient(
                            listOf(Color(0xFF10B981), Color(0xFF059669))
                        )
                    )
                } else {
                    Modifier
                        .background(Color(0xFFF8FAFC))
                        .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(12.dp))
                }
            )
            .clickable { onClick() }
            .padding(horizontal = 16.dp, vertical = 10.dp)
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (isSelected) {
                    Icon(
                        Icons.Rounded.CheckCircle,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(16.dp)
                    )
                }
                Text(
                    text = pump.pumpName,
                    color = if (isSelected) Color.White else Color(0xFF334155),
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold
                )
            }
            if (pump.fuelTypeName.isNotEmpty()) {
                Text(
                    text = pump.fuelTypeName,
                    color = if (isSelected) Color.White.copy(alpha = 0.85f) else Color(0xFF64748B),
                    fontSize = 11.sp
                )
            }
        }
    }
}

// Removed NoPumpsWarning: Record Sale POS workspace now always stays visible without blocking banners.

// ==================== FUEL INFO ====================

@Composable
fun FuelInfoBanner(
    fuelTypeName: String,
    pricePerLiter: Double
) {
    if (pricePerLiter > 0) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(
                    color = Color(0xFFECFDF5),
                    shape = RoundedCornerShape(10.dp)
                )
                .padding(12.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "💰 ${if (fuelTypeName.isNotEmpty()) fuelTypeName else "Fuel"} @ KES ${String.format("%.2f", pricePerLiter)}/L",
                fontSize = 14.sp,
                color = Color(0xFF059669),
                fontWeight = FontWeight.SemiBold
            )
        }
    }
}

// ==================== AMOUNT & LITERS ====================

@Composable
fun AmountLitersSection(
    amount: String,
    onAmountChange: (String) -> Unit,
    litersSold: Double,
    enabled: Boolean,
    onAddDenomination: (Int) -> Unit = {},
    isSplitPaymentMode: Boolean = false,
    onToggleSplitMode: (Boolean) -> Unit = {},
    splitCashAmountText: String = "",
    onSplitCashAmountChange: (String) -> Unit = {},
    combinedGrandTotal: Double = 0.0,
    hasCombinedItems: Boolean = false
) {
    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Left Card: Amount (KES)
            Surface(
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(16.dp),
                color = Color.White,
                border = BorderStroke(1.dp, Color(0xFFBFDBFE)),
                shadowElevation = 2.dp
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.AccountBalanceWallet,
                                contentDescription = null,
                                tint = Color(0xFF1D4ED8),
                                modifier = Modifier.size(17.dp)
                            )
                            Text(
                                text = "Amount (KES)",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0A224E)
                            )
                        }
                        if (amount.isNotEmpty()) {
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = Color(0xFFF1F5F9),
                                border = BorderStroke(0.8.dp, Color(0xFFCBD5E1)),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .clickable(enabled = enabled) { onAmountChange("") }
                            ) {
                                Text(
                                    text = "C",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color(0xFF475569),
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 1.5.dp)
                                )
                            }
                        }
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(44.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFFEBF2FC)),
                        contentAlignment = Alignment.Center
                    ) {
                        if (amount.isEmpty()) {
                            Text(
                                text = "0",
                                color = Color(0xFF0A224E),
                                fontSize = 21.sp,
                                fontWeight = FontWeight.Black,
                                textAlign = TextAlign.Center
                            )
                        }
                        BasicTextField(
                            value = amount,
                            onValueChange = onAmountChange,
                            enabled = enabled,
                            singleLine = true,
                            textStyle = TextStyle(
                                color = Color(0xFF0A224E),
                                fontSize = 21.sp,
                                fontWeight = FontWeight.Black,
                                textAlign = TextAlign.Center
                            ),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            cursorBrush = SolidColor(Color(0xFF1D4ED8)),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }

            // Right Card: Volume (Litres)
            Surface(
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(16.dp),
                color = Color.White,
                border = BorderStroke(1.dp, Color(0xFFBFDBFE)),
                shadowElevation = 2.dp
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.LocalGasStation,
                            contentDescription = null,
                            tint = Color(0xFF1D4ED8),
                            modifier = Modifier.size(17.dp)
                        )
                        Text(
                            text = "Volume (Litres)",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF0A224E)
                        )
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(44.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFFEBF2FC)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = String.format(java.util.Locale.US, "%.2f L", litersSold),
                            fontSize = 21.sp,
                            fontWeight = FontWeight.Black,
                            color = Color(0xFF0A224E)
                        )
                    }
                }
            }
        }

        // Additive Cash & Note Denominations + Compact Split (Cash + M-Pesa C2B) Toggle
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Tap any note or coin to add (C resets)",
                fontSize = 10.sp,
                fontWeight = FontWeight.SemiBold,
                color = Color(0xFF1D4ED8),
                modifier = Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Surface(
                shape = RoundedCornerShape(50),
                color = if (isSplitPaymentMode) Color(0xFF0A224E) else Color(0xFFECFDF5),
                border = BorderStroke(1.dp, if (isSplitPaymentMode) Color(0xFF0A224E) else Color(0xFF10B981)),
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .clickable(enabled = enabled) { onToggleSplitMode(!isSplitPaymentMode) }
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.CallSplit,
                        contentDescription = null,
                        tint = if (isSplitPaymentMode) Color(0xFF6EE7B7) else Color(0xFF047857),
                        modifier = Modifier.size(13.dp)
                    )
                    Text(
                        text = if (isSplitPaymentMode) "Split ON ✓" else "Split Cash+M-Pesa",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = if (isSplitPaymentMode) Color.White else Color(0xFF047857),
                        maxLines = 1
                    )
                }
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            listOf(500, 1000, 2000, 3000, 5000).forEach { note ->
                val isSelected = amount.trim() == note.toString()
                Surface(
                    shape = RoundedCornerShape(11.dp),
                    color = if (isSelected) Color(0xFFDCEBFF) else Color.White,
                    border = BorderStroke(1.dp, if (isSelected) Color(0xFF2563EB) else Color(0xFF93C5FD)),
                    shadowElevation = 1.dp,
                    modifier = Modifier
                        .weight(1f)
                        .height(34.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .clickable(enabled = enabled) { onAddDenomination(note) }
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = if (note >= 1000) "+${note / 1000}k" else "+$note",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = if (isSelected) Color(0xFF1D4ED8) else Color(0xFF0A224E),
                            maxLines = 1,
                            softWrap = false,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }
        }

        // Additive Small Denominations (+5, +10, +20, +50, +100, +200 — tap multiple to sum)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            listOf(5, 10, 20, 50, 100, 200).forEach { denom ->
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = Color(0xFFFFFBEB),
                    border = BorderStroke(1.dp, Color(0xFFFCD34D)),
                    shadowElevation = 1.dp,
                    modifier = Modifier
                        .weight(1f)
                        .height(32.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(enabled = enabled) { onAddDenomination(denom) }
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = "+$denom",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFFB45309),
                            maxLines = 1,
                            softWrap = false,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }
        }

        // Dual / Split Payment Panel: Enter Cash First -> Remaining Awaits M-Pesa C2B Link
        if (isSplitPaymentMode) {
            val totalVal = if (hasCombinedItems || combinedGrandTotal > 0.0) combinedGrandTotal else (amount.trim().toDoubleOrNull() ?: 0.0)
            val cashVal = splitCashAmountText.trim().toDoubleOrNull() ?: 0.0
            val remainingMpesa = kotlin.math.round(maxOf(0.0, totalVal - cashVal) * 100.0) / 100.0
            val isSplitReadyForMpesa = totalVal > 0.0 && cashVal > 0.0 && cashVal < totalVal - 0.01

            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color(0xFFF0FDF4),
                border = BorderStroke(1.2.dp, if (isSplitReadyForMpesa) Color(0xFF16A34A) else Color(0xFFF59E0B)),
                shadowElevation = 2.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(7.dp)
                ) {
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
                                imageVector = Icons.Rounded.CallSplit,
                                contentDescription = null,
                                tint = Color(0xFF0A224E),
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = "Split Payment (Cash + M-Pesa C2B)",
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color(0xFF0A224E)
                            )
                        }
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = if (isSplitReadyForMpesa) Color(0xFFDCFCE7) else Color(0xFFFEF3C7)
                        ) {
                            Text(
                                text = if (isSplitReadyForMpesa) "AWAITING KES ${String.format(java.util.Locale.US, "%,.0f", remainingMpesa)}"
                                else "ENTER CASH FIRST",
                                fontSize = 9.5.sp,
                                fontWeight = FontWeight.Black,
                                color = if (isSplitReadyForMpesa) Color(0xFF15803D) else Color(0xFFB45309),
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.5.dp)
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedTextField(
                            value = splitCashAmountText,
                            onValueChange = onSplitCashAmountChange,
                            enabled = enabled,
                            modifier = Modifier.weight(1.1f),
                            label = { Text("1. Cash Received (KES) *", fontSize = 10.sp) },
                            placeholder = { Text("e.g. 200", fontSize = 12.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            shape = RoundedCornerShape(10.dp),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = Color(0xFF059669),
                                unfocusedBorderColor = Color(0xFF86EFAC),
                                focusedContainerColor = Color.White,
                                unfocusedContainerColor = Color.White
                            )
                        )
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, if (isSplitReadyForMpesa) Color(0xFF16A34A) else Color(0xFFCBD5E1)),
                            modifier = Modifier.weight(0.9f)
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                horizontalAlignment = Alignment.End
                            ) {
                                Text(
                                    text = "2. Awaiting M-Pesa",
                                    fontSize = 9.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF475569)
                                )
                                Text(
                                    text = "KES ${String.format(java.util.Locale.US, "%,.0f", remainingMpesa)}",
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Black,
                                    color = if (isSplitReadyForMpesa) Color(0xFF15803D) else Color(0xFFB45309)
                                )
                            }
                        }
                    }

                    Text(
                        text = when {
                            totalVal <= 0.0 -> "Step 1: Enter Total Sale Amount above (e.g. 1000)."
                            cashVal <= 0.0 || cashVal >= totalVal -> "Step 2: Enter partial Cash received (e.g. 200) — must be less than Total (${String.format(java.util.Locale.US, "%,.0f", totalVal)})."
                            else -> "Ready: Cash KES ${String.format(java.util.Locale.US, "%,.0f", cashVal)} entered. Now tap LINK on the KES ${String.format(java.util.Locale.US, "%,.0f", remainingMpesa)} M-Pesa Till payment above to save both legs."
                        },
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (isSplitReadyForMpesa) Color(0xFF166534) else Color(0xFF92400E)
                    )
                }
            }
        }
    }
}
// ==================== PAYMENT METHOD ====================

@Composable
fun PaymentMethodSection(
    selectedMethod: PaymentMethod,
    onMethodSelect: (PaymentMethod) -> Unit,
    enabled: Boolean
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // M-Pesa
        PaymentOptionCard(
            emoji = "📱",
            label = "M-Pesa",
            isSelected = selectedMethod == PaymentMethod.MPESA,
            enabled = enabled,
            selectedColor = Color(0xFF10B981),
            onClick = { onMethodSelect(PaymentMethod.MPESA) },
            modifier = Modifier.weight(1f)
        )

        // Cash
        PaymentOptionCard(
            emoji = "💵",
            label = "Cash",
            isSelected = selectedMethod == PaymentMethod.CASH,
            enabled = enabled,
            selectedColor = Color(0xFFF59E0B),
            onClick = { onMethodSelect(PaymentMethod.CASH) },
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
fun PaymentOptionCard(
    emoji: String,
    label: String,
    isSelected: Boolean,
    enabled: Boolean,
    selectedColor: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier
            .height(60.dp)
            .clickable(enabled = enabled) { onClick() },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (isSelected) selectedColor else Color.White
        ),
        elevation = CardDefaults.cardElevation(
            defaultElevation = if (isSelected) 4.dp else 2.dp
        )
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .then(
                    if (!isSelected) {
                        Modifier.border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(14.dp))
                    } else Modifier
                ),
            contentAlignment = Alignment.Center
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                Text(emoji, fontSize = 20.sp)
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = label,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (isSelected) Color.White else Color(0xFF334155)
                )
                if (isSelected) {
                    Spacer(modifier = Modifier.width(6.dp))
                    Icon(
                        Icons.Rounded.CheckCircle,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        }
    }
}

// ==================== PHONE INPUT ====================

@Composable
fun PhoneInputCard(
    mobile: String,
    onMobileChange: (String) -> Unit,
    enabled: Boolean
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                "📞 Customer Phone Number",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF7C3AED)
            )
            TextField(
                value = mobile,
                onValueChange = onMobileChange,
                enabled = enabled,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(52.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xFFF5F3FF))
                    .border(1.5.dp, Color(0xFF8B5CF6).copy(alpha = 0.3f), RoundedCornerShape(10.dp)),
                placeholder = {
                    Text("07XXXXXXXX", color = Color(0xFF94A3B8), fontSize = 16.sp)
                },
                textStyle = MaterialTheme.typography.bodyLarge.copy(
                    color = Color(0xFF1E293B),
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Medium
                ),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                singleLine = true,
                colors = TextFieldDefaults.colors(
                    focusedContainerColor = Color.Transparent,
                    unfocusedContainerColor = Color.Transparent,
                    disabledContainerColor = Color.Transparent,
                    focusedIndicatorColor = Color.Transparent,
                    unfocusedIndicatorColor = Color.Transparent,
                    disabledIndicatorColor = Color.Transparent,
                    cursorColor = Color(0xFF8B5CF6)
                )
            )
        }
    }
}

// ==================== ERROR BANNER ====================

@Composable
fun ErrorBanner(message: String) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(10.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFFFEE2E2))
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("⚠️", fontSize = 18.sp)
            Text(
                text = message,
                color = Color(0xFFDC2626),
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium
            )
        }
    }
}

// ==================== PAYMENT BUTTON ====================

@Composable
fun PaymentActionButton(
    isProcessing: Boolean,
    isEnabled: Boolean,
    paymentMethod: PaymentMethod,
    pollingAttempt: Int,
    maxAttempts: Int,
    onClick: () -> Unit
) {
    Button(
        onClick = onClick,
        enabled = isEnabled,
        modifier = Modifier
            .fillMaxWidth()
            .height(58.dp),
        shape = RoundedCornerShape(16.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = if (paymentMethod == PaymentMethod.MPESA) Color(0xFF10B981) else Color(0xFFF59E0B),
            disabledContainerColor = Color(0xFFCBD5E1)
        ),
        elevation = ButtonDefaults.buttonElevation(
            defaultElevation = 4.dp,
            pressedElevation = 2.dp
        )
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (isProcessing) {
                CircularProgressIndicator(
                    color = Color.White,
                    strokeWidth = 2.dp,
                    modifier = Modifier.size(22.dp)
                )
                Text(
                    text = "Processing... ($pollingAttempt/$maxAttempts)",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )
            } else {
                Text(
                    text = if (paymentMethod == PaymentMethod.MPESA) "📱" else "💵",
                    fontSize = 22.sp
                )
                Text(
                    text = if (paymentMethod == PaymentMethod.MPESA) "Send M-Pesa STK Push" else "Record Cash Sale",
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )
            }
        }
    }
}

// ==================== QUICK ACTIONS ====================

@Composable
fun QuickActionsBar(
    onClear: () -> Unit,
    onRefresh: () -> Unit,
    onReconcile: () -> Unit = {}
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        ChurchPastelActionTile(
            label = "Clear",
            icon = Icons.Rounded.Refresh,
            tintColor = AuroraRose,
            bgTop = Color(0xFFFFF1F2),
            bgBottom = Color(0xFFFEE2E2),
            borderColor = Color(0xFFFECACA),
            modifier = Modifier.weight(1f),
            onClick = onClear
        )
        ChurchPastelActionTile(
            label = "Refresh",
            icon = Icons.Rounded.Sync,
            tintColor = AuroraBlue,
            bgTop = Color(0xFFF0F7FF),
            bgBottom = Color(0xFFDBEAFE),
            borderColor = Color(0xFFBFDBFE),
            modifier = Modifier.weight(1f),
            onClick = onRefresh
        )
        ChurchPastelActionTile(
            label = "Reconcile",
            icon = Icons.Rounded.Link,
            tintColor = AuroraViolet,
            bgTop = Color(0xFFFAF5FF),
            bgBottom = Color(0xFFEDE9FE),
            borderColor = Color(0xFFDDD6FE),
            modifier = Modifier.weight(1f),
            onClick = onReconcile
        )
    }
}

@Composable
fun ActionButton(
    emoji: String = "",
    icon: ImageVector? = null,
    label: String,
    onClick: () -> Unit,
    backgroundColor: Color,
    textColor: Color,
    modifier: Modifier = Modifier,
    maxLines: Int = Int.MAX_VALUE
) {
    Card(
        modifier = modifier
            .height(46.dp)
            .clickable { onClick() },
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = backgroundColor)
    ) {
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            if (icon != null) {
                Icon(icon, null, tint = textColor, modifier = Modifier.size(16.dp))
            } else {
                Text(text = emoji, fontSize = 16.sp)
            }
            Spacer(modifier = Modifier.width(4.dp))
            Text(
                text = label,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = textColor,
                maxLines = maxLines,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

// ==================== DIALOGS ====================

@Composable
fun MpesaProcessingDialog(
    pollingAttempt: Int,
    maxAttempts: Int,
    onMoveToBackground: () -> Unit = {}
) {
    AuroraModalShell(
        title = "Processing M-Pesa STK",
        subtitle = "Check customer phone & enter M-Pesa PIN",
        icon = Icons.Rounded.PhoneAndroid,
        onDismiss = onMoveToBackground,
        headerColors = listOf(AuroraNavyDark, AuroraEmerald, AuroraMint),
        badgeText = "$pollingAttempt/$maxAttempts",
        footer = {
            AuroraPillButton(
                text = "Move to Background • Next Customer",
                onClick = onMoveToBackground,
                icon = Icons.Rounded.FastForward,
                modifier = Modifier.fillMaxWidth(),
                gradientColors = listOf(AuroraAmber, AuroraAmberBright)
            )
        }
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            CircularProgressIndicator(
                modifier = Modifier.size(52.dp),
                color = AuroraEmerald,
                strokeWidth = 4.dp
            )
            Text(
                text = "Waiting for Safaricom M-Pesa confirmation...",
                textAlign = TextAlign.Center,
                color = OnSurface,
                fontWeight = FontWeight.SemiBold,
                fontSize = 14.sp
            )
            Text(
                text = "Poll check $pollingAttempt of $maxAttempts • You can keep serving other vehicles.",
                textAlign = TextAlign.Center,
                color = TextSecondary,
                fontSize = 12.sp
            )
        }
    }
}

@Composable
fun SuccessDialog(
    message: String,
    receipt: String?,
    receiptNumber: String,
    paymentMethod: PaymentMethod,
    onDismiss: () -> Unit,
    onPrintReceipt58mm: (() -> Unit)? = null,
    isPrintingReceipt: Boolean = false
) {
    val isMpesa = paymentMethod == PaymentMethod.MPESA
    val isCard = paymentMethod == PaymentMethod.CARD
    val isCredit = paymentMethod == PaymentMethod.CREDIT
    val themeGrad = when {
        isMpesa -> listOf(AuroraNavyDark, Color(0xFF047857), AuroraMint)
        isCard -> listOf(AuroraNavyDark, Color(0xFF0284C7), Color(0xFF2563EB))
        isCredit -> listOf(AuroraNavyDark, AuroraIndigo, AuroraBlue)
        else -> listOf(AuroraNavyDark, AuroraAmber, AuroraAmberBright)
    }
    AuroraModalShell(
        title = when {
            isMpesa -> "Payment Linked & Confirmed"
            isCard -> "Card / Visa Sale Recorded"
            isCredit -> "Credit Sale Recorded"
            else -> "Cash Sale Recorded"
        },
        subtitle = "Receipt issued cleanly",
        icon = when {
            isMpesa -> Icons.Rounded.CheckCircle
            isCard -> Icons.Rounded.CreditCard
            isCredit -> Icons.Rounded.Groups
            else -> Icons.Rounded.Payments
        },
        onDismiss = onDismiss,
        headerColors = themeGrad,
        badgeText = receiptNumber,
        footer = {
            if (onPrintReceipt58mm != null) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    AuroraPillButton(
                        text = if (isPrintingReceipt) "Printing..." else "Print 58mm",
                        onClick = onPrintReceipt58mm,
                        icon = Icons.Rounded.Print,
                        enabled = !isPrintingReceipt,
                        isLoading = isPrintingReceipt,
                        modifier = Modifier.weight(1f),
                        gradientColors = listOf(Color(0xFF0F766E), Color(0xFF0D9488))
                    )
                    AuroraPillButton(
                        text = "Done",
                        onClick = onDismiss,
                        icon = Icons.Rounded.DoneAll,
                        modifier = Modifier.weight(0.95f),
                        gradientColors = if (isMpesa) listOf(AuroraEmerald, AuroraMint) else listOf(AuroraAmber, AuroraAmberBright)
                    )
                }
            } else {
                AuroraPillButton(
                    text = "Done • New Sale",
                    onClick = onDismiss,
                    icon = Icons.Rounded.DoneAll,
                    modifier = Modifier.fillMaxWidth(),
                    gradientColors = if (isMpesa) listOf(AuroraEmerald, AuroraMint) else listOf(AuroraAmber, AuroraAmberBright)
                )
            }
        }
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = message,
                textAlign = TextAlign.Center,
                color = OnSurface,
                fontSize = 14.sp
            )
            AuroraGlassCard(
                modifier = Modifier.fillMaxWidth(),
                cornerRadius = 16.dp,
                containerColor = if (isMpesa) AuroraSoftEmerald else AuroraSoftAmber
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth().padding(14.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text("POS Receipt Code", fontSize = 11.sp, color = TextSecondary)
                    Text(
                        text = receiptNumber,
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (isMpesa) AuroraEmerald else AuroraAmber
                    )
                    if (!receipt.isNullOrEmpty() && isMpesa) {
                        Spacer(modifier = Modifier.height(4.dp))
                        AuroraStatusBadge(text = "M-Pesa Ref: $receipt", color = AuroraEmerald)
                    }
                }
            }
        }
    }
}

// Legacy compatibility
@Composable
fun ModernSaleIdCard(saleId: String) { }

@Composable
fun ModernPaymentSuccessDialog(
    message: String,
    receipt: String?,
    checkoutRequestId: String?,
    onDismiss: () -> Unit
) = SuccessDialog(
    message = message,
    receipt = receipt,
    receiptNumber = receipt ?: "",
    paymentMethod = PaymentMethod.MPESA,
    onDismiss = onDismiss
)

// Keep old names for backward compatibility
@Composable
fun CompactHeader(
    receiptNumber: String,
    userName: String = "",
    shiftName: String = "",
    onNavigateBack: () -> Unit
) = LightHeader(receiptNumber, userName, shiftName, onNavigateBack = onNavigateBack)

@Composable
fun UserShiftInfoCard(
    userName: String,
    shiftName: String,
    pumpName: String
) = AttendantInfoCard(userName, shiftName, pumpName)

@Composable
fun PumpSelectionRow(
    pumps: List<Pump>,
    selectedPump: Pump?,
    onPumpSelect: (Pump) -> Unit
) = PumpSelectorCard(pumps, selectedPump, onPumpSelect)

@Composable 
fun PaymentMethodSelector(
    selectedMethod: PaymentMethod,
    onMethodSelect: (PaymentMethod) -> Unit,
    enabled: Boolean
) = PaymentMethodSection(selectedMethod, onMethodSelect, enabled)

@Composable
fun PhoneNumberInput(
    mobile: String,
    onMobileChange: (String) -> Unit,
    enabled: Boolean  
) = PhoneInputCard(mobile, onMobileChange, enabled)

@Composable
fun ValidationErrorCard(message: String) = ErrorBanner(message)

@Composable
fun MainPaymentButton(
    isProcessing: Boolean,
    isEnabled: Boolean,
    paymentMethod: PaymentMethod,
    pollingAttempt: Int,
    maxAttempts: Int,
    onClick: () -> Unit
) = PaymentActionButton(isProcessing, isEnabled, paymentMethod, pollingAttempt, maxAttempts, onClick)

@Composable
fun QuickActionsRow(
    onClear: () -> Unit,
    onRefresh: () -> Unit
) = QuickActionsBar(onClear, onRefresh)

@Composable
fun ProcessingDialog(
    pollingAttempt: Int,
    maxAttempts: Int
) = MpesaProcessingDialog(pollingAttempt, maxAttempts)

@Composable
fun PaymentSuccessDialog(
    message: String,
    receipt: String?,
    receiptNumber: String,
    paymentMethod: PaymentMethod,
    onDismiss: () -> Unit
) = SuccessDialog(message, receipt, receiptNumber, paymentMethod, onDismiss)

private fun formatNozzleMeterCompact(reading: Double): String {
    if (!reading.isFinite() || reading <= 0.0) return "0.00"
    val rounded3 = kotlin.math.round(reading * 1000.0) / 1000.0
    val thousandths = kotlin.math.round(rounded3 * 1000.0).toLong() % 10L
    return if (thousandths != 0L) {
        String.format(java.util.Locale.US, "%.3f", rounded3)
    } else {
        String.format(java.util.Locale.US, "%.2f", kotlin.math.round(reading * 100.0) / 100.0)
    }
}

// ==================== FUEL TYPE / PUMP SWITCHER (SLIM 1-LINE BAR + LIVE START/RUNNING NOZZLE METER) ====================
@Composable
fun FuelTypePumpSwitcher(
    pumps: List<Pump>,
    selectedPump: Pump?,
    selectedNozzle: String = "A",
    tankStock: StartShiftBaseline? = null,
    nozzleMeter: NozzleMeterSnapshot? = null,
    isLoading: Boolean = false,
    isPumpLocked: Boolean = false,
    hasReconcileLockedShift: Boolean = false,
    expandSignal: Int = 0,
    onRefreshPumps: () -> Unit = {},
    onRefreshNozzleMeter: () -> Unit = {},
    onPumpSelect: (Pump) -> Unit,
    onNozzleSelect: (String) -> Unit = {}
) {
    var pumpDropdownExpanded by remember { mutableStateOf(false) }

    LaunchedEffect(isPumpLocked) {
        if (isPumpLocked) pumpDropdownExpanded = false
    }

    LaunchedEffect(expandSignal) {
        if (expandSignal > 0 && pumps.size > 1 && !isPumpLocked) {
            pumpDropdownExpanded = true
        }
    }

    val canSwitchPumps = pumps.size > 1 && !isPumpLocked

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        color = Color.White,
        border = BorderStroke(1.dp, if (isPumpLocked) Color(0xFF86EFAC) else Color(0xFFD0E2FA)),
        shadowElevation = 1.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 6.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(5.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // 1. Left: Ultra-slim 1-line Pump selector (no price shown to keep single-line sleek)
            Box(modifier = Modifier.weight(1f)) {
                Surface(
                    shape = RoundedCornerShape(9.dp),
                    color = if (canSwitchPumps) Color(0xFFF0F7FF) else Color(0xFFF8FAFC),
                    border = BorderStroke(
                        0.9.dp,
                        when {
                            isPumpLocked -> Color(0xFF86EFAC)
                            canSwitchPumps -> Color(0xFF93C5FD)
                            else -> Color(0xFFE2E8F0)
                        }
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(9.dp))
                        .clickable {
                            when {
                                pumps.isEmpty() -> onRefreshPumps()
                                canSwitchPumps -> pumpDropdownExpanded = !pumpDropdownExpanded
                            }
                        }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.LocalGasStation,
                            contentDescription = null,
                            tint = if (isPumpLocked) Color(0xFF059669) else Color(0xFF0A224E),
                            modifier = Modifier.size(15.dp)
                        )
                        val titleLine = when {
                            pumps.isNotEmpty() -> {
                                val base = if (nozzleMeter != null) {
                                    selectedPump?.pumpName ?: "Pump"
                                } else {
                                    "${selectedPump?.pumpName ?: "Pump"} $selectedNozzle"
                                }
                                when {
                                    canSwitchPumps -> "$base ▾"
                                    isPumpLocked -> "$base 🔒"
                                    else -> base
                                }
                            }
                            isLoading -> "Loading..."
                            hasReconcileLockedShift -> "Sales Locked 🔒"
                            else -> "No Open Shift 🔒"
                        }
                        Text(
                            text = titleLine,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFF0A224E),
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                if (canSwitchPumps) {
                    DropdownMenu(
                        expanded = pumpDropdownExpanded,
                        onDismissRequest = { pumpDropdownExpanded = false },
                        modifier = Modifier.background(Color.White)
                    ) {
                        pumps.forEach { pump ->
                            val isSelected = pump.pumpId == selectedPump?.pumpId
                            DropdownMenuItem(
                                text = {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.LocalGasStation,
                                            contentDescription = null,
                                            tint = if (isSelected) Color(0xFF059669) else Color(0xFF0A224E),
                                            modifier = Modifier.size(16.dp)
                                        )
                                        val nozzleBadge = if (pump.assignedNozzles.size == 1) {
                                            "Nozzle ${pump.assignedNozzles[0]}"
                                        } else {
                                            "Nozzle ${pump.assignedNozzles.joinToString(" & ")}"
                                        }
                                        Text(
                                            text = "${pump.pumpName} ($nozzleBadge)",
                                            fontSize = 12.5.sp,
                                            fontWeight = if (isSelected) FontWeight.ExtraBold else FontWeight.SemiBold,
                                            color = if (isSelected) Color(0xFF059669) else Color(0xFF0A224E)
                                        )
                                    }
                                },
                                onClick = {
                                    onPumpSelect(pump)
                                    pumpDropdownExpanded = false
                                }
                            )
                        }
                    }
                }
            }

            // 2. Center: Slim Inline Start -> Running Nozzle Meter Pill (on the SAME single line)
            if (pumps.isNotEmpty() && nozzleMeter != null) {
                val runningReading = nozzleMeter.runningFor(selectedNozzle)
                val soldDelta = nozzleMeter.deltaFor(selectedNozzle)
                val isRunning = soldDelta > 0.004
                val meterText = if (isRunning) {
                    "Run ${formatNozzleMeterCompact(runningReading)}"
                } else {
                    "Start ${formatNozzleMeterCompact(runningReading)}"
                }
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = if (isRunning) Color(0xFFECFDF5) else Color(0xFFEFF6FF),
                    border = BorderStroke(
                        0.9.dp,
                        if (isRunning) Color(0xFF6EE7B7) else Color(0xFFBFDBFE)
                    ),
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { onRefreshNozzleMeter() }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 7.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        if (isRunning) {
                            Box(
                                modifier = Modifier
                                    .size(5.dp)
                                    .clip(CircleShape)
                                    .background(Color(0xFF10B981))
                            )
                        }
                        Text(
                            text = meterText,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace,
                            color = if (isRunning) Color(0xFF047857) else Color(0xFF1E3A8A),
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }

            // 3. Right: Strictly ONLY the nozzle(s) linked to the user on shift start (slim 1-line row — NO unlinked nozzles shown)
            val allowedNozzles = selectedPump?.assignedNozzles?.takeIf { it.isNotEmpty() } ?: emptyList()
            if (pumps.isNotEmpty() && allowedNozzles.isNotEmpty()) {
                val isSingleNozzleLocked = allowedNozzles.size == 1
                Surface(
                    shape = RoundedCornerShape(9.dp),
                    color = if (isSingleNozzleLocked) Color(0xFFECFDF5) else Color(0xFFF1F5F9),
                    border = BorderStroke(
                        1.dp,
                        if (isSingleNozzleLocked) Color(0xFF86EFAC) else Color(0xFFCBD5E1)
                    )
                ) {
                    Row(
                        modifier = Modifier.padding(2.dp),
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        allowedNozzles.forEach { code ->
                            val isNozzleActive = selectedNozzle.equals(code, ignoreCase = true) || isSingleNozzleLocked
                            Surface(
                                shape = RoundedCornerShape(7.dp),
                                color = if (isNozzleActive) Color(0xFF059669) else Color.Transparent,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(7.dp))
                                    .clickable(enabled = !isSingleNozzleLocked) { onNozzleSelect(code) }
                            ) {
                                Box(
                                    modifier = Modifier.padding(
                                        horizontal = if (isSingleNozzleLocked) 7.dp else 8.dp,
                                        vertical = 4.dp
                                    ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = if (isSingleNozzleLocked) "🔒 $code" else code,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Black,
                                        color = if (isNozzleActive) Color.White else Color(0xFF334155),
                                        maxLines = 1,
                                        softWrap = false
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

@Composable
fun PumpChip(
    pump: Pump,
    isSelected: Boolean,
    onClick: () -> Unit
) = PumpChipModern(pump, isSelected, onClick)

@Composable
fun AmountLitersCard(
    amount: String,
    onAmountChange: (String) -> Unit,
    litersSold: Double,
    pricePerLiter: Double,
    fuelTypeName: String,
    enabled: Boolean
) = AmountLitersSection(amount, onAmountChange, litersSold, enabled)

// ==================== PENDING TRANSACTIONS ====================

@Composable
fun PendingTransactionsBadge(
    pendingCount: Int,
    completedCount: Int,
    onClick: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (completedCount > 0) Color(0xFFDCFCE7) else Color(0xFFFEF3C7)
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    if (completedCount > 0) "✅" else "⏳",
                    fontSize = 24.sp
                )
                Column {
                    Text(
                        text = if (completedCount > 0) "$completedCount Payment(s) Completed!" 
                               else "$pendingCount Payment(s) Processing",
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                        color = if (completedCount > 0) Color(0xFF166534) else Color(0xFFB45309)
                    )
                    Text(
                        "Tap to view details",
                        fontSize = 12.sp,
                        color = Color(0xFF64748B)
                    )
                }
            }
            Icon(
                Icons.Rounded.KeyboardArrowRight,
                contentDescription = "View",
                tint = Color(0xFF64748B)
            )
        }
    }
}

@Composable
fun PendingTransactionsDialog(
    transactions: List<PendingTransaction>,
    onDismiss: () -> Unit,
    onResend: (PendingTransaction) -> Unit,
    onRemove: (PendingTransaction) -> Unit
) {
    AuroraModalShell(
        title = "Pending STK Push",
        subtitle = "Active & background M-Pesa prompts",
        icon = Icons.Rounded.PendingActions,
        onDismiss = onDismiss,
        badgeText = "${transactions.size}",
        footer = {
            AuroraPillButton(
                text = "Close",
                onClick = onDismiss,
                modifier = Modifier.fillMaxWidth(),
                gradientColors = listOf(AuroraNavy, AuroraBlue)
            )
        }
    ) {
        if (transactions.isEmpty()) {
            Text(
                "No pending transactions",
                color = TextSecondary,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp)
            )
        } else {
            transactions.forEach { tx ->
                PendingTransactionItem(
                    transaction = tx,
                    onResend = { onResend(tx) },
                    onRemove = { onRemove(tx) }
                )
            }
        }
    }
}

@Composable
fun PendingTransactionItem(
    transaction: PendingTransaction,
    onResend: () -> Unit,
    onRemove: () -> Unit
) {
    val elapsed = (System.currentTimeMillis() - transaction.startTime) / 1000
    val statusColor = when (transaction.status) {
        PendingStatus.COMPLETED -> Color(0xFF10B981)
        PendingStatus.CANCELLED, PendingStatus.FAILED, PendingStatus.TIMEOUT -> Color(0xFFEF4444)
        else -> Color(0xFFF59E0B)
    }
    val statusText = when (transaction.status) {
        PendingStatus.WAITING_FOR_PIN -> "⏳ Waiting for PIN"
        PendingStatus.PROCESSING -> "🔄 Processing..."
        PendingStatus.COMPLETED -> "✅ Completed"
        PendingStatus.CANCELLED -> "❌ Cancelled"
        PendingStatus.FAILED -> "❌ Failed"
        PendingStatus.TIMEOUT -> "⏱️ Timed Out"
    }
    
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFFF8FAFC)),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(
                        "📱 ${transaction.phoneNumber}",
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp
                    )
                    Text(
                        "KES ${String.format("%,.0f", transaction.amount)} • ${transaction.pumpName}",
                        fontSize = 12.sp,
                        color = Color(0xFF64748B)
                    )
                }
                Text(
                    "${elapsed}s ago",
                    fontSize = 11.sp,
                    color = Color(0xFF94A3B8)
                )
            }
            
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    statusText,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = statusColor
                )
                
                if (transaction.status == PendingStatus.COMPLETED) {
                    Text(
                        "🧾 ${transaction.receiptNumber ?: ""}",
                        fontSize = 11.sp,
                        color = Color(0xFF10B981),
                        fontWeight = FontWeight.Bold
                    )
                }
                
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (transaction.status == PendingStatus.CANCELLED || 
                        transaction.status == PendingStatus.TIMEOUT) {
                        Button(
                            onClick = onResend,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF10B981)),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                            modifier = Modifier.height(32.dp)
                        ) {
                            Text("🔄 Resend", fontSize = 11.sp)
                        }
                    }
                    
                    if (transaction.status != PendingStatus.WAITING_FOR_PIN && 
                        transaction.status != PendingStatus.PROCESSING) {
                        IconButton(
                            onClick = onRemove,
                            modifier = Modifier.size(32.dp)
                        ) {
                            Icon(
                                Icons.Rounded.Close,
                                contentDescription = "Remove",
                                tint = Color(0xFF94A3B8),
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}

// ==================== SUPER-ULTRA SLIM BRIGHT PEARL C2B DATAGRID ====================

@Composable
fun C2BTransactionGrid(
    transactions: List<com.energyapp.data.remote.C2BTransactionResponse>,
    selectedTransaction: com.energyapp.data.remote.C2BTransactionResponse?,
    isLoading: Boolean,
    error: String?,
    onTransactionSelect: (com.energyapp.data.remote.C2BTransactionResponse?) -> Unit,
    onRefresh: () -> Unit,
    onLinkPayment: () -> Unit,
    isProcessing: Boolean,
    tillNumber: String = "",
    onLinkAndPrintPayment: ((com.energyapp.data.remote.C2BTransactionResponse) -> Unit)? = null,
    onOpenReconcile: (() -> Unit)? = null,
    awaitingMatchAmount: Double? = null,
    remoteSearchQuery: String? = null,
    onRemoteSearchQueryChange: ((String) -> Unit)? = null,
    remoteSearchResults: List<com.energyapp.data.remote.C2BTransactionResponse> = emptyList(),
    isSearchingRemote: Boolean = false,
    expiryWindowMs: Long = com.energyapp.util.CreditorC2BFilter.DEFAULT_APK_VISIBILITY_MS
) {
    var localSearchQuery by remember { mutableStateOf("") }
    val searchQuery = remoteSearchQuery ?: localSearchQuery
    val updateSearch: (String) -> Unit = { q ->
        if (onRemoteSearchQueryChange != null) onRemoteSearchQueryChange(q) else localSearchQuery = q
    }
    var isSearchExpanded by remember { mutableStateOf(false) }

    val filteredTransactions = remember(transactions, remoteSearchResults, searchQuery) {
        val codeQuery = searchQuery.trim().replace(Regex("[^A-Za-z0-9_-]"), "").lowercase(java.util.Locale.US)
        if (codeQuery.isEmpty()) {
            transactions
        } else {
            val localMatches = transactions.filter { tx ->
                tx.mpesaReceipt.lowercase(java.util.Locale.US).contains(codeQuery)
            }
            val remoteMatches = remoteSearchResults.filter { tx ->
                tx.mpesaReceipt.lowercase(java.util.Locale.US).contains(codeQuery)
            }
            (localMatches + remoteMatches)
                .distinctBy { it.id }
                .sortedByDescending { it.mpesaReceipt.trim().equals(codeQuery, ignoreCase = true) }
        }
    }

    val infiniteTransition = rememberInfiniteTransition(label = "c2bPulse")
    val pulseAlpha by infiniteTransition.animateFloat(
        initialValue = 0.4f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(900, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulseAlpha"
    )

    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        // Card 1: Clean Frosted M-Pesa Till Strip (Green phone icon + pulsing green dot + Search button)
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            color = Color.White,
            border = BorderStroke(1.dp, Color(0xFFBBF7D0)),
            shadowElevation = 2.dp
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 7.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        modifier = Modifier.weight(1f),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(
                                    Brush.verticalGradient(
                                        listOf(Color(0xFF22C55E), Color(0xFF15803D))
                                    )
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.PhoneAndroid,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(21.dp)
                            )
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = if (tillNumber.isNotBlank()) "M-Pesa Till · $tillNumber" else "M-Pesa Till",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = Color(0xFF0F172A),
                                    maxLines = 1
                                )
                                Box(
                                    modifier = Modifier
                                        .size(9.dp)
                                        .background(Color(0xFF22C55E).copy(alpha = pulseAlpha), CircleShape)
                                )
                            }
                            Text(
                                text = if (awaitingMatchAmount != null && awaitingMatchAmount > 0.01) {
                                    "Awaiting split M-Pesa: KES ${String.format(java.util.Locale.US, "%,.0f", awaitingMatchAmount)}"
                                } else {
                                    "Tap payment to link"
                                },
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (awaitingMatchAmount != null && awaitingMatchAmount > 0.01) Color(0xFFB45309) else Color(0xFF16A34A),
                                maxLines = 1
                            )
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        if (onOpenReconcile != null) {
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = Color(0xFFEEF2FF),
                                border = BorderStroke(1.dp, Color(0xFFA5B4FC)),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .clickable { onOpenReconcile() }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.History,
                                        contentDescription = "Reconcile Past Shift",
                                        tint = Color(0xFF4338CA),
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Text(
                                        text = "Reconcile",
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color(0xFF3730A3)
                                    )
                                }
                            }
                        }

                        Surface(
                            shape = CircleShape,
                            color = if (isSearchExpanded) Color(0xFFDBEAFE) else Color(0xFFF3F8FF),
                            border = BorderStroke(1.2.dp, Color(0xFF93C5FD)),
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .clickable {
                                    isSearchExpanded = !isSearchExpanded
                                    if (!isSearchExpanded) updateSearch("")
                                }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = if (isSearchExpanded) Icons.Rounded.Close else Icons.Rounded.Search,
                                    contentDescription = "Search Till",
                                    tint = Color(0xFF1D4ED8),
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                }

                if (isSearchExpanded || searchQuery.isNotEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color(0xFFF8FBFF))
                            .padding(start = 10.dp, end = 10.dp, bottom = 8.dp)
                    ) {
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = Color.White,
                            border = BorderStroke(0.8.dp, Color(0xFFBFDBFE)),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(36.dp)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(horizontal = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    Icons.Rounded.Search,
                                    contentDescription = null,
                                    tint = AuroraBlue,
                                    modifier = Modifier.size(16.dp)
                                )
                                Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                                    if (searchQuery.isEmpty()) {
                                        Text(
                                            text = "Search M-Pesa transaction code only...",
                                            fontSize = 11.5.sp,
                                            color = TextTertiary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    BasicTextField(
                                        value = searchQuery,
                                        onValueChange = { updateSearch(it) },
                                        singleLine = true,
                                        textStyle = TextStyle(
                                            color = AuroraNavy,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold
                                        ),
                                        cursorBrush = SolidColor(AuroraBlue),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                                if (isSearchingRemote) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(14.dp),
                                        strokeWidth = 2.dp,
                                        color = AuroraBlue
                                    )
                                }
                                if (searchQuery.isNotEmpty()) {
                                    Icon(
                                        Icons.Rounded.Close,
                                        contentDescription = "Clear Search",
                                        tint = TextSecondary,
                                        modifier = Modifier
                                            .size(16.dp)
                                            .clickable { updateSearch("") }
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        if (error != null) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = AuroraSoftRose,
                border = BorderStroke(0.8.dp, Color(0xFFFECACA)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = error,
                    color = AuroraRose,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.padding(10.dp)
                )
            }
        }

        if (filteredTransactions.isEmpty() && !isLoading && !isSearchingRemote) {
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
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(28.dp)
                            .clip(CircleShape)
                            .background(AuroraSoftEmerald),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Rounded.Sensors,
                            null,
                            tint = AuroraEmerald,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                    Column {
                        val cleanLen = searchQuery.trim().replace(Regex("[^A-Za-z0-9_-]"), "").length
                        Text(
                            text = if (cleanLen in 1..3) "Keep typing transaction code..." else if (searchQuery.isNotBlank()) "No matching M-Pesa code found" else "No unlinked Till payments",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF0F172A)
                        )
                        Text(
                            text = if (cleanLen in 1..3) "Enter at least 4 characters of the M-Pesa code to search older (>3m) payments."
                            else if (searchQuery.isNotBlank()) "Searched by unique transaction code only (not name). Verify code or clear search."
                            else "Listening live for new M-Pesa Till payments.",
                            fontSize = 10.sp,
                            color = TextSecondary
                        )
                    }
                }
            }
        } else if (filteredTransactions.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .heightIn(max = 225.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                filteredTransactions.forEachIndexed { index, transaction ->
                    val isSplitMatch = awaitingMatchAmount != null &&
                        awaitingMatchAmount > 0.01 &&
                        kotlin.math.abs(transaction.amount - awaitingMatchAmount) <= 1.0
                    val isExpiredSearchMatch = searchQuery.isNotBlank() &&
                        com.energyapp.util.CreditorC2BFilter.isTimestampExpired(
                            rawTimestamp = transaction.createdAt ?: transaction.transactionTime,
                            maxAgeMillis = expiryWindowMs
                        )
                    C2BTransactionCard(
                        index = index + 1,
                        transaction = transaction,
                        isSelected = selectedTransaction?.id == transaction.id,
                        alternate = index % 2 == 1,
                        isMatchHighlighted = isSplitMatch,
                        isExpiredSearchMatch = isExpiredSearchMatch,
                        onClick = {
                            if (!isProcessing) {
                                onTransactionSelect(transaction)
                            }
                        },
                        onPrintClick = if (onLinkAndPrintPayment != null) {
                            {
                                if (!isProcessing) {
                                    onLinkAndPrintPayment(transaction)
                                }
                            }
                        } else null
                    )
                }
            }
        }
    }
}

@Composable
fun C2BTransactionCard(
    transaction: com.energyapp.data.remote.C2BTransactionResponse,
    isSelected: Boolean,
    onClick: () -> Unit,
    index: Int = 1,
    alternate: Boolean = false,
    isMatchHighlighted: Boolean = false,
    isExpiredSearchMatch: Boolean = false,
    onPrintClick: (() -> Unit)? = null
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(16.dp),
        color = when {
            isSelected -> Color(0xFFF0FDF4)
            isMatchHighlighted -> Color(0xFFECFDF5)
            else -> Color.White
        },
        border = BorderStroke(
            width = if (isSelected || isMatchHighlighted) 1.5.dp else 1.dp,
            color = when {
                isSelected -> Color(0xFF22C55E)
                isMatchHighlighted -> Color(0xFF10B981)
                else -> Color(0xFFCBD5E1)
            }
        ),
        shadowElevation = if (isSelected || isMatchHighlighted) 3.dp else 2.dp
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            // Row 1: Blue Avatar + Name | Divider | KES Amount + Vibrant Green LINK Pill Button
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
                        imageVector = Icons.Rounded.Person,
                        contentDescription = null,
                        tint = Color(0xFF1D4ED8),
                        modifier = Modifier.size(26.dp)
                    )
                    Text(
                        text = transaction.customerName?.ifBlank { "Forecourt Customer" } ?: "Forecourt Customer",
                        fontSize = 15.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF0F172A),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Box(
                    modifier = Modifier
                        .padding(horizontal = 8.dp)
                        .width(1.dp)
                        .height(20.dp)
                        .background(Color(0xFFCBD5E1))
                )

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = "KES ${String.format(java.util.Locale.US, "%,.0f", transaction.amount)}",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color(0xFF0F172A),
                        maxLines = 1
                    )

                    Surface(
                        shape = RoundedCornerShape(50),
                        color = Color.Transparent,
                        shadowElevation = 2.dp,
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(
                                Brush.verticalGradient(
                                    listOf(
                                        Color(0xFF22C55E),
                                        Color(0xFF16A34A),
                                        Color(0xFF15803D)
                                    )
                                )
                            )
                            .clickable { onClick() }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = if (isSelected) Icons.Rounded.CheckCircle else Icons.Rounded.Link,
                                contentDescription = "Link & Save Only",
                                tint = Color.White,
                                modifier = Modifier.size(15.dp)
                            )
                            Text(
                                text = if (isSelected) "LINKED" else "LINK",
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color.White,
                                letterSpacing = 0.3.sp
                            )
                        }
                    }

                    if (onPrintClick != null) {
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = Color.Transparent,
                            shadowElevation = 2.dp,
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(
                                    Brush.verticalGradient(
                                        listOf(
                                            Color(0xFF14B8A6),
                                            Color(0xFF0D9488),
                                            Color(0xFF0F766E)
                                        )
                                    )
                                )
                                .clickable { onPrintClick() }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Print,
                                    contentDescription = "Save & Print 58mm Receipt",
                                    tint = Color.White,
                                    modifier = Modifier.size(15.dp)
                                )
                                Text(
                                    text = "58",
                                    fontSize = 10.5.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = Color.White
                                )
                            }
                        }
                    }
                }
            }

            // Row 2: Receipt Green-Outlined Pill | Calendar Date Pill | Clock Time Pill
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = Color.White,
                        border = BorderStroke(1.dp, Color(0xFF4ADE80))
                    ) {
                        Text(
                            text = transaction.mpesaReceipt,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFF15803D),
                            maxLines = 1,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp)
                        )
                    }
                    if (isExpiredSearchMatch) {
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = Color(0xFFFEF3C7),
                            border = BorderStroke(0.8.dp, Color(0xFFF59E0B))
                        ) {
                            Text(
                                text = ">3m",
                                fontSize = 9.5.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color(0xFFB45309),
                                maxLines = 1,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                }

                val realDate = transaction.displayRealDate
                if (realDate.isNotBlank()) {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = Color(0xFFF3F8FF),
                        border = BorderStroke(1.dp, Color(0xFF93C5FD))
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.CalendarMonth,
                                contentDescription = null,
                                tint = Color(0xFF1D4ED8),
                                modifier = Modifier.size(13.dp)
                            )
                            Text(
                                text = realDate,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0F2B5B),
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                }

                val realTime = transaction.displayRealTime
                if (realTime.isNotBlank()) {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = Color(0xFFF3F8FF),
                        border = BorderStroke(1.dp, Color(0xFF93C5FD))
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Schedule,
                                contentDescription = null,
                                tint = Color(0xFF1D4ED8),
                                modifier = Modifier.size(13.dp)
                            )
                            Text(
                                text = realTime,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0F2B5B),
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                }
            }
        }
    }
}


@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CreditSaleDialog(
    customerName: String,
    onCustomerNameChange: (String) -> Unit,
    creditCustomers: List<com.energyapp.data.remote.CreditCustomerResponse>,
    onSelectCustomer: (com.energyapp.data.remote.CreditCustomerResponse) -> Unit,
    amount: String,
    onAmountChange: (String) -> Unit,
    litersSold: Double,
    combinedTotal: Double? = null,
    onConfirm: () -> Unit,
    onConfirmAndPrint: () -> Unit,
    onDismiss: () -> Unit
) {
    var expanded by remember { mutableStateOf(false) }
    val effectiveAmountVal = combinedTotal ?: (amount.toDoubleOrNull() ?: 0.0)

    AuroraModalShell(
        title = "Customer Credit Sale",
        subtitle = if (combinedTotal != null) "Record Fuel + Lubes + Gas on credit" else "Record fuel issued on customer credit",
        icon = Icons.Rounded.Groups,
        onDismiss = onDismiss,
        headerColors = listOf(AuroraNavyDark, AuroraIndigo, AuroraBlue),
        footer = {
            OutlinedButton(
                onClick = onDismiss,
                modifier = Modifier.weight(0.85f).height(46.dp),
                shape = RoundedCornerShape(14.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, AuroraBorder)
            ) {
                Text("Cancel", color = TextSecondary, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            }
            AuroraPillButton(
                text = "Save Credit",
                onClick = onConfirm,
                icon = Icons.Rounded.CheckCircle,
                enabled = customerName.isNotBlank() && effectiveAmountVal > 0.0,
                gradientColors = listOf(AuroraNavy, AuroraBlue),
                modifier = Modifier.weight(1.25f)
            )
            Surface(
                onClick = {
                    if (customerName.isNotBlank() && effectiveAmountVal > 0.0) {
                        onConfirmAndPrint()
                    }
                },
                modifier = Modifier.size(46.dp),
                shape = CircleShape,
                color = if (customerName.isNotBlank() && effectiveAmountVal > 0.0) Color(0xFF0F766E) else Color(0xFFCBD5E1),
                shadowElevation = 4.dp
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Rounded.Print,
                        contentDescription = "Save Credit & Print 58mm",
                        tint = Color.White,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }
    ) {
        // Editable Amount & Live Calculated Volume Card
        AuroraGlassCard(
            modifier = Modifier.fillMaxWidth(),
            cornerRadius = 16.dp,
            containerColor = AuroraSoftBlue
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = amount,
                    onValueChange = onAmountChange,
                    modifier = Modifier.weight(1f),
                    label = { Text(if (combinedTotal != null) "Fuel Part (KES)" else "Credit Amount (KES) *", fontSize = 11.sp) },
                    placeholder = { Text("e.g. 2000", fontSize = 13.sp) },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = AuroraBlue,
                        unfocusedBorderColor = AuroraBorderBlue,
                        focusedContainerColor = Color.White,
                        unfocusedContainerColor = Color.White
                    )
                )
                Column(horizontalAlignment = Alignment.End) {
                    Text(if (combinedTotal != null) "Combo Total" else "Volume", fontSize = 10.5.sp, color = TextSecondary)
                    Text(
                        if (combinedTotal != null) "KES ${String.format("%,.0f", combinedTotal)}"
                        else "${String.format("%.2f", litersSold)} L",
                        fontSize = 15.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = AuroraNavy
                    )
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                "Select Credit Customer *",
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                color = OnSurface
            )

            ExposedDropdownMenuBox(
                expanded = expanded,
                onExpandedChange = { expanded = !expanded }
            ) {
                TextField(
                    value = customerName,
                    onValueChange = onCustomerNameChange,
                    modifier = Modifier
                        .fillMaxWidth()
                        .menuAnchor()
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color.White)
                        .border(1.dp, AuroraBorderBlue, RoundedCornerShape(14.dp)),
                    placeholder = {
                        Text("Tap to select customer...", color = TextTertiary, fontSize = 14.sp)
                    },
                    textStyle = MaterialTheme.typography.bodyLarge.copy(
                        color = OnSurface,
                        fontWeight = FontWeight.Medium
                    ),
                    readOnly = false,
                    singleLine = true,
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
                    colors = TextFieldDefaults.colors(
                        focusedContainerColor = Color.Transparent,
                        unfocusedContainerColor = Color.Transparent,
                        focusedIndicatorColor = Color.Transparent,
                        unfocusedIndicatorColor = Color.Transparent,
                        cursorColor = AuroraBlue
                    )
                )

                ExposedDropdownMenu(
                    expanded = expanded,
                    onDismissRequest = { expanded = false }
                ) {
                    if (creditCustomers.isEmpty()) {
                        DropdownMenuItem(
                            text = { Text("No credit customers found", color = TextTertiary, fontSize = 13.sp) },
                            onClick = { expanded = false }
                        )
                    } else {
                        creditCustomers.forEach { customer ->
                            DropdownMenuItem(
                                text = {
                                    Text(
                                        customer.customerName,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 14.sp,
                                        color = OnSurface
                                    )
                                },
                                onClick = {
                                    onSelectCustomer(customer)
                                    expanded = false
                                }
                            )
                        }
                    }
                }
            }
        }
    }
}

// ==================== RECONCILE DIALOG ====================
@Composable
fun ReconcileDialog(
    unlinkedC2B: List<C2BTransactionResponse>,
    pastShifts: List<PumpShiftResponse>,
    selectedC2B: C2BTransactionResponse?,
    selectedShift: PumpShiftResponse?,
    isLoading: Boolean,
    isReconciling: Boolean,
    errorMessage: String?,
    successMessage: String?,
    onSelectC2B: (C2BTransactionResponse) -> Unit,
    onSelectShift: (PumpShiftResponse) -> Unit,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit
) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.92f)
                .padding(12.dp),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
        ) {
            Column {
                // Aurora Deep Royal Navy Header
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            brush = Brush.horizontalGradient(
                                colors = listOf(AuroraNavyDark, AuroraNavy, AuroraBlue)
                            )
                        )
                        .padding(20.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Icon(Icons.Rounded.Link, null, tint = Color.White, modifier = Modifier.size(28.dp))
                            Column {
                                Text("Reconcile >3m M-Pesa", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                                Text("Link >3 min passed M-Pesa & unlinked sales to handed-over or past shift", color = Color.White.copy(alpha = 0.8f), fontSize = 11.sp)
                            }
                        }
                        IconButton(onClick = onDismiss) {
                            Icon(Icons.Rounded.Close, null, tint = Color.White)
                        }
                    }
                }

                if (isLoading) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = Color(0xFF7C3AED))
                    }
                } else {
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .verticalScroll(rememberScrollState())
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        // Success/Error messages
                        successMessage?.let {
                            Card(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp),
                                colors = CardDefaults.cardColors(containerColor = Color(0xFFF0FDF4))
                            ) {
                                Text(it, modifier = Modifier.padding(12.dp), color = Color(0xFF166534), fontWeight = FontWeight.Medium, fontSize = 13.sp)
                            }
                        }
                        errorMessage?.let {
                            Card(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp),
                                colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF2F2))
                            ) {
                                Text(it, modifier = Modifier.padding(12.dp), color = Color(0xFFDC2626), fontSize = 13.sp)
                            }
                        }

                        // ── STEP 1: Select an unlinked M-Pesa payment ──
                        Text("Step 1: Select Unlinked M-Pesa Payment", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color(0xFF7C3AED))
                        if (unlinkedC2B.isEmpty()) {
                            Card(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp),
                                colors = CardDefaults.cardColors(containerColor = Color(0xFFF9FAFB))
                            ) {
                                Text("No unlinked M-Pesa payments found", modifier = Modifier.padding(16.dp), color = Color.Gray, textAlign = TextAlign.Center)
                            }
                        } else {
                            for (txn in unlinkedC2B) {
                                val isSelected = selectedC2B?.id == txn.id
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { onSelectC2B(txn) },
                                    shape = RoundedCornerShape(14.dp),
                                    border = androidx.compose.foundation.BorderStroke(
                                        if (isSelected) 1.5.dp else 1.dp,
                                        if (isSelected) AuroraEmerald else AuroraBorderBlue
                                    ),
                                    color = if (isSelected) Color(0xFFECFDF5) else Color(0xFFF8FAFF)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(
                                            modifier = Modifier.weight(1f),
                                            verticalArrangement = Arrangement.spacedBy(3.dp)
                                        ) {
                                            Text(
                                                text = txn.customerName?.ifBlank { "Forecourt Customer" } ?: "Forecourt Customer",
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 13.5.sp,
                                                color = AuroraNavy
                                            )
                                            Row(
                                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = txn.mpesaReceipt,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = AuroraEmerald
                                                )
                                                val phoneStr = txn.displayPhone
                                                if (phoneStr.isNotEmpty()) {
                                                    Text("• $phoneStr", fontSize = 11.sp, color = TextSecondary)
                                                }
                                            }
                                            if (txn.displayDateTime.isNotBlank()) {
                                                Text(
                                                    text = txn.displayDateTime,
                                                    fontSize = 10.5.sp,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = AuroraBlue
                                                )
                                            }
                                        }
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Text(
                                                "KES ${String.format(java.util.Locale.US, "%,.0f", txn.amount)}",
                                                fontWeight = FontWeight.ExtraBold,
                                                fontSize = 15.sp,
                                                color = AuroraNavyDark
                                            )
                                            if (isSelected) {
                                                Icon(Icons.Rounded.CheckCircle, null, tint = AuroraEmerald, modifier = Modifier.size(20.dp))
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        Divider(color = Color.LightGray.copy(alpha = 0.3f), modifier = Modifier.padding(vertical = 4.dp))

                        // ── STEP 2: Select the past shift to assign to ──
                        Text("Step 2: Select Target Shift", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color(0xFF7C3AED))
                        if (pastShifts.isEmpty()) {
                            Card(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp),
                                colors = CardDefaults.cardColors(containerColor = Color(0xFFF9FAFB))
                            ) {
                                Text("No past shifts found", modifier = Modifier.padding(16.dp), color = Color.Gray, textAlign = TextAlign.Center)
                            }
                        } else {
                            for (shift in pastShifts) {
                                val isSelected = selectedShift?.pumpShiftId == shift.pumpShiftId
                                val openTime = shift.openingTime.take(16).replace("T", " ")
                                val closeTime = shift.closingTime?.take(16)?.replace("T", " ") ?: "N/A"
                                Card(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { onSelectShift(shift) },
                                    shape = RoundedCornerShape(12.dp),
                                    border = if (isSelected) androidx.compose.foundation.BorderStroke(2.dp, Color(0xFF7C3AED)) else null,
                                    colors = CardDefaults.cardColors(
                                        containerColor = if (isSelected) Color(0xFFFAF5FF) else Color(0xFFF9FAFB)
                                    )
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Row(
                                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text("Shift #${shift.pumpShiftId} • Pump ${shift.pumpId}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                                val statusBadge = when {
                                                    shift.isHandoverLocked() -> "SALES LOCKED · RECON" to Color(0xFF4F46E5)
                                                    shift.isTempClosed() -> "TEMP CLOSED" to Color(0xFFD97706)
                                                    else -> "CLOSED" to Color(0xFF64748B)
                                                }
                                                Surface(
                                                    shape = RoundedCornerShape(50),
                                                    color = statusBadge.second.copy(alpha = 0.14f)
                                                ) {
                                                    Text(
                                                        text = statusBadge.first,
                                                        fontSize = 9.sp,
                                                        fontWeight = FontWeight.ExtraBold,
                                                        color = statusBadge.second,
                                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                                    )
                                                }
                                            }
                                            Text("$openTime → ${if (!shift.isClosed) "OPEN FOR RECON" else closeTime}", fontSize = 11.sp, color = Color.Gray)
                                        }
                                        if (isSelected) {
                                            Icon(Icons.Rounded.CheckCircle, null, tint = Color(0xFF7C3AED), modifier = Modifier.size(20.dp))
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                    // ── Bottom: Confirm button ──
                    Divider()
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(16.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        OutlinedButton(
                            onClick = onDismiss,
                            modifier = Modifier.weight(1f).height(48.dp),
                            shape = RoundedCornerShape(14.dp),
                            border = androidx.compose.foundation.BorderStroke(1.dp, AuroraBorder)
                        ) { Text("Close", color = TextSecondary, fontWeight = FontWeight.SemiBold) }

                        AuroraPillButton(
                            text = "Confirm Link",
                            onClick = onConfirm,
                            icon = Icons.Rounded.Link,
                            enabled = selectedC2B != null && selectedShift != null && !isReconciling,
                            isLoading = isReconciling,
                            gradientColors = listOf(AuroraNavy, AuroraBlue),
                            modifier = Modifier.weight(1.2f)
                        )
                    }
                }
            }
        }
    }

// ==================== COMBINED MULTI-ITEM BASKET (FUEL + LUBES + GASES) ====================

@Composable
fun CombinedMultiItemBasketCard(
    fuelAmount: Double,
    fuelLabel: String,
    lubeItems: List<LubricantCartItem>,
    gasItems: List<GasCartItem>,
    grandTotal: Double,
    enabled: Boolean,
    onAddLube: () -> Unit,
    onAddGas: () -> Unit,
    onIncrementLube: (Int) -> Unit,
    onDecrementLube: (Int) -> Unit,
    onRemoveLube: (Int) -> Unit,
    onIncrementGas: (Int) -> Unit,
    onDecrementGas: (Int) -> Unit,
    onRemoveGas: (Int) -> Unit,
    onClearBasket: () -> Unit
) {
    val hasAddons = lubeItems.isNotEmpty() || gasItems.isNotEmpty()
    val addonCount = lubeItems.sumOf { it.quantity } + gasItems.sumOf { it.quantity }

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, if (hasAddons) Color(0xFF10B981) else Color(0xFFBFDBFE)),
        shadowElevation = if (hasAddons) 2.dp else 1.dp
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 7.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.ShoppingBasket,
                        contentDescription = null,
                        tint = if (hasAddons) Color(0xFF059669) else Color(0xFF0A224E),
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = if (hasAddons) "Multi-Item Sale ($addonCount add-on)" else "Add Lubes / Gas to Sale",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color(0xFF0A224E),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = Color(0xFFEFF6FF),
                        border = BorderStroke(1.dp, Color(0xFF93C5FD)),
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .clickable(enabled = enabled, onClick = onAddLube)
                    ) {
                        Text(
                            text = "+ Lubes",
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFF1D4ED8),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = Color(0xFFECFDF5),
                        border = BorderStroke(1.dp, Color(0xFF86EFAC)),
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .clickable(enabled = enabled, onClick = onAddGas)
                    ) {
                        Text(
                            text = "+ Gas",
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFF047857),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                    if (hasAddons) {
                        Icon(
                            imageVector = Icons.Rounded.DeleteSweep,
                            contentDescription = "Clear Add-ons",
                            tint = Color(0xFFDC2626),
                            modifier = Modifier
                                .size(18.dp)
                                .clickable(enabled = enabled, onClick = onClearBasket)
                        )
                    }
                }
            }

            if (hasAddons) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (fuelAmount > 0.0) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(Color(0xFFF8FAFC), RoundedCornerShape(8.dp))
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "⛽ Fuel · $fuelLabel",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Color(0xFF0A224E)
                            )
                            Text(
                                text = "KES ${String.format(java.util.Locale.US, "%,.0f", fuelAmount)}",
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color(0xFF0A224E)
                            )
                        }
                    }

                    lubeItems.forEach { item ->
                        CombinedBasketLineRow(
                            badge = "🛢️ Lube",
                            name = item.lubricant.lubricantName,
                            unitPrice = item.lubricant.sellingPrice,
                            qty = item.quantity,
                            maxStock = item.lubricant.stockQuantity,
                            lineTotal = item.lineTotal,
                            enabled = enabled,
                            onInc = { onIncrementLube(item.lubricant.lubricantId) },
                            onDec = { onDecrementLube(item.lubricant.lubricantId) },
                            onRemove = { onRemoveLube(item.lubricant.lubricantId) }
                        )
                    }

                    gasItems.forEach { item ->
                        CombinedBasketLineRow(
                            badge = "🔥 Gas",
                            name = item.gas.gasName,
                            unitPrice = item.gas.sellingPrice,
                            qty = item.quantity,
                            maxStock = item.gas.stockQuantity,
                            lineTotal = item.lineTotal,
                            enabled = enabled,
                            onInc = { onIncrementGas(item.gas.gasId) },
                            onDec = { onDecrementGas(item.gas.gasId) },
                            onRemove = { onRemoveGas(item.gas.gasId) }
                        )
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color(0xFF0A224E), RoundedCornerShape(9.dp))
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "COMBINED TOTAL (M-Pesa / Split / Cash / Credit)",
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFFBFDBFE)
                        )
                        Text(
                            text = "KES ${String.format(java.util.Locale.US, "%,.0f", grandTotal)}",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Black,
                            color = Color.White
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CombinedBasketLineRow(
    badge: String,
    name: String,
    unitPrice: Double,
    qty: Int,
    maxStock: Int,
    lineTotal: Double,
    enabled: Boolean,
    onInc: () -> Unit,
    onDec: () -> Unit,
    onRemove: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color(0xFFF8FAFC), RoundedCornerShape(8.dp))
            .padding(horizontal = 8.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 6.dp)) {
            Text(
                text = "$badge · $name",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF0F172A),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = "KES ${String.format(java.util.Locale.US, "%,.0f", unitPrice)} × $qty = KES ${String.format(java.util.Locale.US, "%,.0f", lineTotal)}",
                fontSize = 9.5.sp,
                color = Color(0xFF475569)
            )
        }
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(22.dp)
                    .clip(CircleShape)
                    .background(Color.White)
                    .border(0.8.dp, Color(0xFFCBD5E1), CircleShape)
                    .clickable(enabled = enabled, onClick = onDec),
                contentAlignment = Alignment.Center
            ) {
                Text("−", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFF0A224E))
            }
            Text(
                text = "$qty",
                fontSize = 11.5.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color(0xFF0A224E),
                modifier = Modifier.padding(horizontal = 2.dp)
            )
            Box(
                modifier = Modifier
                    .size(22.dp)
                    .clip(CircleShape)
                    .background(Color.White)
                    .border(0.8.dp, Color(0xFF93C5FD), CircleShape)
                    .clickable(enabled = enabled && qty < maxStock, onClick = onInc),
                contentAlignment = Alignment.Center
            ) {
                Text("+", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFF1D4ED8))
            }
            Icon(
                imageVector = Icons.Rounded.Close,
                contentDescription = "Remove",
                tint = AuroraRose,
                modifier = Modifier
                    .size(16.dp)
                    .clickable(enabled = enabled, onClick = onRemove)
            )
        }
    }
}

@Composable
private fun CombinedLubePickerDialog(
    lubricants: List<com.energyapp.data.remote.LubricantResponse>,
    cartItems: List<LubricantCartItem>,
    onAdd: (com.energyapp.data.remote.LubricantResponse) -> Unit,
    onDecrement: (Int) -> Unit,
    onDismiss: () -> Unit
) {
    var query by remember { mutableStateOf("") }
    val qtyMap = remember(cartItems) { cartItems.associate { it.lubricant.lubricantId to it.quantity } }
    val filtered = remember(lubricants, query) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) lubricants
        else lubricants.filter {
            it.lubricantName.lowercase().contains(q) ||
                it.lubricantCode.lowercase().contains(q) ||
                (it.brand ?: "").lowercase().contains(q)
        }
    }
    AuroraModalShell(
        title = "Add Lubricants to Sale",
        subtitle = "Tap + to mix lubes with Fuel & Gas (${cartItems.sumOf { it.quantity }} added)",
        icon = Icons.Rounded.OilBarrel,
        onDismiss = onDismiss,
        headerColors = listOf(AuroraNavyDark, AuroraNavy, AuroraBlue),
        footer = {
            AuroraPillButton(
                text = "Done (${cartItems.sumOf { it.quantity }} Lubes)",
                onClick = onDismiss,
                gradientColors = listOf(AuroraNavy, AuroraBlue),
                modifier = Modifier.fillMaxWidth()
            )
        }
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Search lubricant name or code...", fontSize = 12.sp) },
                leadingIcon = { Icon(Icons.Rounded.Search, null, modifier = Modifier.size(18.dp)) },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            )
            if (filtered.isEmpty()) {
                Text("No lubricants found.", fontSize = 12.sp, color = TextSecondary)
            } else {
                Column(
                    modifier = Modifier.fillMaxWidth().heightIn(max = 280.dp).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    filtered.forEach { lub ->
                        val qInCart = qtyMap[lub.lubricantId] ?: 0
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (qInCart > 0) Color(0xFFECFDF5) else Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, if (qInCart > 0) Color(0xFF10B981) else Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth().clickable(enabled = lub.stockQuantity > 0) { onAdd(lub) }
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                    Text(lub.lubricantName, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = Color(0xFF0A224E))
                                    Text(
                                        "KES ${String.format(java.util.Locale.US, "%,.0f", lub.sellingPrice)} · Stock: ${lub.stockQuantity}",
                                        fontSize = 10.5.sp,
                                        color = if (lub.stockQuantity > 0) Color(0xFF047857) else Color(0xFFDC2626),
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                                if (qInCart > 0) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text(
                                            "−",
                                            fontSize = 16.sp,
                                            fontWeight = FontWeight.Black,
                                            color = Color(0xFFDC2626),
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(Color.White)
                                                .clickable { onDecrement(lub.lubricantId) }
                                                .padding(horizontal = 8.dp, vertical = 2.dp)
                                        )
                                        Text("$qInCart", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFF047857))
                                        Text(
                                            "+",
                                            fontSize = 16.sp,
                                            fontWeight = FontWeight.Black,
                                            color = Color(0xFF1D4ED8),
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(Color.White)
                                                .clickable(enabled = qInCart < lub.stockQuantity) { onAdd(lub) }
                                                .padding(horizontal = 8.dp, vertical = 2.dp)
                                        )
                                    }
                                } else {
                                    Text(
                                        text = if (lub.stockQuantity > 0) "+ Add" else "Out",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Black,
                                        color = if (lub.stockQuantity > 0) Color(0xFF1D4ED8) else Color(0xFF94A3B8)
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

@Composable
private fun CombinedGasPickerDialog(
    gases: List<com.energyapp.data.remote.GasResponse>,
    cartItems: List<GasCartItem>,
    onAdd: (com.energyapp.data.remote.GasResponse) -> Unit,
    onDecrement: (Int) -> Unit,
    onDismiss: () -> Unit
) {
    var query by remember { mutableStateOf("") }
    val qtyMap = remember(cartItems) { cartItems.associate { it.gas.gasId to it.quantity } }
    val filtered = remember(gases, query) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) gases
        else gases.filter {
            it.gasName.lowercase().contains(q) ||
                it.gasCode.lowercase().contains(q) ||
                (it.brand ?: "").lowercase().contains(q)
        }
    }
    AuroraModalShell(
        title = "Add LPG Gas to Sale",
        subtitle = "Tap + to mix cylinders with Fuel & Lubes (${cartItems.sumOf { it.quantity }} added)",
        icon = Icons.Rounded.PropaneTank,
        onDismiss = onDismiss,
        headerColors = listOf(AuroraNavyDark, AuroraNavy, Color(0xFF059669)),
        footer = {
            AuroraPillButton(
                text = "Done (${cartItems.sumOf { it.quantity }} Gas)",
                onClick = onDismiss,
                gradientColors = listOf(Color(0xFF059669), Color(0xFF16A34A)),
                modifier = Modifier.fillMaxWidth()
            )
        }
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Search 6kg / 13kg gas or brand...", fontSize = 12.sp) },
                leadingIcon = { Icon(Icons.Rounded.Search, null, modifier = Modifier.size(18.dp)) },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            )
            if (filtered.isEmpty()) {
                Text("No gas cylinders found.", fontSize = 12.sp, color = TextSecondary)
            } else {
                Column(
                    modifier = Modifier.fillMaxWidth().heightIn(max = 280.dp).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    filtered.forEach { gas ->
                        val qInCart = qtyMap[gas.gasId] ?: 0
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (qInCart > 0) Color(0xFFECFDF5) else Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, if (qInCart > 0) Color(0xFF10B981) else Color(0xFFE2E8F0)),
                            modifier = Modifier.fillMaxWidth().clickable(enabled = gas.stockQuantity > 0) { onAdd(gas) }
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                    Text(gas.gasName, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = Color(0xFF0A224E))
                                    Text(
                                        "KES ${String.format(java.util.Locale.US, "%,.0f", gas.sellingPrice)} · Stock: ${gas.stockQuantity}",
                                        fontSize = 10.5.sp,
                                        color = if (gas.stockQuantity > 0) Color(0xFF047857) else Color(0xFFDC2626),
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                                if (qInCart > 0) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text(
                                            "−",
                                            fontSize = 16.sp,
                                            fontWeight = FontWeight.Black,
                                            color = Color(0xFFDC2626),
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(Color.White)
                                                .clickable { onDecrement(gas.gasId) }
                                                .padding(horizontal = 8.dp, vertical = 2.dp)
                                        )
                                        Text("$qInCart", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFF047857))
                                        Text(
                                            "+",
                                            fontSize = 16.sp,
                                            fontWeight = FontWeight.Black,
                                            color = Color(0xFF059669),
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(Color.White)
                                                .clickable(enabled = qInCart < gas.stockQuantity) { onAdd(gas) }
                                                .padding(horizontal = 8.dp, vertical = 2.dp)
                                        )
                                    }
                                } else {
                                    Text(
                                        text = if (gas.stockQuantity > 0) "+ Add" else "Out",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Black,
                                        color = if (gas.stockQuantity > 0) Color(0xFF047857) else Color(0xFF94A3B8)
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

@Composable
private fun CombinedC2BSplitDialog(
    pending: CombinedPendingC2BReconciliation,
    fuelAmount: Double,
    lubesTotal: Double,
    gasesTotal: Double,
    isProcessing: Boolean,
    onConfirmSplit: () -> Unit,
    onDismiss: () -> Unit
) {
    val isSplit = pending.isUnderpayment
    val diffAbs = kotlin.math.abs(pending.differenceAmount)
    AuroraModalShell(
        title = if (isSplit) "Dual Payment: M-Pesa + Cash" else "M-Pesa Exceeds Combo Total",
        subtitle = "M-Pesa ${pending.transaction.mpesaReceipt}",
        icon = Icons.Rounded.CallSplit,
        onDismiss = onDismiss,
        headerColors = if (isSplit) listOf(AuroraNavyDark, AuroraNavy, Color(0xFF059669)) else listOf(AuroraNavyDark, Color(0xFFB91C1C), Color(0xFFDC2626)),
        footer = {
            Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (isSplit) {
                    AuroraPillButton(
                        text = "Confirm Split (+ KES ${String.format(java.util.Locale.US, "%,.0f", diffAbs)} Cash)",
                        onClick = onConfirmSplit,
                        enabled = !isProcessing,
                        gradientColors = listOf(Color(0xFF059669), Color(0xFF16A34A)),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                OutlinedButton(
                    onClick = onDismiss,
                    enabled = !isProcessing,
                    shape = RoundedCornerShape(50),
                    border = BorderStroke(1.dp, Color(0xFFCBD5E1)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (isSplit) "Cancel — Use Cash-First Mode" else "Close & Adjust Basket / Fuel",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF334155)
                    )
                }
            }
        }
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (fuelAmount > 0.0) Text("• Fuel: KES ${String.format(java.util.Locale.US, "%,.0f", fuelAmount)}", fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
            if (lubesTotal > 0.0) Text("• Lubes: KES ${String.format(java.util.Locale.US, "%,.0f", lubesTotal)}", fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
            if (gasesTotal > 0.0) Text("• Gases: KES ${String.format(java.util.Locale.US, "%,.0f", gasesTotal)}", fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold)
            HorizontalDivider()
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Combined Basket Total", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Text("KES ${String.format(java.util.Locale.US, "%,.0f", pending.grandTotal)}", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFF0A224E))
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("M-Pesa C2B Payment", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Text("KES ${String.format(java.util.Locale.US, "%,.0f", pending.mpesaAmount)}", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFF16A34A))
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(if (isSplit) "Remaining Cash Balance Due" else "Excess M-Pesa", fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, color = if (isSplit) Color(0xFFB45309) else Color(0xFFDC2626))
                Text("KES ${String.format(java.util.Locale.US, "%,.0f", diffAbs)}", fontSize = 13.5.sp, fontWeight = FontWeight.Black, color = if (isSplit) Color(0xFFB45309) else Color(0xFFDC2626))
            }
        }
    }
}

