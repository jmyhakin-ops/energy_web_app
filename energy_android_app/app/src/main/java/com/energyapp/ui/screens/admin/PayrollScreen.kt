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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.energyapp.data.remote.models.PayrollResponse
import com.energyapp.data.remote.models.UserResponse
import com.energyapp.ui.components.*
import com.energyapp.ui.theme.*
import java.text.NumberFormat
import java.util.Locale

private fun fmtKES(amount: Double): String =
    "KES ${NumberFormat.getNumberInstance(Locale.US).format(amount)}"

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PayrollScreen(
    viewModel: PayrollViewModel,
    onBack: () -> Unit
) {
    val payroll by viewModel.payrollRecords.collectAsState()
    val users by viewModel.users.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val message by viewModel.message.collectAsState()

    var showAddDialog by remember { mutableStateOf(false) }
    var filterStatus by remember { mutableStateOf("all") }

    LaunchedEffect(message) { message?.let { viewModel.clearMessage() } }

    val filtered = payroll.filter { filterStatus == "all" || it.paymentStatus == filterStatus }
    val totalGross = payroll.sumOf { it.grossSalary }
    val totalDeductions = payroll.sumOf { it.totalDeductions }
    val totalNet = payroll.sumOf { it.netSalary }
    val totalPending = payroll.filter { it.paymentStatus == "pending" }.sumOf { it.netSalary }

    com.energyapp.ui.components.AuroraScreenCanvas {
        Scaffold(
            containerColor = Color.Transparent,
            topBar = {
                com.energyapp.ui.components.AuroraTopBanner(
                    title = "Payroll Management",
                    subtitle = "${payroll.size} disbursement records",
                    onNavigateBack = onBack,
                    badgeText = "FINANCE",
                    badgeColor = AuroraMint,
                    actions = {
                        com.energyapp.ui.components.AuroraHeaderIconButton(
                            icon = Icons.Rounded.Refresh,
                            contentDescription = "Refresh",
                            onClick = { viewModel.loadData() }
                        )
                        com.energyapp.ui.components.AuroraHeaderIconButton(
                            icon = Icons.Rounded.Add,
                            contentDescription = "Add Payroll",
                            onClick = { showAddDialog = true }
                        )
                    }
                )
            }
        ) { padding ->
            LazyColumn(
                modifier = Modifier.fillMaxSize().padding(padding),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
            // Stats
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PayrollStatCard("Gross", totalGross, listOf(Color(0xFF3B82F6), Color(0xFF2563EB)), Modifier.weight(1f))
                    PayrollStatCard("Deductions", totalDeductions, listOf(Color(0xFFEF4444), Color(0xFFDC2626)), Modifier.weight(1f))
                }
            }
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PayrollStatCard("Net Pay", totalNet, listOf(Color(0xFF22C55E), Color(0xFF16A34A)), Modifier.weight(1f))
                    PayrollStatCard("Pending", totalPending, listOf(Color(0xFFEAB308), Color(0xFFCA8A04)), Modifier.weight(1f))
                }
            }

            // Filters
            item {
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("all", "pending", "paid").forEach { status ->
                        FilterChip(
                            selected = filterStatus == status,
                            onClick = { filterStatus = status },
                            label = { Text(status.replaceFirstChar { it.uppercase() }, fontSize = 12.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = Color(0xFF059669),
                                selectedLabelColor = Color.White
                            )
                        )
                    }
                }
            }

            if (isLoading && payroll.isEmpty()) {
                item {
                    Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = Color(0xFF059669))
                    }
                }
            }

            items(filtered, key = { it.payrollId }) { record ->
                PayrollCard(
                    record = record,
                    userName = users.find { it.userId == record.userId }?.fullName ?: "User #${record.userId}",
                    onMarkPaid = { viewModel.markPaid(record.payrollId) }
                )
            }

            if (!isLoading && filtered.isEmpty()) {
                item {
                    Column(Modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(Icons.Rounded.AccountBalance, null, Modifier.size(64.dp), tint = CardBorder)
                        Spacer(Modifier.height(12.dp))
                        Text("No payroll records", fontWeight = FontWeight.Bold, color = TextSecondary)
                        Spacer(Modifier.height(8.dp))
                        Button(onClick = { showAddDialog = true },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669))) {
                            Icon(Icons.Rounded.Add, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Generate Payroll")
                        }
                    }
                }
            }

            item { Spacer(Modifier.height(24.dp)) }
        }
        }
    }

    if (showAddDialog) {
        AddPayrollDialog(
            users = users,
            onSave = { data -> viewModel.createPayroll(data); showAddDialog = false },
            onDismiss = { showAddDialog = false }
        )
    }
}

