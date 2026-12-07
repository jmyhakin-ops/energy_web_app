package com.energyapp.ui.screens.admin

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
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
                                                SuperPumpOrbTile(
                                                    pumpName = pump.pumpName,
                                                    index = rowIdx * 3 + colIdx,
                                                    isSelected = uiState.selectedPump == pump,
                                                    isBusy = pump.isShiftOpen,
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

                            // Meter Reading Input
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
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
                                        text = "Opening Reading",
                                        style = MaterialTheme.typography.titleMedium,
                                        color = TextPrimary,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }

                                OutlinedTextField(
                                    value = uiState.openingMeterReading,
                                    onValueChange = viewModel::onOpeningMeterReadingChange,
                                    modifier = Modifier.fillMaxWidth(),
                                    placeholder = {
                                        Text(
                                            "Enter meter reading",
                                            color = TextSecondary
                                        )
                                    },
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
                        var showCloseDialog by remember { mutableStateOf(false) }
                        var closingReading by remember { mutableStateOf("") }
                        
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
                                                text = "Shift in Progress",
                                                fontSize = 12.sp,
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

                                // Close Shift Section
                                if (showCloseDialog) {
                                    Divider(color = CardBorder, thickness = 0.5.dp)
                                    
                                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Text(
                                            text = "Close Shift",
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = OnSurface
                                        )
                                        OutlinedTextField(
                                            value = closingReading,
                                            onValueChange = { 
                                                closingReading = it
                                                viewModel.onClosingMeterReadingChange(it)
                                            },
                                            label = { Text("Closing Meter Reading", fontSize = 12.sp) },
                                            placeholder = { Text("Enter closing reading", fontSize = 12.sp) },
                                            modifier = Modifier.fillMaxWidth(),
                                            shape = RoundedCornerShape(12.dp),
                                            colors = OutlinedTextFieldDefaults.colors(
                                                focusedBorderColor = LightPrimary,
                                                unfocusedBorderColor = CardBorder
                                            ),
                                            singleLine = true
                                        )
                                        
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            OutlinedButton(
                                                onClick = { showCloseDialog = false },
                                                modifier = Modifier.weight(1f),
                                                shape = RoundedCornerShape(12.dp)
                                            ) {
                                                Text("Cancel")
                                            }
                                            Button(
                                                onClick = {
                                                    pump.pumpShiftId?.let { viewModel.closeShift(it) }
                                                    showCloseDialog = false
                                                },
                                                modifier = Modifier.weight(1f),
                                                shape = RoundedCornerShape(12.dp),
                                                colors = ButtonDefaults.buttonColors(containerColor = Error),
                                                enabled = closingReading.isNotEmpty()
                                            ) {
                                                Icon(
                                                    Icons.Rounded.Stop,
                                                    contentDescription = null,
                                                    modifier = Modifier.size(18.dp)
                                                )
                                                Spacer(modifier = Modifier.width(4.dp))
                                                Text("Close Shift")
                                            }
                                        }
                                    }
                                } else {
                                    Button(
                                        onClick = { showCloseDialog = true },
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
                                        Text("Close This Shift", fontWeight = FontWeight.Medium)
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