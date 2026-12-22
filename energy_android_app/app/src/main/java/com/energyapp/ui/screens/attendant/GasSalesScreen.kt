package com.energyapp.ui.screens.attendant

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.R
import com.energyapp.data.remote.GasResponse
import com.energyapp.data.remote.GasSaleResponse
import com.energyapp.ui.components.AuroraModalShell
import com.energyapp.ui.components.AuroraPillButton
import com.energyapp.ui.components.ErrorDialog
import com.energyapp.ui.components.P58EPrinterDialogHost
import com.energyapp.ui.components.Print58mmCompanionButton
import com.energyapp.ui.components.PrinterStatusBanner
import com.energyapp.ui.theme.*
import java.util.Locale

@Composable
fun GasSalesScreen(
    viewModel: GasSalesViewModel,
    onNavigateBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    val scrollState = rememberScrollState()
    var showSkuSearch by remember { mutableStateOf(false) }

    val filteredGases = remember(uiState.gases, uiState.searchQuery) {
        val q = uiState.searchQuery.trim().lowercase()
        if (q.isEmpty()) uiState.gases
        else uiState.gases.filter { g ->
            g.gasName.lowercase().contains(q) ||
                g.gasCode.lowercase().contains(q) ||
                (g.brand ?: "").lowercase().contains(q) ||
                g.category.lowercase().contains(q) ||
                "${g.weightKg}".contains(q)
        }
    }

    val cartQtyById = remember(uiState.cartItems) {
        uiState.cartItems.associate { it.gas.gasId to it.quantity }
    }
    val c2bSelected = uiState.selectedC2BTransaction

    LaunchedEffect(Unit) {
        viewModel.loadInitialData()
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
                LightHeader(
                    receiptNumber = "",
                    userName = uiState.loggedInUserName,
                    shiftName = "Gases POS",
                    pumpName = "LPG Cylinders",
                    stationName = uiState.assignedStationName,
                    onNavigateBack = onNavigateBack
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
                    // 1. Live M-Pesa Till Bar & 1-Tap C2B LINK + 58mm Print Cards
                    val awaitingSplitGases = if (uiState.isSplitCashReady) uiState.splitMpesaRemainingVal else null
                    C2BTransactionGrid(
                        transactions = uiState.c2bTransactions,
                        selectedTransaction = c2bSelected,
                        isLoading = uiState.isLoadingC2B,
                        error = uiState.c2bError,
                        onTransactionSelect = { tx -> viewModel.selectC2BTransaction(tx, print58mmAfter = false) },
                        onRefresh = { viewModel.loadC2BTransactions(silent = false) },
                        onLinkPayment = { viewModel.linkC2BPaymentToCart(print58mmAfter = false) },
                        isProcessing = uiState.isProcessing,
                        tillNumber = uiState.assignedMpesaTill.ifBlank { uiState.assignedMpesaShortcode },
                        onLinkAndPrintPayment = { tx -> viewModel.selectAndPrintC2BTransaction(tx) },
                        awaitingMatchAmount = awaitingSplitGases,
                        remoteSearchQuery = uiState.c2bSearchQuery,
                        onRemoteSearchQueryChange = viewModel::onC2BSearchQueryChange,
                        remoteSearchResults = uiState.c2bSearchResults,
                        isSearchingRemote = uiState.isSearchingC2B,
                        expiryWindowMs = uiState.c2bVisibilityWindowMs
                    )

                    // 2. Compact LPG Gases Catalog Header Banner + History & Search
                    GasesCatalogBannerCard(
                        cartCount = uiState.cartTotalUnits,
                        historyCount = uiState.recentSales.size,
                        isSearchOpen = showSkuSearch,
                        searchQuery = uiState.searchQuery,
                        onSearchQueryChange = viewModel::updateSearchQuery,
                        onOpenHistory = { viewModel.setShowHistoryDialog(true) },
                        onToggleSearch = {
                            showSkuSearch = !showSkuSearch
                            if (!showSkuSearch) viewModel.updateSearchQuery("")
                        }
                    )

                    // 3. Compact Horizontal Gas Cylinder SKU Cards
                    if (uiState.isLoading && uiState.gases.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 12.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(24.dp),
                                color = Color(0xFF0284C7),
                                strokeWidth = 2.5.dp
                            )
                        }
                    } else if (filteredGases.isEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = AuroraSoftAmber,
                            border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "No LPG gas products found. Add cylinders in Web Dashboard -> Gases.",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Color(0xFF92400E),
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    } else {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            filteredGases.forEach { gas ->
                                GasSkuCard(
                                    gas = gas,
                                    qtyInCart = cartQtyById[gas.gasId] ?: 0,
                                    isHighlighted = uiState.lastSelectedGasId == gas.gasId,
                                    onClick = { viewModel.addOrIncrementGas(gas) }
                                )
                            }
                        }
                    }

                    // 4. Interactive Multi-Item Gas Cart Card
                    MultiItemGasCartCard(
                        cartItems = uiState.cartItems,
                        totalAmount = uiState.cartTotalAmount,
                        totalUnits = uiState.cartTotalUnits,
                        enabled = !uiState.isProcessing,
                        onIncrement = viewModel::incrementCartItem,
                        onDecrement = viewModel::decrementCartItem,
                        onRemove = viewModel::removeCartItem,
                        onClear = viewModel::clearCart
                    )

                    if (uiState.isSplitMode) {
                        CartSplitCashFirstCard(
                            cartTotal = uiState.cartTotalAmount,
                            cashText = uiState.splitCashAmountText,
                            onCashTextChange = viewModel::onSplitCashAmountChange,
                            enabled = !uiState.isProcessing
                        )
                    }
                }

                // 5. Slim M-Pesa C2B (Default) | Cash Sale | Split Mode Toggle + Pinned Glossy Navy Capsule CTA
                Spacer(modifier = Modifier.height(6.dp))
                CartDualPaymentModeRow(
                    isCashMode = uiState.isCashMode,
                    isSplitMode = uiState.isSplitMode,
                    enabled = !uiState.isProcessing,
                    onSelectC2B = { viewModel.setPaymentMode(false) },
                    onSelectCash = { viewModel.setPaymentMode(true) },
                    onSelectSplit = { viewModel.setSplitMode(true) }
                )

                PrinterStatusBanner(
                    message = uiState.printer.statusMessage,
                    isError = uiState.printer.statusIsError,
                    onDismiss = viewModel::dismissPrinterStatus,
                    onOpenPrinterPicker = viewModel::openPrinterPicker
                )
                Spacer(modifier = Modifier.height(6.dp))
                val hasCart = uiState.cartItems.isNotEmpty()
                val displayTotal = uiState.cartTotalAmount
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    RecordSaleCapsuleButton(
                        text = when {
                            uiState.isProcessing -> "Saving Gas Cart..."
                            !hasCart -> "Tap Gas Cylinders Above to Add"
                            uiState.isSplitMode -> if (uiState.isSplitCashReady) {
                                "Await Link (KES ${String.format(Locale.US, "%,.0f", uiState.splitMpesaRemainingVal)})"
                            } else {
                                "Enter Cash First"
                            }
                            c2bSelected != null ->
                                "Link C2B (${uiState.cartTotalUnits}× • KES ${String.format(Locale.US, "%,.0f", displayTotal)})"
                            uiState.isCashMode ->
                                "Record Cash Sale (${uiState.cartTotalUnits}× • KES ${String.format(Locale.US, "%,.0f", displayTotal)})"
                            else ->
                                "Link M-Pesa C2B (${uiState.cartTotalUnits}× • KES ${String.format(Locale.US, "%,.0f", displayTotal)})"
                        },
                        isLoading = uiState.isProcessing,
                        enabled = !uiState.isProcessing && hasCart,
                        onClick = {
                            if (uiState.isSplitMode) {
                                viewModel.linkC2BPaymentToCart(print58mmAfter = false)
                            } else if (c2bSelected != null) {
                                viewModel.linkC2BPaymentToCart(print58mmAfter = false)
                            } else {
                                viewModel.recordCashCartSale(print58mmAfter = false)
                            }
                        },
                        modifier = Modifier.weight(1f)
                    )
                    // Credit Sale (Customer Ledger — Icon Only compact circle)
                    Surface(
                        onClick = {
                            if (!uiState.isProcessing) {
                                viewModel.openCreditDialog()
                            }
                        },
                        modifier = Modifier.size(46.dp),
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
                                contentDescription = "Record LPG Credit Sale",
                                tint = Color.White,
                                modifier = Modifier.size(21.dp)
                            )
                        }
                    }
                    Print58mmCompanionButton(
                        enabled = !uiState.isProcessing && hasCart,
                        isPrinting = uiState.printer.isPrintingReceipt,
                        label = "58mm",
                        onClick = {
                            if (uiState.isSplitMode) {
                                viewModel.linkC2BPaymentToCart(print58mmAfter = true)
                            } else if (c2bSelected != null) {
                                viewModel.linkC2BPaymentToCart(print58mmAfter = true)
                            } else {
                                viewModel.recordCashCartSale(print58mmAfter = true)
                            }
                        }
                    )
                    Surface(
                        onClick = viewModel::openPrinterPicker,
                        modifier = Modifier.size(52.dp),
                        shape = CircleShape,
                        color = if (!uiState.printer.savedPrinterName.isNullOrBlank()) Color(0xFFECFDF5) else Color.White,
                        border = BorderStroke(
                            1.2.dp,
                            if (!uiState.printer.savedPrinterName.isNullOrBlank()) Color(0xFF10B981) else Color(0xFFCBD5E1)
                        ),
                        shadowElevation = 4.dp
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Rounded.Bluetooth,
                                contentDescription = "P58E Printer Settings",
                                tint = if (!uiState.printer.savedPrinterName.isNullOrBlank()) Color(0xFF047857) else Color(0xFF1D4ED8),
                                modifier = Modifier.size(21.dp)
                            )
                        }
                    }
                }
            }
        }
    }

    if (uiState.showCreditDialog) {
        com.energyapp.ui.components.EnterpriseCreditSaleModal(
            title = "LPG Gas Credit Sale",
            subtitle = "Dispatch gas cylinders on customer credit ledger",
            customerName = uiState.creditCustomerName,
            selectedCustomerId = uiState.selectedCreditCustomerId,
            onCustomerNameChange = viewModel::onCreditCustomerNameChange,
            creditCustomers = uiState.creditCustomers,
            onSelectCustomer = viewModel::selectCreditCustomer,
            amountText = String.format(Locale.US, "%.0f", uiState.cartTotalAmount),
            onAmountChange = {},
            amountEditable = false,
            rightSummaryLabel = "Cylinders",
            rightSummaryValue = "${uiState.cartTotalUnits} cyl",
            grossTotalAmount = uiState.cartTotalAmount,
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
            onConfirm = { viewModel.recordCreditCartSale(print58mmAfter = false) },
            onConfirmAndPrint = { viewModel.recordCreditCartSale(print58mmAfter = true) },
            onDismiss = viewModel::dismissCreditDialog
        )
    }

    uiState.pendingC2BReconciliation?.let { pending ->
        GasC2BReconciliationDialog(
            pending = pending,
            cartItems = uiState.cartItems,
            isProcessing = uiState.isProcessing,
            onConfirmSplit = viewModel::confirmSplitMpesaPlusCash,
            onDismiss = viewModel::dismissPendingC2BReconciliation
        )
    }

    if (uiState.showHistoryDialog) {
        RecentGasSalesDialog(
            sales = uiState.recentSales,
            gases = uiState.gases,
            onDismiss = { viewModel.setShowHistoryDialog(false) }
        )
    }

    uiState.error?.let { err ->
        ErrorDialog(
            message = err,
            onDismiss = viewModel::clearMessages
        )
    }

    uiState.successMessage?.let { msg ->
        LaunchedEffect(msg, uiState.printer.isPrintingReceipt) {
            if (!uiState.printer.isPrintingReceipt) {
                kotlinx.coroutines.delay(1800L)
                viewModel.clearMessages()
            }
        }
        SuccessDialog(
            message = msg,
            receipt = uiState.lastMpesaReceipt,
            receiptNumber = uiState.lastSaleRef,
            paymentMethod = uiState.lastPaymentMethod,
            onDismiss = viewModel::clearMessages,
            onPrintReceipt58mm = if (uiState.printer.lastPrintableReceipt != null) {
                { viewModel.reprintLastReceipt58mm() }
            } else null,
            isPrintingReceipt = uiState.printer.isPrintingReceipt
        )
    }

    P58EPrinterDialogHost(
        printerState = uiState.printer,
        requiredPermissions = viewModel.requiredBluetoothPermissions(),
        onPermissionResult = viewModel::onBluetoothPermissionResult,
        onSelectPrinter = viewModel::selectPrinterAndPrint,
        onRefresh = viewModel::refreshPairedPrinters,
        onTestPrint = viewModel::testPrintP58E,
        onClearSaved = viewModel::clearSavedPrinter,
        onDismiss = viewModel::closePrinterPicker
    )
}

