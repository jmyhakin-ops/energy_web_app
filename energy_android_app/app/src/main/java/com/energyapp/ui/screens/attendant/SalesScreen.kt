package com.energyapp.ui.screens.attendant

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.ui.components.ErrorDialog
import com.energyapp.ui.components.LoadingDialog
import com.energyapp.ui.theme.*
import com.energyapp.ui.components.*
import com.energyapp.data.remote.models.PumpShiftResponse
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
    onNavigateBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    val scrollState = rememberScrollState()

    com.energyapp.ui.components.AuroraScreenCanvas {
        Scaffold(
            modifier = Modifier.fillMaxSize(),
            containerColor = Color.Transparent,
            topBar = {
                // Aurora Deep Royal Navy Canopy Header
                LightHeader(
                    receiptNumber = uiState.receiptNumber,
                    userName = uiState.loggedInUserName,
                    shiftName = uiState.currentShiftName,
                    pumpName = uiState.selectedPump?.pumpName ?: "",
                    stationName = uiState.assignedStationName,
                    onNavigateBack = onNavigateBack
                )
            }
        ) { paddingValues ->
        // Main Content - Use weight(1f) to restrict scrolling to the top area and pin buttons at the bottom
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .imePadding()
                .padding(start = 14.dp, end = 14.dp, top = 6.dp, bottom = 4.dp)
        ) {
            // Scrollable content area
            Column(
                modifier = Modifier
                    .weight(1f)
                    .verticalScroll(scrollState),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // AttendantInfoCard removed — info is now in the header bar

                // Pending Transactions Badge (if any)
                if (uiState.pendingTransactions.isNotEmpty()) {
                    PendingTransactionsBadge(
                        pendingCount = uiState.pendingTransactions.count {
                            it.status == PendingStatus.WAITING_FOR_PIN || it.status == PendingStatus.PROCESSING
                        },
                        completedCount = uiState.pendingTransactions.count { it.status == PendingStatus.COMPLETED },
                        onClick = { viewModel.togglePendingDialog() }
                    )
                }

                if (uiState.pumps.isEmpty()) {
                    NoPumpsWarning()
                } else {
                    // Fuel Type / Pump Switcher Dropdown (shows fuel type + price + pump)
                    if (uiState.pumps.isNotEmpty()) {
                        FuelTypePumpSwitcher(
                            pumps = uiState.pumps,
                            selectedPump = uiState.selectedPump,
                            onPumpSelect = { viewModel.selectPump(it) }
                        )
                    }

                    // C2B Transaction Grid — TOP PRIORITY for speed!
                    C2BTransactionGrid(
                        transactions = uiState.c2bTransactions,
                        selectedTransaction = uiState.selectedC2BTransaction,
                        isLoading = uiState.isLoadingC2B,
                        error = uiState.c2bError,
                        onTransactionSelect = viewModel::selectC2BTransaction,
                        onRefresh = viewModel::refreshC2BTransactions,
                        onLinkPayment = viewModel::linkC2BPayment,
                        onLinkAll = viewModel::linkAllC2BTransactions,
                        isProcessing = uiState.isProcessing
                    )

                    // Amount & Liters (below C2B for manual sales)
                    AmountLitersSection(
                        amount = uiState.amount,
                        onAmountChange = viewModel::onAmountChange,
                        litersSold = uiState.litersSold,
                        enabled = !uiState.isProcessing
                    )

                    // Validation Error
                    uiState.validationError?.let { error ->
                        ErrorBanner(error)
                    }
                }
            } // End of scrollable column

            // Pinned Action Buttons (Always Visible at Bottom)
            if (uiState.pumps.isNotEmpty()) {
                Spacer(modifier = Modifier.height(10.dp))
                val hasAmount = uiState.amount.isNotEmpty() && (uiState.amount.toDoubleOrNull() ?: 0.0) > 0.0

                if (uiState.selectedC2BTransaction != null) {
                    AuroraPillButton(
                        text = if (uiState.isProcessing) "Linking Forecourt Sale..." else "LINK M-PESA (${uiState.selectedC2BTransaction?.displayAmount})",
                        onClick = viewModel::linkC2BPayment,
                        icon = Icons.Rounded.Link,
                        enabled = !uiState.isProcessing,
                        isLoading = uiState.isProcessing,
                        gradientColors = listOf(AuroraNavy, AuroraEmerald),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                } else {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        AuroraPillButton(
                            text = "Record Cash",
                            onClick = {
                                viewModel.setPaymentMethod(PaymentMethod.CASH)
                                viewModel.processPayment()
                            },
                            icon = Icons.Rounded.Payments,
                            enabled = !uiState.isProcessing && hasAmount,
                            gradientColors = listOf(AuroraAmber, AuroraAmberBright),
                            modifier = Modifier.weight(1f)
                        )
                        AuroraPillButton(
                            text = "Fleet / Credit",
                            onClick = {
                                viewModel.setPaymentMethod(PaymentMethod.CREDIT)
                                viewModel.toggleCreditDialog()
                            },
                            icon = Icons.Rounded.CreditCard,
                            enabled = !uiState.isProcessing && hasAmount,
                            gradientColors = listOf(AuroraNavy, AuroraBlue),
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                }
                QuickActionsBar(
                    onClear = viewModel::clearForm,
                    onRefresh = {
                        viewModel.refresh()
                        viewModel.refreshC2BTransactions()
                    },
                    onReconcile = viewModel::openReconcileDialog
                )
            }
        }
        }
    }
    // Credit Sale Dialog
    if (uiState.showCreditDialog) {
        CreditSaleDialog(
            customerName = uiState.creditCustomerName,
            onCustomerNameChange = viewModel::onCreditCustomerNameChange,
            creditCustomers = uiState.creditCustomers,
            onSelectCustomer = viewModel::selectCreditCustomer,
            amount = uiState.amount,
            litersSold = uiState.litersSold,
            onConfirm = viewModel::processCreditPayment,
            onDismiss = viewModel::toggleCreditDialog
        )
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

    // Success Dialog — auto-dismiss after 1.5s for fast C2B linking
    uiState.successMessage?.let { message ->
        // Auto-dismiss for speed
        LaunchedEffect(message) {
            kotlinx.coroutines.delay(1500L)
            viewModel.clearMessages()
            viewModel.clearForm()
        }
        SuccessDialog(
            message = message,
            receipt = uiState.mpesaReceipt,
            receiptNumber = uiState.receiptNumber,
            paymentMethod = uiState.paymentMethod,
            onDismiss = {
                viewModel.clearMessages()
                viewModel.clearForm()
            }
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
    onNavigateBack: () -> Unit
) {
    val subParts = buildList {
        add(if (pumpName.isNotEmpty()) "⛽ $pumpName" else "⛽ Forecourt")
        if (shiftName.isNotEmpty()) add(shiftName)
        if (receiptNumber.isNotEmpty()) add(receiptNumber)
    }.joinToString(" • ")

    AuroraTopBanner(
        title = "Record Sale",
        subtitle = subParts,
        onNavigateBack = onNavigateBack,
        badgeText = userName.ifEmpty { "POS" },
        badgeColor = AuroraEmerald
    )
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

@Composable
fun NoPumpsWarning() {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF2F2))
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("⚠️", fontSize = 22.sp)
            Text(
                text = "No pumps available. Ask admin to open a shift.",
                color = Color(0xFFDC2626),
                fontWeight = FontWeight.Medium,
                fontSize = 14.sp
            )
        }
    }
}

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
    enabled: Boolean
) {
    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Amount Input Card
            Surface(
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(14.dp),
                color = Color.White,
                border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE2E8F0)),
                shadowElevation = 2.dp
            ) {
                Column(
                    modifier = Modifier.padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(Icons.Rounded.Payments, null, tint = Color(0xFF059669), modifier = Modifier.size(15.dp))
                        Text(
                            text = "Amount (KES)",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF059669)
                        )
                    }
                    TextField(
                        value = amount,
                        onValueChange = onAmountChange,
                        enabled = enabled,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(Color(0xFFF0FDF4)),
                        placeholder = {
                            Text("0", color = Color(0xFF94A3B8), fontSize = 20.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                        },
                        textStyle = MaterialTheme.typography.headlineSmall.copy(
                            color = Color(0xFF0F172A),
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Black,
                            textAlign = TextAlign.Center
                        ),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        colors = TextFieldDefaults.colors(
                            focusedContainerColor = Color.Transparent,
                            unfocusedContainerColor = Color.Transparent,
                            disabledContainerColor = Color.Transparent,
                            focusedIndicatorColor = Color.Transparent,
                            unfocusedIndicatorColor = Color.Transparent,
                            disabledIndicatorColor = Color.Transparent,
                            cursorColor = Color(0xFF059669)
                        )
                    )
                }
            }
            // Liters Display Card
            Surface(
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(14.dp),
                color = Color.White,
                border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE2E8F0)),
                shadowElevation = 2.dp
            ) {
                Column(
                    modifier = Modifier.padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(Icons.Rounded.LocalGasStation, null, tint = Color(0xFF2563EB), modifier = Modifier.size(15.dp))
                        Text(
                            text = "Volume (Litres)",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF2563EB)
                        )
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(Color(0xFFEFF6FF)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = String.format(java.util.Locale.US, "%.2f L", litersSold),
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Black,
                            color = Color(0xFF1D4ED8)
                        )
                    }
                }
            }
        }
        // Quick Amount Presets
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            listOf("500", "1000", "2000", "3000", "5000").forEach { preset ->
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = Color.White,
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFCBD5E1)),
                    modifier = Modifier
                        .weight(1f)
                        .clickable(enabled = enabled) { onAmountChange(preset) }
                ) {
                    Text(
                        text = if (preset.toInt() >= 1000) "${preset.toInt() / 1000}k" else preset,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF334155),
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(vertical = 6.dp)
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
    onDismiss: () -> Unit
) {
    val isMpesa = paymentMethod == PaymentMethod.MPESA
    val themeGrad = if (isMpesa) listOf(AuroraNavyDark, Color(0xFF047857), AuroraMint) else listOf(AuroraNavyDark, AuroraAmber, AuroraAmberBright)
    AuroraModalShell(
        title = if (isMpesa) "Payment Linked & Confirmed" else "Cash Sale Recorded",
        subtitle = "Receipt issued cleanly",
        icon = if (isMpesa) Icons.Rounded.CheckCircle else Icons.Rounded.Payments,
        onDismiss = onDismiss,
        headerColors = themeGrad,
        badgeText = receiptNumber,
        footer = {
            AuroraPillButton(
                text = "Done • New Sale",
                onClick = onDismiss,
                icon = Icons.Rounded.DoneAll,
                modifier = Modifier.fillMaxWidth(),
                gradientColors = if (isMpesa) listOf(AuroraEmerald, AuroraMint) else listOf(AuroraAmber, AuroraAmberBright)
            )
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

// ==================== FUEL TYPE / PUMP SWITCHER (AUTO-HIDE) ====================
@Composable
fun FuelTypePumpSwitcher(
    pumps: List<Pump>,
    selectedPump: Pump?,
    onPumpSelect: (Pump) -> Unit
) {
    var expanded by remember { mutableStateOf(false) }

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = androidx.compose.foundation.BorderStroke(0.6.dp, Color(0xFFD6E4FA)),
        shadowElevation = 2.dp
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // Auto-hidden ultra-slim toggle strip; tap to reveal Super Petrol / Pump / Rate & selector
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { expanded = !expanded }
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("⛽", fontSize = 13.sp)
                    Text(
                        text = if (expanded) {
                            selectedPump?.fuelTypeName ?: "Select Fuel"
                        } else {
                            "${selectedPump?.pumpName ?: "Pump"} • ${selectedPump?.fuelTypeName ?: "Fuel"}"
                        },
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = AuroraNavy,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Surface(
                    shape = RoundedCornerShape(50),
                    color = AuroraSoftBlue,
                    border = androidx.compose.foundation.BorderStroke(0.5.dp, Color(0xFFBFDBFE))
                ) {
                    Text(
                        text = if (expanded) "Hide ▲" else "Pump / Rate ▾",
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = AuroraBlue,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.5.dp)
                    )
                }
            }

            // Expanded Pump & Rate Panel (shown ONLY when clicked; auto-hides on selection)
            if (expanded) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(0.5.dp)
                        .background(Color(0xFFDBEAFE))
                )
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    // Full detail banner shown inside drawer
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFFF5F9FF))
                            .border(0.6.dp, Color(0xFFBFDBFE), RoundedCornerShape(10.dp))
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                selectedPump?.fuelTypeName ?: "Select Fuel",
                                fontSize = 13.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = AuroraNavy
                            )
                            Text(
                                "${selectedPump?.pumpName ?: "—"} • KES ${String.format("%.2f", selectedPump?.pricePerLiter ?: 0.0)}/L",
                                fontSize = 11.5.sp,
                                color = AuroraEmerald,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        Text(
                            text = "ACTIVE",
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Black,
                            color = AuroraBlue
                        )
                    }

                    pumps.forEach { pump ->
                        val isSelected = pump.pumpId == selectedPump?.pumpId
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(9.dp))
                                .background(
                                    if (isSelected) AuroraSoftEmerald
                                    else Color(0xFFF8FBFF)
                                )
                                .border(
                                    0.7.dp,
                                    if (isSelected) AuroraEmerald else Color(0xFFE2E8F0),
                                    RoundedCornerShape(9.dp)
                                )
                                .clickable {
                                    onPumpSelect(pump)
                                    expanded = false
                                }
                                .padding(horizontal = 10.dp, vertical = 8.dp)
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
                                    Text(
                                        if (isSelected) "✅" else "⛽",
                                        fontSize = 14.sp
                                    )
                                    Column {
                                        Text(
                                            pump.fuelTypeName,
                                            fontSize = 12.5.sp,
                                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                            color = if (isSelected) AuroraEmerald else AuroraNavy
                                        )
                                        Text(
                                            pump.pumpName,
                                            fontSize = 10.5.sp,
                                            color = TextSecondary
                                        )
                                    }
                                }
                                Text(
                                    "KES ${String.format("%.2f", pump.pricePerLiter)}/L",
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (isSelected) AuroraEmerald else TextSecondary
                                )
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
    onLinkAll: () -> Unit = {},
    isProcessing: Boolean
) {
    var searchQuery by remember { mutableStateOf("") }
    var isSearchExpanded by remember { mutableStateOf(false) }

    val filteredTransactions = remember(transactions, searchQuery) {
        val q = searchQuery.trim().lowercase()
        if (q.isEmpty()) transactions
        else transactions.filter { tx ->
            (tx.customerName ?: "").lowercase().contains(q) ||
                tx.mpesaReceipt.lowercase().contains(q) ||
                tx.maskedPhone.lowercase().contains(q) ||
                (tx.phone ?: "").lowercase().contains(q) ||
                String.format(java.util.Locale.US, "%.0f", tx.amount).contains(q) ||
                tx.displayRealDate.lowercase().contains(q)
        }
    }

    val totalAmount = filteredTransactions.sumOf { it.amount }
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

    // Bright Frosted Pearl Shell matching AuroraTopBanner topmost bar
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(
                elevation = 8.dp,
                shape = RoundedCornerShape(20.dp),
                spotColor = Color(0xFF0F285A).copy(alpha = 0.12f)
            ),
        shape = RoundedCornerShape(20.dp),
        color = Color.White,
        border = androidx.compose.foundation.BorderStroke(0.7.dp, Color(0xFFD6E4FA))
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // 1. SLIM BRIGHT PEARL HEADER WITH SIGNATURE TOPMOST EMERALD->NAVY WAVE
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color.White)
            ) {
                Canvas(modifier = Modifier.matchParentSize()) {
                    val w = size.width
                    val h = size.height
                    // Thin dot texture + signature top-left bright Emerald/Cobalt/Mint wave matching AuroraTopBanner
                    val ribbonTop = Path().apply {
                        moveTo(0f, 0f)
                        lineTo(w * 0.88f, 0f)
                        cubicTo(w * 0.68f, h * 0.24f, w * 0.45f, h * 0.14f, w * 0.22f, h * 0.20f)
                        cubicTo(w * 0.08f, h * 0.16f, w * 0.035f, h * 0.56f, w * 0.025f, h)
                        lineTo(0f, h)
                        close()
                    }
                    drawPath(
                        path = ribbonTop,
                        brush = Brush.horizontalGradient(
                            colors = listOf(
                                Color(0xFF16A34A),
                                Color(0xFF059669),
                                Color(0xFF071E4E),
                                Color(0xFF2563EB),
                                Color(0xFF34D399).copy(alpha = 0.85f)
                            )
                        )
                    )
                }

                // Ultra-Compact Single-Strip Header Row (~38dp total height so datagrid fills screen)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 12.dp, end = 8.dp, top = 6.dp, bottom = 5.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        modifier = Modifier.weight(1f),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(22.dp)
                                .clip(RoundedCornerShape(7.dp))
                                .background(Brush.linearGradient(listOf(AuroraEmerald, AuroraMint))),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.PhoneAndroid,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(13.dp)
                            )
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(0.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = "M-Pesa Till",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = AuroraNavy,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Box(
                                    modifier = Modifier
                                        .size(5.dp)
                                        .background(AuroraEmerald.copy(alpha = pulseAlpha), CircleShape)
                                )
                            }
                            Text(
                                text = "${filteredTransactions.size} • KES ${String.format(java.util.Locale.US, "%,.0f", totalAmount)}",
                                fontSize = 9.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = AuroraEmerald,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        if (filteredTransactions.size > 1) {
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = Color.Transparent,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(Brush.horizontalGradient(listOf(AuroraEmerald, AuroraMint)))
                                    .clickable(enabled = !isProcessing) { onLinkAll() }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(2.5.dp)
                                ) {
                                    Icon(
                                        Icons.Rounded.DoneAll,
                                        contentDescription = "Link All",
                                        tint = Color.White,
                                        modifier = Modifier.size(10.dp)
                                    )
                                    Text(
                                        text = "Link All (${filteredTransactions.size})",
                                        fontSize = 8.5.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color.White,
                                        maxLines = 1
                                    )
                                }
                            }
                        }

                        if (transactions.isNotEmpty()) {
                            Surface(
                                shape = CircleShape,
                                color = if (isSearchExpanded) AuroraSoftBlue else Color(0xFFF5F8FD),
                                border = androidx.compose.foundation.BorderStroke(
                                    0.6.dp,
                                    if (isSearchExpanded) AuroraBlue else Color(0xFFD6E4FA)
                                ),
                                modifier = Modifier
                                    .size(25.dp)
                                    .clip(CircleShape)
                                    .clickable {
                                        isSearchExpanded = !isSearchExpanded
                                        if (!isSearchExpanded) searchQuery = ""
                                    }
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = if (isSearchExpanded) Icons.Rounded.Close else Icons.Rounded.Search,
                                        contentDescription = "Search Till",
                                        tint = AuroraBlue,
                                        modifier = Modifier.size(13.dp)
                                    )
                                }
                            }
                        }

                        Surface(
                            shape = CircleShape,
                            color = AuroraSoftBlue,
                            border = androidx.compose.foundation.BorderStroke(0.6.dp, Color(0xFFBFDBFE)),
                            modifier = Modifier
                                .size(25.dp)
                                .clip(CircleShape)
                                .clickable { onRefresh() }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                if (isLoading) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(11.dp),
                                        strokeWidth = 1.6.dp,
                                        color = AuroraBlue
                                    )
                                } else {
                                    Icon(
                                        Icons.Rounded.Refresh,
                                        contentDescription = "Refresh Till Feed",
                                        tint = AuroraNavy,
                                        modifier = Modifier.size(13.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Very Thin Emerald-Cobalt Accent Hairline Divider under header
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(0.8.dp)
                    .background(Brush.horizontalGradient(listOf(AuroraEmerald, AuroraBlue, AuroraMint)))
            )

            // Expandable Slim Single-Line Pearl Search Pill (keeps Till Feed compact until tapped)
            if (isSearchExpanded || searchQuery.isNotEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color(0xFFF8FBFF))
                        .padding(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = Color.White,
                        border = androidx.compose.foundation.BorderStroke(0.7.dp, Color(0xFFBFDBFE)),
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
                                        text = "Filter customer, phone, M-Pesa ref, KES...",
                                        fontSize = 11.5.sp,
                                        color = TextTertiary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                BasicTextField(
                                    value = searchQuery,
                                    onValueChange = { searchQuery = it },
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
                            if (searchQuery.isNotEmpty()) {
                                Icon(
                                    Icons.Rounded.Close,
                                    contentDescription = "Clear",
                                    tint = TextSecondary,
                                    modifier = Modifier
                                        .size(16.dp)
                                        .clickable { searchQuery = "" }
                                )
                            }
                        }
                    }
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0xFFFBFEFF))
                    .padding(horizontal = 9.dp, vertical = 7.dp),
                verticalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                if (error != null) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = AuroraSoftRose,
                        border = androidx.compose.foundation.BorderStroke(0.7.dp, Color(0xFFFECACA)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = error,
                            color = AuroraRose,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(8.dp)
                        )
                    }
                }

                if (filteredTransactions.isEmpty() && !isLoading) {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        color = Color(0xFFF8FBFF),
                        border = androidx.compose.foundation.BorderStroke(0.7.dp, Color(0xFFBFDBFE))
                    ) {
                        Column(
                            modifier = Modifier.padding(18.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(CircleShape)
                                    .background(AuroraSoftEmerald),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    Icons.Rounded.Sensors,
                                    null,
                                    tint = AuroraEmerald,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                            Text(
                                text = if (searchQuery.isNotBlank()) "No matching Till payments" else "No unlinked Till payments",
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = AuroraNavy
                            )
                            Text(
                                text = if (searchQuery.isNotBlank()) "Clear filter to view all payments."
                                else "Live monitor checks every 4s. New payments alert & appear here.",
                                fontSize = 10.5.sp,
                                color = TextSecondary,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                } else {
                    Column(
                        modifier = Modifier
                            .heightIn(max = 520.dp)
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        filteredTransactions.forEachIndexed { index, transaction ->
                            C2BTransactionCard(
                                index = index + 1,
                                transaction = transaction,
                                isSelected = selectedTransaction?.id == transaction.id,
                                alternate = index % 2 == 1,
                                onClick = {
                                    onTransactionSelect(
                                        if (selectedTransaction?.id == transaction.id) null else transaction
                                    )
                                }
                            )
                        }
                    }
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
    alternate: Boolean = false
) {
    // Bright Pearl-White & Soft Mist palette matching the topmost AlphaChurch banner
    val cardTop = if (isSelected) Color(0xFFECFDF5) else Color.White
    val cardBottom = when {
        isSelected -> Color(0xFFD1FAE5)
        alternate -> Color(0xFFF3F8FF)
        else -> Color(0xFFFAFDFF)
    }
    // Very thin premium UI border color
    val thinBorderColor = when {
        isSelected -> AuroraEmerald
        alternate -> Color(0xFF93C5FD).copy(alpha = 0.65f)
        else -> Color(0xFF6EE7B7).copy(alpha = 0.65f)
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        color = Color.Transparent,
        border = androidx.compose.foundation.BorderStroke(
            width = if (isSelected) 1.2.dp else 0.6.dp,
            color = thinBorderColor
        ),
        shadowElevation = if (isSelected) 3.dp else 1.dp
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(Brush.verticalGradient(listOf(cardTop, cardBottom)))
        ) {
            // Signature Bright Topmost Theme Corner Wave Accent + Thin Left Edge Hairline
            Canvas(modifier = Modifier.matchParentSize()) {
                val w = size.width
                val h = size.height
                val accentWave = Path().apply {
                    moveTo(0f, 0f)
                    lineTo(w * 0.28f, 0f)
                    cubicTo(w * 0.16f, h * 0.12f, w * 0.05f, h * 0.25f, 0f, h * 0.65f)
                    close()
                }
                drawPath(
                    path = accentWave,
                    brush = Brush.linearGradient(
                        colors = if (isSelected) {
                            listOf(AuroraEmerald.copy(alpha = 0.28f), AuroraMint.copy(alpha = 0.12f))
                        } else {
                            listOf(Color(0xFF22C55E).copy(alpha = 0.16f), Color(0xFF3B82F6).copy(alpha = 0.10f))
                        }
                    )
                )
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Min)
            ) {
                // Very thin (2dp) Emerald->Blue accent line on left edge
                Box(
                    modifier = Modifier
                        .width(2.dp)
                        .fillMaxHeight()
                        .background(
                            Brush.verticalGradient(
                                if (isSelected) listOf(AuroraEmerald, AuroraMint)
                                else listOf(Color(0xFF10B981), Color(0xFF2563EB))
                            )
                        )
                )

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 7.dp),
                    verticalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    // Line 1: Index + Customer Name + Masked Phone | KES Amount + Compact Bright Link Pill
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
                            Box(
                                modifier = Modifier
                                    .size(22.dp)
                                    .background(
                                        if (isSelected) AuroraEmerald else AuroraSoftBlue,
                                        CircleShape
                                    )
                                    .border(
                                        0.6.dp,
                                        if (isSelected) AuroraEmerald else Color(0xFF93C5FD),
                                        CircleShape
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                if (isSelected) {
                                    Icon(Icons.Rounded.Check, null, tint = Color.White, modifier = Modifier.size(13.dp))
                                } else {
                                    Text(
                                        text = "$index",
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = AuroraNavy
                                    )
                                }
                            }

                            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                Text(
                                    text = transaction.customerName?.ifBlank { "Forecourt Customer" } ?: "Forecourt Customer",
                                    fontSize = 13.5.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = AuroraNavy,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                val phoneDisplay = transaction.maskedPhone
                                if (phoneDisplay.isNotEmpty()) {
                                    Text(
                                        text = phoneDisplay,
                                        fontSize = 10.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = AuroraBlue,
                                        maxLines = 1
                                    )
                                }
                            }
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "KES ${String.format(java.util.Locale.US, "%,.0f", transaction.amount)}",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.Black,
                                color = AuroraNavyDark,
                                maxLines = 1
                            )

                            Surface(
                                shape = RoundedCornerShape(50),
                                color = Color.Transparent,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(
                                        Brush.horizontalGradient(
                                            if (isSelected) listOf(AuroraEmerald, AuroraMint)
                                            else listOf(Color(0xFF10B981), Color(0xFF2563EB))
                                        )
                                    )
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.5.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                                ) {
                                    Icon(
                                        imageVector = if (isSelected) Icons.Rounded.CheckCircle else Icons.Rounded.Bolt,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(10.dp)
                                    )
                                    Text(
                                        text = if (isSelected) "LINKED" else "LINK",
                                        fontSize = 8.5.sp,
                                        fontWeight = FontWeight.Black,
                                        color = Color.White,
                                        letterSpacing = 0.4.sp
                                    )
                                }
                            }
                        }
                    }

                    // Very thin luminous UI hairline separator
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(0.5.dp)
                            .background(
                                Brush.horizontalGradient(
                                    listOf(
                                        AuroraEmerald.copy(alpha = 0.35f),
                                        AuroraBlue.copy(alpha = 0.25f),
                                        Color.Transparent
                                    )
                                )
                            )
                    )

                    // Line 2: M-Pesa Receipt Chip | Real Calendar Date + Real Clock Time
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = AuroraSoftEmerald,
                            border = androidx.compose.foundation.BorderStroke(0.5.dp, Color(0xFF6EE7B7))
                        ) {
                            Text(
                                text = transaction.mpesaReceipt,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = AuroraEmerald,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            val realDate = transaction.displayRealDate
                            val realTime = transaction.displayRealTime
                            if (realDate.isNotBlank()) {
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = AuroraSoftBlue,
                                    border = androidx.compose.foundation.BorderStroke(0.5.dp, Color(0xFF93C5FD))
                                ) {
                                    Text(
                                        text = realDate,
                                        fontSize = 9.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = AuroraBlue,
                                        maxLines = 1,
                                        softWrap = false,
                                        modifier = Modifier.padding(horizontal = 5.5.dp, vertical = 2.dp)
                                    )
                                }
                            }
                            if (realTime.isNotBlank()) {
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = Color(0xFFF5F3FF),
                                    border = androidx.compose.foundation.BorderStroke(0.5.dp, Color(0xFFC4B5FD))
                                ) {
                                    Text(
                                        text = realTime,
                                        fontSize = 9.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = AuroraNavy,
                                        maxLines = 1,
                                        softWrap = false,
                                        modifier = Modifier.padding(horizontal = 5.5.dp, vertical = 2.dp)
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


@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CreditSaleDialog(
    customerName: String,
    onCustomerNameChange: (String) -> Unit,
    creditCustomers: List<com.energyapp.data.remote.CreditCustomerResponse>,
    onSelectCustomer: (com.energyapp.data.remote.CreditCustomerResponse) -> Unit,
    amount: String,
    litersSold: Double,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit
) {
    var expanded by remember { mutableStateOf(false) }

    AuroraModalShell(
        title = "Fleet / Credit Sale",
        subtitle = "Select corporate account holder",
        icon = Icons.Rounded.CreditCard,
        onDismiss = onDismiss,
        headerColors = listOf(AuroraNavyDark, AuroraIndigo, AuroraBlue),
        footer = {
            OutlinedButton(
                onClick = onDismiss,
                modifier = Modifier.weight(1f).height(48.dp),
                shape = RoundedCornerShape(14.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, AuroraBorder)
            ) {
                Text("Cancel", color = TextSecondary, fontWeight = FontWeight.SemiBold)
            }
            AuroraPillButton(
                text = "Confirm Credit",
                onClick = onConfirm,
                icon = Icons.Rounded.CheckCircle,
                enabled = customerName.isNotBlank(),
                gradientColors = listOf(AuroraNavy, AuroraBlue),
                modifier = Modifier.weight(1.3f)
            )
        }
    ) {
        // Sale Summary Pearl Box
        AuroraGlassCard(
            modifier = Modifier.fillMaxWidth(),
            cornerRadius = 16.dp,
            containerColor = AuroraSoftBlue
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(14.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text("Amount", fontSize = 11.sp, color = TextSecondary)
                    Text(
                        "KES ${amount.ifEmpty { "0" }}",
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = AuroraNavy
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text("Volume", fontSize = 11.sp, color = TextSecondary)
                    Text(
                        "${String.format("%.2f", litersSold)} L",
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = AuroraBlue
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
                                    Column {
                                        Text(
                                            customer.customerName,
                                            fontWeight = FontWeight.SemiBold,
                                            fontSize = 14.sp,
                                            color = OnSurface
                                        )
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            customer.phone?.let {
                                                Text(it, fontSize = 11.sp, color = TextSecondary)
                                            }
                                            Text(
                                                "Balance: KES ${String.format("%,.0f", customer.outstandingBalance ?: 0.0)}",
                                                fontSize = 11.sp,
                                                color = if ((customer.outstandingBalance ?: 0.0) > 0) AuroraRose else AuroraEmerald
                                            )
                                        }
                                    }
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
                                Text("Reconcile Payments", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                                Text("Link M-Pesa to an earlier shift", color = Color.White.copy(alpha = 0.8f), fontSize = 12.sp)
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
                                            Text("Shift #${shift.pumpShiftId} • Pump ${shift.pumpId}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                            Text("$openTime → $closeTime", fontSize = 11.sp, color = Color.Gray)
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

