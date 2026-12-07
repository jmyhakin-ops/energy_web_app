package com.energyapp.ui.screens.attendant

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.ui.components.*
import com.energyapp.ui.theme.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttendantShiftDetailsScreen(
    viewModel: AttendantShiftDetailsViewModel,
    onNavigateBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()

    LaunchedEffect(Unit) {
        viewModel.refresh()
    }

    AuroraScreenCanvas {
        Scaffold(
            topBar = {
                AuroraTopBanner(
                    title = "My Shift Details",
                    subtitle = "Live pump receipts & tender breakdown",
                    onNavigateBack = onNavigateBack,
                    badgeText = "${uiState.transactions.size} TXNS",
                    badgeColor = AuroraMint,
                    actions = {
                        AuroraHeaderIconButton(
                            icon = Icons.Rounded.Refresh,
                            contentDescription = "Refresh",
                            onClick = { viewModel.refresh() }
                        )
                    }
                )
            },
            containerColor = Color.Transparent
        ) { paddingValues ->
            if (uiState.isLoading) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(paddingValues),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator(color = AuroraBlue, strokeWidth = 3.dp)
                }
            } else {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(paddingValues)
                ) {
                    // Aurora Frosted Search Field
                    AuroraSearchField(
                        query = uiState.searchQuery,
                        onQueryChange = viewModel::onSearchChange,
                        placeholder = "Search customer name or receipt code...",
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp)
                    )

                    // Aurora Frosted Totals Summary Card
                    AuroraGlassCard(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp)
                            .padding(bottom = 12.dp),
                        borderColor = AuroraBorderBlue
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(16.dp),
                            horizontalArrangement = Arrangement.SpaceEvenly,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("Totals", fontSize = 11.sp, color = TextSecondary, fontWeight = FontWeight.Medium)
                                Spacer(modifier = Modifier.height(2.dp))
                                Text(
                                    "KES ${String.format("%,.0f", uiState.totalAmount)}",
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = AuroraNavy
                                )
                            }
                            VerticalDivider(
                                modifier = Modifier.height(34.dp),
                                thickness = 1.dp,
                                color = AuroraBorder
                            )
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("Total M-Pesa", fontSize = 11.sp, color = TextSecondary, fontWeight = FontWeight.Medium)
                                Spacer(modifier = Modifier.height(2.dp))
                                Text(
                                    "KES ${String.format("%,.0f", uiState.mpesaTotal)}",
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = AuroraEmerald
                                )
                            }
                            VerticalDivider(
                                modifier = Modifier.height(34.dp),
                                thickness = 1.dp,
                                color = AuroraBorder
                            )
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("Total Cash", fontSize = 11.sp, color = TextSecondary, fontWeight = FontWeight.Medium)
                                Spacer(modifier = Modifier.height(2.dp))
                                Text(
                                    "KES ${String.format("%,.0f", uiState.cashTotal)}",
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = AuroraAmber
                                )
                            }
                        }
                    }

                    // Transactions Feed
                    if (uiState.transactions.isEmpty()) {
                        Box(
                            modifier = Modifier.fillMaxSize(),
                            contentAlignment = Alignment.Center
                        ) {
                            AuroraGlassCard(
                                modifier = Modifier.padding(24.dp),
                                borderColor = AuroraBorder
                            ) {
                                Column(
                                    modifier = Modifier.padding(28.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(56.dp)
                                            .clip(RoundedCornerShape(16.dp))
                                            .background(AuroraSoftBlue),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            Icons.Rounded.Receipt,
                                            contentDescription = null,
                                            modifier = Modifier.size(28.dp),
                                            tint = AuroraBlue
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(14.dp))
                                    Text(
                                        "No shift transactions found",
                                        color = OnSurface,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 15.sp
                                    )
                                    Text(
                                        "Completed pump sales for this shift will appear here",
                                        color = TextSecondary,
                                        fontSize = 12.sp
                                    )
                                }
                            }
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            itemsIndexed(uiState.transactions) { _, transaction ->
                                AttendantShiftTransactionCard(transaction)
                            }
                            item {
                                Spacer(modifier = Modifier.height(80.dp))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AttendantShiftTransactionCard(transaction: ShiftTransactionData) {
    val isMpesa = transaction.paymentMethod == "M-Pesa"
    val accent = if (isMpesa) AuroraEmerald else AuroraAmber

    AuroraGlassCard(
        modifier = Modifier.fillMaxWidth(),
        cornerRadius = 16.dp,
        borderColor = AuroraBorder
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(42.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(accent.copy(alpha = 0.12f))
                        .border(1.dp, accent.copy(alpha = 0.2f), RoundedCornerShape(12.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = if (isMpesa) Icons.Rounded.PhoneAndroid else Icons.Rounded.Payments,
                        contentDescription = null,
                        tint = accent,
                        modifier = Modifier.size(21.dp)
                    )
                }

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = transaction.customerName.takeIf { !it.isNullOrBlank() } ?: "Walk-in Customer",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = OnSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(modifier = Modifier.height(3.dp))
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = transaction.time,
                            fontSize = 12.sp,
                            color = TextSecondary
                        )
                        if (isMpesa && !transaction.mpesaReceipt.isNullOrBlank()) {
                            AuroraStatusBadge(
                                text = transaction.mpesaReceipt,
                                color = AuroraEmerald
                            )
                        }
                    }
                }
            }

            Column(horizontalAlignment = Alignment.End) {
                Text(
                    text = "KES ${String.format("%,.0f", transaction.amount)}",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    color = OnSurface
                )
                Spacer(modifier = Modifier.height(4.dp))
                val statusColor = when (transaction.status.uppercase()) {
                    "SUCCESS", "COMPLETED", "CASH", "M-PESA", "MPESA" -> AuroraEmerald
                    "PENDING" -> AuroraAmber
                    else -> AuroraRose
                }
                AuroraStatusBadge(
                    text = transaction.status,
                    color = statusColor
                )
            }
        }
    }
}
