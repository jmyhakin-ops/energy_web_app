package com.energyapp.ui.screens.attendant

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.data.remote.LubricantResponse
import com.energyapp.ui.components.AuroraPillButton
import com.energyapp.ui.components.AuroraScreenCanvas
import com.energyapp.ui.components.AuroraTopBanner
import com.energyapp.ui.components.ErrorDialog
import com.energyapp.ui.theme.*

@Composable
fun LubricantSalesScreen(
    viewModel: LubricantSalesViewModel,
    onNavigateBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    val scrollState = rememberScrollState()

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

    val selectedLub = uiState.selectedLubricant
    val orderTotal = (selectedLub?.sellingPrice ?: 0.0) * uiState.quantity
    val c2bSelected = uiState.selectedC2BTransaction

    AuroraScreenCanvas {
        Scaffold(
            modifier = Modifier.fillMaxSize(),
            containerColor = Color.Transparent,
            topBar = {
                AuroraTopBanner(
                    title = "Dispense Lubricants",
                    subtitle = buildList {
                        add("Lubes POS & M-Pesa C2B")
                        if (uiState.assignedStationName.isNotBlank()) add(uiState.assignedStationName)
                    }.joinToString(" • "),
                    onNavigateBack = onNavigateBack,
                    badgeText = uiState.loggedInUserName.ifEmpty { "LUBES" },
                    badgeColor = AuroraAmberBright,
                    actions = {
                        Surface(
                            shape = CircleShape,
                            color = AuroraSoftBlue,
                            border = BorderStroke(1.dp, AuroraBorderBlue),
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .clickable { viewModel.loadInitialData() }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Rounded.Refresh,
                                    contentDescription = "Refresh Lubricants",
                                    tint = AuroraBlue,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                )
            }
        ) { paddingValues ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .imePadding()
                    .padding(start = 14.dp, end = 14.dp, top = 8.dp, bottom = 6.dp)
            ) {
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(scrollState),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    // 1. Live M-Pesa C2B Queue (Reusing C2BTransactionGrid + Creditor/Timeout filters)
                    C2BTransactionGrid(
                        transactions = uiState.c2bTransactions,
                        selectedTransaction = c2bSelected,
                        isLoading = uiState.isLoadingC2B,
                        error = uiState.c2bError,
                        onTransactionSelect = viewModel::selectC2BTransaction,
                        onRefresh = { viewModel.loadC2BTransactions(silent = false) },
                        onLinkPayment = viewModel::linkC2BPaymentToLubricant,
                        isProcessing = uiState.isProcessing
                    )

                    // 2. Lubricant Catalog Search & Picker
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = Color.White,
                        border = BorderStroke(1.dp, AuroraBorder),
                        shadowElevation = 3.dp,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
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
                                    Box(
                                        modifier = Modifier
                                            .size(28.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(Brush.linearGradient(listOf(AuroraAmber, AuroraAmberBright))),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.OilBarrel,
                                            contentDescription = null,
                                            tint = Color.White,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                    Column {
                                        Text(
                                            text = "Select Lubricant Product",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = AuroraNavy
                                        )
                                        Text(
                                            text = "${filteredLubricants.size} active SKU(s) available",
                                            fontSize = 10.sp,
                                            color = Color(0xFF64748B)
                                        )
                                    }
                                }
                            }

                            OutlinedTextField(
                                value = uiState.searchQuery,
                                onValueChange = viewModel::updateSearchQuery,
                                placeholder = {
                                    Text(
                                        "Search lube name, code, brand...",
                                        fontSize = 12.sp,
                                        color = Color(0xFF94A3B8)
                                    )
                                },
                                leadingIcon = {
                                    Icon(
                                        imageVector = Icons.Rounded.Search,
                                        contentDescription = null,
                                        tint = AuroraBlue,
                                        modifier = Modifier.size(18.dp)
                                    )
                                },
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.fillMaxWidth()
                            )

                            if (uiState.isLoading && uiState.lubricants.isEmpty()) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 18.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(26.dp),
                                        color = AuroraBlue,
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
                                        text = "No lubricants match your filter. Add products in Web Dashboard → Lubricants.",
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = Color(0xFF92400E),
                                        modifier = Modifier.padding(12.dp)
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
                                        LubricantProductChipCard(
                                            lubricant = lub,
                                            isSelected = selectedLub?.lubricantId == lub.lubricantId,
                                            onClick = { viewModel.selectLubricant(lub) }
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // 3. Selected Lubricant Quantity & Checkout Math Card
                    if (selectedLub != null) {
                        Surface(
                            shape = RoundedCornerShape(18.dp),
                            color = Color.White,
                            border = BorderStroke(
                                1.2.dp,
                                if (c2bSelected != null) AuroraMint else AuroraBorderBlue
                            ),
                            shadowElevation = 3.dp,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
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
                                            text = selectedLub.lubricantName,
                                            fontSize = 14.5.sp,
                                            fontWeight = FontWeight.Black,
                                            color = AuroraNavy,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(
                                            text = "${selectedLub.brand ?: "Lubricant"} • ${selectedLub.sizeMl}ml • KES ${String.format("%,.0f", selectedLub.sellingPrice)}/unit",
                                            fontSize = 11.sp,
                                            color = Color(0xFF64748B)
                                        )
                                    }
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (selectedLub.stockQuantity > selectedLub.reorderLevel) AuroraSoftEmerald else AuroraSoftAmber
                                    ) {
                                        Text(
                                            text = "Stock: ${selectedLub.stockQuantity}",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = if (selectedLub.stockQuantity > selectedLub.reorderLevel) AuroraEmerald else AuroraAmber,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                        )
                                    }
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        FilledIconButton(
                                            onClick = viewModel::decrementQuantity,
                                            enabled = uiState.quantity > 1 && !uiState.isProcessing,
                                            colors = IconButtonDefaults.filledIconButtonColors(
                                                containerColor = AuroraSoftBlue,
                                                contentColor = AuroraNavy
                                            ),
                                            modifier = Modifier.size(36.dp)
                                        ) {
                                            Icon(Icons.Rounded.Remove, contentDescription = "Decrease quantity")
                                        }
                                        Text(
                                            text = "${uiState.quantity}",
                                            fontSize = 18.sp,
                                            fontWeight = FontWeight.Black,
                                            color = AuroraNavy
                                        )
                                        FilledIconButton(
                                            onClick = viewModel::incrementQuantity,
                                            enabled = uiState.quantity < selectedLub.stockQuantity && !uiState.isProcessing,
                                            colors = IconButtonDefaults.filledIconButtonColors(
                                                containerColor = AuroraSoftBlue,
                                                contentColor = AuroraNavy
                                            ),
                                            modifier = Modifier.size(36.dp)
                                        ) {
                                            Icon(Icons.Rounded.Add, contentDescription = "Increase quantity")
                                        }
                                    }

                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(
                                            text = if (c2bSelected != null) "C2B LINK TOTAL" else "ORDER TOTAL",
                                            fontSize = 9.5.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = Color(0xFF64748B)
                                        )
                                        Text(
                                            text = "KES ${String.format("%,.0f", c2bSelected?.amount ?: orderTotal)}",
                                            fontSize = 19.sp,
                                            fontWeight = FontWeight.Black,
                                            color = if (c2bSelected != null) AuroraEmerald else AuroraNavy
                                        )
                                    }
                                }

                                if (c2bSelected != null) {
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = AuroraSoftEmerald,
                                        border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(horizontal = 10.dp, vertical = 7.dp),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "M-Pesa ${c2bSelected.mpesaReceipt} • ${c2bSelected.displayAmount} (${uiState.quantity}× = KES ${String.format("%,.0f", orderTotal)})",
                                                fontSize = 10.5.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = Color(0xFF065F46),
                                                modifier = Modifier.weight(1f)
                                            )
                                            Text(
                                                text = "Clear",
                                                fontSize = 10.5.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = AuroraRose,
                                                modifier = Modifier
                                                    .clickable { viewModel.selectC2BTransaction(null) }
                                                    .padding(start = 8.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 4. Recent Lubricant Sales Feed
                    if (uiState.recentSales.isNotEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, AuroraBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = "Recent Lubricant Sales",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = AuroraNavy
                                )
                                uiState.recentSales.take(6).forEach { sale ->
                                    val productName = uiState.lubricants
                                        .find { it.lubricantId == sale.lubricantId }
                                        ?.lubricantName ?: "Lubricant #${sale.lubricantId}"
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
                                                text = "${sale.quantity}× $productName",
                                                fontSize = 11.5.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = Color(0xFF0F172A),
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = buildList {
                                                    add(sale.paymentMethod.uppercase())
                                                    if (!sale.mpesaReceipt.isNullOrBlank()) add(sale.mpesaReceipt)
                                                }.joinToString(" • "),
                                                fontSize = 9.5.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = if (sale.paymentMethod.equals("mpesa", ignoreCase = true)) AuroraEmerald else AuroraAmber
                                            )
                                        }
                                        Text(
                                            text = "KES ${String.format("%,.0f", sale.totalAmount)}",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Black,
                                            color = AuroraNavy
                                        )
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(6.dp))
                }

                // Bottom Pinned Checkout Action Bar
                if (selectedLub != null) {
                    Spacer(modifier = Modifier.height(8.dp))
                    if (c2bSelected != null) {
                        AuroraPillButton(
                            text = if (uiState.isProcessing) {
                                "Linking M-Pesa Lube Sale..."
                            } else {
                                "LINK M-PESA (${c2bSelected.displayAmount})"
                            },
                            onClick = viewModel::linkC2BPaymentToLubricant,
                            icon = Icons.Rounded.Link,
                            enabled = !uiState.isProcessing && selectedLub.stockQuantity > 0,
                            isLoading = uiState.isProcessing,
                            gradientColors = listOf(AuroraNavy, AuroraEmerald),
                            modifier = Modifier.fillMaxWidth()
                        )
                    } else {
                        AuroraPillButton(
                            text = if (uiState.isProcessing) {
                                "Recording Cash Lube Sale..."
                            } else {
                                "Record Cash Lube Sale (KES ${String.format("%,.0f", orderTotal)})"
                            },
                            onClick = viewModel::recordCashLubricantSale,
                            icon = Icons.Rounded.Payments,
                            enabled = !uiState.isProcessing && selectedLub.stockQuantity > 0 && uiState.quantity > 0,
                            isLoading = uiState.isProcessing,
                            gradientColors = listOf(AuroraAmber, AuroraAmberBright),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }
    }

    uiState.error?.let { err ->
        ErrorDialog(
            message = err,
            onDismiss = viewModel::clearMessages
        )
    }

    uiState.successMessage?.let { msg ->
        LaunchedEffect(msg) {
            kotlinx.coroutines.delay(1600L)
            viewModel.clearMessages()
        }
        SuccessDialog(
            message = msg,
            receipt = uiState.lastMpesaReceipt,
            receiptNumber = uiState.lastSaleRef,
            paymentMethod = uiState.lastPaymentMethod,
            onDismiss = viewModel::clearMessages
        )
    }
}

@Composable
private fun LubricantProductChipCard(
    lubricant: LubricantResponse,
    isSelected: Boolean,
    onClick: () -> Unit
) {
    val inStock = lubricant.stockQuantity > 0
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = when {
            isSelected -> AuroraSoftBlue
            inStock -> Color(0xFFF8FAFC)
            else -> AuroraSoftRose
        },
        border = BorderStroke(
            width = if (isSelected) 1.6.dp else 1.dp,
            color = when {
                isSelected -> AuroraBlue
                inStock -> AuroraBorder
                else -> Color(0xFFFECDD3)
            }
        ),
        modifier = Modifier
            .width(156.dp)
            .clip(RoundedCornerShape(14.dp))
            .clickable(enabled = inStock) { onClick() }
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = lubricant.lubricantCode.ifBlank { "#${lubricant.lubricantId}" },
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = if (isSelected) AuroraBlue else Color(0xFF64748B)
                )
                Text(
                    text = if (inStock) "${lubricant.stockQuantity} left" else "OUT",
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = when {
                        !inStock -> AuroraRose
                        lubricant.stockQuantity <= lubricant.reorderLevel -> AuroraAmber
                        else -> AuroraEmerald
                    }
                )
            }
            Text(
                text = lubricant.lubricantName,
                fontSize = 12.sp,
                fontWeight = FontWeight.ExtraBold,
                color = AuroraNavy,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                lineHeight = 14.sp
            )
            Text(
                text = "${lubricant.sizeMl}ml • ${lubricant.brand ?: lubricant.category}",
                fontSize = 10.sp,
                color = Color(0xFF64748B),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = "KES ${String.format("%,.0f", lubricant.sellingPrice)}",
                fontSize = 13.sp,
                fontWeight = FontWeight.Black,
                color = if (isSelected) AuroraBlue else AuroraEmerald
            )
        }
    }
}
