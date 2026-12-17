package com.energyapp.ui.screens.attendant

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.data.remote.models.CashDropResponse
import com.energyapp.ui.components.AuroraGlassCard
import com.energyapp.ui.components.AuroraHeaderIconButton
import com.energyapp.ui.components.AuroraPillButton
import com.energyapp.ui.components.AuroraScreenCanvas
import com.energyapp.ui.components.AuroraTopBanner
import com.energyapp.ui.theme.*
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CashDropsScreen(
    fullName: String,
    viewModel: AttendantDashboardViewModel,
    onNavigateBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    var cashNowCoinsInput by remember { mutableStateOf("0") }
    var cashNowNotesInput by remember(uiState.remainingCashWithAttendant) {
        mutableStateOf(
            if (uiState.remainingCashWithAttendant > 0.0) {
                java.math.BigDecimal.valueOf(uiState.remainingCashWithAttendant)
                    .stripTrailingZeros()
                    .toPlainString()
            } else "0"
        )
    }

    LaunchedEffect(Unit) {
        viewModel.refresh()
    }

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

    val dropAmt = uiState.dropAmountInput.toDoubleOrNull() ?: 0.0
    val previewRemainingAfterDrop = maxOf(0.0, uiState.remainingCashWithAttendant - dropAmt)
    val coinsVal = cashNowCoinsInput.toDoubleOrNull() ?: 0.0
    val notesVal = cashNowNotesInput.toDoubleOrNull() ?: 0.0
    val cashInHandNow = coinsVal + notesVal
    val combinedCloseCashTotal = uiState.totalCashDroppedToday + cashInHandNow
    val varianceVsSales = combinedCloseCashTotal - uiState.totalCashSales

    AuroraScreenCanvas {
        Scaffold(
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                AuroraTopBanner(
                    title = "Cash Drops & Close Cash Helper",
                    subtitle = "$fullName • Office Safe Handover",
                    onNavigateBack = onNavigateBack,
                    badgeText = "${uiState.cashDropsToday.size} DROPS",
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
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // 1. Live Dark Royal Navy Drawer Balance Card
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = AuroraNavy,
                    shadowElevation = 4.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "TODAY'S CASH DRAWER POSITION",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black,
                                letterSpacing = 0.8.sp,
                                color = Color(0xFF93C5FD)
                            )
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = AuroraEmerald.copy(alpha = 0.22f)
                            ) {
                                Text(
                                    text = "${uiState.cashDropsToday.size} Drops Logged",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFFA7F3D0),
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Cash Sold", fontSize = 10.sp, color = Color(0xFFBFDBFE))
                                Text(
                                    text = String.format(Locale.US, "KES %,.0f", uiState.totalCashSales),
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color.White
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Dropped Office", fontSize = 10.sp, color = Color(0xFFA7F3D0))
                                Text(
                                    text = String.format(Locale.US, "KES %,.0f", uiState.totalCashDroppedToday),
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color(0xFF6EE7B7)
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Remaining w/ You", fontSize = 10.sp, color = Color(0xFFFDE68A))
                                Text(
                                    text = String.format(Locale.US, "KES %,.0f", uiState.remainingCashWithAttendant),
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color(0xFFFCD34D)
                                )
                            }
                        }
                    }
                }

                // 2. Record Individual Cash Drop Card
                AuroraGlassCard(
                    modifier = Modifier.fillMaxWidth(),
                    borderColor = AuroraBorderBlue
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Savings,
                                contentDescription = null,
                                tint = AuroraEmerald,
                                modifier = Modifier.size(20.dp)
                            )
                            Text(
                                text = "Record Individual Cash Drop to Office",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = AuroraNavy
                            )
                        }

                        Text(
                            text = "Tap a preset to leave float/change with you, or type exact drop amount:",
                            fontSize = 11.sp,
                            color = Color(0xFF64748B)
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            listOf(
                                "Drop All" to 0.0,
                                "Leave 5,000" to 5000.0,
                                "Leave 2,000" to 2000.0,
                                "Leave 1,000" to 1000.0
                            ).forEach { (label, leaveAmt) ->
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = AuroraSoftEmerald,
                                    border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                                    modifier = Modifier
                                        .weight(1f)
                                        .clickable { viewModel.applyLeaveCashPreset(leaveAmt) }
                                ) {
                                    Box(
                                        contentAlignment = Alignment.Center,
                                        modifier = Modifier.padding(vertical = 7.dp, horizontal = 4.dp)
                                    ) {
                                        Text(
                                            text = label,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFF065F46),
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }

                        OutlinedTextField(
                            value = uiState.dropAmountInput,
                            onValueChange = viewModel::updateDropAmountInput,
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text("Drop Amount Handed to Office (KES) *") },
                            placeholder = { Text("e.g. 35000") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            enabled = !uiState.isSubmittingDrop
                        )

                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = AuroraSoftEmerald,
                            border = BorderStroke(1.dp, Color(0xFFA7F3D0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 9.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Remaining With You After Drop:",
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF065F46)
                                )
                                Text(
                                    text = String.format(Locale.US, "KES %,.0f", previewRemainingAfterDrop),
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color(0xFF064E3B)
                                )
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = uiState.dropReceivedByInput,
                                onValueChange = viewModel::updateDropReceivedByInput,
                                modifier = Modifier.weight(1f),
                                label = { Text("Received By", fontSize = 11.sp) },
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                enabled = !uiState.isSubmittingDrop
                            )
                            OutlinedTextField(
                                value = uiState.dropNotesInput,
                                onValueChange = viewModel::updateDropNotesInput,
                                modifier = Modifier.weight(1.2f),
                                label = { Text("Notes / Breakdown", fontSize = 11.sp) },
                                placeholder = { Text("e.g. 35 x 1000", fontSize = 11.sp) },
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                enabled = !uiState.isSubmittingDrop
                            )
                        }

                        AuroraPillButton(
                            text = if (uiState.isSubmittingDrop) "Saving Drop..." else "Save Cash Drop to Office",
                            onClick = viewModel::submitCashDrop,
                            icon = Icons.Rounded.CheckCircle,
                            enabled = !uiState.isSubmittingDrop && dropAmt > 0.0,
                            isLoading = uiState.isSubmittingDrop,
                            gradientColors = listOf(AuroraNavy, AuroraEmerald),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                // 3. Dedicated Shift-Close Cash Totals Calculator (Drops + Cash Now = Grand Total Cash)
                AuroraGlassCard(
                    modifier = Modifier.fillMaxWidth(),
                    borderColor = Color(0xFFFCD34D)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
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
                                Icon(
                                    imageVector = Icons.Rounded.Calculate,
                                    contentDescription = null,
                                    tint = AuroraAmber,
                                    modifier = Modifier.size(20.dp)
                                )
                                Column {
                                    Text(
                                        text = "Shift-Close Cash Totals Helper",
                                        fontSize = 13.5.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = AuroraNavy
                                    )
                                    Text(
                                        text = "Drops + Cash in Hand Now for your close totals",
                                        fontSize = 10.sp,
                                        color = Color(0xFF64748B)
                                    )
                                }
                            }
                            if (uiState.remainingCashWithAttendant > 0.0) {
                                Text(
                                    text = "↻ Fill Expected",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = AuroraBlue,
                                    modifier = Modifier.clickable {
                                        cashNowCoinsInput = "0"
                                        cashNowNotesInput = java.math.BigDecimal
                                            .valueOf(uiState.remainingCashWithAttendant)
                                            .stripTrailingZeros()
                                            .toPlainString()
                                    }
                                )
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = cashNowCoinsInput,
                                onValueChange = { if (it.isEmpty() || Regex("^\\d*\\.?\\d*$").matches(it)) cashNowCoinsInput = it },
                                modifier = Modifier.weight(1f),
                                label = { Text("Coins Now (KES)", fontSize = 11.sp) },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp)
                            )
                            OutlinedTextField(
                                value = cashNowNotesInput,
                                onValueChange = { if (it.isEmpty() || Regex("^\\d*\\.?\\d*$").matches(it)) cashNowNotesInput = it },
                                modifier = Modifier.weight(1f),
                                label = { Text("Notes Now (KES)", fontSize = 11.sp) },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp)
                            )
                        }

                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color(0xFFF8FAFF),
                            border = BorderStroke(1.dp, AuroraBorderBlue),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                HelperTotalRow(
                                    label = "1. Office Drops (${uiState.cashDropsToday.size} drops)",
                                    value = uiState.totalCashDroppedToday,
                                    valueColor = AuroraEmerald
                                )
                                HelperTotalRow(
                                    label = "2. + Cash Now With You (Coins + Notes)",
                                    value = cashInHandNow,
                                    valueColor = AuroraAmber
                                )
                                HorizontalDivider(color = Color(0xFFE2E8F0))
                                HelperTotalRow(
                                    label = "TOTAL CASH FOR SHIFT CLOSE",
                                    value = combinedCloseCashTotal,
                                    valueColor = AuroraNavy,
                                    isBold = true
                                )
                                HelperTotalRow(
                                    label = "vs Cash Sales (${String.format(Locale.US, "KES %,.0f", uiState.totalCashSales)})",
                                    value = varianceVsSales,
                                    valueColor = if (kotlin.math.abs(varianceVsSales) < 5.0) AuroraEmerald else AuroraRose,
                                    signed = true
                                )
                            }
                        }
                    }
                }

                // 4. Individual Cash Drops Log Today
                AuroraGlassCard(
                    modifier = Modifier.fillMaxWidth(),
                    borderColor = AuroraBorderBlue
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Individual Drops Logged Today (${uiState.cashDropsToday.size})",
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = AuroraNavy
                        )

                        if (uiState.cashDropsToday.isEmpty()) {
                            Text(
                                text = "No cash drops submitted today yet. Record your first office drop above whenever cash accumulates.",
                                fontSize = 11.5.sp,
                                color = Color(0xFF64748B),
                                modifier = Modifier.padding(vertical = 8.dp)
                            )
                        } else {
                            uiState.cashDropsToday.forEach { drop ->
                                CashDropHistoryRow(drop)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HelperTotalRow(
    label: String,
    value: Double,
    valueColor: Color,
    isBold: Boolean = false,
    signed: Boolean = false
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            fontSize = if (isBold) 12.sp else 11.sp,
            fontWeight = if (isBold) FontWeight.Black else FontWeight.SemiBold,
            color = if (isBold) AuroraNavy else Color(0xFF475569)
        )
        Text(
            text = if (signed) {
                "${if (value >= 0) "+" else ""}KES ${String.format(Locale.US, "%,.0f", value)}"
            } else {
                String.format(Locale.US, "KES %,.0f", value)
            },
            fontSize = if (isBold) 14.sp else 12.sp,
            fontWeight = FontWeight.Black,
            color = valueColor
        )
    }
}

@Composable
private fun CashDropHistoryRow(drop: CashDropResponse) {
    val timeLabel = (drop.dropTime ?: drop.createdAt ?: "")
        .substringAfter("T", "")
        .take(5)
        .ifBlank { "Today" }
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = Color(0xFFF0FDF4),
        border = BorderStroke(1.dp, Color(0xFFBBF7D0)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 9.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "${drop.dropCode ?: "DROP"} • $timeLabel",
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = AuroraNavy
                )
                Text(
                    text = "To: ${drop.receivedByName ?: "Station Office"}${drop.notesBreakdown?.let { " • $it" } ?: ""}",
                    fontSize = 10.sp,
                    color = Color(0xFF475569),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                Text(
                    text = String.format(Locale.US, "KES %,.0f", drop.dropAmount),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Black,
                    color = AuroraEmerald
                )
                Text(
                    text = String.format(Locale.US, "Left: KES %,.0f", drop.remainingCashInHand),
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = AuroraAmber
                )
            }
        }
    }
}
