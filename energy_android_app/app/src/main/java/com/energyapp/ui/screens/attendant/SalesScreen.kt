package com.energyapp.ui.screens.attendant

import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.ui.components.ErrorDialog
import com.energyapp.ui.components.LoadingDialog
import com.energyapp.ui.theme.*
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

    Scaffold(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFFF8FAFC)),
        containerColor = Color(0xFFF8FAFC),
        topBar = {
            // LIGHT Gradient Header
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
                .imePadding() // This handles keyboard
                .navigationBarsPadding() // This handles nav bar
                .padding(horizontal = 16.dp, vertical = 12.dp)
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
                Spacer(modifier = Modifier.height(14.dp))

                // Link Payment Button (pinned) — only when C2B selected AND no amount in input
                if (uiState.selectedC2BTransaction != null) {
                    Button(
                        onClick = viewModel::linkC2BPayment,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                            .shadow(4.dp, RoundedCornerShape(14.dp)),
                        enabled = !uiState.isProcessing,
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFF10B981),
                            disabledContainerColor = Color(0xFF94A3B8)
                        )
                    ) {
                        if (uiState.isProcessing) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                color = Color.White,
                                strokeWidth = 2.dp
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Linking...", fontWeight = FontWeight.Bold, color = Color.White)
                        } else {
                            Icon(Icons.Rounded.Link, null, tint = Color.White, modifier = Modifier.size(20.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                "Link Payment (${uiState.selectedC2BTransaction?.displayAmount})",
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp,
                                color = Color.White
                            )
                        }
                    }
                    Spacer(modifier = Modifier.height(14.dp))
                }

                // Cash Payment & Credit Sale — show when amount > 0
                val hasAmount = uiState.amount.isNotEmpty() && (uiState.amount.toDoubleOrNull() ?: 0.0) > 0.0

                if (hasAmount) {
                    // Cash Payment Button
                    Button(
                        onClick = {
                            viewModel.setPaymentMethod(PaymentMethod.CASH)
                            viewModel.processPayment()
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                            .shadow(4.dp, RoundedCornerShape(14.dp)),
                        enabled = !uiState.isProcessing && uiState.pumps.isNotEmpty(),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFFF59E0B),
                            disabledContainerColor = Color(0xFFD1D5DB)
                        )
                    ) {
                        Icon(Icons.Rounded.Payments, null, tint = Color.White, modifier = Modifier.size(20.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            "Record Cash Sale",
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp,
                            color = Color.White
                        )
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // Credit Sale Button
                    Button(
                        onClick = {
                            viewModel.setPaymentMethod(PaymentMethod.CREDIT)
                            viewModel.toggleCreditDialog()
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                            .shadow(4.dp, RoundedCornerShape(14.dp)),
                        enabled = !uiState.isProcessing && uiState.pumps.isNotEmpty(),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFF7C3AED),
                            disabledContainerColor = Color(0xFFD1D5DB)
                        )
                    ) {
                        Icon(Icons.Rounded.Store, null, tint = Color.White, modifier = Modifier.size(20.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            "Record Credit Sale",
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp,
                            color = Color.White
                        )
                    }
                }

                // Quick Actions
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

// ==================== LIGHT HEADER ====================

@Composable
fun LightHeader(
    receiptNumber: String,
    userName: String = "",
    shiftName: String = "",
    pumpName: String = "",
    stationName: String = "",
    onNavigateBack: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(
                brush = Brush.horizontalGradient(
                    colors = listOf(
                        Color(0xFFE0F2FE),
                        Color(0xFFE0F7FA),
                        Color(0xFFF0FDF4)
                    )
                )
            )
            .statusBarsPadding()
            .padding(horizontal = 12.dp, vertical = 8.dp)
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
                // Back Button
                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(Color.White)
                        .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(10.dp))
                        .clickable { onNavigateBack() },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        Icons.Rounded.ArrowBack,
                        contentDescription = "Back",
                        tint = Color(0xFF475569),
                        modifier = Modifier.size(18.dp)
                    )
                }
                Column {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            "⛽",
                            fontSize = 14.sp
                        )
                        Text(
                            "Record Sale",
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp,
                            color = Color(0xFF1E293B)
                        )
                        Text(
                            receiptNumber,
                            fontSize = 10.sp,
                            color = Color(0xFF64748B),
                            fontWeight = FontWeight.Medium
                        )
                    }
                    // Station + Pump + Shift in one compact row
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        if (stationName.isNotEmpty()) {
                            Text("🏪", fontSize = 9.sp)
                            Text(
                                stationName,
                                fontSize = 10.sp,
                                color = Color(0xFFB45309),
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1
                            )
                            Text("•", fontSize = 9.sp, color = Color(0xFF94A3B8))
                        }
                        if (pumpName.isNotEmpty()) {
                            Text(
                                pumpName,
                                fontSize = 10.sp,
                                color = Color(0xFF0284C7),
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }
            }
            
            // Right side: User & Shift compact
            Column(
                horizontalAlignment = Alignment.End
            ) {
                if (userName.isNotEmpty()) {
                    Text(
                        "👤 $userName",
                        fontSize = 11.sp,
                        color = Color(0xFF334155),
                        fontWeight = FontWeight.SemiBold
                    )
                }
                if (shiftName.isNotEmpty()) {
                    Text(
                        "🕐 $shiftName",
                        fontSize = 10.sp,
                        color = Color(0xFF64748B)
                    )
                }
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
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Amount Input
        Card(
            modifier = Modifier.weight(1f),
            shape = RoundedCornerShape(14.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(
                modifier = Modifier.padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    "💵 Amount (KES)",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF16A34A)
                )
                TextField(
                    value = amount,
                    onValueChange = onAmountChange,
                    enabled = enabled,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(54.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(Color(0xFFF0FDF4))
                        .border(1.5.dp, Color(0xFF22C55E).copy(alpha = 0.3f), RoundedCornerShape(10.dp)),
                    placeholder = {
                        Text("0", color = Color(0xFF94A3B8), fontSize = 20.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                    },
                    textStyle = MaterialTheme.typography.headlineSmall.copy(
                        color = Color(0xFF1E293B),
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold,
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
                        cursorColor = Color(0xFF22C55E)
                    )
                )
            }
        }

        // Liters Display
        Card(
            modifier = Modifier.weight(1f),
            shape = RoundedCornerShape(14.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(
                modifier = Modifier.padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    "⛽ Liters (Auto)",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF2563EB)
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(54.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(Color(0xFFEFF6FF))
                        .border(1.5.dp, Color(0xFF3B82F6).copy(alpha = 0.3f), RoundedCornerShape(10.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "${String.format("%.2f", litersSold)} L",
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF2563EB)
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
        ActionButton(
            icon = Icons.Rounded.Refresh,
            label = "Clear",
            onClick = onClear,
            backgroundColor = Color(0xFFFEE2E2),
            textColor = Color(0xFFDC2626),
            modifier = Modifier.weight(1f)
        )
        ActionButton(
            icon = Icons.Rounded.Sync,
            label = "Refresh",
            onClick = onRefresh,
            backgroundColor = Color(0xFFE0F2FE),
            textColor = Color(0xFF0284C7),
            modifier = Modifier.weight(1f)
        )
        ActionButton(
            icon = Icons.Rounded.Link,
            label = "Reconcile",
            onClick = onReconcile,
            backgroundColor = Color(0xFFFAF5FF),
            textColor = Color(0xFF7C3AED),
            modifier = Modifier.weight(1f),
            maxLines = 1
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
    AlertDialog(
        onDismissRequest = { },
        icon = {
            Box(
                modifier = Modifier.size(80.dp),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(
                    modifier = Modifier.size(60.dp),
                    color = Color(0xFF10B981),
                    strokeWidth = 4.dp
                )
                Text("📱", fontSize = 28.sp)
            }
        },
        title = {
            Text(
                "Processing M-Pesa Payment",
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp,
                textAlign = TextAlign.Center
            )
        },
        text = {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    "Please check your phone for the STK Push prompt and enter your M-Pesa PIN",
                    textAlign = TextAlign.Center,
                    color = Color(0xFF64748B),
                    fontSize = 14.sp
                )
                Text(
                    "Checking... ($pollingAttempt/$maxAttempts)",
                    fontSize = 12.sp,
                    color = Color(0xFF10B981),
                    fontWeight = FontWeight.Medium
                )
                
                Spacer(modifier = Modifier.height(8.dp))
                
                // Move to Background Button - Key feature to prevent queues!
                Button(
                    onClick = onMoveToBackground,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color(0xFFF59E0B)
                    ),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        "⏳ Move to Background - Serve Next Customer",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
                
                Text(
                    "Transaction will continue in background",
                    fontSize = 11.sp,
                    color = Color(0xFF94A3B8),
                    textAlign = TextAlign.Center
                )
            }
        },
        confirmButton = {},
        containerColor = Color.White,
        shape = RoundedCornerShape(20.dp)
    )
}

@Composable
fun SuccessDialog(
    message: String,
    receipt: String?,
    receiptNumber: String,
    paymentMethod: PaymentMethod,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = {
            Box(
                modifier = Modifier
                    .size(70.dp)
                    .background(
                        color = if (paymentMethod == PaymentMethod.MPESA) Color(0xFFD1FAE5) else Color(0xFFFEF3C7),
                        shape = RoundedCornerShape(18.dp)
                    ),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    if (paymentMethod == PaymentMethod.MPESA) "✅" else "💵",
                    fontSize = 32.sp
                )
            }
        },
        title = {
            Text(
                if (paymentMethod == PaymentMethod.MPESA) "Payment Successful!" else "Cash Sale Recorded!",
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp
            )
        },
        text = {
            Column(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = message,
                    textAlign = TextAlign.Center,
                    color = Color(0xFF334155),
                    fontSize = 14.sp
                )
                
                Card(
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = if (paymentMethod == PaymentMethod.MPESA) Color(0xFFF0FDF4) else Color(0xFFFFFBEB)
                    )
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            "Receipt Number",
                            fontSize = 11.sp,
                            color = Color(0xFF64748B)
                        )
                        Text(
                            text = receiptNumber,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (paymentMethod == PaymentMethod.MPESA) Color(0xFF059669) else Color(0xFFD97706)
                        )
                        if (!receipt.isNullOrEmpty() && paymentMethod == PaymentMethod.MPESA) {
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                "M-Pesa: $receipt",
                                fontSize = 12.sp,
                                color = Color(0xFF10B981),
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = onDismiss,
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (paymentMethod == PaymentMethod.MPESA) Color(0xFF10B981) else Color(0xFFF59E0B)
                ),
                modifier = Modifier.height(44.dp)
            ) {
                Text(
                    "✅ Done - New Sale",
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(horizontal = 16.dp)
                )
            }
        },
        containerColor = Color.White,
        shape = RoundedCornerShape(24.dp)
    )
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

// ==================== FUEL TYPE / PUMP SWITCHER ====================
@Composable
fun FuelTypePumpSwitcher(
    pumps: List<Pump>,
    selectedPump: Pump?,
    onPumpSelect: (Pump) -> Unit
) {
    var expanded by remember { mutableStateOf(false) }
    
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            // Label
            Text(
                "⛽ Switch Fuel Type / Pump",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = Color(0xFF64748B)
            )
            Spacer(modifier = Modifier.height(6.dp))
            
            // Current Selection (tappable)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xFFF8FAFC))
                    .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(10.dp))
                    .clickable { expanded = !expanded }
                    .padding(12.dp)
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
                        Text("⛽", fontSize = 20.sp)
                        Column {
                            Text(
                                selectedPump?.fuelTypeName ?: "Select Fuel",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF1E293B)
                            )
                            Text(
                                "${selectedPump?.pumpName ?: "—"} • KES ${String.format("%.2f", selectedPump?.pricePerLiter ?: 0.0)}/L",
                                fontSize = 12.sp,
                                color = Color(0xFF64748B)
                            )
                        }
                    }
                    Text(if (expanded) "▲" else "▼", fontSize = 14.sp, color = Color(0xFF94A3B8))
                }
            }
            
            // Dropdown options
            if (expanded) {
                Spacer(modifier = Modifier.height(6.dp))
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    pumps.forEach { pump ->
                        val isSelected = pump.pumpId == selectedPump?.pumpId
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(
                                    if (isSelected) Color(0xFF10B981).copy(alpha = 0.1f)
                                    else Color(0xFFF8FAFC)
                                )
                                .border(
                                    1.dp,
                                    if (isSelected) Color(0xFF10B981) else Color(0xFFE2E8F0),
                                    RoundedCornerShape(8.dp)
                                )
                                .clickable {
                                    onPumpSelect(pump)
                                    expanded = false
                                }
                                .padding(10.dp)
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
                                        fontSize = 16.sp
                                    )
                                    Column {
                                        Text(
                                            pump.fuelTypeName,
                                            fontSize = 13.sp,
                                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                            color = if (isSelected) Color(0xFF10B981) else Color(0xFF1E293B)
                                        )
                                        Text(
                                            pump.pumpName,
                                            fontSize = 11.sp,
                                            color = Color(0xFF94A3B8)
                                        )
                                    }
                                }
                                Text(
                                    "KES ${String.format("%.2f", pump.pricePerLiter)}/L",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (isSelected) Color(0xFF10B981) else Color(0xFF64748B)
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
    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text("📋", fontSize = 24.sp)
                Text(
                    "Pending Transactions",
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp
                )
            }
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (transactions.isEmpty()) {
                    Text(
                        "No pending transactions",
                        color = Color(0xFF64748B),
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth()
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
        },
        confirmButton = {
            Button(
                onClick = onDismiss,
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF10B981))
            ) {
                Text("Close")
            }
        },
        containerColor = Color.White,
        shape = RoundedCornerShape(20.dp)
    )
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

