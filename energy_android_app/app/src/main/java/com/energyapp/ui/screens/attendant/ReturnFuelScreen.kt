package com.energyapp.ui.screens.attendant

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import com.energyapp.data.remote.models.FuelReturnResponse
import com.energyapp.data.remote.models.PumpResponse
import com.energyapp.data.remote.models.formatExactPriceKes
import com.energyapp.ui.components.AuroraGlassCard
import com.energyapp.ui.components.AuroraHeaderIconButton
import com.energyapp.ui.components.AuroraPillButton
import com.energyapp.ui.components.AuroraScreenCanvas
import com.energyapp.ui.components.AuroraTopBanner
import com.energyapp.ui.theme.*
import java.util.Locale

private val RTT_REASONS = listOf(
    "pump_testing" to "Pump Test (20L Can)",
    "excess_fueling" to "Excess Fueling",
    "customer_cancelled" to "Customer Canceled",
    "nozzle_flush" to "Nozzle / Air Flush",
    "other" to "Other Return"
)

private fun reasonLabel(id: String?): String =
    RTT_REASONS.find { it.first == id }?.second ?: (id ?: "Return Fuel")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ReturnFuelScreen(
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

    val selectedPump = uiState.pumps.find { it.pumpId == uiState.rttPumpId }
        ?: uiState.activeShifts.firstOrNull()?.let { sh -> uiState.pumps.find { it.pumpId == sh.pumpId } }
        ?: uiState.pumps.firstOrNull()

    val resolvedPrice = selectedPump?.let { p ->
        uiState.activeShifts.find { it.pumpId == p.pumpId }?.fuelPricePerLiter?.takeIf { it > 0.0 }
            ?: uiState.fuelTypes.find { it.fuelTypeId == p.fuelTypeId }?.pricePerLiter
    } ?: 0.0

    val litersVal = uiState.rttLitersInput.toDoubleOrNull() ?: 0.0
    val amountVal = uiState.rttAmountInput.toDoubleOrNull() ?: (litersVal * resolvedPrice)
    val tankReturnedToday = uiState.fuelReturnsToday.filter { it.returnedToTank }.sumOf { it.litersReturned }

    AuroraScreenCanvas {
        Scaffold(
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                AuroraTopBanner(
                    title = "Return Fuel (RTT)",
                    subtitle = "$fullName • Pump Test & Excess Return",
                    onNavigateBack = onNavigateBack,
                    badgeText = "${uiState.fuelReturnsToday.size} RTT",
                    badgeColor = Color(0xFFFED7AA),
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
                // 1. Live Return Fuel Summary Banner Card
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
                                text = "RETURN TO TANK (FORWARD METER OFFSET)",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black,
                                letterSpacing = 0.6.sp,
                                color = Color(0xFFFDBA74),
                                modifier = Modifier.weight(1f),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = Color(0xFFEA580C).copy(alpha = 0.30f)
                            ) {
                                Text(
                                    text = "${uiState.fuelReturnsToday.size} Logged",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFFFED7AA),
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("RTT Liters Today", fontSize = 10.sp, color = Color(0xFFBFDBFE))
                                Text(
                                    text = String.format(Locale.US, "%.2f L", uiState.totalRttLitersToday),
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color.White,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Meter Value Offset", fontSize = 10.sp, color = Color(0xFFFED7AA))
                                Text(
                                    text = String.format(Locale.US, "KES %,.0f", uiState.totalRttAmountToday),
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color(0xFFFDBA74),
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Back to Tank", fontSize = 10.sp, color = Color(0xFFA7F3D0))
                                Text(
                                    text = String.format(Locale.US, "%.2f L", tankReturnedToday),
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Black,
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
                                text = "Because pump meters only count forward and cannot reverse, logging RTT here automatically deducts these liters from Shift Close Expected Sales & adds them back into Underground Tank stock.",
                                fontSize = 10.5.sp,
                                color = Color(0xFFE2E8F0),
                                lineHeight = 14.sp,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)
                            )
                        }
                    }
                }

                // 2. Capture Return Fuel Form
                AuroraGlassCard(
                    modifier = Modifier.fillMaxWidth(),
                    borderColor = Color(0xFFFDBA74)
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
                                horizontalArrangement = Arrangement.spacedBy(7.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Rounded.Undo, null, tint = Color(0xFFEA580C), modifier = Modifier.size(20.dp))
                                Text(
                                    text = "Capture Return Fuel / Pump Test",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = AuroraNavy
                                )
                            }
                            if (resolvedPrice > 0.0) {
                                Surface(
                                    shape = RoundedCornerShape(50),
                                    color = Color(0xFFFFF7ED),
                                    border = BorderStroke(1.dp, Color(0xFFFDBA74))
                                ) {
                                    Text(
                                        text = "${formatExactPriceKes(resolvedPrice)}/L",
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color(0xFFC2410C),
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                }
                            }
                        }

                        // Pump selector + Direct A/B Nozzle toggle
                        Text(
                            text = "Select Dispenser Pump & Nozzle",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF475569)
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(7.dp)
                        ) {
                            uiState.pumps.forEach { pump ->
                                val selected = selectedPump?.pumpId == pump.pumpId
                                val fuelName = uiState.fuelTypes.find { it.fuelTypeId == pump.fuelTypeId }?.fuelName
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = if (selected) AuroraNavy else Color(0xFFF8FAFF),
                                    border = BorderStroke(1.dp, if (selected) AuroraNavy else AuroraBorderBlue),
                                    modifier = Modifier.clickable { viewModel.selectRttPump(pump.pumpId) }
                                ) {
                                    Column(modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp)) {
                                        Text(
                                            text = pump.pumpName,
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = if (selected) Color.White else AuroraNavy,
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                        if (!fuelName.isNullOrBlank()) {
                                            Text(
                                                text = fuelName,
                                                fontSize = 9.5.sp,
                                                color = if (selected) Color(0xFF93C5FD) else Color(0xFF64748B),
                                                maxLines = 1,
                                                softWrap = false
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Nozzle:",
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = AuroraNavy
                            )
                            listOf("A", "B").forEach { code ->
                                val isSel = uiState.rttNozzleCode == code
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = if (isSel) AuroraEmerald else Color(0xFFF1F5F9),
                                    border = BorderStroke(1.dp, if (isSel) AuroraEmerald else Color(0xFFCBD5E1)),
                                    modifier = Modifier
                                        .weight(1f)
                                        .clickable { viewModel.selectRttNozzle(code) }
                                ) {
                                    Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 7.dp)) {
                                        Text(
                                            text = "Nozzle $code",
                                            fontSize = 11.5.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = if (isSel) Color.White else Color(0xFF334155),
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                    }
                                }
                            }
                        }

                        // Quick Test Can Presets
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            listOf(
                                "+5 L" to 5.0,
                                "+10 L" to 10.0,
                                "20 L Can" to 20.0,
                                "+50 L" to 50.0
                            ).forEach { (lbl, qty) ->
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = Color(0xFFFFF7ED),
                                    border = BorderStroke(1.dp, Color(0xFFFDBA74)),
                                    modifier = Modifier
                                        .weight(1f)
                                        .clickable { viewModel.applyQuickRttLitersPreset(qty) }
                                ) {
                                    Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 7.dp)) {
                                        Text(
                                            text = lbl,
                                            fontSize = 10.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFFC2410C),
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                    }
                                }
                            }
                        }

                        // Liters <-> KES inputs
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = uiState.rttLitersInput,
                                onValueChange = viewModel::updateRttLitersInput,
                                modifier = Modifier.weight(1f),
                                label = { Text("Returned Liters (L) *", fontSize = 11.sp) },
                                placeholder = { Text("e.g. 20.0", fontSize = 11.sp) },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                enabled = !uiState.isSubmittingRtt
                            )
                            OutlinedTextField(
                                value = uiState.rttAmountInput,
                                onValueChange = viewModel::updateRttAmountInput,
                                modifier = Modifier.weight(1f),
                                label = { Text("Value (KES)", fontSize = 11.sp) },
                                placeholder = { Text("Auto KES", fontSize = 11.sp) },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                singleLine = true,
                                shape = RoundedCornerShape(12.dp),
                                enabled = !uiState.isSubmittingRtt
                            )
                        }

                        // Reason Chips
                        Text(
                            text = "Reason for Return Fuel",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF475569)
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            RTT_REASONS.chunked(2).forEach { pair ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    pair.forEach { (id, label) ->
                                        val active = uiState.rttReason == id
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = if (active) Color(0xFFEA580C) else Color(0xFFF8FAFC),
                                            border = BorderStroke(1.dp, if (active) Color(0xFFEA580C) else Color(0xFFCBD5E1)),
                                            modifier = Modifier
                                                .weight(1f)
                                                .clickable { viewModel.selectRttReason(id) }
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

                        // Returned Back Into Underground Tank Switch
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFF0FDF4),
                            border = BorderStroke(1.dp, Color(0xFFBBF7D0)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                    Text(
                                        text = "Poured Back Into Underground Tank?",
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF065F46)
                                    )
                                    Text(
                                        text = "ON = Add liters back into tank close dip book stock",
                                        fontSize = 9.5.sp,
                                        color = Color(0xFF047857)
                                    )
                                }
                                Switch(
                                    checked = uiState.rttReturnedToTank,
                                    onCheckedChange = viewModel::setRttReturnedToTank
                                )
                            }
                        }

                        // Optional Cash Offset Switch (only if excess/canceled sale had already been entered as Cash in POS)
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFFFFBEB),
                            border = BorderStroke(1.dp, Color(0xFFFDE68A)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                    Text(
                                        text = "Already Rung as Cash Sale in POS?",
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = Color(0xFF92400E)
                                    )
                                    Text(
                                        text = "Leave OFF for normal 20L pump tests. Turn ON only if excess fueling was already saved in POS Cash.",
                                        fontSize = 9.5.sp,
                                        color = Color(0xFFB45309)
                                    )
                                }
                                Switch(
                                    checked = uiState.rttDeductFromPosCash,
                                    onCheckedChange = viewModel::setRttDeductFromPosCash
                                )
                            }
                        }

                        OutlinedTextField(
                            value = uiState.rttNotesInput,
                            onValueChange = viewModel::updateRttNotesInput,
                            modifier = Modifier.fillMaxWidth(),
                            label = { Text("Details / Witness / Calibration Ref (Optional)", fontSize = 11.sp) },
                            placeholder = { Text("e.g. 20L calibration test witnessed by supervisor", fontSize = 11.sp) },
                            singleLine = true,
                            shape = RoundedCornerShape(12.dp),
                            enabled = !uiState.isSubmittingRtt
                        )

                        AuroraPillButton(
                            text = if (uiState.isSubmittingRtt) {
                                "Saving Return Fuel..."
                            } else if (litersVal > 0.0) {
                                "Record Return Fuel (${String.format(Locale.US, "%.2f", litersVal)} L • KES ${String.format(Locale.US, "%,.0f", amountVal)})"
                            } else {
                                "Record Return Fuel (RTT)"
                            },
                            onClick = viewModel::submitFuelReturn,
                            icon = Icons.Rounded.CheckCircle,
                            enabled = !uiState.isSubmittingRtt && litersVal > 0.0,
                            isLoading = uiState.isSubmittingRtt,
                            gradientColors = listOf(AuroraNavy, Color(0xFFEA580C)),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                // 3. Today's Logged Return Fuel Events
                AuroraGlassCard(
                    modifier = Modifier.fillMaxWidth(),
                    borderColor = AuroraBorderBlue
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "Return Fuel Logged Today (${uiState.fuelReturnsToday.size})",
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = AuroraNavy
                        )

                        if (uiState.fuelReturnsToday.isEmpty()) {
                            Text(
                                text = "No fuel returns or pump tests recorded today yet.",
                                fontSize = 11.5.sp,
                                color = Color(0xFF64748B),
                                modifier = Modifier.padding(vertical = 8.dp)
                            )
                        } else {
                            uiState.fuelReturnsToday.forEach { ret ->
                                ReturnFuelHistoryRow(ret = ret, pumps = uiState.pumps)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReturnFuelHistoryRow(
    ret: FuelReturnResponse,
    pumps: List<PumpResponse>
) {
    val pumpName = pumps.find { it.pumpId == ret.pumpId }?.pumpName ?: "Pump #${ret.pumpId ?: "-"}"
    val timeLabel = (ret.returnTime ?: ret.createdAt ?: "")
        .substringAfter("T", "")
        .take(5)
        .ifBlank { "Today" }

    Surface(
        shape = RoundedCornerShape(12.dp),
        color = Color(0xFFFFF7ED),
        border = BorderStroke(1.dp, Color(0xFFFED7AA)),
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
                    text = "${ret.returnCode ?: "RTT"} • $pumpName Nozzle ${ret.nozzleCode ?: "A"}",
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = AuroraNavy,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = "${reasonLabel(ret.reason)} • $timeLabel${if (ret.returnedToTank) " • Back to Tank" else ""}${if (ret.deductFromPosCash) " • POS Cash Offset" else ""}",
                    fontSize = 10.sp,
                    color = Color(0xFF9A3412),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (!ret.notes.isNullOrBlank()) {
                    Text(
                        text = ret.notes,
                        fontSize = 9.5.sp,
                        color = Color(0xFF64748B),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            Column(horizontalAlignment = Alignment.End) {
                Text(
                    text = String.format(Locale.US, "%.2f L", ret.litersReturned),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Black,
                    color = Color(0xFFEA580C),
                    maxLines = 1,
                    softWrap = false
                )
                Text(
                    text = String.format(Locale.US, "KES %,.0f", ret.amountValue),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = AuroraNavy,
                    maxLines = 1,
                    softWrap = false
                )
            }
        }
    }
}
