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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.R
import com.energyapp.data.remote.LubricantResponse
import com.energyapp.data.remote.LubricantSaleResponse
import com.energyapp.ui.components.AuroraModalShell
import com.energyapp.ui.components.AuroraPillButton
import com.energyapp.ui.components.ErrorDialog
import com.energyapp.ui.components.P58EPrinterDialogHost
import com.energyapp.ui.components.Print58mmCompanionButton
import com.energyapp.ui.components.PrinterStatusBanner
import com.energyapp.ui.theme.*
import java.util.Locale

@Composable
fun LubricantSalesScreen(
    viewModel: LubricantSalesViewModel,
    onNavigateBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    val scrollState = rememberScrollState()
    var showSkuSearch by remember { mutableStateOf(false) }

    val filteredLubricants = remember(uiState.lubricants, uiState.searchQuery) {
        val q = uiState.searchQuery.trim().lowercase()
        if (q.isEmpty()) uiState.lubricants
        else uiState.lubricants.filter { lub ->
            lub.lubricantName.lowercase().contains(q) ||
                lub.lubricantCode.lowercase().contains(q) ||
                (lub.brand ?: "").lowercase().contains(q) ||
                lub.category.lowercase().contains(q)
        }
    }

    val cartQtyById = remember(uiState.cartItems) {
        uiState.cartItems.associate { it.lubricant.lubricantId to it.quantity }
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
                // Exact same AlphaPlus Fuel Station Canopy + Curved Blue Wave Header as Main POS
                LightHeader(
                    receiptNumber = "",
                    userName = uiState.loggedInUserName,
                    shiftName = "Lubricants POS",
                    pumpName = "Lubricants",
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
                    // 1. Live M-Pesa Till Bar & 1-Tap C2B LINK + 58mm Print Cards (links entire active Cart)
                    val awaitingSplitLubes = if (uiState.isSplitCashReady) uiState.splitMpesaRemainingVal else null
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
                        awaitingMatchAmount = awaitingSplitLubes,
                        remoteSearchQuery = uiState.c2bSearchQuery,
                        onRemoteSearchQueryChange = viewModel::onC2BSearchQueryChange,
                        remoteSearchResults = uiState.c2bSearchResults,
                        isSearchingRemote = uiState.isSearchingC2B,
                        expiryWindowMs = uiState.c2bVisibilityWindowMs
                    )

                    // 2. Compact Lubricants Catalog Header Banner + History & Search Actions
                    LubricantsCatalogBannerCard(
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

                    // 3. Compact Horizontal Lubricant SKU Cards (Tap any card to Add / +1 to Cart)
                    if (uiState.isLoading && uiState.lubricants.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 12.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(24.dp),
                                color = Color(0xFF2563EB),
                                strokeWidth = 2.5.dp
                            )
                        }
                    } else if (filteredLubricants.isEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = AuroraSoftAmber,
                            border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "No lubricants found. Add products in Web Dashboard → Lubricants.",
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
                            filteredLubricants.forEach { lub ->
                                LubricantSkuMockupCard(
                                    lubricant = lub,
                                    qtyInCart = cartQtyById[lub.lubricantId] ?: 0,
                                    isHighlighted = uiState.lastSelectedLubricantId == lub.lubricantId,
                                    onClick = { viewModel.addOrIncrementLubricant(lub) }
                                )
                            }
                        }
                    }

                    // 4. Interactive Multi-Item Sale Cart (Add different lubes, adjust +/- qty, live Cart total)
                    MultiItemLubesCartCard(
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
                            uiState.isProcessing -> "Saving Lubricant Cart..."
                            !hasCart -> "Tap Lubricants Above to Add"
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
                                contentDescription = "Record Lubricants Credit Sale",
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
            title = "Lubricants Credit Sale",
            subtitle = "Dispatch lubricants to customer credit ledger",
            customerName = uiState.creditCustomerName,
            selectedCustomerId = uiState.selectedCreditCustomerId,
            onCustomerNameChange = viewModel::onCreditCustomerNameChange,
            creditCustomers = uiState.creditCustomers,
            onSelectCustomer = viewModel::selectCreditCustomer,
            amountText = String.format(Locale.US, "%.0f", uiState.cartTotalAmount),
            onAmountChange = {},
            amountEditable = false,
            rightSummaryLabel = "Items",
            rightSummaryValue = "${uiState.cartTotalUnits} pcs",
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
        LubesC2BReconciliationDialog(
            pending = pending,
            cartItems = uiState.cartItems,
            isProcessing = uiState.isProcessing,
            onConfirmSplit = viewModel::confirmSplitMpesaPlusCash,
            onDismiss = viewModel::dismissPendingC2BReconciliation
        )
    }

    if (uiState.showHistoryDialog) {
        RecentLubricantSalesDialog(
            sales = uiState.recentSales,
            lubricants = uiState.lubricants,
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
private fun LubricantsCatalogBannerCard(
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
            .shadow(2.dp, RoundedCornerShape(14.dp), spotColor = Color(0xFF0A3D91).copy(alpha = 0.10f)),
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFF93C5FD))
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
                            Color(0xFF93C5FD),
                            Color(0xFF3B82F6),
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
                        painter = painterResource(id = R.drawable.ic_lubes_bottles),
                        contentDescription = "Lubricants",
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
                            text = "Lubricants Catalog",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color(0xFF0A224E),
                            maxLines = 1
                        )
                        Text(
                            text = if (cartCount > 0) "Tap any SKU to add (+1) · $cartCount in cart"
                            else "Tap any lubricant card to add to cart",
                            fontSize = 9.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFF1D4ED8),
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
                                color = Color(0xFFF3F8FF),
                                border = BorderStroke(1.dp, Color(0xFFBFDBFE)),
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
                                        tint = Color(0xFF1D4ED8),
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
                                    contentDescription = "Search Lubricants",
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
                            border = BorderStroke(0.9.dp, Color(0xFFBFDBFE)),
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
                                    tint = Color(0xFF1D4ED8),
                                    modifier = Modifier.size(15.dp)
                                )
                                Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                                    if (searchQuery.isEmpty()) {
                                        Text(
                                            text = "Search lube name, code, brand...",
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
                                        cursorBrush = SolidColor(Color(0xFF1D4ED8)),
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
private fun LubricantSkuMockupCard(
    lubricant: LubricantResponse,
    qtyInCart: Int,
    isHighlighted: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val inStock = lubricant.stockQuantity > 0
    val inCart = qtyInCart > 0
    Surface(
        shape = RoundedCornerShape(11.dp),
        color = when {
            !inStock -> AuroraSoftRose
            inCart -> Color(0xFFEFF6FF)
            else -> Color.White
        },
        border = BorderStroke(
            width = if (inCart || isHighlighted) 1.5.dp else 1.dp,
            color = when {
                !inStock -> Color(0xFFFECDD3)
                inCart -> Color(0xFF2563EB)
                isHighlighted -> Color(0xFF60A5FA)
                else -> Color(0xFFCBD5E1)
            }
        ),
        shadowElevation = if (inCart) 2.dp else 1.dp,
        modifier = modifier
            .width(148.dp)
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
                        text = lubricant.lubricantCode.ifBlank { "LB${lubricant.lubricantId}" },
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = if (inCart) Color(0xFF1D4ED8) else Color(0xFF475569)
                    )
                    if (inCart) {
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = Color(0xFF2563EB)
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
                    text = if (inStock) "${lubricant.stockQuantity} left" else "OUT",
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = when {
                        !inStock -> AuroraRose
                        lubricant.stockQuantity <= lubricant.reorderLevel -> AuroraAmber
                        else -> Color(0xFF16A34A)
                    }
                )
            }
            Text(
                text = lubricant.lubricantName,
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
                    text = "${lubricant.sizeMl}ml",
                    fontSize = 9.5.sp,
                    color = Color(0xFF64748B),
                    maxLines = 1
                )
                Text(
                    text = "KES ${String.format(Locale.US, "%,.0f", lubricant.sellingPrice)}",
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Black,
                    color = if (inCart) Color(0xFF1D4ED8) else Color(0xFF16A34A)
                )
            }
        }
    }
}

