package com.energyapp.ui.screens.admin

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.energyapp.data.remote.models.ExpenseResponse
import com.energyapp.data.remote.models.StationResponse
import com.energyapp.ui.theme.*
import java.text.NumberFormat
import java.util.Locale

private val EXPENSE_CATEGORIES = listOf(
    "fuel_purchase" to "⛽ Fuel Purchase",
    "utilities" to "💡 Utilities",
    "maintenance" to "🔧 Maintenance",
    "salaries" to "👥 Salaries",
    "supplies" to "📦 Supplies",
    "transport" to "🚗 Transport",
    "marketing" to "📣 Marketing",
    "insurance" to "🛡️ Insurance",
    "taxes" to "🏛️ Taxes",
    "other" to "📋 Other"
)

private fun getCategoryLabel(id: String): String =
    EXPENSE_CATEGORIES.find { it.first == id }?.second ?: "📋 $id"

private fun getCategoryColor(id: String): Color = when (id) {
    "fuel_purchase" -> Color(0xFF3B82F6)
    "utilities" -> Color(0xFFEAB308)
    "maintenance" -> Color(0xFF8B5CF6)
    "salaries" -> Color(0xFF22C55E)
    "supplies" -> Color(0xFF06B6D4)
    "transport" -> Color(0xFFF97316)
    "marketing" -> Color(0xFFEC4899)
    "insurance" -> Color(0xFF6366F1)
    "taxes" -> Color(0xFFEF4444)
    else -> Color(0xFF6B7280)
}

private fun formatKES(amount: Double): String =
    "KES ${NumberFormat.getNumberInstance(Locale.US).format(amount)}"

private fun generateExpenseCode(): String {
    val now = java.time.LocalDate.now()
    val random = (1000..9999).random()
    return "EXP-${now.year}${String.format("%02d", now.monthValue)}-$random"
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExpensesScreen(
    viewModel: ExpensesViewModel,
    onBack: () -> Unit
) {
    val expenses by viewModel.expenses.collectAsState()
    val stations by viewModel.stations.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val message by viewModel.message.collectAsState()

    var showAddDialog by remember { mutableStateOf(false) }
    var filterStatus by remember { mutableStateOf("all") }
    var filterCategory by remember { mutableStateOf("all") }

    LaunchedEffect(message) { message?.let { viewModel.clearMessage() } }

    val filtered = expenses.filter { e ->
        (filterStatus == "all" || e.status == filterStatus) &&
                (filterCategory == "all" || e.category == filterCategory)
    }

    val totalPending = expenses.filter { it.status == "pending" }.sumOf { it.amount }
    val totalApproved = expenses.filter { it.status == "approved" }.sumOf { it.amount }
    val totalPaid = expenses.filter { it.status == "paid" }.sumOf { it.amount }
    val totalAll = expenses.sumOf { it.amount }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("📝 Expense Management", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text("${expenses.size} records", fontSize = 12.sp, color = Color.White.copy(alpha = 0.7f))
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Rounded.ArrowBack, contentDescription = "Back", tint = Color.White)
                    }
                },
                actions = {
                    IconButton(onClick = { viewModel.loadData() }) {
                        Icon(Icons.Rounded.Refresh, contentDescription = null, tint = Color.White)
                    }
                    IconButton(onClick = { showAddDialog = true }) {
                        Icon(Icons.Rounded.Add, contentDescription = null, tint = Color.White)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Color(0xFFDC2626),
                    titleContentColor = Color.White
                )
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding).background(LightBackground),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Stats
            item {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ExpenseStatCard("Total", totalAll, listOf(Color(0xFF6B7280), Color(0xFF4B5563)), Modifier.weight(1f))
                    ExpenseStatCard("Pending", totalPending, listOf(Color(0xFFEAB308), Color(0xFFCA8A04)), Modifier.weight(1f))
                }
            }
            item {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ExpenseStatCard("Approved", totalApproved, listOf(Color(0xFF3B82F6), Color(0xFF2563EB)), Modifier.weight(1f))
                    ExpenseStatCard("Paid", totalPaid, listOf(Color(0xFF22C55E), Color(0xFF16A34A)), Modifier.weight(1f))
                }
            }

            // Status filters
            item {
                Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("all", "pending", "approved", "paid").forEach { status ->
                        FilterChip(
                            selected = filterStatus == status,
                            onClick = { filterStatus = status },
                            label = { Text(status.replaceFirstChar { it.uppercase() }, fontSize = 12.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = Color(0xFFDC2626),
                                selectedLabelColor = Color.White
                            )
                        )
                    }
                }
            }

            // Loading
            if (isLoading && expenses.isEmpty()) {
                item {
                    Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = Color(0xFFDC2626))
                    }
                }
            }

            // Expense cards
            items(filtered, key = { it.expenseId }) { expense ->
                ExpenseCard(
                    expense = expense,
                    stations = stations,
                    onApprove = { viewModel.approveExpense(expense.expenseId) },
                    onMarkPaid = { viewModel.markPaid(expense.expenseId) }
                )
            }

            if (!isLoading && filtered.isEmpty()) {
                item {
                    Column(Modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(Icons.Rounded.Receipt, null, Modifier.size(64.dp), tint = CardBorder)
                        Spacer(Modifier.height(12.dp))
                        Text("No expenses found", fontWeight = FontWeight.Bold, color = TextSecondary)
                        Spacer(Modifier.height(8.dp))
                        Button(onClick = { showAddDialog = true },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))) {
                            Icon(Icons.Rounded.Add, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Add Expense")
                        }
                    }
                }
            }

            item { Spacer(Modifier.height(24.dp)) }
        }
    }

    if (showAddDialog) {
        AddExpenseDialog(
            stations = stations,
            onSave = { data -> viewModel.createExpense(data); showAddDialog = false },
            onDismiss = { showAddDialog = false }
        )
    }
}