@Composable
private fun GasesCatalogBannerCard(
    cartCount: Int,
    historyCount: Int,
    isSearchOpen: Boolean,
    searchQuery: String,
    onSearchQueryChange: (String) -> Unit,
    onOpenHistory: () -> Unit,
    onToggleSearch: () -> Unit
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(2.dp, RoundedCornerShape(14.dp), spotColor = Color(0xFF0284C7).copy(alpha = 0.10f)),
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFF7DD3FC))
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            Canvas(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(12.dp)
            ) {
                val w = size.width
                val h = size.height
                val path = Path().apply {
                    moveTo(0f, h * 0.78f)
                    cubicTo(w * 0.34f, h * 0.45f, w * 0.68f, h * 0.14f, w, h * 0.56f)
                    lineTo(w, h)
                    lineTo(0f, h)
                    close()
                }
                drawPath(
                    path = path,
                    brush = Brush.horizontalGradient(
                        listOf(
                            Color(0xFFE0F2FE),
                            Color(0xFF7DD3FC),
                            Color(0xFF0EA5E9),
                            Color(0xFF1D4ED8)
                        )
                    )
                )
            }

            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onToggleSearch() }
                        .padding(horizontal = 9.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.ic_gas_cylinder),
                        contentDescription = "Gases",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.size(36.dp)
                    )

                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .padding(horizontal = 7.dp),
                        verticalArrangement = Arrangement.spacedBy(0.dp)
                    ) {
                        Text(
                            text = "LPG Gases Catalog",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFF0A224E),
                            maxLines = 1
                        )
                        Text(
                            text = if (cartCount > 0) "Tap any cylinder to add (+1) · $cartCount in cart"
                            else "Tap 6kg / 13kg refills or full cylinders to add",
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFF0284C7),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        if (historyCount > 0) {
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = Color(0xFFF0F9FF),
                                border = BorderStroke(1.dp, Color(0xFFBAE6FD)),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .clickable { onOpenHistory() }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(3.dp)
                                ) {
                                    Icon(
                                        Icons.Rounded.History,
                                        contentDescription = "Past Sales",
                                        tint = Color(0xFF0284C7),
                                        modifier = Modifier.size(12.dp)
                                    )
                                    Text(
                                        text = "History ($historyCount)",
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF0A224E)
                                    )
                                }
                            }
                        }

                        Surface(
                            shape = CircleShape,
                            color = Color(0xFF0A367E),
                            modifier = Modifier.requiredSize(24.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = if (isSearchOpen) Icons.Rounded.Close else Icons.Rounded.Search,
                                    contentDescription = "Search Gases",
                                    tint = Color.White,
                                    modifier = Modifier.size(14.dp)
                                )
                            }
                        }
                    }
                }

                if (isSearchOpen || searchQuery.isNotEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(start = 10.dp, end = 10.dp, bottom = 8.dp)
                    ) {
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = Color.White,
                            border = BorderStroke(0.9.dp, Color(0xFF7DD3FC)),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(34.dp)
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
                                    tint = Color(0xFF0284C7),
                                    modifier = Modifier.size(15.dp)
                                )
                                Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                                    if (searchQuery.isEmpty()) {
                                        Text(
                                            text = "Search ProGas, K-Gas, 6kg, 13kg...",
                                            fontSize = 11.sp,
                                            color = TextTertiary,
                                            maxLines = 1
                                        )
                                    }
                                    BasicTextField(
                                        value = searchQuery,
                                        onValueChange = onSearchQueryChange,
                                        singleLine = true,
                                        textStyle = TextStyle(
                                            color = Color(0xFF0A224E),
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold
                                        ),
                                        cursorBrush = SolidColor(Color(0xFF0284C7)),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                                if (searchQuery.isNotEmpty()) {
                                    Icon(
                                        Icons.Rounded.Close,
                                        contentDescription = "Clear",
                                        tint = TextSecondary,
                                        modifier = Modifier
                                            .size(15.dp)
                                            .clickable { onSearchQueryChange("") }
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
private fun GasSkuCard(
    gas: GasResponse,
    qtyInCart: Int,
    isHighlighted: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val inStock = gas.stockQuantity > 0
    val inCart = qtyInCart > 0
    Surface(
        shape = RoundedCornerShape(11.dp),
        color = when {
            !inStock -> AuroraSoftRose
            inCart -> Color(0xFFF0F9FF)
            else -> Color.White
        },
        border = BorderStroke(
            width = if (inCart || isHighlighted) 1.5.dp else 1.dp,
            color = when {
                !inStock -> Color(0xFFFECDD3)
                inCart -> Color(0xFF0284C7)
                isHighlighted -> Color(0xFF38BDF8)
                else -> Color(0xFFCBD5E1)
            }
        ),
        shadowElevation = if (inCart) 2.dp else 1.dp,
        modifier = modifier
            .width(152.dp)
            .clip(RoundedCornerShape(11.dp))
            .clickable(enabled = inStock) { onClick() }
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.5.dp),
            verticalArrangement = Arrangement.spacedBy(1.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = gas.gasCode.ifBlank { "GAS${gas.gasId}" },
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = if (inCart) Color(0xFF0369A1) else Color(0xFF475569)
                    )
                    if (inCart) {
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = Color(0xFF0284C7)
                        ) {
                            Text(
                                text = "${qtyInCart}×",
                                fontSize = 8.5.sp,
                                fontWeight = FontWeight.Black,
                                color = Color.White,
                                modifier = Modifier.padding(horizontal = 5.dp, vertical = 0.5.dp)
                            )
                        }
                    }
                }
                Text(
                    text = if (inStock) "${gas.stockQuantity} filled" else "OUT",
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = when {
                        !inStock -> AuroraRose
                        gas.stockQuantity <= gas.reorderLevel -> AuroraAmber
                        else -> Color(0xFF16A34A)
                    }
                )
            }
            Text(
                text = gas.gasName,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFF0F172A),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "KES ${String.format(Locale.US, "%,.0f", gas.sellingPrice)}",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Black,
                    color = Color(0xFF0369A1)
                )
                Text(
                    text = "${gas.weightKg.toInt()}kg · ${if (gas.saleType == "refill") "Refill" else "Full"}",
                    fontSize = 9.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color(0xFF64748B)
                )
            }
        }
    }
}