@Composable
private fun PayrollStatCard(label: String, amount: Double, gradient: List<Color>, modifier: Modifier) {
    val variant = when (label.lowercase()) {
        "deductions" -> ChurchOrbVariant.ROSE
        "net pay" -> ChurchOrbVariant.EMERALD
        "pending" -> ChurchOrbVariant.AMBER
        else -> ChurchOrbVariant.BLUE
    }
    val icon = when (label.lowercase()) {
        "deductions" -> Icons.Rounded.RemoveCircleOutline
        "net pay" -> Icons.Rounded.AccountBalanceWallet
        "pending" -> Icons.Rounded.Schedule
        else -> Icons.Rounded.Payments
    }
    ChurchOrbHeroCard(
        label = label,
        value = fmtKES(amount),
        icon = icon,
        variant = variant,
        modifier = modifier
    )
}

@Composable
private fun PayrollCard(
    record: PayrollResponse,
    userName: String,
    onMarkPaid: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth().shadow(3.dp, RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground)
    ) {
        Column(Modifier.padding(16.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(userName, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = OnSurface)
                    Text("${record.payrollCode}  •  ${record.payPeriod}", fontSize = 12.sp, color = TextSecondary)
                }
                val isPaid = record.paymentStatus == "paid"
                Surface(shape = RoundedCornerShape(8.dp),
                    color = if (isPaid) Color(0x1A22C55E) else Color(0x1AEAB308)) {
                    Text(if (isPaid) "💰 Paid" else "⏳ Pending",
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        fontSize = 11.sp, fontWeight = FontWeight.SemiBold,
                        color = if (isPaid) Color(0xFF22C55E) else Color(0xFFEAB308))
                }
            }

            Spacer(Modifier.height(12.dp))

            // Salary breakdown
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                SalaryChip("Basic", fmtKES(record.basicSalary), Color(0xFF3B82F6), Modifier.weight(1f))
                SalaryChip("Gross", fmtKES(record.grossSalary), Color(0xFF8B5CF6), Modifier.weight(1f))
                SalaryChip("Net", fmtKES(record.netSalary), Color(0xFF22C55E), Modifier.weight(1f))
            }

            Spacer(Modifier.height(8.dp))

            // Deductions
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (record.paye > 0) DeductionChip("PAYE", fmtKES(record.paye))
                if (record.nhif > 0) DeductionChip("NHIF", fmtKES(record.nhif))
                if (record.nssf > 0) DeductionChip("NSSF", fmtKES(record.nssf))
                if (record.housingLevy > 0) DeductionChip("H.Levy", fmtKES(record.housingLevy))
            }

            if (record.paymentStatus == "pending") {
                Spacer(Modifier.height(10.dp))
                Button(
                    onClick = onMarkPaid,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669))
                ) {
                    Icon(Icons.Rounded.Payments, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Mark as Paid")
                }
            }
        }
    }
}

@Composable
private fun SalaryChip(label: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Surface(modifier = modifier, shape = RoundedCornerShape(10.dp), color = color.copy(alpha = 0.1f)) {
        Column(Modifier.padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(label, fontSize = 10.sp, color = color)
            Text(value, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = color)
        }
    }
}