@Composable
private fun ExpenseStatCard(label: String, amount: Double, gradient: List<Color>, modifier: Modifier) {
    Card(
        modifier = modifier.shadow(4.dp, RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.Transparent)
    ) {
        Box(Modifier.fillMaxWidth().background(brush = Brush.linearGradient(gradient)).padding(14.dp)) {
            Column {
                Text(label, fontSize = 11.sp, color = Color.White.copy(alpha = 0.8f))
                Text(formatKES(amount), fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Color.White)
            }
        }
    }
}

@Composable
private fun ExpenseCard(
    expense: ExpenseResponse,
    stations: List<StationResponse>,
    onApprove: () -> Unit,
    onMarkPaid: () -> Unit
) {
    val catColor = getCategoryColor(expense.category)
    val stationName = stations.find { it.stationId == expense.stationId }?.stationName ?: "HQ"

    Card(
        modifier = Modifier.fillMaxWidth().shadow(3.dp, RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground)
    ) {
        Row(modifier = Modifier.fillMaxWidth()) {
            // Color strip
            Box(Modifier.width(5.dp).height(130.dp).background(catColor, RoundedCornerShape(topStart = 16.dp, bottomStart = 16.dp)))
            Column(Modifier.weight(1f).padding(14.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(getCategoryLabel(expense.category), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = catColor)
                        Text(expense.description, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = OnSurface,
                            maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Text(formatKES(expense.amount), fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Color(0xFFDC2626))
                }
                Spacer(Modifier.height(8.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Surface(shape = RoundedCornerShape(6.dp), color = Color(0xFFF0F4FF)) {
                        Text("🏢 $stationName", fontSize = 11.sp, color = Color(0xFF3B82F6),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp))
                    }
                    expense.vendorName?.let {
                        Surface(shape = RoundedCornerShape(6.dp), color = Color(0xFFF5F5F5)) {
                            Text("🏪 $it", fontSize = 11.sp, color = TextSecondary,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp))
                        }
                    }
                    Text(expense.expenseCode, fontSize = 10.sp, color = TextSecondary,
                        modifier = Modifier.padding(top = 2.dp))
                }
                Spacer(Modifier.height(8.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    // Status badge
                    val (statusText, statusColor) = when (expense.status) {
                        "pending" -> "⏳ Pending" to Color(0xFFEAB308)
                        "approved" -> "✅ Approved" to Color(0xFF3B82F6)
                        "paid" -> "💰 Paid" to Color(0xFF22C55E)
                        else -> expense.status to Color(0xFF6B7280)
                    }
                    Surface(shape = RoundedCornerShape(8.dp), color = statusColor.copy(alpha = 0.1f)) {
                        Text(statusText, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = statusColor,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp))
                    }
                    // Action buttons
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        if (expense.status == "pending") {
                            IconButton(onClick = onApprove, modifier = Modifier.size(32.dp)) {
                                Icon(Icons.Rounded.CheckCircle, null, Modifier.size(20.dp), tint = Color(0xFF3B82F6))
                            }
                        }
                        if (expense.status == "approved") {
                            IconButton(onClick = onMarkPaid, modifier = Modifier.size(32.dp)) {
                                Icon(Icons.Rounded.Payments, null, Modifier.size(20.dp), tint = Color(0xFF22C55E))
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
private fun AddExpenseDialog(
    stations: List<StationResponse>,
    onSave: (Map<String, Any?>) -> Unit,
    onDismiss: () -> Unit
) {
    var category by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var amount by remember { mutableStateOf("") }
    var stationId by remember { mutableStateOf(0) }
    var vendorName by remember { mutableStateOf("") }
    var invoiceNumber by remember { mutableStateOf("") }
    var expenseDate by remember { mutableStateOf(java.time.LocalDate.now().toString()) }
    var expandedStation by remember { mutableStateOf(false) }

    Dialog(onDismissRequest = onDismiss) {
        Card(
            modifier = Modifier.fillMaxWidth().heightIn(max = 600.dp),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
        ) {
            Column {
                // Header
                Box(Modifier.fillMaxWidth().background(brush = Brush.horizontalGradient(
                    listOf(Color(0xFFDC2626), Color(0xFFE11D48)))).padding(20.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.Receipt, null, tint = Color.White, modifier = Modifier.size(24.dp))
                        Spacer(Modifier.width(12.dp))
                        Text("📝 Add New Expense", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
                    }
                }

                LazyColumn(
                    modifier = Modifier.weight(1f).padding(horizontal = 20.dp),
                    contentPadding = PaddingValues(vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    // Category chips
                    item {
                        Text("📁 Category *", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = TextSecondary)
                        Spacer(Modifier.height(8.dp))
                        val rows = EXPENSE_CATEGORIES.chunked(2)
                        rows.forEach { row ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                row.forEach { (id, label) ->
                                    FilterChip(
                                        selected = category == id,
                                        onClick = { category = id },
                                        label = { Text(label, fontSize = 11.sp) },
                                        modifier = Modifier.weight(1f),
                                        colors = FilterChipDefaults.filterChipColors(
                                            selectedContainerColor = getCategoryColor(id).copy(alpha = 0.15f),
                                            selectedLabelColor = getCategoryColor(id)
                                        )
                                    )
                                }
                            }
                            Spacer(Modifier.height(4.dp))
                        }
                    }
                    item {
                        OutlinedTextField(
                            value = description, onValueChange = { description = it },
                            label = { Text("📝 Description *") }, modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp), maxLines = 2
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = amount, onValueChange = { amount = it.filter { c -> c.isDigit() || c == '.' } },
                            label = { Text("💰 Amount (KES) *") }, modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp), singleLine = true
                        )
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            // Station dropdown
                            ExposedDropdownMenuBox(
                                expanded = expandedStation,
                                onExpandedChange = { expandedStation = it },
                                modifier = Modifier.weight(1f)
                            ) {
                                OutlinedTextField(
                                    value = stations.find { it.stationId == stationId }?.stationName ?: "HQ",
                                    onValueChange = {},
                                    readOnly = true,
                                    label = { Text("🏢 Station") },
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expandedStation) },
                                    modifier = Modifier.menuAnchor(),
                                    shape = RoundedCornerShape(12.dp)
                                )
                                ExposedDropdownMenu(expanded = expandedStation, onDismissRequest = { expandedStation = false }) {
                                    DropdownMenuItem(text = { Text("All / HQ") }, onClick = { stationId = 0; expandedStation = false })
                                    stations.forEach { s ->
                                        DropdownMenuItem(text = { Text(s.stationName) },
                                            onClick = { stationId = s.stationId; expandedStation = false })
                                    }
                                }
                            }
                            OutlinedTextField(
                                value = vendorName, onValueChange = { vendorName = it },
                                label = { Text("🏪 Vendor") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true
                            )
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = invoiceNumber, onValueChange = { invoiceNumber = it },
                                label = { Text("🧾 Invoice #") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true
                            )
                            OutlinedTextField(
                                value = expenseDate, onValueChange = { expenseDate = it },
                                label = { Text("📅 Date") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true
                            )
                        }
                    }
                }

                Row(Modifier.fillMaxWidth().padding(20.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedButton(onClick = onDismiss, Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) { Text("Cancel") }
                    Button(
                        onClick = {
                            val amt = amount.toDoubleOrNull() ?: return@Button
                            if (category.isBlank() || description.isBlank() || amt <= 0) return@Button
                            onSave(mapOf(
                                "expense_code" to generateExpenseCode(),
                                "category" to category,
                                "description" to description,
                                "amount" to amt,
                                "station_id" to if (stationId > 0) stationId else null,
                                "vendor_name" to vendorName.ifBlank { null },
                                "invoice_number" to invoiceNumber.ifBlank { null },
                                "expense_date" to expenseDate,
                                "status" to "pending"
                            ))
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                    ) {
                        Icon(Icons.Rounded.Save, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Save")
                    }
                }
            }
        }
    }
}