@Composable
private fun MultiItemLubesCartCard(
    cartItems: List<LubricantCartItem>,
    totalAmount: Double,
    totalUnits: Int,
    enabled: Boolean,
    onIncrement: (Int) -> Unit,
    onDecrement: (Int) -> Unit,
    onRemove: (Int) -> Unit,
    onClear: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, if (cartItems.isNotEmpty()) Color(0xFF93C5FD) else Color(0xFFCBD5E1)),
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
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
                        tint = Color(0xFF1D4ED8),
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = if (cartItems.isEmpty()) "Sale Cart (Empty)"
                        else "Sale Cart (${cartItems.size} item${if (cartItems.size > 1) "s" else ""} · ${totalUnits}×)",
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
                        color = if (cartItems.isNotEmpty()) Color(0xFFEFF6FF) else Color(0xFFF1F5F9)
                    ) {
                        Text(
                            text = "KES ${String.format(Locale.US, "%,.0f", totalAmount)}",
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.Black,
                            color = if (cartItems.isNotEmpty()) Color(0xFF1D4ED8) else Color(0xFF64748B),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                        )
                    }
                }
            }

            if (cartItems.isEmpty()) {
                Text(
                    text = "Tap any lubricant card above to add products. You can mix multiple different lubes in one sale.",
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
                                text = item.lubricant.lubricantName,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF0F172A),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "${item.lubricant.lubricantCode.ifBlank { "LB${item.lubricant.lubricantId}" }} · KES ${String.format(Locale.US, "%,.0f", item.lubricant.sellingPrice)} × ${item.quantity} = KES ${String.format(Locale.US, "%,.0f", item.lineTotal)}",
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
                                    .clickable(enabled = enabled) { onDecrement(item.lubricant.lubricantId) },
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
                                    .clickable(enabled = enabled && item.quantity < item.lubricant.stockQuantity) {
                                        onIncrement(item.lubricant.lubricantId)
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                Text("+", fontSize = 13.sp, fontWeight = FontWeight.Black, color = Color(0xFF1D4ED8))
                            }
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = "Remove Item",
                                tint = AuroraRose,
                                modifier = Modifier
                                    .size(16.dp)
                                    .padding(start = 2.dp)
                                    .clickable(enabled = enabled) { onRemove(item.lubricant.lubricantId) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RecentLubricantSalesDialog(
    sales: List<LubricantSaleResponse>,
    lubricants: List<LubricantResponse>,
    onDismiss: () -> Unit
) {
    AuroraModalShell(
        title = "Recent Lubricant Sales",
        subtitle = "Saved M-Pesa C2B & Cash dispatches",
        icon = Icons.Rounded.History,
        onDismiss = onDismiss,
        headerColors = listOf(AuroraNavyDark, AuroraNavy, AuroraBlue),
        footer = {
            AuroraPillButton(
                text = "Close",
                onClick = onDismiss,
                gradientColors = listOf(AuroraNavy, AuroraBlue),
                modifier = Modifier.fillMaxWidth()
            )
        }
    ) {
        if (sales.isEmpty()) {
            Text(
                text = "No lubricant sales recorded yet.",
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
                    val name = lubricants.find { it.lubricantId == sale.lubricantId }?.lubricantName
                        ?: "Lubricant #${sale.lubricantId}"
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
private fun LubesC2BReconciliationDialog(
    pending: PendingC2BReconciliation,
    cartItems: List<LubricantCartItem>,
    isProcessing: Boolean,
    onConfirmSplit: () -> Unit,
    onDismiss: () -> Unit
) {
    val isSplit = pending.isUnderpayment
    val diffAbs = kotlin.math.abs(pending.differenceAmount)
    val itemsLabel = cartItems.joinToString(", ") { "${it.quantity}× ${it.lubricant.lubricantName}" }

    val customerLabel = pending.transaction.customerName?.takeIf { it.isNotBlank() }
        ?: pending.transaction.displayPhone.ifBlank { "M-Pesa Customer" }

    AuroraModalShell(
        title = if (isSplit) "Split Payment Verification" else "M-Pesa Exceeds Cart",
        subtitle = "${pending.transaction.mpesaReceipt} · $customerLabel",
        icon = if (isSplit) Icons.Rounded.CallSplit else Icons.Rounded.WarningAmber,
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
                        Text("Lubricant Cart Total", fontSize = 11.5.sp, color = Color(0xFF475569))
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

            Surface(
                shape = RoundedCornerShape(10.dp),
                color = if (isSplit) Color(0xFFFFFBEB) else Color(0xFFFEF2F2),
                border = BorderStroke(1.dp, if (isSplit) Color(0xFFFDE68A) else Color(0xFFFECACA)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = if (isSplit) {
                        "M-Pesa covers KES ${String.format(Locale.US, "%,.0f", pending.mpesaAmount)} of the KES ${String.format(Locale.US, "%,.0f", pending.cartTotal)} cart. Confirming Split records BOTH the M-Pesa receipt AND KES ${String.format(Locale.US, "%,.0f", diffAbs)} Cash so no money goes missing."
                    } else {
                        "This M-Pesa payment is KES ${String.format(Locale.US, "%,.0f", diffAbs)} MORE than the Lubricant Cart. Add more items to match KES ${String.format(Locale.US, "%,.0f", pending.mpesaAmount)}, or cancel if this M-Pesa payment belongs to Fuel."
                    },
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (isSplit) Color(0xFF92400E) else Color(0xFF991B1B),
                    modifier = Modifier.padding(10.dp)
                )
            }
        }
    }
}

@Composable
internal fun CartDualPaymentModeRow(
    isCashMode: Boolean,
    isSplitMode: Boolean,
    enabled: Boolean,
    onSelectC2B: () -> Unit,
    onSelectCash: () -> Unit,
    onSelectSplit: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        val c2bActive = !isCashMode && !isSplitMode
        Surface(
            shape = RoundedCornerShape(50),
            color = if (c2bActive) Color(0xFFECFDF5) else Color.White,
            border = BorderStroke(1.dp, if (c2bActive) Color(0xFF16A34A) else Color(0xFFCBD5E1)),
            modifier = Modifier
                .weight(1f)
                .height(28.dp)
                .clip(RoundedCornerShape(50))
                .clickable(enabled = enabled, onClick = onSelectC2B)
        ) {
            Row(
                modifier = Modifier.fillMaxSize(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                Icon(
                    Icons.Rounded.Link,
                    contentDescription = null,
                    tint = if (c2bActive) Color(0xFF15803D) else Color(0xFF64748B),
                    modifier = Modifier.size(13.dp)
                )
                Spacer(modifier = Modifier.width(3.dp))
                Text(
                    text = "M-Pesa C2B",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = if (c2bActive) Color(0xFF15803D) else Color(0xFF475569),
                    maxLines = 1
                )
            }
        }

        val cashActive = isCashMode && !isSplitMode
        Surface(
            shape = RoundedCornerShape(50),
            color = if (cashActive) Color(0xFFFFFBEB) else Color.White,
            border = BorderStroke(1.dp, if (cashActive) Color(0xFFD97706) else Color(0xFFCBD5E1)),
            modifier = Modifier
                .weight(0.85f)
                .height(28.dp)
                .clip(RoundedCornerShape(50))
                .clickable(enabled = enabled, onClick = onSelectCash)
        ) {
            Row(
                modifier = Modifier.fillMaxSize(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                Icon(
                    Icons.Rounded.Payments,
                    contentDescription = null,
                    tint = if (cashActive) Color(0xFFB45309) else Color(0xFF64748B),
                    modifier = Modifier.size(13.dp)
                )
                Spacer(modifier = Modifier.width(3.dp))
                Text(
                    text = "Cash Sale",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = if (cashActive) Color(0xFFB45309) else Color(0xFF475569),
                    maxLines = 1
                )
            }
        }

        Surface(
            shape = RoundedCornerShape(50),
            color = if (isSplitMode) Color(0xFF0A224E) else Color(0xFFEFF6FF),
            border = BorderStroke(1.dp, if (isSplitMode) Color(0xFF0A224E) else Color(0xFF93C5FD)),
            modifier = Modifier
                .weight(1.1f)
                .height(28.dp)
                .clip(RoundedCornerShape(50))
                .clickable(enabled = enabled, onClick = onSelectSplit)
        ) {
            Row(
                modifier = Modifier.fillMaxSize(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                Icon(
                    Icons.Rounded.CallSplit,
                    contentDescription = null,
                    tint = if (isSplitMode) Color(0xFF6EE7B7) else Color(0xFF1D4ED8),
                    modifier = Modifier.size(13.dp)
                )
                Spacer(modifier = Modifier.width(3.dp))
                Text(
                    text = if (isSplitMode) "Split ON" else "Split Cash+M-Pesa",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = if (isSplitMode) Color.White else Color(0xFF1D4ED8),
                    maxLines = 1
                )
            }
        }
    }
}

@Composable
internal fun CartSplitCashFirstCard(
    cartTotal: Double,
    cashText: String,
    onCashTextChange: (String) -> Unit,
    enabled: Boolean
) {
    val cashVal = cashText.trim().toDoubleOrNull() ?: 0.0
    val remainingMpesa = kotlin.math.round(maxOf(0.0, cartTotal - cashVal) * 100.0) / 100.0
    val isReady = cartTotal > 0.0 && cashVal > 0.0 && cashVal < cartTotal - 0.01

    Surface(
        shape = RoundedCornerShape(14.dp),
        color = Color(0xFFF0FDF4),
        border = BorderStroke(1.2.dp, if (isReady) Color(0xFF16A34A) else Color(0xFFF59E0B)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Dual Payment: Enter Cash First → M-Pesa Links Balance",
                    fontSize = 10.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF0A224E)
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = cashText,
                    onValueChange = onCashTextChange,
                    enabled = enabled,
                    modifier = Modifier.weight(1.1f),
                    label = { Text("1. Cash Paid (KES) *", fontSize = 10.sp) },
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
                    border = BorderStroke(1.dp, if (isReady) Color(0xFF16A34A) else Color(0xFFCBD5E1)),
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
                            text = "KES ${String.format(Locale.US, "%,.0f", remainingMpesa)}",
                            fontSize = 14.5.sp,
                            fontWeight = FontWeight.Black,
                            color = if (isReady) Color(0xFF15803D) else Color(0xFFB45309)
                        )
                    }
                }
            }
            Text(
                text = when {
                    cartTotal <= 0.0 -> "Add items to cart first."
                    cashVal <= 0.0 || cashVal >= cartTotal -> "Enter partial Cash paid first (must be less than KES ${String.format(Locale.US, "%,.0f", cartTotal)})."
                    else -> "Now tap LINK on the KES ${String.format(Locale.US, "%,.0f", remainingMpesa)} M-Pesa Till payment above to save both Cash & M-Pesa."
                },
                fontSize = 10.sp,
                fontWeight = FontWeight.SemiBold,
                color = if (isReady) Color(0xFF166534) else Color(0xFF92400E)
            )
        }
    }
}