@Composable
private fun DeductionChip(label: String, value: String) {
    Surface(shape = RoundedCornerShape(6.dp), color = Color(0xFFFEF2F2)) {
        Column(Modifier.padding(horizontal = 6.dp, vertical = 3.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(label, fontSize = 9.sp, color = Color(0xFFEF4444))
            Text(value, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFFDC2626))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AddPayrollDialog(
    users: List<UserResponse>,
    onSave: (Map<String, Any?>) -> Unit,
    onDismiss: () -> Unit
) {
    var selectedUserId by remember { mutableStateOf(0) }
    var payPeriod by remember { mutableStateOf("${java.time.LocalDate.now().year}-${String.format("%02d", java.time.LocalDate.now().monthValue)}") }
    var basicSalary by remember { mutableStateOf("") }
    var allowances by remember { mutableStateOf("") }
    var bonuses by remember { mutableStateOf("") }
    var paye by remember { mutableStateOf("") }
    var nhif by remember { mutableStateOf("") }
    var nssf by remember { mutableStateOf("") }
    var housingLevy by remember { mutableStateOf("") }
    var expandedUser by remember { mutableStateOf(false) }

    val basic = basicSalary.toDoubleOrNull() ?: 0.0
    val allow = allowances.toDoubleOrNull() ?: 0.0
    val bonus = bonuses.toDoubleOrNull() ?: 0.0
    val gross = basic + allow + bonus
    val payeAmt = paye.toDoubleOrNull() ?: 0.0
    val nhifAmt = nhif.toDoubleOrNull() ?: 0.0
    val nssfAmt = nssf.toDoubleOrNull() ?: 0.0
    val levyAmt = housingLevy.toDoubleOrNull() ?: 0.0
    val totalDeductions = payeAmt + nhifAmt + nssfAmt + levyAmt
    val net = gross - totalDeductions

    Dialog(onDismissRequest = onDismiss) {
        Card(
            modifier = Modifier.fillMaxWidth().heightIn(max = 620.dp),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
        ) {
            Column {
                Box(Modifier.fillMaxWidth().background(brush = Brush.horizontalGradient(
                    listOf(Color(0xFF059669), Color(0xFF047857)))).padding(20.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.AccountBalance, null, tint = Color.White, modifier = Modifier.size(24.dp))
                        Spacer(Modifier.width(12.dp))
                        Text("💰 Generate Payroll", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
                    }
                }

                LazyColumn(
                    modifier = Modifier.weight(1f).padding(horizontal = 20.dp),
                    contentPadding = PaddingValues(vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    item {
                        ExposedDropdownMenuBox(expanded = expandedUser, onExpandedChange = { expandedUser = it }) {
                            OutlinedTextField(
                                value = users.find { it.userId == selectedUserId }?.fullName ?: "Select Employee",
                                onValueChange = {}, readOnly = true,
                                label = { Text("👤 Employee *") },
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expandedUser) },
                                modifier = Modifier.fillMaxWidth().menuAnchor(),
                                shape = RoundedCornerShape(12.dp)
                            )
                            ExposedDropdownMenu(expanded = expandedUser, onDismissRequest = { expandedUser = false }) {
                                users.forEach { u ->
                                    DropdownMenuItem(text = { Text("${u.fullName} (${u.roleName})") },
                                        onClick = { selectedUserId = u.userId; expandedUser = false })
                                }
                            }
                        }
                    }
                    item {
                        OutlinedTextField(
                            value = payPeriod, onValueChange = { payPeriod = it },
                            label = { Text("📅 Pay Period (YYYY-MM)") }, modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp), singleLine = true
                        )
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(value = basicSalary, onValueChange = { basicSalary = it.filter { c -> c.isDigit() || c == '.' } },
                                label = { Text("💵 Basic Salary") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true)
                            OutlinedTextField(value = allowances, onValueChange = { allowances = it.filter { c -> c.isDigit() || c == '.' } },
                                label = { Text("📋 Allowances") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true)
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(value = paye, onValueChange = { paye = it.filter { c -> c.isDigit() || c == '.' } },
                                label = { Text("🏛️ PAYE") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true)
                            OutlinedTextField(value = nhif, onValueChange = { nhif = it.filter { c -> c.isDigit() || c == '.' } },
                                label = { Text("🏥 NHIF") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true)
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(value = nssf, onValueChange = { nssf = it.filter { c -> c.isDigit() || c == '.' } },
                                label = { Text("🛡️ NSSF") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true)
                            OutlinedTextField(value = housingLevy, onValueChange = { housingLevy = it.filter { c -> c.isDigit() || c == '.' } },
                                label = { Text("🏠 H. Levy") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true)
                        }
                    }
                    // Summary
                    item {
                        Surface(shape = RoundedCornerShape(12.dp), color = Color(0xFFF0FFF4)) {
                            Column(Modifier.fillMaxWidth().padding(14.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Gross Salary:", fontSize = 13.sp, color = TextSecondary)
                                    Text(fmtKES(gross), fontWeight = FontWeight.Bold, color = Color(0xFF3B82F6))
                                }
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Total Deductions:", fontSize = 13.sp, color = TextSecondary)
                                    Text("- ${fmtKES(totalDeductions)}", fontWeight = FontWeight.Bold, color = Color(0xFFEF4444))
                                }
                                Divider(Modifier.padding(vertical = 6.dp))
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Net Salary:", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                    Text(fmtKES(net), fontWeight = FontWeight.Bold, fontSize = 15.sp, color = Color(0xFF059669))
                                }
                            }
                        }
                    }
                }

                Row(Modifier.fillMaxWidth().padding(20.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedButton(onClick = onDismiss, Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) { Text("Cancel") }
                    Button(
                        onClick = {
                            if (selectedUserId == 0 || basic <= 0) return@Button
                            val code = "PAY-${payPeriod.replace("-", "")}-${(1000..9999).random()}"
                            onSave(mapOf(
                                "payroll_code" to code,
                                "user_id" to selectedUserId,
                                "pay_period" to payPeriod,
                                "basic_salary" to basic,
                                "allowances" to allow,
                                "bonuses" to bonus,
                                "gross_salary" to gross,
                                "paye" to payeAmt,
                                "nhif" to nhifAmt,
                                "nssf" to nssfAmt,
                                "housing_levy" to levyAmt,
                                "total_deductions" to totalDeductions,
                                "net_salary" to net,
                                "payment_status" to "pending"
                            ))
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF059669))
                    ) {
                        Icon(Icons.Rounded.Save, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Generate")
                    }
                }
            }
        }
    }
}