@Composable
private fun MultiItemGasCartCard(
    cartItems: List<GasCartItem>,
    totalAmount: Double,
    totalUnits: Int,
    enabled: Boolean,
    onIncrement: (Int) -> Unit,
    onDecrement: (Int) -> Unit,
    onRemove: (Int) -> Unit,
    onClear: () -> Unit
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, if (cartItems.isNotEmpty()) Color(0xFF7DD3FC) else Color(0xFFE2E8F0)),
        shadowElevation = 2.dp
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        Icons.Rounded.ShoppingCart,
                        contentDescription = null,
                        tint = Color(0xFF0284C7),
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = if (cartItems.isEmpty()) "Gas Sale Cart (Empty)"
                        else "Gas Sale Cart (${cartItems.size} item${if (cartItems.size > 1) "s" else ""} · ${totalUnits}×)",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color(0xFF0A224E)
                    )
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (cartItems.isNotEmpty()) {
                        Text(
                            text = "Clear",
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = AuroraRose,
                            modifier = Modifier.clickable(enabled = enabled) { onClear() }
                        )
                    }
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = if (cartItems.isNotEmpty()) Color(0xFFF0F9FF) else Color(0xFFF1F5F9)
                    ) {
                        Text(
                            text = "KES ${String.format(Locale.US, "%,.0f", totalAmount)}",
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Black,
                            color = if (cartItems.isNotEmpty()) Color(0xFF0284C7) else Color(0xFF64748B),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                        )
                    }
                }
            }

            if (cartItems.isEmpty()) {
                Text(
                    text = "Tap any 6kg/13kg gas cylinder card above to add to cart. Supports M-Pesa C2B & Cash.",
                    fontSize = 10.5.sp,
                    color = Color(0xFF64748B)
                )
            } else {
                cartItems.forEach { item ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color(0xFFF8FAFC), RoundedCornerShape(10.dp))
                            .padding(horizontal = 8.dp, vertical = 5.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .padding(end = 6.dp)
                        ) {
                            Text(
                                text = item.gas.gasName,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0F172A),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "${item.gas.gasCode.ifBlank { "GAS${item.gas.gasId}" }} · KES ${String.format(Locale.US, "%,.0f", item.gas.sellingPrice)} × ${item.quantity} = KES ${String.format(Locale.US, "%,.0f", item.lineTotal)}",
                                fontSize = 9.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Color(0xFF475569),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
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
                                    .clickable(enabled = enabled) { onDecrement(item.gas.gasId) },
                                contentAlignment = Alignment.Center
                            ) {
                                Text("−", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFF0A224E))
                            }
                            Text(
                                text = "${item.quantity}",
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
                                    .clickable(enabled = enabled && item.quantity < item.gas.stockQuantity) {
                                        onIncrement(item.gas.gasId)
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                Text("+", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFF0284C7))
                            }
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = "Remove Item",
                                tint = AuroraRose,
                                modifier = Modifier
                                    .size(16.dp)
                                    .padding(start = 2.dp)
                                    .clickable(enabled = enabled) { onRemove(item.gas.gasId) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RecentGasSalesDialog(
    sales: List<GasSaleResponse>,
    gases: List<GasResponse>,
    onDismiss: () -> Unit
) {
    AuroraModalShell(
        title = "Recent LPG Gas Sales",
        subtitle = "Saved M-Pesa C2B & Cash cylinder dispatches",
        icon = Icons.Rounded.History,
        onDismiss = onDismiss,
        headerColors = listOf(AuroraNavyDark, AuroraNavy, Color(0xFF0284C7)),
        footer = {
            AuroraPillButton(
                text = "Close",
                onClick = onDismiss,
                gradientColors = listOf(AuroraNavy, Color(0xFF0284C7)),
                modifier = Modifier.fillMaxWidth()
            )
        }
    ) {
        if (sales.isEmpty()) {
            Text(
                text = "No LPG gas sales recorded yet.",
                fontSize = 12.sp,
                color = TextSecondary,
                modifier = Modifier.padding(vertical = 8.dp)
            )
        } else {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 320.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                sales.take(20).forEach { sale ->
                    val name = gases.find { it.gasId == sale.gasId }?.gasName
                        ?: "Gas #${sale.gasId}"
                    val isSplitCashLeg = sale.quantity == 0
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color(0xFFF8FAFC), RoundedCornerShape(10.dp))
                            .padding(horizontal = 10.dp, vertical = 7.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (isSplitCashLeg) "Cash Balance · $name" else "${sale.quantity}× $name",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0F172A),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = buildList {
                                    add(if (isSplitCashLeg) "SPLIT CASH BALANCE" else sale.paymentMethod.uppercase())
                                    if (!sale.mpesaReceipt.isNullOrBlank()) add(sale.mpesaReceipt)
                                }.joinToString(" • "),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (sale.paymentMethod.equals("mpesa", ignoreCase = true)) {
                                    Color(0xFF16A34A)
                                } else {
                                    AuroraAmber
                                }
                            )
                        }
                        Text(
                            text = "KES ${String.format(Locale.US, "%,.0f", sale.totalAmount)}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Black,
                            color = Color(0xFF0A224E)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun GasC2BReconciliationDialog(
    pending: PendingGasC2BReconciliation,
    cartItems: List<GasCartItem>,
    isProcessing: Boolean,
    onConfirmSplit: () -> Unit,
    onDismiss: () -> Unit
) {
    val isSplit = pending.isUnderpayment
    val diffAbs = kotlin.math.abs(pending.differenceAmount)
    val itemsLabel = cartItems.joinToString(", ") { "${it.quantity}× ${it.gas.gasName}" }
    val customerLabel = pending.transaction.customerName?.takeIf { it.isNotBlank() }
        ?: pending.transaction.displayPhone.ifBlank { "M-Pesa Customer" }

    AuroraModalShell(
        title = if (isSplit) "Split Payment Verification" else "M-Pesa Exceeds Gas Cart",
        subtitle = "${pending.transaction.mpesaReceipt} · $customerLabel",
        icon = if (isSplit) Icons.Rounded.SwapHoriz else Icons.Rounded.WarningAmber,
        onDismiss = onDismiss,
        headerColors = if (isSplit) {
            listOf(AuroraNavyDark, AuroraNavy, Color(0xFF059669))
        } else {
            listOf(AuroraNavyDark, Color(0xFFB91C1C), Color(0xFFDC2626))
        },
        footer = {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (isSplit) {
                    AuroraPillButton(
                        text = "Confirm Split (+ KES ${String.format(Locale.US, "%,.0f", diffAbs)} Cash)",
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
                        text = if (isSplit) "Cancel — Wrong M-Pesa Payment" else "Close & Fix Cart / Pick Correct M-Pesa",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF334155)
                    )
                }
            }
        }
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (itemsLabel.isNotBlank()) {
                Text(
                    text = "Cart: $itemsLabel",
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF0A224E)
                )
            }

            Surface(
                shape = RoundedCornerShape(12.dp),
                color = Color(0xFFF8FAFC),
                border = BorderStroke(1.dp, Color(0xFFE2E8F0)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Gas Cart Total", fontSize = 11.5.sp, color = Color(0xFF475569))
                        Text(
                            "KES ${String.format(Locale.US, "%,.0f", pending.cartTotal)}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFF0F172A)
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("M-Pesa C2B Payment", fontSize = 11.5.sp, color = Color(0xFF475569))
                        Text(
                            "KES ${String.format(Locale.US, "%,.0f", pending.mpesaAmount)}",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFF16A34A)
                        )
                    }
                    HorizontalDivider(color = Color(0xFFE2E8F0))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = if (isSplit) "Remaining Cash Balance Due" else "Excess Over Cart",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = if (isSplit) Color(0xFFB45309) else Color(0xFFDC2626)
                        )
                        Text(
                            text = "KES ${String.format(Locale.US, "%,.0f", diffAbs)}",
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.Black,
                            color = if (isSplit) Color(0xFFB45309) else Color(0xFFDC2626)
                        )
                    }
                }
            }
        }
    }
}
