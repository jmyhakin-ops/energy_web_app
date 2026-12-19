package com.energyapp.ui.screens.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.data.remote.models.formatExactPriceKes
import com.energyapp.ui.components.*
import com.energyapp.ui.theme.*

// Aurora Ultra tokens mapped locally for ShiftManagementScreen
private val PrimaryBlue = AuroraBlue
private val PrimaryPurple = AuroraNavy
private val AccentGreen = AuroraEmerald
private val AccentOrange = AuroraAmber
private val CardDark = AuroraCardWhite
private val TextPrimary = OnSurface
private val DarkSurface = AuroraSoftBlue

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ShiftManagementScreen(
    viewModel: ShiftManagementViewModel,
    onNavigateBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()

    val gradientBrush = Brush.verticalGradient(
        colors = listOf(AuroraBgTop, AuroraBgMid, AuroraBgBottom)
    )

    AuroraScreenCanvas {
        Scaffold(
            containerColor = Color.Transparent,
            topBar = {
                AuroraTopBanner(
                    title = "Shift Management",
                    subtitle = "${uiState.pumps.count { it.isShiftOpen }} active dispenser shifts",
                    onNavigateBack = onNavigateBack,
                    badgeText = "LIVE",
                    badgeColor = AuroraMint
                )
            }
        ) { paddingValues ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(gradientBrush)
                    .padding(paddingValues)
            ) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(20.dp),
                contentPadding = PaddingValues(vertical = 16.dp)
            ) {
                // Header Section
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = "Open New Shift",
                                style = MaterialTheme.typography.headlineSmall,
                                color = TextPrimary,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "Manage pump shifts efficiently",
                                style = MaterialTheme.typography.bodyMedium,
                                color = TextSecondary
                            )
                        }

                        // Status Badge
                        Surface(
                            shape = RoundedCornerShape(20.dp),
                            color = AccentGreen.copy(alpha = 0.2f)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .background(AccentGreen, shape = RoundedCornerShape(4.dp))
                                )
                                Text(
                                    text = "Active",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = AccentGreen,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }

                // Main Control Card
                item {
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, AuroraBorder, RoundedCornerShape(20.dp)),
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = CardDark
                        ),
                        elevation = CardDefaults.cardElevation(
                            defaultElevation = 2.dp
                        )
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(20.dp),
                            verticalArrangement = Arrangement.spacedBy(20.dp)
                        ) {
                            // Super-Ultra Forecourt Pump Selection Grid
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(34.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(Brush.linearGradient(listOf(AuroraNavy, AuroraBlue))),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        ForecourtPumpVectorGraphic(
                                            bodyColor = Color.White,
                                            accentColor = Color(0xFF67E8F9),
                                            isSelected = false,
                                            size = 20.dp
                                        )
                                    }
                                    Column {
                                        Text(
                                            text = "Select Forecourt Pump",
                                            style = MaterialTheme.typography.titleMedium,
                                            color = AuroraNavy,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                        Text(
                                            text = "${uiState.pumps.size} dispensers available",
                                            fontSize = 11.sp,
                                            color = TextSecondary
                                        )
                                    }
                                }

                                val pumpRows = uiState.pumps.chunked(3)
                                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    pumpRows.forEachIndexed { rowIdx, row ->
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                                        ) {
                                            row.forEachIndexed { colIdx, pump ->
                                                val tileSub = when {
                                                    pump.isFullyOccupied -> "A & B Active"
                                                    "A" in pump.openNozzles -> "Nozzle B Free"
                                                    "B" in pump.openNozzles -> "Nozzle A Free"
                                                    else -> "Nozzle A & B"
                                                }
                                                SuperPumpOrbTile(
                                                    pumpName = pump.pumpName,
                                                    subtitle = tileSub,
                                                    index = rowIdx * 3 + colIdx,
                                                    isSelected = uiState.selectedPump == pump,
                                                    isBusy = pump.isFullyOccupied,
                                                    onClick = { viewModel.selectPump(pump) },
                                                    modifier = Modifier.weight(1f)
                                                )
                                            }
                                            repeat(3 - row.size) {
                                                Spacer(modifier = Modifier.weight(1f))
                                            }
                                        }
                                    }
                                }
                            }

                            HorizontalDivider(color = AuroraBorder.copy(alpha = 0.7f), thickness = 1.dp)

                            // Shift Type Selection (Super-Ultra Sun / Moon Orb Cards)
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Schedule,
                                        contentDescription = null,
                                        tint = AuroraViolet,
                                        modifier = Modifier.size(20.dp)
                                    )
                                    Text(
                                        text = "Shift Type",
                                        style = MaterialTheme.typography.titleMedium,
                                        color = AuroraNavy,
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    uiState.shifts.forEach { shift ->
                                        SuperShiftTypeTile(
                                            shiftName = shift.shiftName,
                                            timeWindow = null,
                                            isSelected = uiState.selectedShift == shift,
                                            onClick = { viewModel.selectShift(shift) },
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                }
                            }

                            // Dual Automatic System Baseline vs Physical Readings & Variance
                            val b = uiState.baseline
                            val physMeter = uiState.openingMeterReading.toDoubleOrNull() ?: 0.0
                            val autoMeter = b?.autoOpeningMeter ?: 0.0
                            val meterDiff = if (b != null) physMeter - autoMeter else 0.0

                            val physDip = uiState.openingDipReading.toDoubleOrNull() ?: 0.0
                            val autoDip = b?.autoOpeningDipLiters ?: 0.0
                            val dipDiff = if (b != null) physDip - autoDip else 0.0

                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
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
                                            imageVector = Icons.Default.Speed,
                                            contentDescription = null,
                                            tint = AccentOrange,
                                            modifier = Modifier.size(20.dp)
                                        )
                                        Text(
                                            text = "Auto vs Physical Readings",
                                            style = MaterialTheme.typography.titleMedium,
                                            color = TextPrimary,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    if (uiState.isLoadingBaseline) {
                                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = PrimaryBlue)
                                    } else if (b != null) {
                                        Text(
                                            text = "↻ Sync Auto",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = PrimaryBlue,
                                            modifier = Modifier.clickable { viewModel.syncPhysicalToAuto() }
                                        )
                                    }
                                }

                                val startPumpName = uiState.selectedPump?.pumpName ?: "Pump"
                                if (b != null) {
                                    Surface(
                                        shape = RoundedCornerShape(14.dp),
                                        color = Color(0xFF071B45),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Text(
                                                text = "Tank Stock: ${String.format("%,.1f", b.autoOpeningDipLiters)} L (${b.dipAnchorLabel} + Refills ${String.format("%,.0f", b.refillsSinceAnchor)} L − Sales ${String.format("%,.0f", b.salesSinceAnchor)} L)",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = Color.White
                                            )
                                            Text(
                                                text = "Auto Meter: ${String.format("%,.2f", autoMeter)} L ($startPumpName A ${String.format("%,.1f", b.autoOpeningNozzle1)} + B ${String.format("%,.1f", b.autoOpeningNozzle2)}) • Rate: ${formatExactPriceKes(b.exactFuelPrice)}/L${b.latestRefillCode?.let { " • Refill $it" } ?: ""}",
                                                fontSize = 10.5.sp,
                                                color = Color(0xFFA7F3D0)
                                            )
                                        }
                                    }
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text("$startPumpName Nozzle A & B (Total ${uiState.openingMeterReading.ifBlank { "0" }} L)", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = TextPrimary)
                                    if (b != null) {
                                        Text(
                                            text = "Diff: ${if (meterDiff >= 0) "+" else ""}${String.format("%.2f", meterDiff)} L",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = if (kotlin.math.abs(meterDiff) < 0.01) AccentGreen else AuroraRose
                                        )
                                    }
                                }

                                val inUseA = uiState.selectedPump?.openNozzles?.contains("A") == true
                                val inUseB = uiState.selectedPump?.openNozzles?.contains("B") == true
                                val linkA = uiState.assignNozzleA && !inUseA
                                val linkB = uiState.assignNozzleB && !inUseB
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = when {
                                            inUseA -> Color(0xFFFEE2E2)
                                            linkA -> AccentGreen.copy(alpha = 0.14f)
                                            else -> DarkSurface
                                        },
                                        border = BorderStroke(
                                            1.dp,
                                            if (inUseA) AuroraRose else if (linkA) AccentGreen else Color.LightGray
                                        ),
                                        modifier = Modifier
                                            .weight(1f)
                                            .clickable(enabled = !inUseA && !uiState.isLoading) {
                                                viewModel.toggleAssignNozzle("A")
                                            }
                                    ) {
                                        Text(
                                            text = when {
                                                inUseA -> "Nozzle A IN USE"
                                                linkA -> "✓ Link Nozzle A"
                                                else -> "Nozzle A Unlinked"
                                            },
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = when {
                                                inUseA -> AuroraRose
                                                linkA -> AccentGreen
                                                else -> TextSecondary
                                            },
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                            maxLines = 1
                                        )
                                    }
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = when {
                                            inUseB -> Color(0xFFFEE2E2)
                                            linkB -> AccentGreen.copy(alpha = 0.14f)
                                            else -> DarkSurface
                                        },
                                        border = BorderStroke(
                                            1.dp,
                                            if (inUseB) AuroraRose else if (linkB) AccentGreen else Color.LightGray
                                        ),
                                        modifier = Modifier
                                            .weight(1f)
                                            .clickable(enabled = !inUseB && !uiState.isLoading) {
                                                viewModel.toggleAssignNozzle("B")
                                            }
                                    ) {
                                        Text(
                                            text = when {
                                                inUseB -> "Nozzle B IN USE"
                                                linkB -> "✓ Link Nozzle B"
                                                else -> "Nozzle B Unlinked"
                                            },
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = when {
                                                inUseB -> AuroraRose
                                                linkB -> AccentGreen
                                                else -> TextSecondary
                                            },
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp),
                                            maxLines = 1
                                        )
                                    }
                                }

                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedTextField(
                                        value = if (linkA) uiState.openingNozzle1Reading else "",
                                        onValueChange = viewModel::onOpeningNozzle1ReadingChange,
                                        modifier = Modifier.weight(1f),
                                        label = { Text("$startPumpName Nozzle A", fontSize = 10.sp, maxLines = 1) },
                                        placeholder = { Text(if (linkA) "Nozzle A Start (L)" else "Unlinked", fontSize = 11.sp, color = TextSecondary) },
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                        singleLine = true,
                                        shape = RoundedCornerShape(12.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedTextColor = TextPrimary,
                                            unfocusedTextColor = TextPrimary,
                                            focusedContainerColor = DarkSurface,
                                            unfocusedContainerColor = DarkSurface,
                                            focusedBorderColor = PrimaryBlue,
                                            unfocusedBorderColor = Color.Transparent
                                        ),
                                        enabled = !uiState.isLoading && linkA
                                    )
                                    OutlinedTextField(
                                        value = if (linkB) uiState.openingNozzle2Reading else "",
                                        onValueChange = viewModel::onOpeningNozzle2ReadingChange,
                                        modifier = Modifier.weight(1f),
                                        label = { Text("$startPumpName Nozzle B", fontSize = 10.sp, maxLines = 1) },
                                        placeholder = { Text(if (linkB) "Nozzle B Start (L)" else "Unlinked", fontSize = 11.sp, color = TextSecondary) },
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                        singleLine = true,
                                        shape = RoundedCornerShape(12.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedTextColor = TextPrimary,
                                            unfocusedTextColor = TextPrimary,
                                            focusedContainerColor = DarkSurface,
                                            unfocusedContainerColor = DarkSurface,
                                            focusedBorderColor = PrimaryBlue,
                                            unfocusedBorderColor = Color.Transparent
                                        ),
                                        enabled = !uiState.isLoading && linkB
                                    )
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text("Physical Tank Dipstick (L)", fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = TextPrimary)
                                    if (b != null) {
                                        Text(
                                            text = "Diff: ${if (dipDiff >= 0) "+" else ""}${String.format("%.2f", dipDiff)} L",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = if (kotlin.math.abs(dipDiff) < 1.0) AccentGreen else AuroraRose
                                        )
                                    }
                                }

                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedTextField(
                                        value = uiState.openingDipReading,
                                        onValueChange = viewModel::onOpeningDipReadingChange,
                                        modifier = Modifier.weight(1f),
                                        placeholder = { Text("Physical dip (L)", fontSize = 11.sp, color = TextSecondary) },
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                        singleLine = true,
                                        shape = RoundedCornerShape(12.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedTextColor = TextPrimary,
                                            unfocusedTextColor = TextPrimary,
                                            focusedContainerColor = DarkSurface,
                                            unfocusedContainerColor = DarkSurface,
                                            focusedBorderColor = AccentGreen,
                                            unfocusedBorderColor = Color.Transparent
                                        ),
                                        enabled = !uiState.isLoading
                                    )
                                    OutlinedTextField(
                                        value = uiState.openingCashFloat,
                                        onValueChange = viewModel::onOpeningCashFloatChange,
                                        modifier = Modifier.weight(1f),
                                        placeholder = { Text("Cash Float (KES)", fontSize = 11.sp, color = TextSecondary) },
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                        singleLine = true,
                                        shape = RoundedCornerShape(12.dp),
                                        colors = OutlinedTextFieldDefaults.colors(
                                            focusedTextColor = TextPrimary,
                                            unfocusedTextColor = TextPrimary,
                                            focusedContainerColor = DarkSurface,
                                            unfocusedContainerColor = DarkSurface,
                                            focusedBorderColor = PrimaryBlue,
                                            unfocusedBorderColor = Color.Transparent
                                        ),
                                        enabled = !uiState.isLoading
                                    )
                                }
                            }

                            // Open Shift Glossy Pill Button
                            AuroraPillButton(
                                text = if (uiState.isLoading) "Opening Shift..." else "Open Dispenser Shift",
                                onClick = viewModel::openShift,
                                icon = Icons.Rounded.PlayArrow,
                                enabled = !uiState.isLoading,
                                isLoading = uiState.isLoading,
                                gradientColors = listOf(AuroraNavy, AuroraEmerald),
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }

                // Active Shifts Section
                item {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Workspaces,
                            contentDescription = null,
                            tint = AccentGreen,
                            modifier = Modifier.size(24.dp)
                        )
                        Text(
                            text = "Active Shifts",
                            style = MaterialTheme.typography.headlineSmall,
                            color = TextPrimary,
                            fontWeight = FontWeight.Bold
                        )
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = AccentGreen.copy(alpha = 0.2f)
                        ) {
                            Text(
                                text = "${uiState.pumps.count { it.isShiftOpen }}",
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                style = MaterialTheme.typography.labelLarge,
                                color = AccentGreen,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }

                val activeShifts = uiState.pumps.filter { it.isShiftOpen }

                if (activeShifts.isEmpty()) {
                    item {
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = CardDark
                            )
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(32.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.EventBusy,
                                    contentDescription = null,
                                    tint = TextSecondary,
                                    modifier = Modifier.size(48.dp)
                                )
                                Text(
                                    text = "No Active Shifts",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = TextSecondary
                                )
                                Text(
                                    text = "Open a shift to get started",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TextSecondary.copy(alpha = 0.7f)
                                )
                            }
                        }
                    }
                } else {
                    items(activeShifts) { pump ->
                        val openShift = uiState.openShiftsByPumpId[pump.pumpId]
                        val isClosingThisPump = uiState.activeClosePump?.pumpId == pump.pumpId

                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = CardBackground
                            ),
                            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(48.dp)
                                                .clip(RoundedCornerShape(12.dp))
                                                .background(Success.copy(alpha = 0.1f)),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.LocalGasStation,
                                                contentDescription = null,
                                                tint = Success,
                                                modifier = Modifier.size(24.dp)
                                            )
                                        }

                                        Column {
                                            Text(
                                                text = pump.pumpName,
                                                fontSize = 16.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = OnSurface
                                            )
                                            Text(
                                                text = openShift?.let {
                                                    "Open Meter: ${String.format("%,.2f", it.openingReading)} L" +
                                                        (it.openingDipstickReading?.takeIf { d -> d > 0 }
                                                            ?.let { d -> " • Open Dip: ${String.format("%,.1f", d)} L" } ?: "")
                                                } ?: "Shift in Progress",
                                                fontSize = 11.5.sp,
                                                color = TextSecondary
                                            )
                                        }
                                    }

                                    Surface(
                                        shape = RoundedCornerShape(20.dp),
                                        color = Success.copy(alpha = 0.1f)
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(8.dp)
                                                    .background(Success, shape = RoundedCornerShape(4.dp))
                                            )
                                            Text(
                                                text = "Active",
                                                fontSize = 10.sp,
                                                color = Success,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    }
                                }

                                // Super-Ultra Aurora Close & Reconcile Section
                                if (isClosingThisPump) {
                                    Divider(color = CardBorder, thickness = 0.5.dp)
                                    AdminCloseShiftPanel(
                                        pump = pump,
                                        uiState = uiState,
                                        viewModel = viewModel
                                    )
                                } else {
                                    Button(
                                        onClick = { viewModel.prepareCloseShift(pump) },
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(12.dp),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = Error.copy(alpha = 0.1f),
                                            contentColor = Error
                                        )
                                    ) {
                                        Icon(
                                            Icons.Rounded.Stop,
                                            contentDescription = null,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text("Close & Reconcile Shift", fontWeight = FontWeight.SemiBold)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        }
    }

    if (uiState.isLoading) {
        LoadingDialog()
    }

    if (uiState.error != null) {
        ErrorDialog(
            message = uiState.error!!,
            onDismiss = viewModel::clearMessages
        )
    }

    if (uiState.successMessage != null) {
        SuccessDialog(
            message = uiState.successMessage!!,
            onDismiss = viewModel::clearMessages
        )
    }
}

