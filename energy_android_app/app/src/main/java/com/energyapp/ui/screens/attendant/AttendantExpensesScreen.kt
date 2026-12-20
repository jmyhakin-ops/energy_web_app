package com.energyapp.ui.screens.attendant

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.data.remote.models.ExpenseResponse
import com.energyapp.ui.components.AuroraGlassCard
import com.energyapp.ui.components.AuroraHeaderIconButton
import com.energyapp.ui.components.AuroraPillButton
import com.energyapp.ui.components.AuroraScreenCanvas
import com.energyapp.ui.components.AuroraTopBanner
import com.energyapp.ui.theme.*
import java.util.Locale

private val ATTENDANT_EXPENSE_CATEGORIES = listOf(
    "supplies" to "Supplies & Cleaning",
    "maintenance" to "Pump / Maintenance",
    "utilities" to "Utilities / Generator",
    "transport" to "Transport / Errands",
    "other" to "Other Shift Expense"
)

private fun expenseCategoryName(id: String): String =
    ATTENDANT_EXPENSE_CATEGORIES.find { it.first == id }?.second ?: id.replaceFirstChar { it.uppercase() }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttendantExpensesScreen(
    fullName: String,
    viewModel: AttendantDashboardViewModel,
    onNavigateBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()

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

    val amtVal = uiState.expenseAmountInput.toDoubleOrNull() ?: 0.0
    val previewCashLeft = maxOf(0.0, uiState.remainingCashWithAttendant - amtVal)

    AuroraScreenCanvas {
        Scaffold(
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                AuroraTopBanner(
                    title = "Shift Expenses",
                    subtitle = "$fullName • Petty Cash Log",
                    onNavigateBack = onNavigateBack,
                    badgeText = "${uiState.expensesToday.size} BILLS",
                    badgeColor = Color(0xFFFECDD3),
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
                    .imePadding()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // 1. Live Dark Navy Summary Banner Card
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = AuroraNavy,
                    shadowElevation = 4.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(15.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "FORECOURT SHIFT EXPENSES (PETTY CASH)",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black,
                                letterSpacing = 0.6.sp,
                                color = Color(0xFFFDA4AF),
                                modifier = Modifier.weight(1f),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = Color(0xFFE11D48).copy(alpha = 0.30f)
                            ) {
                                val badgeSuffix = if (uiState.activeShifts.isNotEmpty()) "Shift" else "Today"
                                Text(
                                    text = "${uiState.expensesToday.size} $badgeSuffix",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFFFECDD3),
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Sold Cash", fontSize = 10.sp, color = Color(0xFFBFDBFE))
                                Text(
                                    text = String.format(Locale.US, "KES %,.0f", uiState.totalCashSales),
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color.White,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Cash Left w/ You", fontSize = 10.sp, color = Color(0xFFFDE68A))
                                Text(
                                    text = String.format(Locale.US, "KES %,.0f", uiState.remainingCashWithAttendant),
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color(0xFFFCD34D),
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Shift Expenses", fontSize = 10.sp, color = Color(0xFFFDA4AF))
                                Text(
                                    text = String.format(Locale.US, "KES %,.0f", uiState.totalExpensesToday),
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFFFECDD3),
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Drops Safe / RTT", fontSize = 10.sp, color = Color(0xFFA7F3D0))
                                Text(
                                    text = String.format(
                                        Locale.US,
                                        "KES %,.0f",
                                        uiState.totalCashDroppedToday + uiState.cashOffsetRttToday
                                    ),
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF6EE7B7),
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = Color.White.copy(alpha = 0.09f),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = if (uiState.isLoading) {
                                    "Syncing live Sold Cash, Drops & Shift Expenses..."
                                } else {
                                    String.format(
                                        Locale.US,
                                        "Deducts directly from Sold Cash (KES %,.0f) & syncs to Close Shift Summary.",
                                        uiState.totalCashSales
                                    )
                                },
                                fontSize = 10.5.sp,
                                color = Color(0xFFE2E8F0),
                                lineHeight = 14.sp,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)
                            )
                        }
                    }
                }

                // 2. Capture Shift Expense Form
                AuroraGlassCard(
                    modifier = Modifier.fillMaxWidth(),
                    borderColor = Color(0xFFFDA4AF)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Rounded.Receipt, null, tint = Color(0xFFE11D48), modifier = Modifier.size(20.dp))
                            Text(
                                text = "Record Shift Petty Cash Expense",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = AuroraNavy
                            )
                        }

                        Text(
                            text = "Expense Category",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF475569)
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            ATTENDANT_EXPENSE_CATEGORIES.chunked(2).forEach { pair ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    pair.forEach { (id, label) ->
                                        val active = uiState.expenseCategory == id
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = if (active) Color(0xFFE11D48) else Color(0xFFF8FAFC),
                                            border = BorderStroke(1.dp, if (active) Color(0xFFE11D48) else Color(0xFFCBD5E1)),
                                            modifier = Modifier
                                                .weight(1f)
                                                .clickable { viewModel.selectExpenseCategory(id) }
                                        ) {
                                            Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 6.dp, vertical = 8.dp)) {
                                                Text(
                                                    text = label,
                                                    fontSize = 10.5.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = if (active) Color.White else Color(0xFF334155),
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                    }
                                    if (pair.size == 1) Spacer(Modifier.weight(1f))
                                }
                            }
                        }

                        OutlinedTextField(
                            value = uiState.expenseDescriptionInput,
                            onValueChange = viewModel::updateExpenseDescriptionInput,
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text("Expense Description *", fontSize = 11.sp) },
                            placeholder = { Text("e.g. Generator petrol, detergent, stationery", fontSize = 11.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            enabled = !uiState.isSubmittingExpense
                        )

                        // Quick amount chips
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            listOf("50" to 50.0, "100" to 100.0, "200" to 200.0, "500" to 500.0, "1k" to 1000.0).forEach { (lbl, amt) ->
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = Color(0xFFFFF1F2),
                                    border = BorderStroke(1.dp, Color(0xFFFECDD3)),
                                    modifier = Modifier
                                        .weight(1f)
                                        .clickable {
                                            val cur = uiState.expenseAmountInput.toDoubleOrNull() ?: 0.0
                                            val next = cur + amt
                                            viewModel.updateExpenseAmountInput(
                                                java.math.BigDecimal.valueOf(next).stripTrailingZeros().toPlainString()
                                            )
                                        }
                                ) {
                                    Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 7.dp)) {
                                        Text(
                                            text = "+$lbl",
                                            fontSize = 10.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFFBE123C),
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                    }
                                }
                            }
                        }

                        OutlinedTextField(
                            value = uiState.expenseAmountInput,
                            onValueChange = viewModel::updateExpenseAmountInput,
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text("Amount Paid (KES) *", fontSize = 11.sp) },
                            placeholder = { Text("e.g. 160", fontSize = 11.sp) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            enabled = !uiState.isSubmittingExpense
                        )

                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFFFF1F2),
                            border = BorderStroke(1.dp, Color(0xFFFECDD3)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 9.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Net Cash Left With You After Expense:",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF9F1239),
                                        modifier = Modifier.weight(1f).padding(end = 8.dp)
                                    )
                                    Text(
                                        text = String.format(Locale.US, "KES %,.0f", previewCashLeft),
                                        fontSize = 13.5.sp,
                                        fontWeight = FontWeight.Black,
                                        color = Color(0xFF881337),
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                }
                                Text(
                                    text = buildString {
                                        append(String.format(Locale.US, "Sold Cash KES %,.0f", uiState.totalCashSales))
                                        if (uiState.totalCashDroppedToday > 0.0) {
                                            append(String.format(Locale.US, " − Drops KES %,.0f", uiState.totalCashDroppedToday))
                                        }
                                        if (uiState.cashOffsetRttToday > 0.0) {
                                            append(String.format(Locale.US, " − RTT KES %,.0f", uiState.cashOffsetRttToday))
                                        }
                                        if (uiState.totalExpensesToday > 0.0) {
                                            append(String.format(Locale.US, " − Logged KES %,.0f", uiState.totalExpensesToday))
                                        }
                                        if (amtVal > 0.0) {
                                            append(String.format(Locale.US, " − This KES %,.0f", amtVal))
                                        }
                                    },
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = Color(0xFF9F1239)
                                )
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = uiState.expenseVendorInput,
                                onValueChange = viewModel::updateExpenseVendorInput,
                                modifier = Modifier.weight(1f),
                                label = { Text("Paid To / Vendor", fontSize = 11.sp) },
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                enabled = !uiState.isSubmittingExpense
                            )
                            OutlinedTextField(
                                value = uiState.expenseNotesInput,
                                onValueChange = viewModel::updateExpenseNotesInput,
                                modifier = Modifier.weight(1f),
                                label = { Text("Notes / Receipt #", fontSize = 11.sp) },
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                enabled = !uiState.isSubmittingExpense
                            )
                        }

                        AuroraPillButton(
                            text = if (uiState.isSubmittingExpense) "Saving Expense..." else "Save Shift Expense",
                            onClick = viewModel::submitAttendantExpense,
                            icon = Icons.Rounded.CheckCircle,
                            enabled = !uiState.isSubmittingExpense && amtVal > 0.0 && uiState.expenseDescriptionInput.isNotBlank(),
                            isLoading = uiState.isSubmittingExpense,
                            gradientColors = listOf(AuroraNavy, Color(0xFFE11D48)),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                // 3. Today's Logged Shift Expenses
                AuroraGlassCard(
                    modifier = Modifier.fillMaxWidth(),
                    borderColor = AuroraBorderBlue
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Shift Expenses Logged (${uiState.expensesToday.size})",
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = AuroraNavy
                        )

                        if (uiState.expensesToday.isEmpty()) {
                            Text(
                                text = "No shift expenses recorded for this shift yet.",
                                fontSize = 11.5.sp,
                                color = Color(0xFF64748B),
                                modifier = Modifier.padding(vertical = 8.dp)
                            )
                        } else {
                            uiState.expensesToday.forEach { exp ->
                                AttendantExpenseHistoryRow(exp)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AttendantExpenseHistoryRow(expense: ExpenseResponse) {
    val timeLabel = (expense.createdAt ?: expense.expenseDate)
        .substringAfter("T", "")
        .take(5)
        .ifBlank { expense.expenseDate }

    Surface(
        shape = RoundedCornerShape(12.dp),
        color = Color(0xFFFFF1F2),
        border = BorderStroke(1.dp, Color(0xFFFECDD3)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 9.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(end = 8.dp)
            ) {
                Text(
                    text = expense.description,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = AuroraNavy,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = "${expense.expenseCode} • ${expenseCategoryName(expense.category)} • $timeLabel",
                    fontSize = 10.sp,
                    color = Color(0xFF9F1239),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                Text(
                    text = String.format(Locale.US, "KES %,.0f", expense.amount),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Black,
                    color = Color(0xFFE11D48),
                    maxLines = 1,
                    softWrap = false
                )
                Text(
                    text = expense.status.uppercase(Locale.US),
                    fontSize = 9.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF475569),
                    maxLines = 1,
                    softWrap = false
                )
            }
        }
    }
}
