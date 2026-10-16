package com.energyapp.ui.screens.attendant

import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.energyapp.data.remote.models.*
import com.energyapp.ui.theme.*
import java.text.SimpleDateFormat
import java.util.*

/**
 * Attendant Dashboard Screen
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttendantDashboardScreen(
    fullName: String,
    viewModel: AttendantDashboardViewModel,
    onNavigateToSales: () -> Unit,
    onNavigateToShiftDetails: () -> Unit,
    onLogout: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    
    LaunchedEffect(Unit) {
        viewModel.refresh()
    }
    val currentTime = remember { 
        SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date()) 
    }
    val currentDate = remember { 
        SimpleDateFormat("EEEE, dd MMM yyyy", Locale.getDefault()).format(Date()) 
    }

    // Show success/error snackbar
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

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(LightBackground)
    ) {
        Scaffold(
            snackbarHost = { SnackbarHost(snackbarHostState) },
            topBar = {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            brush = Brush.horizontalGradient(
                                colors = listOf(
                                    Color(0xFF06B6D4),
                                    Color(0xFF0EA5E9),
                                    Color(0xFF06D6A6)
                                )
                            )
                        )
                        .statusBarsPadding()
                        .padding(horizontal = 20.dp, vertical = 16.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(52.dp)
                                    .clip(CircleShape)
                                    .background(Color.White.copy(alpha = 0.2f))
                                    .border(2.dp, Color.White.copy(alpha = 0.5f), CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(text = "⛽", fontSize = 24.sp)
                            }
                            Column {
                                Text(
                                    text = "Welcome, Pump Attendant",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Normal,
                                    color = Color.White.copy(alpha = 0.85f)
                                )
                                Text(
                                    text = fullName,
                                    fontSize = 20.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                            }
                        }
                        Box(
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(Color.White.copy(alpha = 0.2f))
                                .border(1.dp, Color.White.copy(alpha = 0.3f), CircleShape)
                                .clickable { onLogout() },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Rounded.ExitToApp,
                                contentDescription = "Logout",
                                tint = Color.White,
                                modifier = Modifier.size(24.dp)
                            )
                        }
                    }
                }
            },
            containerColor = LightBackground
        ) { paddingValues ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .verticalScroll(rememberScrollState())
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(20.dp)
            ) {
                // =============== SHIFT STATUS CARD (MULTI-PUMP) ===============
                ShiftStatusCard(
                    activeShifts = uiState.activeShifts,
                    pumps = uiState.pumps,
                    stationName = uiState.assignedStationName,
                    currentDate = currentDate,
                    currentTime = currentTime,
                    onStartShift = { viewModel.showStartShiftDialog() },
                    onCloseShiftForPump = { pumpShift -> viewModel.showCloseShiftDialogForPump(pumpShift) }
                )
                
                // =============== MAIN ACTION - RECORD SALE ===============
                ModernRecordSaleCard(onClick = onNavigateToSales)
                
                // =============== TODAY's SALES ===============
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    ModernSalesSummaryCard(
                        title = "M-Pesa", amount = uiState.totalMpesaSales, icon = "📱",
                        gradientColors = listOf(Color(0xFF22C55E), Color(0xFF10B981)),
                        modifier = Modifier.weight(1f)
                    )
                    ModernSalesSummaryCard(
                        title = "Cash", amount = uiState.totalCashSales, icon = "💵",
                        gradientColors = listOf(Color(0xFFF59E0B), Color(0xFFD97706)),
                        modifier = Modifier.weight(1f)
                    )
                    ModernSalesSummaryCard(
                        title = "Credit", amount = uiState.totalCreditSales, icon = "🏢",
                        gradientColors = listOf(Color(0xFF7C3AED), Color(0xFF9333EA)),
                        modifier = Modifier.weight(1f)
                    )
                }
                
                // =============== QUICK ACTIONS ===============
                Text(
                    text = "Quick Actions",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = OnSurface,
                    modifier = Modifier.padding(top = 8.dp)
                )
                
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    ModernAttendantActionCard(
                        title = "My Shift", subtitle = "View details",
                        icon = Icons.Rounded.Schedule,
                        gradientColors = listOf(Color(0xFF8B5CF6), Color(0xFFA855F7)),
                        modifier = Modifier.weight(1f),
                        onClick = onNavigateToShiftDetails
                    )
                    ModernAttendantActionCard(
                        title = "Profile", subtitle = "My account",
                        icon = Icons.Rounded.Person,
                        gradientColors = listOf(Color(0xFFF59E0B), Color(0xFFFBBF24)),
                        modifier = Modifier.weight(1f),
                        onClick = { }
                    )
                }
                
                ModernPumpStatusCard()
                ModernTipsCard()
                Spacer(modifier = Modifier.height(20.dp))
            }
        }

        // =============== START SHIFT DIALOG ===============
        if (uiState.showStartShiftDialog) {
            StartShiftDialog(
                pumps = uiState.availablePumpsForNewShift,
                shifts = uiState.shifts,
                selectedPumpId = uiState.selectedPumpId,
                selectedShiftId = uiState.selectedShiftId,
                openingReading = uiState.openingReading,
                openingSalesReading = uiState.openingSalesReading,
                openingDipReading = uiState.openingDipReading,
                customHour = uiState.customOpeningHour,
                customMinute = uiState.customOpeningMinute,
                isLoading = uiState.isShiftLoading,
                onPumpSelected = { viewModel.updateSelectedPump(it) },
                onShiftSelected = { viewModel.updateSelectedShift(it) },
                onReadingChanged = { viewModel.updateOpeningReading(it) },
                onSalesReadingChanged = { viewModel.updateOpeningSalesReading(it) },
                onDipReadingChanged = { viewModel.updateOpeningDipReading(it) },
                onTimeChanged = { h, m -> viewModel.updateCustomOpeningTime(h, m) },
                onStart = { viewModel.startShift() },
                onDismiss = { viewModel.hideStartShiftDialog() }
            )
        }

        // =============== CLOSE SHIFT DIALOG ===============
        if (uiState.showCloseShiftDialog && uiState.selectedPumpShiftToClose != null) {
            val pumpName = uiState.pumps.find { it.pumpId == uiState.selectedPumpShiftToClose!!.pumpId }?.pumpName ?: "Pump"
            CloseShiftDialog(
                activeShift = uiState.selectedPumpShiftToClose!!,
                pumpName = pumpName,
                closingReading = uiState.closingReading,
                closingSalesReading = uiState.closingSalesReading,
                closingDipReading = uiState.closingDipReading,
                totalSalesAmount = uiState.totalSalesAmount,
                amountReceived = uiState.amountReceived,
                shiftExpenses = uiState.shiftExpenses,
                customHour = uiState.customClosingHour,
                customMinute = uiState.customClosingMinute,
                mpesaSales = uiState.shiftMpesaSales,
                creditSales = uiState.shiftCreditSales,
                cashSales = uiState.shiftCashSales,
                isLoadingSales = uiState.isLoadingShiftSales,
                isLoading = uiState.isShiftLoading,
                onClosingReadingChanged = { viewModel.updateClosingReading(it) },
                onClosingSalesReadingChanged = { viewModel.updateClosingSalesReading(it) },
                onClosingDipReadingChanged = { viewModel.updateClosingDipReading(it) },
                onTotalSalesChanged = { viewModel.updateTotalSalesAmount(it) },
                onAmountReceivedChanged = { viewModel.updateAmountReceived(it) },
                onExpensesChanged = { viewModel.updateShiftExpenses(it) },
                onTimeChanged = { h, m -> viewModel.updateCustomClosingTime(h, m) },
                onClose = { viewModel.closeShift() },
                onDismiss = { viewModel.hideCloseShiftDialog() }
            )
        }
    }
}

// ==================== MULTI-PUMP SHIFT STATUS CARD ====================
@Composable
fun ShiftStatusCard(
    activeShifts: List<PumpShiftResponse>,
    pumps: List<PumpResponse>,
    stationName: String,
    currentDate: String,
    currentTime: String,
    onStartShift: () -> Unit,
    onCloseShiftForPump: (PumpShiftResponse) -> Unit
) {
    val hasActiveShifts = activeShifts.isNotEmpty()
    
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(12.dp, RoundedCornerShape(20.dp), spotColor = if (hasActiveShifts) Color(0xFF22C55E).copy(alpha = 0.15f) else Color(0xFFF59E0B).copy(alpha = 0.15f)),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(
                    brush = Brush.linearGradient(
                        colors = if (hasActiveShifts) listOf(
                            Color(0xFF22C55E).copy(alpha = 0.08f),
                            Color(0xFF10B981).copy(alpha = 0.05f)
                        ) else listOf(
                            Color(0xFFF59E0B).copy(alpha = 0.08f),
                            Color(0xFFEF4444).copy(alpha = 0.05f)
                        )
                    )
                )
                .padding(20.dp)
        ) {
            // Header: Station name, date, time
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (stationName.isNotEmpty()) {
                        Text(
                            text = "📍 $stationName",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFF6B7280)
                        )
                    }
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(10.dp)
                                .clip(CircleShape)
                                .background(if (hasActiveShifts) Color(0xFF22C55E) else Color(0xFFF59E0B))
                        )
                        Text(
                            text = if (hasActiveShifts) "${activeShifts.size} Active Shift(s)" else "No Active Shifts",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (hasActiveShifts) Color(0xFF22C55E) else Color(0xFFF59E0B)
                        )
                    }
                    Text(text = "$currentDate  •  $currentTime", fontSize = 13.sp, color = TextSecondary)
                }
                Box(
                    modifier = Modifier
                        .size(52.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(
                            brush = Brush.linearGradient(
                                colors = if (hasActiveShifts) listOf(Color(0xFF22C55E), Color(0xFF10B981))
                                else listOf(Color(0xFFF59E0B), Color(0xFFEF4444))
                            )
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        if (hasActiveShifts) Icons.Rounded.AccessTime else Icons.Rounded.PlayArrow,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(28.dp)
                    )
                }
            }
            
            // Active pump shifts list
            if (hasActiveShifts) {
                Spacer(modifier = Modifier.height(12.dp))
                activeShifts.forEach { shift ->
                    val pumpName = pumps.find { it.pumpId == shift.pumpId }?.pumpName ?: "Pump ${shift.pumpId}"
                    val durationMs = System.currentTimeMillis() - try {
                        SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply {
                            timeZone = TimeZone.getTimeZone("UTC")
                        }.parse(shift.openingTime.take(19))?.time ?: 0L
                    } catch (e: Exception) { 0L }
                    val hours = (durationMs / (1000 * 60 * 60)).toInt()
                    val minutes = ((durationMs % (1000 * 60 * 60)) / (1000 * 60)).toInt()

                    Card(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(containerColor = Color.White)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                Icon(Icons.Rounded.LocalGasStation, null, tint = Color(0xFF22C55E), modifier = Modifier.size(24.dp))
                                Column {
                                    Text(pumpName, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                    Text("Reading: ${String.format("%,.2f", shift.openingReading)}  •  ${hours}h ${minutes}m", fontSize = 11.sp, color = Color.Gray)
                                }
                            }
                            Button(
                                onClick = { onCloseShiftForPump(shift) },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEF4444)),
                                contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                modifier = Modifier.height(34.dp)
                            ) {
                                Icon(Icons.Rounded.Stop, null, modifier = Modifier.size(14.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Close", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
            }
            
            Spacer(modifier = Modifier.height(8.dp))
            
            // Start Shift button (for remaining pumps)
            val activePumpIds = activeShifts.map { it.pumpId }.toSet()
            val availablePumps = pumps.filter { it.pumpId !in activePumpIds }
            if (availablePumps.isNotEmpty()) {
                Button(
                    onClick = onStartShift,
                    modifier = Modifier.fillMaxWidth().height(44.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF22C55E))
                ) {
                    Icon(Icons.Rounded.PlayArrow, null, modifier = Modifier.size(20.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "Start Shift (${availablePumps.size} pump${if (availablePumps.size > 1) "s" else ""} available)",
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp
                    )
                }
            } else if (pumps.isNotEmpty()) {
                Text(
                    text = "✅ All ${pumps.size} pumps have active shifts",
                    fontSize = 13.sp, fontWeight = FontWeight.Medium,
                    color = Color(0xFF22C55E),
                    modifier = Modifier.fillMaxWidth(),
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}

// ==================== START SHIFT DIALOG ====================
@Composable
fun StartShiftDialog(
    pumps: List<PumpResponse>,
    shifts: List<ShiftResponse>,
    selectedPumpId: Int,
    selectedShiftId: Int,
    openingReading: String,
    openingSalesReading: String = "",
    openingDipReading: String = "",
    customHour: Int,
    customMinute: Int,
    isLoading: Boolean,
    onPumpSelected: (Int) -> Unit,
    onShiftSelected: (Int) -> Unit,
    onReadingChanged: (String) -> Unit,
    onSalesReadingChanged: (String) -> Unit = {},
    onDipReadingChanged: (String) -> Unit = {},
    onTimeChanged: (Int, Int) -> Unit,
    onStart: () -> Unit,
    onDismiss: () -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
        ) {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                // Header
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            brush = Brush.linearGradient(
                                colors = listOf(Color(0xFF22C55E), Color(0xFF10B981))
                            )
                        )
                        .padding(20.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Icon(Icons.Rounded.PlayArrow, null, tint = Color.White, modifier = Modifier.size(28.dp))
                            Column {
                                Text("Start New Shift", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 20.sp)
                                Text("Select pump and shift type", color = Color.White.copy(alpha = 0.8f), fontSize = 13.sp)
                            }
                        }
                        IconButton(onClick = onDismiss) {
                            Icon(Icons.Rounded.Close, null, tint = Color.White)
                        }
                    }
                }
                
                Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    // Shift Type Selection
                    Text("Shift Type", fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Color.Gray)
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        for (shift in shifts) {
                            val isNight = shift.shiftName.lowercase().contains("night")
                            val isSelected = selectedShiftId == shift.shiftId
                            Card(
                                modifier = Modifier
                                    .weight(1f)
                                    .clickable { onShiftSelected(shift.shiftId) },
                                shape = RoundedCornerShape(14.dp),
                                border = if (isSelected) androidx.compose.foundation.BorderStroke(
                                    2.dp, if (isNight) Color(0xFF4F46E5) else Color(0xFFF59E0B)
                                ) else null,
                                colors = CardDefaults.cardColors(
                                    containerColor = if (isSelected)
                                        (if (isNight) Color(0xFF4F46E5) else Color(0xFFF59E0B)).copy(alpha = 0.1f)
                                    else Color(0xFFF5F5F5)
                                )
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Icon(
                                        if (isNight) Icons.Rounded.DarkMode else Icons.Rounded.WbSunny,
                                        null,
                                        tint = if (isSelected) (if (isNight) Color(0xFF4F46E5) else Color(0xFFF59E0B)) else Color.Gray,
                                        modifier = Modifier.size(28.dp)
                                    )
                                    Text(shift.shiftName, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                                    Text("${shift.startTime} - ${shift.endTime}", fontSize = 11.sp, color = Color.Gray)
                                }
                            }
                        }
                    }
                    
                    // Pump Selection
                    Text("Select Pump", fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Color.Gray)
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        val rows: List<List<PumpResponse>> = pumps.chunked(3)
                        for (row in rows) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                for (pump in row) {
                                    val isSelected = selectedPumpId == pump.pumpId
                                    Card(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clickable { onPumpSelected(pump.pumpId) },
                                        shape = RoundedCornerShape(12.dp),
                                        colors = CardDefaults.cardColors(
                                            containerColor = if (isSelected) Color(0xFF22C55E).copy(alpha = 0.1f) else Color(0xFFF5F5F5)
                                        )
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(12.dp),
                                            horizontalAlignment = Alignment.CenterHorizontally
                                        ) {
                                            Icon(
                                                Icons.Rounded.LocalGasStation, null,
                                                tint = if (isSelected) Color(0xFF22C55E) else Color.Gray,
                                                modifier = Modifier.size(24.dp)
                                            )
                                            Text(pump.pumpName, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                        }
                                    }
                                }
                                // Fill remaining space
                                repeat(3 - row.size) {
                                    Spacer(modifier = Modifier.weight(1f))
                                }
                            }
                        }
                    }
                    
                    // Opening Meter Readings — Litres + Sales
                    Text("📊 Opening Meter Readings", fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Color.Gray)
                    OutlinedTextField(
                        value = openingReading,
                        onValueChange = onReadingChanged,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Litres Meter Reading") },
                        placeholder = { Text("0.00") },
                        leadingIcon = { Icon(Icons.Rounded.WaterDrop, null, modifier = Modifier.size(18.dp)) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        shape = RoundedCornerShape(14.dp),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = openingSalesReading,
                        onValueChange = onSalesReadingChanged,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Opening Sales Amount (KES from pump display)") },
                        placeholder = { Text("0.00") },
                        leadingIcon = { Icon(Icons.Rounded.AttachMoney, null, modifier = Modifier.size(18.dp)) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        shape = RoundedCornerShape(14.dp),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = openingDipReading,
                        onValueChange = onDipReadingChanged,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("🛢️ Dip Reading (Tank Level in Litres)") },
                        placeholder = { Text("0.00") },
                        leadingIcon = { Icon(Icons.Rounded.Opacity, null, modifier = Modifier.size(18.dp)) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        shape = RoundedCornerShape(14.dp),
                        singleLine = true
                    )

                    // Custom Opening Time Picker
                    Text("⏰ Opening Time", fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = Color.Gray)
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                android.app.TimePickerDialog(
                                    context,
                                    { _, h, m -> onTimeChanged(h, m) },
                                    customHour.coerceAtLeast(0),
                                    customMinute.coerceAtLeast(0),
                                    false
                                ).show()
                            },
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = Color(0xFFF0FDF4)),
                        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFBBF7D0))
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(Icons.Rounded.Schedule, null, tint = Color(0xFF22C55E), modifier = Modifier.size(22.dp))
                                Column {
                                    Text("Tap to change time", fontSize = 11.sp, color = Color.Gray)
                                    val h = customHour.coerceAtLeast(0)
                                    val m = customMinute.coerceAtLeast(0)
                                    val ampm = if (h < 12) "AM" else "PM"
                                    val h12 = if (h == 0) 12 else if (h > 12) h - 12 else h
                                    Text("${h12}:${m.toString().padStart(2, '0')} $ampm", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color(0xFF166534))
                                }
                            }
                            Icon(Icons.Rounded.Edit, null, tint = Color(0xFF22C55E), modifier = Modifier.size(18.dp))
                        }
                    }
                    
                    // Actions
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(
                            onClick = onDismiss,
                            modifier = Modifier.weight(1f).height(50.dp),
                            shape = RoundedCornerShape(14.dp)
                        ) { Text("Cancel") }
                        Button(
                            onClick = onStart,
                            modifier = Modifier.weight(1f).height(50.dp),
                            shape = RoundedCornerShape(14.dp),
                            enabled = !isLoading,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF22C55E))
                        ) {
                            if (isLoading) {
                                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                            } else {
                                Icon(Icons.Rounded.PlayArrow, null, modifier = Modifier.size(20.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Start Shift", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
    }
}

// ==================== CLOSE SHIFT DIALOG ====================
@Composable
fun CloseShiftDialog(
    activeShift: PumpShiftResponse,
    pumpName: String = "Pump",
    closingReading: String,
    closingSalesReading: String = "",
    closingDipReading: String = "",
    totalSalesAmount: String,
    amountReceived: String,
    shiftExpenses: String,
    customHour: Int,
    customMinute: Int,
    mpesaSales: Double,
    creditSales: Double,
    cashSales: Double = 0.0,
    isLoadingSales: Boolean,
    isLoading: Boolean,
    onClosingReadingChanged: (String) -> Unit,
    onClosingSalesReadingChanged: (String) -> Unit = {},
    onClosingDipReadingChanged: (String) -> Unit = {},
    onTotalSalesChanged: (String) -> Unit,
    onAmountReceivedChanged: (String) -> Unit,
    onExpensesChanged: (String) -> Unit,
    onTimeChanged: (Int, Int) -> Unit,
    onClose: () -> Unit,
    onDismiss: () -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val totalSalesVal = totalSalesAmount.toDoubleOrNull() ?: 0.0
    val expensesVal = shiftExpenses.toDoubleOrNull() ?: 0.0
    val closingReadingVal = closingReading.toDoubleOrNull() ?: activeShift.openingReading
    val totalLiters = maxOf(0.0, closingReadingVal - activeShift.openingReading)
    
    // Duration
    val durationMs = System.currentTimeMillis() - try {
        SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }.parse(activeShift.openingTime.take(19))?.time ?: 0L
    } catch (e: Exception) { 0L }
    val hours = (durationMs / (1000 * 60 * 60)).toInt()
    val minutes = ((durationMs % (1000 * 60 * 60)) / (1000 * 60)).toInt()

    // Variance
    val amountReceivedVal = amountReceived.toDoubleOrNull() ?: 0.0
    val variance = amountReceivedVal - cashSales
    
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
        ) {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                // Header
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            brush = Brush.linearGradient(
                                colors = listOf(Color(0xFFEF4444), Color(0xFFDC2626))
                            )
                        )
                        .padding(20.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Icon(Icons.Rounded.Stop, null, tint = Color.White, modifier = Modifier.size(28.dp))
                            Column {
                                Text("Close $pumpName", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 20.sp)
                                Text("Duration: ${hours}h ${minutes}m", color = Color.White.copy(alpha = 0.8f), fontSize = 13.sp)
                            }
                        }
                        IconButton(onClick = onDismiss) {
                            Icon(Icons.Rounded.Close, null, tint = Color.White)
                        }
                    }
                }
                
                Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    
                    // Meter Readings
                    // 📊 Meter Readings
                    Text("📊 Meter Readings", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = OnSurface)
                    // Opening info (read-only)
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(containerColor = Color(0xFFF5F5F5))
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column {
                                Text("Opening Litres", fontSize = 11.sp, color = Color.Gray)
                                Text(String.format("%,.2f L", activeShift.openingReading), fontWeight = FontWeight.Bold)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text("Opening Sales (KES)", fontSize = 11.sp, color = Color.Gray)
                                Text(
                                    if (activeShift.openingSalesAmount > 0)
                                        String.format("%,.2f", activeShift.openingSalesAmount)
                                    else "Not recorded",
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                    // Closing readings (editable)
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Closing Litres", fontSize = 12.sp, color = Color.Gray)
                            OutlinedTextField(
                                value = closingReading,
                                onValueChange = onClosingReadingChanged,
                                modifier = Modifier.fillMaxWidth(),
                                placeholder = { Text("0.00") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                shape = RoundedCornerShape(12.dp),
                                singleLine = true
                            )
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Closing Sales (KES)", fontSize = 12.sp, color = Color.Gray)
                            OutlinedTextField(
                                value = closingSalesReading,
                                onValueChange = onClosingSalesReadingChanged,
                                modifier = Modifier.fillMaxWidth(),
                                placeholder = { Text("0.00") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                shape = RoundedCornerShape(12.dp),
                                singleLine = true
                            )
                        }
                    }
                    // Dip Reading (closing)
                    OutlinedTextField(
                        value = closingDipReading,
                        onValueChange = onClosingDipReadingChanged,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("🛢️ Closing Dip Reading (Tank Level in Litres)") },
                        placeholder = { Text("0.00") },
                        leadingIcon = { Icon(Icons.Rounded.Opacity, null, modifier = Modifier.size(18.dp)) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        shape = RoundedCornerShape(14.dp),
                        singleLine = true
                    )
                    
                    // Total Liters + Total Sales summary cards
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Card(
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(containerColor = Color(0xFFEFF6FF))
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text("Litres Sold", color = Color(0xFF1D4ED8), fontSize = 11.sp)
                                Text(
                                    String.format("%,.2f L", totalLiters),
                                    color = Color(0xFF1D4ED8),
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 17.sp
                                )
                            }
                        }
                        Card(
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(containerColor = Color(0xFFF0FDF4))
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text("Total Sales", color = Color(0xFF166534), fontSize = 11.sp)
                                Text(
                                    "KES ${String.format("%,.0f", totalSalesVal)}",
                                    color = Color(0xFF166534),
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 17.sp
                                )
                            }
                        }
                    }
                    
                    // Custom Closing Time Picker
                    Text("⏰ Closing Time", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = OnSurface)

                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable {
                                android.app.TimePickerDialog(
                                    context,
                                    { _, h, m -> onTimeChanged(h, m) },
                                    customHour.coerceAtLeast(0),
                                    customMinute.coerceAtLeast(0),
                                    false
                                ).show()
                            },
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF2F2)),
                        border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFFFECACA))
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(Icons.Rounded.Schedule, null, tint = Color(0xFFEF4444), modifier = Modifier.size(22.dp))
                                Column {
                                    Text("Tap to change time", fontSize = 11.sp, color = Color.Gray)
                                    val h = customHour.coerceAtLeast(0)
                                    val m = customMinute.coerceAtLeast(0)
                                    val ampm = if (h < 12) "AM" else "PM"
                                    val h12 = if (h == 0) 12 else if (h > 12) h - 12 else h
                                    Text("${h12}:${m.toString().padStart(2, '0')} $ampm", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color(0xFFDC2626))
                                }
                            }
                            Icon(Icons.Rounded.Edit, null, tint = Color(0xFFEF4444), modifier = Modifier.size(18.dp))
                        }
                    }
                    
                    // Total Sales Amount (MANUAL INPUT)
                    Text("💰 Total Pump Sales (KES)", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = OnSurface)
                    OutlinedTextField(
                        value = totalSalesAmount,
                        onValueChange = onTotalSalesChanged,
                        modifier = Modifier.fillMaxWidth(),
                        placeholder = { Text("Enter total sales amount") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        shape = RoundedCornerShape(14.dp),
                        singleLine = true
                    )
                    
                    // Sales Breakdown
                    Text("📱 Sales Breakdown", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = OnSurface)
                    if (isLoadingSales) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(12.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Loading sales data...", color = Color.Gray, fontSize = 13.sp)
                        }
                    } else {
                        // M-Pesa (auto-fetched, read-only)
                        SalesBreakdownRow(
                            label = "📱 M-Pesa",
                            amount = mpesaSales,
                            bgColor = Color(0xFFF0FDF4),
                            textColor = Color(0xFF166534)
                        )
                        // Cash (auto-fetched, read-only)
                        SalesBreakdownRow(
                            label = "💵 Cash Sales",
                            amount = cashSales,
                            bgColor = Color(0xFFFFFBEB),
                            textColor = Color(0xFF92400E)
                        )
                        // Credit (auto-fetched, read-only)
                        SalesBreakdownRow(
                            label = "🏢 Credit Sales",
                            amount = creditSales,
                            bgColor = Color(0xFFFAF5FF),
                            textColor = Color(0xFF6B21A8)
                        )
                        // Expense Input
                        Text("📋 Shift Expenses (KES)", fontWeight = FontWeight.SemiBold, fontSize = 13.sp, color = Color(0xFFDC2626))
                        OutlinedTextField(
                            value = shiftExpenses,
                            onValueChange = onExpensesChanged,
                            modifier = Modifier.fillMaxWidth(),
                            placeholder = { Text("Enter expense amount (if any)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            shape = RoundedCornerShape(14.dp),
                            singleLine = true,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = Color(0xFFDC2626),
                                unfocusedBorderColor = Color(0xFFFCA5A5)
                            )
                        )
                        // Divider
                        Divider(color = Color.LightGray.copy(alpha = 0.5f))
                    }
                    
                    // Amount Received
                    Text("💵 Cash Received (KES)", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = OnSurface)
                    OutlinedTextField(
                        value = amountReceived,
                        onValueChange = onAmountReceivedChanged,
                        modifier = Modifier.fillMaxWidth(),
                        placeholder = { Text("Enter cash amount received") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        shape = RoundedCornerShape(14.dp),
                        singleLine = true
                    )
                    
                    // Variance
                    if (amountReceivedVal > 0) {
                        val isShortage = variance < 0
                        val isSurplus = variance > 0
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = if (isShortage) Color(0xFFFEF2F2)
                                else if (isSurplus) Color(0xFFEFF6FF)
                                else Color(0xFFF0FDF4)
                            )
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = if (isShortage) "⚠️ Shortage" else if (isSurplus) "Surplus" else "✅ Exact",
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (isShortage) Color(0xFFDC2626) else if (isSurplus) Color(0xFF2563EB) else Color(0xFF16A34A)
                                )
                                Text(
                                    text = "${if (variance >= 0) "+" else ""}KES ${String.format("%,.0f", variance)}",
                                    fontWeight = FontWeight.Bold,
                                    color = if (isShortage) Color(0xFFDC2626) else if (isSurplus) Color(0xFF2563EB) else Color(0xFF16A34A)
                                )
                            }
                        }
                    }
                    
                    // Actions
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(
                            onClick = onDismiss,
                            modifier = Modifier.weight(1f).height(50.dp),
                            shape = RoundedCornerShape(14.dp)
                        ) { Text("Cancel") }
                        Button(
                            onClick = onClose,
                            modifier = Modifier.weight(1f).height(50.dp),
                            shape = RoundedCornerShape(14.dp),
                            enabled = !isLoading,
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEF4444))
                        ) {
                            if (isLoading) {
                                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                            } else {
                                Icon(Icons.Rounded.Stop, null, modifier = Modifier.size(20.dp))
                                Spacer(modifier = Modifier.width(6.dp))
                                Text("Close Shift", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
    }
}

// ==================== SALES BREAKDOWN ROW ====================
@Composable
fun SalesBreakdownRow(
    label: String,
    amount: Double,
    bgColor: Color,
    textColor: Color,
    isBold: Boolean = false
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(10.dp),
        colors = CardDefaults.cardColors(containerColor = bgColor)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(label, color = textColor, fontWeight = if (isBold) FontWeight.Bold else FontWeight.Medium, fontSize = 14.sp)
            Text(
                "KES ${String.format("%,.0f", amount)}",
                color = textColor,
                fontWeight = FontWeight.Bold,
                fontSize = if (isBold) 18.sp else 14.sp
            )
        }
    }
}

// ==================== EXISTING COMPONENTS (UNCHANGED) ====================

@Composable
fun ModernRecordSaleCard(onClick: () -> Unit) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .height(160.dp)
            .shadow(20.dp, RoundedCornerShape(24.dp), spotColor = Color(0xFF06D6A6).copy(alpha = 0.3f))
            .clickable { onClick() },
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = Color.Transparent)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    brush = Brush.linearGradient(
                        colors = listOf(Color(0xFF06D6A6), Color(0xFF0EA5E9), Color(0xFF06B6D4))
                    )
                )
                .padding(24.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxSize(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Record Sale", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = Color.White)
                    Text("Tap to process M-Pesa payment", fontSize = 14.sp, fontWeight = FontWeight.Medium, color = Color.White.copy(alpha = 0.85f))
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(20.dp))
                            .background(Color.White.copy(alpha = 0.2f))
                            .border(1.dp, Color.White.copy(alpha = 0.3f), RoundedCornerShape(20.dp))
                            .padding(horizontal = 16.dp, vertical = 8.dp)
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.PointOfSale, null, tint = Color.White, modifier = Modifier.size(16.dp))
                            Text("TAP TO START", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Color.White)
                        }
                    }
                }
                Box(
                    modifier = Modifier
                        .size(80.dp)
                        .clip(RoundedCornerShape(20.dp))
                        .background(Color.White.copy(alpha = 0.2f))
                        .border(2.dp, Color.White.copy(alpha = 0.3f), RoundedCornerShape(20.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Text("⛽", fontSize = 40.sp)
                }
            }
        }
    }
}

@Composable
fun ModernAttendantActionCard(
    title: String, subtitle: String, icon: ImageVector,
    gradientColors: List<Color>, modifier: Modifier = Modifier, onClick: () -> Unit
) {
    Card(
        modifier = modifier
            .height(130.dp)
            .shadow(8.dp, RoundedCornerShape(18.dp), spotColor = gradientColors[0].copy(alpha = 0.2f))
            .clickable { onClick() },
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground)
    ) {
        Box(modifier = Modifier.fillMaxSize().padding(16.dp)) {
            Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.SpaceBetween) {
                Box(
                    modifier = Modifier.size(44.dp).clip(RoundedCornerShape(12.dp))
                        .background(brush = Brush.linearGradient(colors = gradientColors)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(icon, title, tint = Color.White, modifier = Modifier.size(24.dp))
                }
                Column {
                    Text(title, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = OnSurface)
                    Text(subtitle, fontSize = 12.sp, color = TextSecondary)
                }
            }
        }
    }
}

@Composable
fun ModernPumpStatusCard() {
    Card(
        modifier = Modifier.fillMaxWidth().shadow(8.dp, RoundedCornerShape(18.dp), spotColor = Color(0xFF22C55E).copy(alpha = 0.1f)),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(20.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier.size(48.dp).clip(RoundedCornerShape(12.dp)).background(Color(0xFF22C55E).copy(alpha = 0.1f)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Rounded.LocalGasStation, null, tint = Color(0xFF22C55E), modifier = Modifier.size(26.dp))
                }
                Column {
                    Text("Pump Status", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = OnSurface)
                    Text("All pumps operational", fontSize = 13.sp, color = TextSecondary)
                }
            }
            Surface(color = Color(0xFF22C55E).copy(alpha = 0.12f), shape = RoundedCornerShape(8.dp)) {
                Text("Online", modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF22C55E))
            }
        }
    }
}

@Composable
fun ModernTipsCard() {
    Card(
        modifier = Modifier.fillMaxWidth().shadow(8.dp, RoundedCornerShape(18.dp), spotColor = Color(0xFFF59E0B).copy(alpha = 0.1f)),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth()
                .background(brush = Brush.linearGradient(colors = listOf(Color(0xFFF59E0B).copy(alpha = 0.05f), Color(0xFFFBBF24).copy(alpha = 0.02f))))
                .padding(20.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.Top
        ) {
            Box(
                modifier = Modifier.size(40.dp).clip(RoundedCornerShape(10.dp)).background(Color(0xFFF59E0B).copy(alpha = 0.15f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Rounded.Lightbulb, null, tint = Color(0xFFF59E0B), modifier = Modifier.size(22.dp))
            }
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Quick Tip", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Color(0xFFF59E0B))
                Text(
                    "Always verify M-Pesa payment confirmation before completing the transaction.",
                    fontSize = 13.sp, color = TextSecondary, lineHeight = 18.sp
                )
            }
        }
    }
}

@Composable
fun ModernSalesSummaryCard(
    title: String, amount: Double, icon: String,
    gradientColors: List<Color>, modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier
            .height(110.dp)
            .shadow(8.dp, RoundedCornerShape(18.dp), spotColor = gradientColors[0].copy(alpha = 0.2f)),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground)
    ) {
        Box(
            modifier = Modifier.fillMaxSize()
                .background(brush = Brush.linearGradient(colors = listOf(gradientColors[0].copy(alpha = 0.08f), gradientColors[1].copy(alpha = 0.05f))))
                .padding(14.dp)
        ) {
            Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.SpaceBetween) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(title, fontSize = 14.sp, fontWeight = FontWeight.Medium, color = TextSecondary)
                    Box(
                        modifier = Modifier.size(32.dp).clip(RoundedCornerShape(8.dp))
                            .background(brush = Brush.linearGradient(colors = gradientColors)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(icon, fontSize = 16.sp)
                    }
                }
                Text("KES ${String.format("%,.0f", amount)}", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = OnSurface)
            }
        }
    }
}