@Composable
private fun AdminCloseShiftPanel(
    pump: Pump,
    uiState: ShiftManagementUiState,
    viewModel: ShiftManagementViewModel
) {
    val shift = uiState.activeCloseShift
    val cb = uiState.closeBaseline
    val openMeter = shift?.openingReading ?: 0.0
    val physicalMeter = uiState.closingMeterReading.toDoubleOrNull() ?: openMeter
    val meterSold = maxOf(0.0, physicalMeter - openMeter)
    val posLiters = cb?.posRecordedLiters ?: 0.0
    val autoCloseMeter = cb?.autoClosingMeter ?: (openMeter + posLiters)
    val meterDiffFromAuto = physicalMeter - autoCloseMeter
    val meterVsPos = meterSold - posLiters

    val openDip = shift?.openingDipstickReading ?: 0.0
    val midRefills = cb?.midShiftRefillsLiters ?: 0.0
    val exactRate = cb?.exactFuelPrice ?: (shift?.fuelPricePerLiter ?: 0.0)
    val rttLitersVal = uiState.closingRttLiters.toDoubleOrNull() ?: (cb?.rttLiters ?: 0.0)
    val rttTankBack = cb?.rttReturnToTankLiters?.takeIf { it > 0.0 } ?: rttLitersVal
    val rttAmountVal = rttLitersVal * exactRate
    val expectedCloseDip = if (openDip > 0.0 || midRefills > 0.0) {
        maxOf(0.0, openDip + midRefills - meterSold + rttTankBack)
    } else (cb?.expectedClosingDipLiters ?: 0.0)
    val physicalDip = uiState.closingDipReading.toDoubleOrNull()
    val tankVarLiters = if (physicalDip != null && (openDip > 0.0 || midRefills > 0.0)) {
        physicalDip - expectedCloseDip
    } else 0.0

    val autoCloseFloat = shift?.openingCashFloat ?: 0.0
    val physicalCloseFloat = uiState.closingCashFloat.toDoubleOrNull() ?: autoCloseFloat
    val floatDiff = physicalCloseFloat - autoCloseFloat

    val posTotalSales = cb?.posTotalAmount ?: 0.0
    val grossSalesVal = uiState.closingTotalSales.toDoubleOrNull()
        ?: ((cb?.posTotalAmount ?: (meterSold * exactRate)) + rttAmountVal)
    val netSalesAfterRtt = maxOf(0.0, grossSalesVal - rttAmountVal)
    val salesVsPosDiff = netSalesAfterRtt - posTotalSales
    val mpesaSales = cb?.mpesaSales ?: 0.0
    val creditSales = cb?.creditSales ?: 0.0
    val expensesVal = uiState.closingExpenses.toDoubleOrNull() ?: 0.0
    val expectedCash = maxOf(0.0, netSalesAfterRtt - mpesaSales - creditSales - expensesVal)
    val physicalCash = uiState.closingAmountReceived.toDoubleOrNull() ?: expectedCash
    val cashVar = physicalCash - expectedCash

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedTextColor = TextPrimary,
        unfocusedTextColor = TextPrimary,
        focusedContainerColor = DarkSurface,
        unfocusedContainerColor = DarkSurface,
        focusedBorderColor = PrimaryBlue,
        unfocusedBorderColor = Color.Transparent
    )

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Close & Reconcile Shift",
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = OnSurface
            )
            if (cb != null) {
                Text(
                    text = "↻ Sync Auto",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = PrimaryBlue,
                    modifier = Modifier.clickable { viewModel.syncClosePhysicalToExpected() }
                )
            }
        }

        if (uiState.isLoadingCloseBaseline) {
            LinearProgressIndicator(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp)),
                color = PrimaryBlue
            )
        }

        if (cb != null) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color(0xFF071B45),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "Auto Meter: ${String.format("%,.2f", cb.autoClosingMeter)} L • POS Sold: ${String.format("%,.2f", cb.posRecordedLiters)} L (${cb.posSalesCount} tx)",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Color.White
                    )
                    Text(
                        text = "Expected Dip: ${String.format("%,.1f", expectedCloseDip)} L (Open ${String.format("%,.0f", openDip)} + Refills ${String.format("%,.0f", midRefills)} − Meter ${String.format("%,.1f", meterSold)})",
                        fontSize = 10.5.sp,
                        color = Color(0xFFBFDBFE)
                    )
                    Text(
                        text = "POS KES ${String.format("%,.0f", cb.posTotalAmount)} (M-Pesa ${String.format("%,.0f", cb.mpesaSales)} • Credit ${String.format("%,.0f", cb.creditSales)}) • Rate ${formatExactPriceKes(cb.exactFuelPrice)}/L${cb.latestMidShiftRefillCode?.let { " • Refill $it" } ?: ""}",
                        fontSize = 10.5.sp,
                        color = Color(0xFFA7F3D0)
                    )
                }
            }
        }

        // Physical Dual-Nozzle Closing Meters + Auto vs Physical Diff
        val openN1 = cb?.openingNozzle1 ?: openMeter
        val openN2 = cb?.openingNozzle2 ?: 0.0
        val n1Sold = maxOf(0.0, (uiState.closingNozzle1Reading.toDoubleOrNull() ?: openN1) - openN1)
        val n2Sold = maxOf(0.0, (uiState.closingNozzle2Reading.toDoubleOrNull() ?: openN2) - openN2)
        ShiftCloseDiffHeader(
            label = "${pump.pumpName} Nozzle A & B Close (Sold ${String.format("%,.2f", meterSold)} L)",
            diffLabel = "Meter Diff: ${if (meterDiffFromAuto >= 0) "+" else ""}${String.format("%.2f", meterDiffFromAuto)} L • vs POS: ${if (meterVsPos >= 0) "+" else ""}${String.format("%.2f", meterVsPos)} L",
            isHealthy = kotlin.math.abs(meterDiffFromAuto) < 0.01 && kotlin.math.abs(meterVsPos) < 0.5
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = uiState.closingNozzle1Reading,
                onValueChange = viewModel::onClosingNozzle1ReadingChange,
                modifier = Modifier.weight(1f),
                label = { Text("${pump.pumpName} Nozzle A (${String.format("%.1f", n1Sold)} L)", fontSize = 10.sp, maxLines = 1) },
                placeholder = { Text("Nozzle A Close", fontSize = 11.sp, color = TextSecondary) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors,
                enabled = !uiState.isLoading
            )
            OutlinedTextField(
                value = uiState.closingNozzle2Reading,
                onValueChange = viewModel::onClosingNozzle2ReadingChange,
                modifier = Modifier.weight(1f),
                label = { Text("${pump.pumpName} Nozzle B (${String.format("%.1f", n2Sold)} L)", fontSize = 10.sp, maxLines = 1) },
                placeholder = { Text("Nozzle B Close", fontSize = 11.sp, color = TextSecondary) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors,
                enabled = !uiState.isLoading
            )
        }
        Text(
            text = "Combined Close Meter (${pump.pumpName} A + B): ${uiState.closingMeterReading.ifBlank { "0" }} L",
            fontSize = 10.5.sp,
            fontWeight = FontWeight.SemiBold,
            color = TextSecondary
        )

        // Physical Closing Dipstick + Float Diffs
        ShiftCloseDiffHeader(
            label = "Close Dipstick & Float (Open ${String.format("%,.0f", autoCloseFloat)})",
            diffLabel = buildString {
                if (physicalDip != null && (openDip > 0.0 || midRefills > 0.0)) {
                    append("Tank: ${if (tankVarLiters >= 0) "+" else ""}${String.format("%.2f", tankVarLiters)} L")
                }
                if (kotlin.math.abs(floatDiff) >= 1.0) {
                    if (isNotEmpty()) append(" • ")
                    append("Float: ${if (floatDiff >= 0) "+" else ""}${String.format("%.0f", floatDiff)}")
                }
            }.ifBlank { "Exact Dip & Float Match" },
            isHealthy = kotlin.math.abs(tankVarLiters) < 2.0 && kotlin.math.abs(floatDiff) < 1.0
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = uiState.closingDipReading,
                onValueChange = viewModel::onClosingDipReadingChange,
                modifier = Modifier.weight(1f),
                placeholder = { Text("Closing Dip (L)", fontSize = 11.sp, color = TextSecondary) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors,
                enabled = !uiState.isLoading
            )
            OutlinedTextField(
                value = uiState.closingCashFloat,
                onValueChange = viewModel::onClosingCashFloatChange,
                modifier = Modifier.weight(1f),
                placeholder = { Text("Close Float (KES)", fontSize = 11.sp, color = TextSecondary) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors,
                enabled = !uiState.isLoading
            )
        }

        // Physical Total Sales + Diff vs Auto POS & Expenses
        ShiftCloseDiffHeader(
            label = "Declared Total Sales & Expenses",
            diffLabel = if (posTotalSales > 0.0) {
                "Sales vs POS: ${if (salesVsPosDiff >= 0) "+" else ""}KES ${String.format("%,.0f", salesVsPosDiff)}"
            } else null,
            isHealthy = kotlin.math.abs(salesVsPosDiff) < 1.0
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = uiState.closingTotalSales,
                onValueChange = viewModel::onClosingTotalSalesChange,
                modifier = Modifier.weight(1f),
                label = { Text("Total Sales (KES)", fontSize = 10.5.sp) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors,
                enabled = !uiState.isLoading
            )
            OutlinedTextField(
                value = uiState.closingExpenses,
                onValueChange = viewModel::onClosingExpensesChange,
                modifier = Modifier.weight(1f),
                label = { Text("Expenses (KES)", fontSize = 10.5.sp) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors,
                enabled = !uiState.isLoading
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = uiState.closingRttLiters,
                onValueChange = viewModel::onClosingRttLitersChange,
                modifier = Modifier.weight(1f),
                label = { Text("Return Fuel RTT (L)", fontSize = 10.5.sp) },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                colors = fieldColors,
                enabled = !uiState.isLoading
            )
            Text(
                text = "RTT Offset: −${formatExactPriceKes(rttAmountVal)}",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Color(0xFFEA580C),
                modifier = Modifier.weight(1f)
            )
        }

        // Cash Handed In + Match Expected + Cash Variance
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Cash Handed In (Exp: KES ${String.format("%,.0f", expectedCash)})",
                fontSize = 11.5.sp,
                fontWeight = FontWeight.SemiBold,
                color = TextPrimary
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = "Match",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = PrimaryBlue,
                    modifier = Modifier.clickable { viewModel.matchCloseExpectedCash() }
                )
                Text(
                    text = "${if (cashVar >= 0) "+" else ""}KES ${String.format("%,.0f", cashVar)}",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (kotlin.math.abs(cashVar) < 1.0) AccentGreen else AuroraRose
                )
            }
        }
        OutlinedTextField(
            value = uiState.closingAmountReceived,
            onValueChange = viewModel::onClosingAmountReceivedChange,
            modifier = Modifier.fillMaxWidth(),
            placeholder = { Text("Physical cash handed in (KES)", fontSize = 12.sp, color = TextSecondary) },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            singleLine = true,
            shape = RoundedCornerShape(12.dp),
            colors = fieldColors,
            enabled = !uiState.isLoading
        )

        OutlinedTextField(
            value = uiState.closeAuditNote,
            onValueChange = viewModel::onCloseAuditNoteChange,
            modifier = Modifier.fillMaxWidth(),
            placeholder = { Text("Handover / variance remark (optional)", fontSize = 11.5.sp, color = TextSecondary) },
            singleLine = true,
            shape = RoundedCornerShape(12.dp),
            colors = fieldColors,
            enabled = !uiState.isLoading
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            OutlinedButton(
                onClick = viewModel::dismissCloseShift,
                modifier = Modifier.weight(0.9f),
                shape = RoundedCornerShape(12.dp),
                enabled = !uiState.isLoading
            ) {
                Text("Cancel")
            }
            AuroraPillButton(
                text = if (uiState.isLoading) "Closing..." else "Confirm Close",
                onClick = { pump.pumpShiftId?.let { viewModel.closeShift(it) } },
                icon = Icons.Rounded.Stop,
                enabled = !uiState.isLoading && uiState.closingMeterReading.isNotBlank() && pump.pumpShiftId != null,
                isLoading = uiState.isLoading,
                gradientColors = listOf(AuroraNavy, AuroraRose),
                modifier = Modifier.weight(1.4f)
            )
        }
    }
}

@Composable
private fun ShiftCloseDiffHeader(
    label: String,
    diffLabel: String?,
    isHealthy: Boolean
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, fontSize = 11.5.sp, fontWeight = FontWeight.SemiBold, color = TextPrimary)
        if (!diffLabel.isNullOrBlank()) {
            Text(
                text = diffLabel,
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = if (isHealthy) AccentGreen else AuroraRose
            )
        }
    }
}