// ==================== C2B TRANSACTION GRID (PAYMENT LINKING) ====================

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
    // Calculate totals
    val totalAmount = transactions.sumOf { it.amount }

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Header with refresh button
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
                            .size(36.dp)
                            .background(
                                color = Color(0xFF10B981).copy(alpha = 0.15f),
                                shape = RoundedCornerShape(10.dp)
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("📱", fontSize = 18.sp)
                    }
                    Column {
                        Text(
                            "M-Pesa Payments",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF1E293B)
                        )
                        Text(
                            "${transactions.size} unlinked • KES ${String.format("%,.0f", totalAmount)}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFF10B981)
                        )
                    }
                }
                
                // Refresh button — larger and prominent
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(Color(0xFFE0F2FE))
                        .clickable { onRefresh() }
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    if (isLoading) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                            color = Color(0xFF0EA5E9)
                        )
                    } else {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                Icons.Rounded.Refresh,
                                contentDescription = "Refresh",
                                tint = Color(0xFF0284C7),
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                "Refresh",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0284C7)
                            )
                        }
                    }
                }
            }


            
            // Error message
            if (error != null) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            color = Color(0xFFFEE2E2),
                            shape = RoundedCornerShape(8.dp)
                        )
                        .padding(10.dp)
                ) {
                    Text(
                        error,
                        color = Color(0xFFDC2626),
                        fontSize = 12.sp
                    )
                }
            }
            
            // Transaction List
            if (transactions.isEmpty() && !isLoading) {
                // Empty state
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(100.dp)
                        .background(
                            color = Color(0xFFF8FAFC),
                            shape = RoundedCornerShape(12.dp)
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("💳", fontSize = 28.sp)
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            "No unlinked payments",
                            fontSize = 14.sp,
                            color = Color(0xFF64748B)
                        )
                        Text(
                            "Waiting for M-Pesa confirmations...",
                            fontSize = 12.sp,
                            color = Color(0xFF94A3B8)
                        )
                    }
                }
            } else {
                // Transaction cards with internal scrolling
                Column(
                    modifier = Modifier
                        .heightIn(max = 280.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    transactions.forEach { transaction ->
                        C2BTransactionCard(
                            transaction = transaction,
                            isSelected = selectedTransaction?.id == transaction.id,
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
@Composable
private fun C2BTransactionCard(
    transaction: com.energyapp.data.remote.C2BTransactionResponse,
    isSelected: Boolean,
    onClick: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() },
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (isSelected) Color(0xFFD1FAE5) else Color(0xFFF8FAFC)
        ),
        border = if (isSelected) {
            androidx.compose.foundation.BorderStroke(2.dp, Color(0xFF10B981))
        } else {
            androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFE2E8F0))
        }
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Left side: Radio button + details
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Selection indicator
                Box(
                    modifier = Modifier
                        .size(22.dp)
                        .background(
                            color = if (isSelected) Color(0xFF10B981) else Color.White,
                            shape = CircleShape
                        )
                        .border(
                            width = if (isSelected) 0.dp else 2.dp,
                            color = if (isSelected) Color.Transparent else Color(0xFFCBD5E1),
                            shape = CircleShape
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    if (isSelected) {
                        Icon(
                            Icons.Rounded.Check,
                            contentDescription = "Selected",
                            tint = Color.White,
                            modifier = Modifier.size(14.dp)
                        )
                    }
                }
                
                Column {
                    // Receipt number
                    Text(
                        transaction.mpesaReceipt,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (isSelected) Color(0xFF047857) else Color(0xFF334155)
                    )
                    // Phone and customer name
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            transaction.displayPhone,
                            fontSize = 12.sp,
                            color = Color(0xFF64748B)
                        )
                    }
                }
            }
            
            // Right side: Amount
            Column(horizontalAlignment = Alignment.End) {
                Text(
                    transaction.displayAmount,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (isSelected) Color(0xFF047857) else Color(0xFF10B981)
                )
                // Format the time
                val timeString = try {
                    val fallback = "Just now"
                    if (transaction.createdAt.isNullOrBlank()) {
                        fallback
                    } else {
                        // Assuming string like 2024-05-18T10:30:00Z
                        val instant = java.time.Instant.parse(transaction.createdAt)
                        val formatter = java.time.format.DateTimeFormatter.ofPattern("HH:mm")
                            .withZone(java.time.ZoneId.systemDefault())
                        formatter.format(instant)
                    }
                } catch (e: Exception) {
                    "Just now"
                }

                Text(
                    timeString,
                    fontSize = 11.sp,
                    color = Color(0xFF94A3B8)
                )
            }
        }
    }
}

