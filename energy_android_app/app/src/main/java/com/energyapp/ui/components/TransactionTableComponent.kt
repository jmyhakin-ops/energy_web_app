package com.energyapp.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.ui.theme.*

data class TransactionItem(
    val saleId: Int,
    val saleIdNo: String,
    val userName: String,
    val userId: Int,
    val mpesaReceipt: String?,
    val amount: Double,
    val time: String,
    val date: String,
    val status: String,
    val pumpName: String,
    val stationName: String = "",
    val fuelTypeName: String = "",
    val litersSold: Double = 0.0,
    val paymentMethod: String = "",
    val customerMobile: String = ""
)

@Composable
fun TransactionTable(
    transactions: List<TransactionItem>,
    currentPage: Int,
    pageSize: Int,
    totalCount: Int,
    searchQuery: String,
    onSearchChange: (String) -> Unit,
    onPageChange: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val totalPages = if (totalCount == 0) 1 else (totalCount + pageSize - 1) / pageSize
    val startItem = if (totalCount == 0) 0 else currentPage * pageSize + 1
    val endItem = minOf((currentPage + 1) * pageSize, totalCount)

    AuroraGlassCard(
        modifier = modifier.fillMaxWidth(),
        cornerRadius = 22.dp
    ) {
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
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(AuroraSoftBlue),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Rounded.ReceiptLong,
                            contentDescription = null,
                            tint = AuroraBlue,
                            modifier = Modifier.size(17.dp)
                        )
                    }
                    Text(
                        text = "Transaction Ledger",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = OnSurface
                    )
                }
                AuroraStatusBadge(
                    text = "$startItem-$endItem of $totalCount",
                    color = AuroraBlue
                )
            }

            AuroraSearchField(
                query = searchQuery,
                onQueryChange = onSearchChange,
                placeholder = "Search receipt, attendant, or amount..."
            )

            // Deep Royal Navy DataGrid Header Strip matching AlphaChurch Tables
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(Brush.horizontalGradient(listOf(AuroraNavyDark, AuroraNavy)))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                TableHeader("Attendant", Modifier.weight(1.2f))
                TableHeader("Receipt", Modifier.weight(1f))
                TableHeader("Amount", Modifier.weight(0.85f))
                TableHeader("Date/Time", Modifier.weight(1f))
                TableHeader("Status", Modifier.weight(0.65f))
            }

            if (transactions.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(110.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color(0xFFF8FAFF)),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "No transactions matching query",
                        color = TextSecondary,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium
                    )
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    transactions.forEachIndexed { idx, transaction ->
                        TransactionRow(
                            transaction = transaction,
                            alternate = idx % 2 == 1
                        )
                    }
                }
            }

            // Pill Pagination Controls
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    shape = CircleShape,
                    color = Color(0xFFF5F8FD),
                    border = BorderStroke(1.dp, AuroraBorder),
                    modifier = Modifier
                        .size(34.dp)
                        .clip(CircleShape)
                        .clickable(enabled = currentPage > 0) { onPageChange(currentPage - 1) }
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            Icons.Rounded.ChevronLeft,
                            contentDescription = "Previous",
                            tint = if (currentPage > 0) AuroraNavy else TextTertiary,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }

                Spacer(modifier = Modifier.width(6.dp))

                for (page in maxOf(0, currentPage - 2)..minOf(totalPages - 1, currentPage + 2)) {
                    val isCurrentPage = page == currentPage
                    Box(
                        modifier = Modifier
                            .padding(horizontal = 2.dp)
                            .size(32.dp)
                            .clip(CircleShape)
                            .background(if (isCurrentPage) AuroraNavy else Color(0xFFF8FAFF))
                            .border(
                                1.dp,
                                if (isCurrentPage) AuroraNavy else AuroraBorder,
                                CircleShape
                            )
                            .clickable { onPageChange(page) },
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = (page + 1).toString(),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (isCurrentPage) Color.White else TextSecondary
                        )
                    }
                }

                Spacer(modifier = Modifier.width(6.dp))

                Surface(
                    shape = CircleShape,
                    color = Color(0xFFF5F8FD),
                    border = BorderStroke(1.dp, AuroraBorder),
                    modifier = Modifier
                        .size(34.dp)
                        .clip(CircleShape)
                        .clickable(enabled = currentPage < totalPages - 1) { onPageChange(currentPage + 1) }
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            Icons.Rounded.ChevronRight,
                            contentDescription = "Next",
                            tint = if (currentPage < totalPages - 1) AuroraNavy else TextTertiary,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun TableHeader(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text.uppercase(),
        modifier = modifier,
        fontSize = 9.5.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = 0.5.sp,
        color = Color(0xFFBAE6FD),
        maxLines = 1
    )
}

@Composable
fun TransactionRow(transaction: TransactionItem, alternate: Boolean = false) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(if (alternate) Color(0xFFF8FAFF) else Color.White)
            .padding(horizontal = 10.dp, vertical = 9.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1.2f)) {
            Text(
                text = transaction.userName,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = OnSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = "ID: ${transaction.userId}",
                fontSize = 9.5.sp,
                color = TextSecondary
            )
        }

        Box(modifier = Modifier.weight(1f)) {
            if (transaction.mpesaReceipt != null) {
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = AuroraSoftEmerald,
                    border = BorderStroke(1.dp, Color(0xFFA7F3D0))
                ) {
                    Text(
                        text = transaction.mpesaReceipt,
                        fontSize = 10.sp,
                        color = AuroraEmerald,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp)
                    )
                }
            } else {
                Text(text = "-", fontSize = 11.sp, color = TextSecondary)
            }
        }

        Text(
            text = "KES ${String.format("%,.0f", transaction.amount)}",
            modifier = Modifier.weight(0.85f),
            fontSize = 11.5.sp,
            fontWeight = FontWeight.Bold,
            color = OnSurface,
            maxLines = 1
        )

        Column(modifier = Modifier.weight(1f)) {
            Text(text = transaction.date, fontSize = 10.5.sp, color = OnSurface, maxLines = 1)
            Text(text = transaction.time, fontSize = 9.5.sp, color = TextSecondary)
        }

        val statusColor = when (transaction.status.uppercase()) {
            "SUCCESS", "COMPLETED" -> AuroraEmerald
            "PENDING" -> AuroraAmber
            else -> AuroraRose
        }
        Surface(
            modifier = Modifier.weight(0.65f),
            shape = RoundedCornerShape(999.dp),
            color = statusColor.copy(alpha = 0.12f),
            border = BorderStroke(1.dp, statusColor.copy(alpha = 0.28f))
        ) {
            Text(
                text = when (transaction.status.uppercase()) {
                    "SUCCESS", "COMPLETED" -> "OK"
                    "PENDING" -> "WAIT"
                    else -> "FAIL"
                },
                modifier = Modifier.padding(horizontal = 4.dp, vertical = 3.dp),
                fontSize = 9.5.sp,
                fontWeight = FontWeight.Bold,
                textAlign = TextAlign.Center,
                color = statusColor
            )
        }
    }
}
