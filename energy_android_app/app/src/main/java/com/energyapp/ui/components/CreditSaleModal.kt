package com.energyapp.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.data.remote.CreditCustomerResponse
import com.energyapp.ui.theme.*
import java.util.Locale
import kotlin.math.abs

/**
 * Shared Enterprise Credit Sale Modal used uniformly across Fuel POS, Lubricants POS & LPG Gases POS.
 * Supports: Customer selection with Owes / Credit Overpayment direction, Partial Upfront Cash/M-Pesa,
 * Live Credit Limit & Exposure check with Supervisor Override, Vehicle Reg Plate & LPO/Driver Ref.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EnterpriseCreditSaleModal(
    title: String = "Customer Credit Sale",
    subtitle: String = "Dispatch on customer credit ledger",
    customerName: String,
    selectedCustomerId: Int?,
    onCustomerNameChange: (String) -> Unit,
    creditCustomers: List<CreditCustomerResponse>,
    onSelectCustomer: (CreditCustomerResponse) -> Unit,
    amountText: String,
    onAmountChange: (String) -> Unit,
    amountEditable: Boolean = true,
    rightSummaryLabel: String = "Total",
    rightSummaryValue: String,
    grossTotalAmount: Double,
    paidUpfrontText: String,
    onPaidUpfrontChange: (String) -> Unit,
    upfrontMethod: String,
    onUpfrontMethodChange: (String) -> Unit,
    upfrontMpesaCode: String,
    onUpfrontMpesaCodeChange: (String) -> Unit,
    vehicleReg: String,
    onVehicleRegChange: (String) -> Unit,
    driverOrLpo: String,
    onDriverOrLpoChange: (String) -> Unit,
    allowOverLimitOverride: Boolean,
    onToggleOverLimitOverride: (Boolean) -> Unit,
    hideSensitiveCustomerInfo: Boolean = false,
    isProcessing: Boolean = false,
    onConfirm: () -> Unit,
    onConfirmAndPrint: () -> Unit,
    onDismiss: () -> Unit
) {
    var expanded by remember { mutableStateOf(false) }

    val selectedCustomer = remember(creditCustomers, selectedCustomerId, customerName) {
        if (selectedCustomerId != null) {
            creditCustomers.find { it.creditCustomerId == selectedCustomerId }
        } else {
            val q = customerName.trim()
            if (q.isNotBlank()) {
                creditCustomers.find { it.customerName.trim().equals(q, ignoreCase = true) }
            } else null
        }
    }

    val paidUpfrontVal = (paidUpfrontText.trim().toDoubleOrNull() ?: 0.0).coerceIn(0.0, grossTotalAmount)
    val netDebtAdded = maxOf(0.0, grossTotalAmount - paidUpfrontVal)
    val currentBalance = selectedCustomer?.outstandingBalance ?: 0.0
    val creditLimit = selectedCustomer?.creditLimit ?: 0.0
    val projectedBalance = currentBalance + netDebtAdded
    val isOverLimit = creditLimit > 0.0 && netDebtAdded > 0.01 && projectedBalance > creditLimit + 0.01
    val availableCredit = if (creditLimit > 0.0) maxOf(0.0, creditLimit - projectedBalance) else null

    val filteredCustomers = remember(creditCustomers, customerName, hideSensitiveCustomerInfo) {
        val q = customerName.trim().lowercase(Locale.US)
        if (q.isBlank() || selectedCustomer != null) {
            creditCustomers
        } else {
            creditCustomers.filter {
                it.customerName.lowercase(Locale.US).contains(q) ||
                    (!hideSensitiveCustomerInfo && (it.phone ?: "").contains(q))
            }
        }
    }

    val upfrontValid = paidUpfrontVal <= 0.01 ||
        upfrontMethod != "mpesa" ||
        upfrontMpesaCode.trim().length >= 4

    val canSave = !isProcessing &&
        customerName.isNotBlank() &&
        grossTotalAmount > 0.0 &&
        upfrontValid &&
        (!isOverLimit || allowOverLimitOverride)

    AuroraModalShell(
        title = title,
        subtitle = subtitle,
        icon = Icons.Rounded.Groups,
        onDismiss = onDismiss,
        headerColors = listOf(AuroraNavyDark, AuroraIndigo, AuroraBlue),
        footer = {
            OutlinedButton(
                onClick = onDismiss,
                enabled = !isProcessing,
                modifier = Modifier
                    .weight(0.8f)
                    .height(46.dp),
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, AuroraBorder)
            ) {
                Text("Cancel", color = TextSecondary, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            }
            AuroraPillButton(
                text = if (isOverLimit && !allowOverLimitOverride) {
                    if (hideSensitiveCustomerInfo) "Approval Req." else "Over Limit"
                } else {
                    "Save Credit"
                },
                onClick = onConfirm,
                icon = Icons.Rounded.CheckCircle,
                enabled = canSave,
                isLoading = isProcessing,
                gradientColors = if (isOverLimit && !allowOverLimitOverride) {
                    listOf(Color(0xFFDC2626), Color(0xFFB91C1C))
                } else {
                    listOf(AuroraNavy, AuroraBlue)
                },
                modifier = Modifier.weight(1.3f)
            )
            Surface(
                onClick = { if (canSave) onConfirmAndPrint() },
                modifier = Modifier.size(46.dp),
                shape = CircleShape,
                color = if (canSave) Color(0xFF0F766E) else Color(0xFFCBD5E1),
                shadowElevation = 4.dp
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Rounded.Print,
                        contentDescription = "Save Credit & Print 58mm",
                        tint = Color.White,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }
    ) {
        // 1. Gross Amount + Right Telemetry (Volume / Items Total)
        AuroraGlassCard(
            modifier = Modifier.fillMaxWidth(),
            cornerRadius = 16.dp,
            containerColor = AuroraSoftBlue
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (amountEditable) {
                    OutlinedTextField(
                        value = amountText,
                        onValueChange = onAmountChange,
                        modifier = Modifier.weight(1f),
                        label = { Text("Credit Total (KES) *", fontSize = 11.sp) },
                        placeholder = { Text("e.g. 2000", fontSize = 13.sp) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = AuroraBlue,
                            unfocusedBorderColor = AuroraBorderBlue,
                            focusedContainerColor = Color.White,
                            unfocusedContainerColor = Color.White
                        )
                    )
                } else {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Gross Sale Total", fontSize = 11.sp, color = TextSecondary)
                        Text(
                            text = "KES ${String.format(Locale.US, "%,.0f", grossTotalAmount)}",
                            fontSize = 18.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = AuroraNavy
                        )
                    }
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(rightSummaryLabel, fontSize = 10.5.sp, color = TextSecondary)
                    Text(
                        text = rightSummaryValue,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = AuroraNavy
                    )
                }
            }
        }

        // 2. Customer Search & Dropdown Selector
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                "Select Credit Customer *",
                fontSize = 12.5.sp,
                fontWeight = FontWeight.Bold,
                color = OnSurface
            )

            ExposedDropdownMenuBox(
                expanded = expanded,
                onExpandedChange = { expanded = !expanded }
            ) {
                TextField(
                    value = customerName,
                    onValueChange = {
                        onCustomerNameChange(it)
                        expanded = true
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .menuAnchor()
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color.White)
                        .border(1.dp, AuroraBorderBlue, RoundedCornerShape(14.dp)),
                    placeholder = {
                        Text("Search or tap customer...", color = TextTertiary, fontSize = 13.5.sp)
                    },
                    textStyle = MaterialTheme.typography.bodyLarge.copy(
                        color = OnSurface,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp
                    ),
                    readOnly = false,
                    singleLine = true,
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
                    colors = TextFieldDefaults.colors(
                        focusedContainerColor = Color.Transparent,
                        unfocusedContainerColor = Color.Transparent,
                        focusedIndicatorColor = Color.Transparent,
                        unfocusedIndicatorColor = Color.Transparent,
                        cursorColor = AuroraBlue
                    )
                )

                ExposedDropdownMenu(
                    expanded = expanded,
                    onDismissRequest = { expanded = false }
                ) {
                    if (filteredCustomers.isEmpty()) {
                        DropdownMenuItem(
                            text = { Text("No matching credit customers", color = TextTertiary, fontSize = 13.sp) },
                            onClick = { expanded = false }
                        )
                    } else {
                        filteredCustomers.forEach { customer ->
                            val bal = customer.outstandingBalance ?: 0.0
                            val limit = customer.creditLimit ?: 0.0
                            val balText = when {
                                bal < -0.01 -> "Has Cr KES ${String.format(Locale.US, "%,.0f", abs(bal))}"
                                bal > 0.01 -> "Owes KES ${String.format(Locale.US, "%,.0f", bal)}"
                                else -> "Settled KES 0"
                            }
                            DropdownMenuItem(
                                text = {
                                    Column {
                                        Text(
                                            customer.customerName,
                                            fontWeight = FontWeight.SemiBold,
                                            fontSize = 14.sp,
                                            color = OnSurface
                                        )
                                        if (!hideSensitiveCustomerInfo) {
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                customer.phone?.takeIf { it.isNotBlank() }?.let {
                                                    Text(it, fontSize = 11.sp, color = TextSecondary)
                                                }
                                                Text(
                                                    balText,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = when {
                                                        bal < -0.01 -> AuroraEmerald
                                                        bal > 0.01 -> AuroraRose
                                                        else -> TextSecondary
                                                    }
                                                )
                                                if (limit > 0.0) {
                                                    Text(
                                                        "Lim: ${String.format(Locale.US, "%,.0f", limit)}",
                                                        fontSize = 11.sp,
                                                        color = AuroraBlue
                                                    )
                                                }
                                            }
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

        // 3. Live Customer Credit Exposure & Limit Telemetry Card (Admin/Manager only — hidden from pump attendants)
        if (selectedCustomer != null && !hideSensitiveCustomerInfo) {
            val statusColor = if (isOverLimit) Color(0xFFDC2626) else Color(0xFF1D4ED8)
            val statusBg = if (isOverLimit) Color(0xFFFEF2F2) else Color(0xFFEFF6FF)
            val statusBorder = if (isOverLimit) Color(0xFFFCA5A5) else Color(0xFFBFDBFE)
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                color = statusBg,
                border = BorderStroke(1.dp, statusBorder)
            ) {
                Column(
                    modifier = Modifier.padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column {
                            Text("Current Balance", fontSize = 10.sp, color = TextSecondary)
                            Text(
                                text = if (currentBalance < -0.01) {
                                    "Cr KES ${String.format(Locale.US, "%,.0f", abs(currentBalance))}"
                                } else {
                                    "KES ${String.format(Locale.US, "%,.0f", currentBalance)}"
                                },
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (currentBalance < -0.01) AuroraEmerald else OnSurface
                            )
                        }
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("New Projected", fontSize = 10.sp, color = TextSecondary)
                            Text(
                                text = "KES ${String.format(Locale.US, "%,.0f", projectedBalance)}",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = statusColor
                            )
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(if (creditLimit > 0.0) "Avail. Credit" else "Limit", fontSize = 10.sp, color = TextSecondary)
                            Text(
                                text = if (availableCredit != null) {
                                    "KES ${String.format(Locale.US, "%,.0f", availableCredit)}"
                                } else {
                                    "Open"
                                },
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (isOverLimit) Color(0xFFDC2626) else AuroraEmerald
                            )
                        }
                    }

                    if (isOverLimit) {
                        HorizontalDivider(color = Color(0xFFFCA5A5))
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.clickable { onToggleOverLimitOverride(!allowOverLimitOverride) }
                        ) {
                            Checkbox(
                                checked = allowOverLimitOverride,
                                onCheckedChange = onToggleOverLimitOverride,
                                modifier = Modifier.size(20.dp),
                                colors = CheckboxDefaults.colors(checkedColor = Color(0xFFDC2626))
                            )
                            Text(
                                text = "Exceeds limit by KES ${String.format(Locale.US, "%,.0f", projectedBalance - creditLimit)} — Manager Override",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFB91C1C),
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }

        // 4. Partial Upfront Payment (Cash / M-Pesa)
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp),
            color = Color(0xFFF8FAFC),
            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
        ) {
            Column(
                modifier = Modifier.padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "Partial Paid Upfront (Opt)",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = AuroraNavy
                    )
                    Text(
                        text = "Net Debt: KES ${String.format(Locale.US, "%,.0f", netDebtAdded)}",
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = if (netDebtAdded > 0.0) AuroraBlue else AuroraEmerald
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = paidUpfrontText,
                        onValueChange = { raw ->
                            if (raw.isEmpty() || Regex("^\\d*\\.?\\d*$").matches(raw)) {
                                onPaidUpfrontChange(raw)
                            }
                        },
                        modifier = Modifier.weight(1f),
                        label = { Text("Paid Now (KES)", fontSize = 11.sp) },
                        placeholder = { Text("0", fontSize = 12.sp) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        shape = RoundedCornerShape(10.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = Color.White,
                            unfocusedContainerColor = Color.White
                        )
                    )
                    if (paidUpfrontVal > 0.01) {
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            listOf("cash" to "Cash", "mpesa" to "M-Pesa").forEach { (key, label) ->
                                val selected = upfrontMethod == key
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = if (selected) AuroraBlue else Color.White,
                                    border = BorderStroke(1.dp, if (selected) AuroraBlue else Color(0xFFCBD5E1)),
                                    modifier = Modifier.clickable { onUpfrontMethodChange(key) }
                                ) {
                                    Text(
                                        text = label,
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = if (selected) Color.White else TextSecondary,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp)
                                    )
                                }
                            }
                        }
                    }
                }

                if (paidUpfrontVal > 0.01 && upfrontMethod == "mpesa") {
                    OutlinedTextField(
                        value = upfrontMpesaCode,
                        onValueChange = { onUpfrontMpesaCodeChange(it.uppercase(Locale.US)) },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Upfront M-Pesa Code *", fontSize = 11.sp) },
                        placeholder = { Text("e.g. ULI45G78AB", fontSize = 12.sp) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                        shape = RoundedCornerShape(10.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = Color.White,
                            unfocusedContainerColor = Color.White
                        )
                    )
                }
            }
        }

        // 5. Vehicle Reg Plate & Driver / LPO Ref
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = vehicleReg,
                onValueChange = { onVehicleRegChange(it.uppercase(Locale.US)) },
                modifier = Modifier.weight(1f),
                label = { Text("Vehicle Reg (Opt)", fontSize = 11.sp) },
                placeholder = { Text("KDK 420B", fontSize = 12.sp) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                shape = RoundedCornerShape(12.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = Color.White,
                    unfocusedContainerColor = Color.White
                )
            )
            OutlinedTextField(
                value = driverOrLpo,
                onValueChange = onDriverOrLpoChange,
                modifier = Modifier.weight(1f),
                label = { Text("Driver / LPO (Opt)", fontSize = 11.sp) },
                placeholder = { Text("LPO #", fontSize = 12.sp) },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = Color.White,
                    unfocusedContainerColor = Color.White
                )
            )
        }
    }
}