// ==================== CREDIT SALE DIALOG ====================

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

    androidx.compose.ui.window.Dialog(
        onDismissRequest = onDismiss
    ) {
        Surface(
            color = Color.White,
            shape = RoundedCornerShape(20.dp),
            tonalElevation = 6.dp
        ) {
        Column(
            modifier = Modifier.padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Header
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
                            .size(44.dp)
                            .background(
                                color = Color(0xFF7C3AED).copy(alpha = 0.1f),
                                shape = RoundedCornerShape(12.dp)
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("🏢", fontSize = 22.sp)
                    }
                    Column {
                        Text(
                            "Credit Sale",
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF1E293B)
                        )
                        Text(
                            "Select customer from list",
                            fontSize = 12.sp,
                            color = Color(0xFF64748B)
                        )
                    }
                }
            }

            // Sale Summary
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        color = Color(0xFFF5F3FF),
                        shape = RoundedCornerShape(12.dp)
                    )
                    .padding(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text("Amount", fontSize = 11.sp, color = Color(0xFF64748B))
                        Text(
                            "KES ${amount.ifEmpty { "0" }}",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF7C3AED)
                        )
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text("Liters", fontSize = 11.sp, color = Color(0xFF64748B))
                        Text(
                            "${String.format("%.2f", litersSold)} L",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF7C3AED)
                        )
                    }
                }
            }

            // Customer Dropdown
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    "👤 Select Credit Customer *",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color(0xFF334155)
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
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFFF8FAFC))
                            .border(
                                1.5.dp,
                                Color(0xFF7C3AED).copy(alpha = 0.3f),
                                RoundedCornerShape(12.dp)
                            ),
                        placeholder = {
                            Text(
                                "Tap to select customer...",
                                color = Color(0xFF94A3B8),
                                fontSize = 14.sp
                            )
                        },
                        textStyle = MaterialTheme.typography.bodyLarge.copy(
                            color = Color(0xFF1E293B),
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
                            cursorColor = Color(0xFF7C3AED)
                        )
                    )

                    ExposedDropdownMenu(
                        expanded = expanded,
                        onDismissRequest = { expanded = false }
                    ) {
                        if (creditCustomers.isEmpty()) {
                            DropdownMenuItem(
                                text = {
                                    Text(
                                        "No credit customers found",
                                        color = Color(0xFF94A3B8),
                                        fontSize = 13.sp
                                    )
                                },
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
                                                color = Color(0xFF1E293B)
                                            )
                                            Row(
                                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                                            ) {
                                                customer.phone?.let {
                                                    Text(
                                                        "📞 $it",
                                                        fontSize = 11.sp,
                                                        color = Color(0xFF64748B)
                                                    )
                                                }
                                                Text(
                                                    "Balance: KES ${String.format("%,.0f", customer.outstandingBalance ?: 0.0)}",
                                                    fontSize = 11.sp,
                                                    color = if ((customer.outstandingBalance ?: 0.0) > 0) Color(0xFFDC2626) else Color(0xFF16A34A)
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

            // Action Buttons
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Cancel
                OutlinedButton(
                    onClick = onDismiss,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp),
                    shape = RoundedCornerShape(12.dp),
                    border = androidx.compose.foundation.BorderStroke(
                        1.5.dp,
                        Color(0xFFE2E8F0)
                    )
                ) {
                    Text(
                        "Cancel",
                        color = Color(0xFF64748B),
                        fontWeight = FontWeight.SemiBold
                    )
                }

                // Confirm Credit Sale
                Button(
                    onClick = onConfirm,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp),
                    enabled = customerName.isNotBlank(),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color(0xFF7C3AED),
                        disabledContainerColor = Color(0xFFD1D5DB)
                    )
                ) {
                    Text("🏢", fontSize = 16.sp)
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        "Confirm",
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp
                    )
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
                // Header
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            brush = Brush.linearGradient(
                                colors = listOf(Color(0xFF7C3AED), Color(0xFF6D28D9))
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
                                Card(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { onSelectC2B(txn) },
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
                                            Text(txn.displayPhone, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                            Text(txn.mpesaReceipt, fontSize = 11.sp, color = Color.Gray)
                                            txn.createdAt?.take(16)?.replace("T", " ")?.let {
                                                Text(it, fontSize = 10.sp, color = Color.Gray)
                                            }
                                        }
                                        Text(
                                            "KES ${String.format("%,.0f", txn.amount)}",
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 15.sp,
                                            color = Color(0xFF166534)
                                        )
                                        if (isSelected) {
                                            Icon(Icons.Rounded.CheckCircle, null, tint = Color(0xFF7C3AED), modifier = Modifier.size(20.dp))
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
                            shape = RoundedCornerShape(12.dp)
                        ) { Text("Close") }

                        Button(
                            onClick = onConfirm,
                            modifier = Modifier.weight(1f).height(48.dp),
                            shape = RoundedCornerShape(12.dp),
                            enabled = selectedC2B != null && selectedShift != null && !isReconciling,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF7C3AED))
                        ) {
                            if (isReconciling) {
                                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                            } else {
                                Icon(Icons.Rounded.Link, null, modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Confirm Link", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
    }

