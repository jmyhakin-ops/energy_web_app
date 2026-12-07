package com.energyapp.ui.screens.admin

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.data.remote.models.FuelTypeResponse
import com.energyapp.data.remote.models.PumpResponse
import com.energyapp.data.remote.models.StationResponse
import com.energyapp.data.remote.models.UserResponse
import com.energyapp.ui.components.TransactionItem
import com.energyapp.ui.components.*
import com.energyapp.ui.components.charts.*
import com.energyapp.ui.theme.*
import java.text.SimpleDateFormat
import java.util.*

/**
 * Superuser Admin Reports Screen - Ultra Modern 2026 Executive Edition
 * Features:
 * - Enterprise Multi-Station & Multi-Pump Intelligence
 * - Leading Stations Leaderboard & Massive All-Stations Report
 * - Full Custom Date Range (From Date -> To Date) & Quick Range Chips
 * - Comprehensive Pumps & Fuel Types Analytics
 * - High-Precision Interactive DataGrid with Instant Search & Multi-Filters
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ReportsScreen(
    viewModel: ReportsViewModel,
    onNavigateBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()

    var showStartDatePicker by remember { mutableStateOf(false) }
    var showEndDatePicker by remember { mutableStateOf(false) }

    AuroraScreenCanvas {
        Scaffold(
            topBar = {
                // EXACT AlphaChurch Floating Pearl-White Navbar Card crowned with Emerald/Navy Aurora Wave
                AuroraTopBanner(
                    title = "Sales & Analytics",
                    subtitle = if (uiState.selectedStation != null)
                        "Station: ${uiState.selectedStation?.stationName}"
                    else
                        "All Stations (${uiState.stations.size}) • Enterprise View",
                    onNavigateBack = onNavigateBack,
                    badgeText = "${uiState.transactionCount} TXNS",
                    badgeColor = AuroraEmerald,
                    actions = {
                        AuroraHeaderIconButton(
                            icon = Icons.Rounded.Refresh,
                            contentDescription = "Refresh",
                            onClick = { viewModel.refresh() },
                            tint = AuroraBlue,
                            containerColor = AuroraSoftBlue,
                            borderColor = AuroraBorderBlue
                        )
                        AuroraHeaderIconButton(
                            icon = Icons.Rounded.Tune,
                            contentDescription = "Filters",
                            onClick = { viewModel.toggleFilters() },
                            tint = if (uiState.showFilters) Color.White else AuroraNavy,
                            containerColor = if (uiState.showFilters) AuroraNavy else Color(0xFFF1F5F9),
                            borderColor = if (uiState.showFilters) AuroraNavy else AuroraBorder
                        )
                    },
                    extraContent = if (uiState.selectedStation != null) {
                        {
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = AuroraSoftBlue,
                                border = androidx.compose.foundation.BorderStroke(1.dp, AuroraBorderBlue)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = "Station: ${uiState.selectedStation?.stationName}",
                                        color = AuroraNavy,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Icon(
                                        Icons.Rounded.Close,
                                        contentDescription = "Clear Station Filter",
                                        tint = AuroraBlue,
                                        modifier = Modifier
                                            .size(14.dp)
                                            .clickable { viewModel.selectStation(null) }
                                    )
                                }
                            }
                        }
                    } else null
                )
            },
            containerColor = Color.Transparent
        ) { paddingValues ->
            if (uiState.isLoading) {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        CircularProgressIndicator(
                            color = Color(0xFF2563EB),
                            strokeWidth = 3.dp
                        )
                        Text(
                            text = "Loading enterprise reports...",
                            fontSize = 13.sp,
                            color = TextSecondary,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(paddingValues),
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    // 1. STATION SELECTOR ROW
                    item {
                        StationSelectorRow(
                            stations = uiState.stations,
                            selectedStation = uiState.selectedStation,
                            onStationSelect = viewModel::selectStation
                        )
                    }

                    // 2. ULTRA-MODERN DATE RANGE MASTER CONTROLS
                    item {
                        UltraModernDateRangePanel(
                            currentFilter = uiState.dateFilter,
                            startDateFormatted = uiState.startDateFormatted,
                            endDateFormatted = uiState.endDateFormatted,
                            onFilterSelect = viewModel::setDateFilter,
                            onOpenStartDatePicker = { showStartDatePicker = true },
                            onOpenEndDatePicker = { showEndDatePicker = true }
                        )
                    }

                    // 3. ADVANCED EXPANDABLE FILTERS
                    if (uiState.showFilters) {
                        item {
                            AdvancedFiltersCard(
                                pumps = uiState.pumps,
                                attendants = uiState.attendants,
                                fuelTypes = uiState.fuelTypes,
                                selectedPump = uiState.selectedPump,
                                selectedAttendant = uiState.selectedAttendant,
                                selectedFuelType = uiState.selectedFuelType,
                                statusFilter = uiState.statusFilter,
                                shiftFilter = uiState.shiftFilter,
                                onPumpSelect = viewModel::selectPump,
                                onAttendantSelect = viewModel::selectAttendant,
                                onFuelTypeSelect = viewModel::selectFuelType,
                                onStatusChange = viewModel::setStatusFilter,
                                onShiftChange = viewModel::setShiftFilter,
                                onClearAll = viewModel::clearFilters
                            )
                        }
                    }

                    // 4. EXECUTIVE SUMMARY KPI CARDS
                    item {
                        ExecutiveKpiSummary(
                            totalRevenue = uiState.totalSales,
                            totalLiters = uiState.totalLiters,
                            transactionCount = uiState.transactionCount,
                            avgTicket = uiState.avgTicketSize,
                            successfulCount = uiState.successfulCount,
                            pendingCount = uiState.pendingCount,
                            failedCount = uiState.failedCount
                        )
                    }

                    // 5. PAYMENT METHOD SPLIT BAR
                    item {
                        PaymentMethodSplitCard(
                            breakdown = uiState.paymentBreakdown,
                            totalRevenue = uiState.totalSales,
                            selectedMethod = uiState.selectedPaymentMethod,
                            onMethodSelect = viewModel::setPaymentMethodFilter
                        )
                    }

                    // 6. REPORT SECTION TAB SELECTOR
                    item {
                        ReportTabSelector(
                            selectedTab = uiState.selectedTab,
                            onTabSelect = viewModel::selectTab
                        )
                    }

                    // 7. TAB-SPECIFIC CONTENT
                    when (uiState.selectedTab) {
                        ReportTab.OVERVIEW -> {
                            // Sales Trend Line Chart
                            if (uiState.salesTrendData.isNotEmpty()) {
                                item {
                                    ModernChartCard(
                                        title = "Sales Revenue Trend",
                                        subtitle = "7-Day Performance Timeline",
                                        icon = Icons.Rounded.TrendingUp,
                                        gradientColors = listOf(Color(0xFF2563EB), Color(0xFF00D4FF))
                                    ) {
                                        SalesLineChart(
                                            salesData = uiState.salesTrendData,
                                            labels = uiState.salesTrendLabels
                                        )
                                    }
                                }
                            }

                            // Leading Stations Spotlight
                            if (uiState.leadingStations.isNotEmpty()) {
                                item {
                                    LeadingStationsSpotlight(
                                        leadingStations = uiState.leadingStations.take(3),
                                        onStationClick = { stationId ->
                                            val station = uiState.stations.find { it.stationId == stationId }
                                            viewModel.selectStation(station)
                                        },
                                        onViewAllStations = { viewModel.selectTab(ReportTab.STATIONS) }
                                    )
                                }
                            }

                            // Sales by Attendant
                            if (uiState.userSalesChartData.isNotEmpty()) {
                                item {
                                    ModernChartCard(
                                        title = "Sales by Pump Attendant",
                                        subtitle = "Team revenue performance",
                                        icon = Icons.Rounded.People,
                                        gradientColors = listOf(GradientPurple, NeonPink)
                                    ) {
                                        UserSalesBarChart(
                                            userNames = uiState.userSalesChartData.map { it.userName },
                                            salesAmounts = uiState.userSalesChartData.map { it.totalSales }
                                        )
                                    }
                                }
                            }

                            // Sales Distribution
                            if (uiState.salesDistributionData.isNotEmpty()) {
                                item {
                                    ModernChartCard(
                                        title = "Transaction Size Distribution",
                                        subtitle = "Amount ranges per sale",
                                        icon = Icons.Rounded.BarChart,
                                        gradientColors = listOf(NeonOrange, Color(0xFFFACC15))
                                    ) {
                                        SalesHistogramChart(
                                            salesData = uiState.salesDistributionData
                                        )
                                    }
                                }
                            }
                        }

                        ReportTab.STATIONS -> {
                            // Massive Stations Intelligence Report
                            item {
                                StationsIntelligenceReport(
                                    stationsReports = uiState.allStationsReports,
                                    selectedStation = uiState.selectedStation,
                                    onSelectStation = viewModel::selectStation
                                )
                            }
                        }

                        ReportTab.PUMPS -> {
                            // Pumps and Fuel Types Intelligence Report
                            item {
                                PumpsAndFuelReport(
                                    pumpsReports = uiState.pumpsReports,
                                    fuelTypeReports = uiState.fuelTypeReports,
                                    selectedStation = uiState.selectedStation
                                )
                            }
                        }

                        ReportTab.DATAGRID -> {
                            // Interactive Ultra DataGrid View
                            item {
                                UltraTransactionDataGrid(
                                    transactions = uiState.transactionItems,
                                    currentPage = uiState.currentPage,
                                    pageSize = uiState.pageSize,
                                    totalCount = uiState.filteredSales.size,
                                    searchQuery = uiState.searchQuery,
                                    onSearchChange = viewModel::onSearchChange,
                                    onPageChange = viewModel::setPage,
                                    selectedStatus = uiState.statusFilter,
                                    onStatusChange = viewModel::setStatusFilter,
                                    selectedPaymentMethod = uiState.selectedPaymentMethod,
                                    onPaymentMethodChange = viewModel::setPaymentMethodFilter
                                )
                            }
                        }
                    }

                    item {
                        Spacer(modifier = Modifier.height(60.dp))
                    }
                }
            }
        }
    }

    // Material 3 Date Picker Dialog - Start Date
    if (showStartDatePicker) {
        val datePickerState = rememberDatePickerState(initialSelectedDateMillis = uiState.startDate)
        DatePickerDialog(
            onDismissRequest = { showStartDatePicker = false },
            confirmButton = {
                TextButton(onClick = {
                    datePickerState.selectedDateMillis?.let { selected ->
                        viewModel.setStartDate(selected)
                    }
                    showStartDatePicker = false
                }) {
                    Text("Confirm From Date", color = Color(0xFF2563EB), fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showStartDatePicker = false }) {
                    Text("Cancel")
                }
            }
        ) {
            DatePicker(state = datePickerState)
        }
    }

    // Material 3 Date Picker Dialog - End Date
    if (showEndDatePicker) {
        val datePickerState = rememberDatePickerState(initialSelectedDateMillis = uiState.endDate)
        DatePickerDialog(
            onDismissRequest = { showEndDatePicker = false },
            confirmButton = {
                TextButton(onClick = {
                    datePickerState.selectedDateMillis?.let { selected ->
                        viewModel.setEndDate(selected)
                    }
                    showEndDatePicker = false
                }) {
                    Text("Confirm To Date", color = Color(0xFF2563EB), fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showEndDatePicker = false }) {
                    Text("Cancel")
                }
            }
        ) {
            DatePicker(state = datePickerState)
        }
    }
}

// ==================== 1. STATION SELECTOR ROW ====================

@Composable
fun StationSelectorRow(
    stations: List<StationResponse>,
    selectedStation: StationResponse?,
    onStationSelect: (StationResponse?) -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(elevation = 4.dp, shape = RoundedCornerShape(16.dp), spotColor = Color(0xFF1E3A8A).copy(alpha = 0.1f)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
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
                            .size(28.dp)
                            .background(Color(0xFF2563EB).copy(alpha = 0.12f), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Rounded.LocalGasStation,
                            contentDescription = null,
                            tint = Color(0xFF2563EB),
                            modifier = Modifier.size(16.dp)
                        )
                    }
                    Text(
                        text = "Station Filter",
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp,
                        color = OnSurface
                    )
                }

                Text(
                    text = "${stations.size} Stations Configured",
                    fontSize = 11.sp,
                    color = TextSecondary,
                    fontWeight = FontWeight.Medium
                )
            }

            // Horizontal scrolling station chips
            LazyRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // "All Stations" Option
                item {
                    val isAllSelected = selectedStation == null
                    Surface(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable { onStationSelect(null) },
                        shape = RoundedCornerShape(12.dp),
                        color = if (isAllSelected) Color(0xFF1E3A8A) else Color(0xFFF1F5F9),
                        border = if (isAllSelected) null else androidx.compose.foundation.BorderStroke(1.dp, CardBorder)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text("🏢", fontSize = 12.sp)
                            Text(
                                text = "All Stations",
                                fontSize = 12.sp,
                                fontWeight = if (isAllSelected) FontWeight.Bold else FontWeight.Medium,
                                color = if (isAllSelected) Color.White else OnSurface
                            )
                        }
                    }
                }

                // Individual Stations
                items(stations) { station ->
                    val isSelected = selectedStation?.stationId == station.stationId
                    Surface(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable { onStationSelect(station) },
                        shape = RoundedCornerShape(12.dp),
                        color = if (isSelected) Color(0xFF2563EB) else Color(0xFFF8FAFC),
                        border = if (isSelected) null else androidx.compose.foundation.BorderStroke(1.dp, CardBorder)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text("📍", fontSize = 12.sp)
                            Text(
                                text = station.stationName,
                                fontSize = 12.sp,
                                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                color = if (isSelected) Color.White else OnSurface
                            )
                        }
                    }
                }
            }
        }
    }
}

// ==================== 2. DATE RANGE MASTER CONTROLS ====================

@Composable
fun UltraModernDateRangePanel(
    currentFilter: DateFilter,
    startDateFormatted: String,
    endDateFormatted: String,
    onFilterSelect: (DateFilter) -> Unit,
    onOpenStartDatePicker: () -> Unit,
    onOpenEndDatePicker: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(
                elevation = 6.dp,
                shape = RoundedCornerShape(18.dp),
                spotColor = Color(0xFF2563EB).copy(alpha = 0.12f)
            ),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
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
                            .background(
                                Brush.linearGradient(
                                    listOf(Color(0xFF2563EB), Color(0xFF00D4FF))
                                ),
                                CircleShape
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Rounded.CalendarMonth,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                    Text(
                        text = "Date Range Selector",
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                        color = OnSurface
                    )
                }

                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = Color(0xFF2563EB).copy(alpha = 0.1f)
                ) {
                    Text(
                        text = when (currentFilter) {
                            DateFilter.TODAY -> "Today"
                            DateFilter.YESTERDAY -> "Yesterday"
                            DateFilter.WEEK -> "7 Days"
                            DateFilter.MONTH -> "30 Days"
                            DateFilter.CUSTOM -> "Custom"
                        },
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF2563EB)
                    )
                }
            }

            // Quick Filters Horizontal Chips
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                DateFilterChip(
                    text = "Today",
                    isSelected = currentFilter == DateFilter.TODAY,
                    onClick = { onFilterSelect(DateFilter.TODAY) }
                )
                DateFilterChip(
                    text = "Yesterday",
                    isSelected = currentFilter == DateFilter.YESTERDAY,
                    onClick = { onFilterSelect(DateFilter.YESTERDAY) }
                )
                DateFilterChip(
                    text = "This Week",
                    isSelected = currentFilter == DateFilter.WEEK,
                    onClick = { onFilterSelect(DateFilter.WEEK) }
                )
                DateFilterChip(
                    text = "This Month",
                    isSelected = currentFilter == DateFilter.MONTH,
                    onClick = { onFilterSelect(DateFilter.MONTH) }
                )
                DateFilterChip(
                    text = "Custom Range",
                    isSelected = currentFilter == DateFilter.CUSTOM,
                    onClick = { onFilterSelect(DateFilter.CUSTOM) }
                )
            }

            // INTERACTIVE "FROM DATE -> TO DATE" DUAL CARDS
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(Color(0xFFF8FAFC))
                    .border(1.dp, CardBorder, RoundedCornerShape(14.dp))
                    .padding(10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                // FROM DATE CARD
                Surface(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { onOpenStartDatePicker() },
                    shape = RoundedCornerShape(10.dp),
                    color = Color.White,
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFF2563EB).copy(alpha = 0.3f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            Icons.Rounded.Event,
                            contentDescription = null,
                            tint = Color(0xFF2563EB),
                            modifier = Modifier.size(18.dp)
                        )
                        Column {
                            Text(
                                text = "FROM DATE",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = TextSecondary
                            )
                            Text(
                                text = startDateFormatted.ifEmpty { "Select From" },
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF1E3A8A),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }

                // ARROW CONNECTOR
                Box(
                    modifier = Modifier.padding(horizontal = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        Icons.Rounded.ArrowForward,
                        contentDescription = "To",
                        tint = Color(0xFF2563EB),
                        modifier = Modifier.size(18.dp)
                    )
                }

                // TO DATE CARD
                Surface(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { onOpenEndDatePicker() },
                    shape = RoundedCornerShape(10.dp),
                    color = Color.White,
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFF2563EB).copy(alpha = 0.3f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            Icons.Rounded.EventAvailable,
                            contentDescription = null,
                            tint = Color(0xFF00D4FF),
                            modifier = Modifier.size(18.dp)
                        )
                        Column {
                            Text(
                                text = "TO DATE",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Bold,
                                color = TextSecondary
                            )
                            Text(
                                text = endDateFormatted.ifEmpty { "Select To" },
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF1E3A8A),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun DateFilterChip(
    text: String,
    isSelected: Boolean,
    onClick: () -> Unit
) {
    Surface(
        modifier = Modifier
            .clip(RoundedCornerShape(12.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(12.dp),
        color = if (isSelected) Color(0xFF2563EB) else Color(0xFFF1F5F9),
        border = if (isSelected) null else androidx.compose.foundation.BorderStroke(1.dp, CardBorder)
    ) {
        Text(
            text = text,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp),
            fontSize = 12.sp,
            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
            color = if (isSelected) Color.White else OnSurface
        )
    }
}

// ==================== 3. ADVANCED EXPANDABLE FILTERS ====================

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdvancedFiltersCard(
    pumps: List<PumpResponse>,
    attendants: List<UserResponse>,
    fuelTypes: List<FuelTypeResponse>,
    selectedPump: PumpResponse?,
    selectedAttendant: UserResponse?,
    selectedFuelType: FuelTypeResponse?,
    statusFilter: StatusFilter,
    shiftFilter: ShiftFilter,
    onPumpSelect: (PumpResponse?) -> Unit,
    onAttendantSelect: (UserResponse?) -> Unit,
    onFuelTypeSelect: (FuelTypeResponse?) -> Unit,
    onStatusChange: (StatusFilter) -> Unit,
    onShiftChange: (ShiftFilter) -> Unit,
    onClearAll: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(elevation = 6.dp, shape = RoundedCornerShape(18.dp), spotColor = Color(0xFF7C3AED).copy(alpha = 0.15f)),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Detailed Filters",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    color = OnSurface
                )
                TextButton(onClick = onClearAll) {
                    Text("Reset All", color = Color(0xFFEF4444), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }

            // Pump Selector Row
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Select Pump", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = TextSecondary)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    item {
                        FilterPill(
                            label = "All Pumps",
                            isSelected = selectedPump == null,
                            onClick = { onPumpSelect(null) }
                        )
                    }
                    items(pumps) { pump ->
                        FilterPill(
                            label = pump.pumpName,
                            isSelected = selectedPump?.pumpId == pump.pumpId,
                            onClick = { onPumpSelect(pump) }
                        )
                    }
                }
            }

            // Fuel Type Selector Row
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Fuel Type", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = TextSecondary)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    item {
                        FilterPill(
                            label = "All Fuels",
                            isSelected = selectedFuelType == null,
                            onClick = { onFuelTypeSelect(null) }
                        )
                    }
                    items(fuelTypes) { fuel ->
                        FilterPill(
                            label = fuel.fuelName,
                            isSelected = selectedFuelType?.fuelTypeId == fuel.fuelTypeId,
                            onClick = { onFuelTypeSelect(fuel) }
                        )
                    }
                }
            }

            // Status Filter Row
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Status", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = TextSecondary)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    StatusFilter.values().forEach { status ->
                        FilterPill(
                            label = status.name,
                            isSelected = statusFilter == status,
                            onClick = { onStatusChange(status) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            // Shift Filter Row (Day / Night)
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Shift Timing", fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = TextSecondary)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    ShiftFilter.values().forEach { shift ->
                        FilterPill(
                            label = when (shift) {
                                ShiftFilter.ALL -> "All Shifts"
                                ShiftFilter.DAY -> "Day (6AM-6PM)"
                                ShiftFilter.NIGHT -> "Night (6PM-6AM)"
                            },
                            isSelected = shiftFilter == shift,
                            onClick = { onShiftChange(shift) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun FilterPill(
    label: String,
    isSelected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(10.dp),
        color = if (isSelected) Color(0xFF2563EB) else Color(0xFFF1F5F9),
        border = if (isSelected) null else androidx.compose.foundation.BorderStroke(0.5.dp, CardBorder)
    ) {
        Text(
            text = label,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            fontSize = 11.sp,
            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
            color = if (isSelected) Color.White else OnSurface,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

// ==================== 4. EXECUTIVE SUMMARY KPI CARDS ====================

@Composable
fun ExecutiveKpiSummary(
    totalRevenue: Double,
    totalLiters: Double,
    transactionCount: Int,
    avgTicket: Double,
    successfulCount: Int,
    pendingCount: Int,
    failedCount: Int
) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            ChurchOrbHeroCard(
                label = "Total Collections",
                value = "KES ${String.format("%,.0f", totalRevenue)}",
                icon = Icons.Rounded.AccountBalanceWallet,
                variant = ChurchOrbVariant.BLUE,
                badgeText = "${String.format("%,.0f", totalLiters)} L",
                modifier = Modifier.weight(1f)
            )
            ChurchOrbHeroCard(
                label = "Total Volume",
                value = "${String.format("%,.1f", totalLiters)} L",
                icon = Icons.Rounded.LocalGasStation,
                variant = ChurchOrbVariant.EMERALD,
                badgeText = "KES ${String.format("%,.0f", if (totalLiters > 0) totalRevenue / totalLiters else 0.0)}/L",
                modifier = Modifier.weight(1f)
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            ChurchOrbHeroCard(
                label = "Transactions",
                value = String.format("%,d", transactionCount),
                icon = Icons.Rounded.ReceiptLong,
                variant = ChurchOrbVariant.PURPLE,
                badgeText = "✓ $successfulCount Paid",
                subtitle = "$pendingCount Pend • $failedCount Fail",
                modifier = Modifier.weight(1f)
            )
            ChurchOrbHeroCard(
                label = "Avg Ticket",
                value = "KES ${String.format("%,.0f", avgTicket)}",
                icon = Icons.Rounded.PriceCheck,
                variant = ChurchOrbVariant.AMBER,
                badgeText = "PER SALE",
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
fun ExecutiveKpiCard(
    title: String,
    value: String,
    subtitle: String,
    icon: ImageVector,
    accentColor: Color,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier
            .shadow(elevation = 4.dp, shape = RoundedCornerShape(16.dp), spotColor = accentColor.copy(alpha = 0.15f)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = title,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = TextSecondary
                )
                Box(
                    modifier = Modifier
                        .size(28.dp)
                        .background(accentColor.copy(alpha = 0.12f), CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        icon,
                        contentDescription = null,
                        tint = accentColor,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }

            Text(
                text = value,
                fontSize = 18.sp,
                fontWeight = FontWeight.ExtraBold,
                color = OnSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            Text(
                text = subtitle,
                fontSize = 10.sp,
                fontWeight = FontWeight.Medium,
                color = TextSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

// ==================== 5. PAYMENT METHOD SPLIT CARD ====================

@Composable
fun PaymentMethodSplitCard(
    breakdown: PaymentMethodBreakdown,
    totalRevenue: Double,
    selectedMethod: String,
    onMethodSelect: (String) -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(elevation = 4.dp, shape = RoundedCornerShape(16.dp), spotColor = Color.Black.copy(alpha = 0.05f)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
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
                Text(
                    text = "Payment Method Distribution",
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp,
                    color = OnSurface
                )
                Text(
                    text = "Tap pill to filter",
                    fontSize = 10.sp,
                    color = TextSecondary
                )
            }

            // Proportional Multi-Color Progress Bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(RoundedCornerShape(4.dp))
                    .background(Color(0xFFE2E8F0))
            ) {
                if (breakdown.mpesaPercentage > 0) {
                    Box(
                        modifier = Modifier
                            .weight(breakdown.mpesaPercentage.toFloat().coerceAtLeast(0.01f))
                            .fillMaxHeight()
                            .background(Color(0xFF10B981)) // M-Pesa Green
                    )
                }
                if (breakdown.cashPercentage > 0) {
                    Box(
                        modifier = Modifier
                            .weight(breakdown.cashPercentage.toFloat().coerceAtLeast(0.01f))
                            .fillMaxHeight()
                            .background(Color(0xFFF59E0B)) // Cash Amber
                    )
                }
                if (breakdown.creditPercentage > 0) {
                    Box(
                        modifier = Modifier
                            .weight(breakdown.creditPercentage.toFloat().coerceAtLeast(0.01f))
                            .fillMaxHeight()
                            .background(Color(0xFF7C3AED)) // Credit Purple
                    )
                }
            }

            // 3 Interactive Method Cards
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // M-Pesa
                PaymentMethodPill(
                    title = "M-Pesa",
                    amount = breakdown.mpesaAmount,
                    percentage = breakdown.mpesaPercentage,
                    count = breakdown.mpesaCount,
                    indicatorColor = Color(0xFF10B981),
                    isSelected = selectedMethod.uppercase() == "MPESA",
                    onClick = { onMethodSelect(if (selectedMethod.uppercase() == "MPESA") "ALL" else "MPESA") },
                    modifier = Modifier.weight(1f)
                )

                // Cash
                PaymentMethodPill(
                    title = "Cash",
                    amount = breakdown.cashAmount,
                    percentage = breakdown.cashPercentage,
                    count = breakdown.cashCount,
                    indicatorColor = Color(0xFFF59E0B),
                    isSelected = selectedMethod.uppercase() == "CASH",
                    onClick = { onMethodSelect(if (selectedMethod.uppercase() == "CASH") "ALL" else "CASH") },
                    modifier = Modifier.weight(1f)
                )

                // Credit / Fleet
                PaymentMethodPill(
                    title = "Credit",
                    amount = breakdown.creditAmount,
                    percentage = breakdown.creditPercentage,
                    count = breakdown.creditCount,
                    indicatorColor = Color(0xFF7C3AED),
                    isSelected = selectedMethod.uppercase() == "CREDIT",
                    onClick = { onMethodSelect(if (selectedMethod.uppercase() == "CREDIT") "ALL" else "CREDIT") },
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

@Composable
fun PaymentMethodPill(
    title: String,
    amount: Double,
    percentage: Double,
    count: Int,
    indicatorColor: Color,
    isSelected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(12.dp),
        color = if (isSelected) indicatorColor.copy(alpha = 0.15f) else Color(0xFFF8FAFC),
        border = androidx.compose.foundation.BorderStroke(
            width = if (isSelected) 1.5.dp else 1.dp,
            color = if (isSelected) indicatorColor else CardBorder
        )
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .background(indicatorColor, CircleShape)
                )
                Text(
                    text = title,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = OnSurface
                )
            }
            Text(
                text = "KES ${String.format("%,.0f", amount)}",
                fontSize = 13.sp,
                fontWeight = FontWeight.ExtraBold,
                color = if (isSelected) indicatorColor else OnSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = "${String.format("%.1f", percentage)}% • $count sales",
                fontSize = 9.sp,
                color = TextSecondary
            )
        }
    }
}

// ==================== 6. REPORT SECTION TAB SELECTOR ====================

@Composable
fun ReportTabSelector(
    selectedTab: ReportTab,
    onTabSelect: (ReportTab) -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(elevation = 4.dp, shape = RoundedCornerShape(16.dp), spotColor = Color(0xFF2563EB).copy(alpha = 0.1f)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(6.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            ReportTab.values().forEach { tab ->
                val isSelected = selectedTab == tab
                Surface(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { onTabSelect(tab) },
                    shape = RoundedCornerShape(12.dp),
                    color = if (isSelected) Color(0xFF1E3A8A) else Color.Transparent
                ) {
                    Column(
                        modifier = Modifier.padding(vertical = 10.dp, horizontal = 4.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(tab.icon, fontSize = 16.sp)
                        Text(
                            text = when (tab) {
                                ReportTab.OVERVIEW -> "Overview"
                                ReportTab.STATIONS -> "Stations"
                                ReportTab.PUMPS -> "Pumps & Fuel"
                                ReportTab.DATAGRID -> "DataGrid"
                            },
                            fontSize = 11.sp,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                            color = if (isSelected) Color.White else TextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}

// ==================== 7. LEADING STATIONS SPOTLIGHT ====================

@Composable
fun LeadingStationsSpotlight(
    leadingStations: List<StationReportData>,
    onStationClick: (Int) -> Unit,
    onViewAllStations: () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(elevation = 6.dp, shape = RoundedCornerShape(18.dp), spotColor = Color(0xFFF59E0B).copy(alpha = 0.15f)),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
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
                    Text("🏆", fontSize = 18.sp)
                    Column {
                        Text(
                            text = "Top Performing Stations",
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp,
                            color = OnSurface
                        )
                        Text(
                            text = "Ranked by total turnover",
                            fontSize = 10.sp,
                            color = TextSecondary
                        )
                    }
                }

                TextButton(onClick = onViewAllStations) {
                    Text("View All", fontSize = 12.sp, color = Color(0xFF2563EB), fontWeight = FontWeight.Bold)
                }
            }

            leadingStations.forEachIndexed { index, station ->
                val badgeColor = when (index) {
                    0 -> Color(0xFFF59E0B) // Gold
                    1 -> Color(0xFF94A3B8) // Silver
                    else -> Color(0xFFB45309) // Bronze
                }

                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { onStationClick(station.stationId) },
                    shape = RoundedCornerShape(12.dp),
                    color = Color(0xFFF8FAFC),
                    border = androidx.compose.foundation.BorderStroke(1.dp, CardBorder)
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        // Rank Badge
                        Box(
                            modifier = Modifier
                                .size(28.dp)
                                .background(badgeColor, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "#${index + 1}",
                                color = Color.White,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        // Station Details
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = station.stationName,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = OnSurface
                            )
                            Text(
                                text = "${String.format("%,.1f", station.totalLiters)} L • ${station.transactionCount} sales",
                                fontSize = 10.sp,
                                color = TextSecondary
                            )
                        }

                        // Revenue
                        Column(horizontalAlignment = Alignment.End) {
                            Text(
                                text = "KES ${String.format("%,.0f", station.totalRevenue)}",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color(0xFF1E3A8A)
                            )
                            Text(
                                text = "${String.format("%.1f", station.percentage)}% share",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Color(0xFF10B981)
                            )
                        }
                    }
                }
            }
        }
    }
}

// ==================== 8. MASSIVE STATIONS REPORT ====================

@Composable
fun StationsIntelligenceReport(
    stationsReports: List<StationReportData>,
    selectedStation: StationResponse?,
    onSelectStation: (StationResponse?) -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .shadow(elevation = 6.dp, shape = RoundedCornerShape(18.dp), spotColor = Color(0xFF2563EB).copy(alpha = 0.12f)),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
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
                    Column {
                        Text(
                            text = "Massive Multi-Station Report",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = OnSurface
                        )
                        Text(
                            text = "Detailed audit of all ${stationsReports.size} stations",
                            fontSize = 11.sp,
                            color = TextSecondary
                        )
                    }

                    if (selectedStation != null) {
                        TextButton(onClick = { onSelectStation(null) }) {
                            Text("Show All", color = Color(0xFF2563EB), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        stationsReports.forEach { station ->
            val isCurrentFiltered = selectedStation?.stationId == station.stationId
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .shadow(
                        elevation = if (isCurrentFiltered) 8.dp else 4.dp,
                        shape = RoundedCornerShape(16.dp),
                        spotColor = if (isCurrentFiltered) Color(0xFF2563EB).copy(alpha = 0.25f) else Color.Black.copy(alpha = 0.05f)
                    ),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(
                    containerColor = if (isCurrentFiltered) Color(0xFFF0F7FF) else Color.White
                ),
                border = if (isCurrentFiltered) androidx.compose.foundation.BorderStroke(1.5.dp, Color(0xFF2563EB)) else null
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    // Header Row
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
                                    .background(Color(0xFF2563EB).copy(alpha = 0.12f), CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = "#${station.rank}",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color(0xFF2563EB)
                                )
                            }
                            Column {
                                Text(
                                    text = station.stationName,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = OnSurface
                                )
                                Text(
                                    text = "Code: ${station.stationCode} • ${station.city ?: "Bomet Region"}",
                                    fontSize = 10.sp,
                                    color = TextSecondary
                                )
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (station.isOnline) Color(0xFF10B981).copy(alpha = 0.15f) else Color(0xFF94A3B8).copy(alpha = 0.15f)
                        ) {
                            Text(
                                text = if (station.isOnline) "● ONLINE" else "OFFLINE",
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (station.isOnline) Color(0xFF10B981) else Color(0xFF64748B)
                            )
                        }
                    }

                    // Key Metrics Grid
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        MetricBox(
                            label = "Revenue",
                            value = "KES ${String.format("%,.0f", station.totalRevenue)}",
                            subtext = "${String.format("%.1f", station.percentage)}% of Enterprise",
                            modifier = Modifier.weight(1f)
                        )
                        MetricBox(
                            label = "Volume Sold",
                            value = "${String.format("%,.1f", station.totalLiters)} L",
                            subtext = "${station.transactionCount} Orders",
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // M-Pesa vs Cash Breakdown
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFFF8FAFC))
                            .padding(10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(modifier = Modifier.size(8.dp).background(Color(0xFF10B981), CircleShape))
                            Text("M-Pesa:", fontSize = 11.sp, color = TextSecondary)
                            Text("KES ${String.format("%,.0f", station.mpesaRevenue)}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = OnSurface)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(modifier = Modifier.size(8.dp).background(Color(0xFFF59E0B), CircleShape))
                            Text("Cash:", fontSize = 11.sp, color = TextSecondary)
                            Text("KES ${String.format("%,.0f", station.cashRevenue)}", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = OnSurface)
                        }
                    }

                    // Enterprise Share Progress Bar
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Enterprise Share", fontSize = 10.sp, color = TextSecondary)
                            Text("${String.format("%.1f", station.percentage)}%", fontSize = 10.sp, fontWeight = FontWeight.Bold, color = Color(0xFF2563EB))
                        }
                        LinearProgressIndicator(
                            progress = (station.percentage / 100.0).toFloat().coerceIn(0f, 1f),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(6.dp)
                                .clip(RoundedCornerShape(3.dp)),
                            color = Color(0xFF2563EB),
                            trackColor = Color(0xFFE2E8F0)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun MetricBox(
    label: String,
    value: String,
    subtext: String,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = Color(0xFFF8FAFC),
        border = androidx.compose.foundation.BorderStroke(1.dp, CardBorder)
    ) {
        Column(
            modifier = Modifier.padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(label, fontSize = 10.sp, color = TextSecondary, fontWeight = FontWeight.SemiBold)
            Text(value, fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, color = Color(0xFF1E3A8A), maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(subtext, fontSize = 9.sp, color = TextSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

// ==================== 9. PUMPS & FUEL REPORT ====================

@Composable
fun PumpsAndFuelReport(
    pumpsReports: List<PumpReportData>,
    fuelTypeReports: List<FuelTypeReportData>,
    selectedStation: StationResponse?
) {
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        // FUEL TYPES SECTION
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .shadow(elevation = 6.dp, shape = RoundedCornerShape(18.dp), spotColor = Color(0xFF10B981).copy(alpha = 0.15f)),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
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
                        Text("⛽", fontSize = 18.sp)
                        Column {
                            Text("Fuel Types Breakdown", fontSize = 15.sp, fontWeight = FontWeight.Bold, color = OnSurface)
                            Text("Volume & revenue by fuel grade", fontSize = 10.sp, color = TextSecondary)
                        }
                    }
                }

                if (fuelTypeReports.isEmpty()) {
                    Text("No fuel sales recorded in selected period", fontSize = 12.sp, color = TextSecondary)
                } else {
                    fuelTypeReports.forEach { fuel ->
                        val parsedColor = try {
                            Color(android.graphics.Color.parseColor(fuel.colorCode))
                        } catch (e: Exception) {
                            Color(0xFF2563EB)
                        }

                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFF8FAFC),
                            border = androidx.compose.foundation.BorderStroke(1.dp, CardBorder)
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(12.dp)
                                        .background(parsedColor, CircleShape)
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(fuel.fuelName, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = OnSurface)
                                    Text("${String.format("%,.2f", fuel.totalLiters)} L • Price: KES ${fuel.avgPrice}/L", fontSize = 10.sp, color = TextSecondary)
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    Text("KES ${String.format("%,.0f", fuel.totalRevenue)}", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = OnSurface)
                                    Text("${String.format("%.1f", fuel.percentage)}% volume", fontSize = 10.sp, color = parsedColor, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                    }
                }
            }
        }

        // PUMPS SECTION
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .shadow(elevation = 6.dp, shape = RoundedCornerShape(18.dp), spotColor = Color(0xFF7C3AED).copy(alpha = 0.15f)),
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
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
                    Column {
                        Text(
                            text = if (selectedStation != null)
                                "${selectedStation.stationName} - Pumps"
                            else
                                "All Pumps Across Stations (${pumpsReports.size})",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = OnSurface
                        )
                        Text(
                            text = "Individual nozzle & pump audit",
                            fontSize = 10.sp,
                            color = TextSecondary
                        )
                    }
                }

                if (pumpsReports.isEmpty()) {
                    Text("No pumps match current filters", fontSize = 12.sp, color = TextSecondary)
                } else {
                    pumpsReports.forEach { pump ->
                        val pumpColor = try {
                            Color(android.graphics.Color.parseColor(pump.fuelColor))
                        } catch (e: Exception) {
                            Color(0xFF10B981)
                        }

                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp),
                            color = Color(0xFFF8FAFC),
                            border = androidx.compose.foundation.BorderStroke(1.dp, CardBorder)
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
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
                                                .size(30.dp)
                                                .background(pumpColor.copy(alpha = 0.15f), CircleShape),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                Icons.Rounded.LocalGasStation,
                                                contentDescription = null,
                                                tint = pumpColor,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                        Column {
                                            Text(
                                                text = "${pump.pumpName} • ${pump.stationName}",
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = OnSurface
                                            )
                                            Text(
                                                text = pump.fuelTypeName,
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = pumpColor
                                            )
                                        }
                                    }

                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(
                                            text = "KES ${String.format("%,.0f", pump.totalRevenue)}",
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = Color(0xFF1E3A8A)
                                        )
                                        Text(
                                            text = "${String.format("%,.1f", pump.totalLiters)} Litres",
                                            fontSize = 10.sp,
                                            color = TextSecondary
                                        )
                                    }
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text("${pump.transactionCount} transactions", fontSize = 10.sp, color = TextSecondary)
                                    Text("Avg: KES ${String.format("%,.0f", pump.avgTicketSize)} / sale", fontSize = 10.sp, color = TextSecondary)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

// ==================== 10. ULTRA TRANSACTION DATAGRID ====================

@Composable
fun UltraTransactionDataGrid(
    transactions: List<TransactionItem>,
    currentPage: Int,
    pageSize: Int,
    totalCount: Int,
    searchQuery: String,
    onSearchChange: (String) -> Unit,
    onPageChange: (Int) -> Unit,
    selectedStatus: StatusFilter,
    onStatusChange: (StatusFilter) -> Unit,
    selectedPaymentMethod: String,
    onPaymentMethodChange: (String) -> Unit
) {
    val totalPages = if (totalCount == 0) 1 else (totalCount + pageSize - 1) / pageSize
    val startItem = if (totalCount == 0) 0 else currentPage * pageSize + 1
    val endItem = minOf((currentPage + 1) * pageSize, totalCount)

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(elevation = 6.dp, shape = RoundedCornerShape(18.dp), spotColor = Color(0xFF2563EB).copy(alpha = 0.12f)),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Header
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
                            .background(Color(0xFF2563EB).copy(alpha = 0.12f), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Rounded.TableChart,
                            contentDescription = null,
                            tint = Color(0xFF2563EB),
                            modifier = Modifier.size(18.dp)
                        )
                    }
                    Text(
                        text = "Transactions DataGrid",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = OnSurface
                    )
                }

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = Color(0xFF2563EB).copy(alpha = 0.1f)
                ) {
                    Text(
                        text = "$startItem-$endItem of $totalCount",
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF2563EB)
                    )
                }
            }

            // Search Bar
            OutlinedTextField(
                value = searchQuery,
                onValueChange = onSearchChange,
                placeholder = { Text("Search receipt, attendant, pump, station, phone...", fontSize = 12.sp) },
                leadingIcon = {
                    Icon(
                        Icons.Rounded.Search,
                        contentDescription = null,
                        tint = Color(0xFF2563EB),
                        modifier = Modifier.size(20.dp)
                    )
                },
                trailingIcon = {
                    if (searchQuery.isNotEmpty()) {
                        IconButton(onClick = { onSearchChange("") }) {
                            Icon(Icons.Rounded.Clear, contentDescription = "Clear", modifier = Modifier.size(18.dp))
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = Color(0xFF2563EB),
                    unfocusedBorderColor = CardBorder
                ),
                singleLine = true
            )

            // Method Quick Filter Row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                FilterPill(
                    label = "All Methods",
                    isSelected = selectedPaymentMethod.uppercase() == "ALL",
                    onClick = { onPaymentMethodChange("ALL") }
                )
                FilterPill(
                    label = "M-Pesa Only",
                    isSelected = selectedPaymentMethod.uppercase() == "MPESA",
                    onClick = { onPaymentMethodChange("MPESA") }
                )
                FilterPill(
                    label = "Cash Only",
                    isSelected = selectedPaymentMethod.uppercase() == "CASH",
                    onClick = { onPaymentMethodChange("CASH") }
                )
                FilterPill(
                    label = "Credit / Fleet",
                    isSelected = selectedPaymentMethod.uppercase() == "CREDIT",
                    onClick = { onPaymentMethodChange("CREDIT") }
                )
            }

            // Transactions Records List
            if (transactions.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(120.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text("No transactions match criteria", color = TextSecondary, fontSize = 13.sp)
                        Text("Try adjusting date or filters", color = TextTertiary, fontSize = 11.sp)
                    }
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    transactions.forEach { tx ->
                        DataGridRowCard(transaction = tx)
                    }
                }
            }

            // Modern Pagination Controls
            if (totalPages > 1) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = { if (currentPage > 0) onPageChange(currentPage - 1) },
                        enabled = currentPage > 0
                    ) {
                        Icon(
                            Icons.Rounded.ChevronLeft,
                            contentDescription = "Previous",
                            tint = if (currentPage > 0) Color(0xFF2563EB) else TextTertiary
                        )
                    }

                    Text(
                        text = "Page ${currentPage + 1} of $totalPages",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = OnSurface,
                        modifier = Modifier.padding(horizontal = 12.dp)
                    )

                    IconButton(
                        onClick = { if (currentPage < totalPages - 1) onPageChange(currentPage + 1) },
                        enabled = currentPage < totalPages - 1
                    ) {
                        Icon(
                            Icons.Rounded.ChevronRight,
                            contentDescription = "Next",
                            tint = if (currentPage < totalPages - 1) Color(0xFF2563EB) else TextTertiary
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun DataGridRowCard(transaction: TransactionItem) {
    val isMpesa = transaction.paymentMethod.contains("mpesa", ignoreCase = true) || !transaction.mpesaReceipt.isNullOrEmpty()
    val statusColor = when (transaction.status.uppercase()) {
        "SUCCESS" -> Color(0xFF10B981)
        "PENDING" -> Color(0xFFF59E0B)
        else -> Color(0xFFEF4444)
    }

    AuroraGlassCard(
        modifier = Modifier.fillMaxWidth(),
        cornerRadius = 16.dp
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            // Line 1: Receipt / Sale ID + Time + Status Chip
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = if (isMpesa) AuroraSoftEmerald else AuroraSoftBlue,
                        border = androidx.compose.foundation.BorderStroke(
                            1.dp,
                            if (isMpesa) Color(0xFFA7F3D0) else AuroraBorderBlue
                        )
                    ) {
                        Text(
                            text = transaction.mpesaReceipt ?: transaction.saleIdNo,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (isMpesa) AuroraEmerald else AuroraNavy,
                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp)
                        )
                    }
                    Text(
                        text = "${transaction.date} • ${transaction.time}",
                        fontSize = 10.sp,
                        color = TextSecondary
                    )
                }

                AuroraStatusBadge(
                    text = transaction.status.uppercase(),
                    color = statusColor,
                    showDot = true
                )
            }

            // Line 2: Station + Pump + Fuel Type & Litres
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = if (transaction.stationName.isNotEmpty()) "${transaction.stationName} • " else "",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = OnSurface
                    )
                    Text(
                        text = transaction.pumpName,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        color = TextSecondary
                    )
                    if (transaction.fuelTypeName.isNotEmpty()) {
                        Text(
                            text = "(${transaction.fuelTypeName})",
                            fontSize = 10.sp,
                            color = Color(0xFF10B981),
                            fontWeight = FontWeight.Medium
                        )
                    }
                }

                if (transaction.litersSold > 0) {
                    Text(
                        text = "${String.format("%,.2f", transaction.litersSold)} L",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = TextSecondary
                    )
                }
            }

            // Line 3: Attendant + Method + Amount
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = "Attendant: ${transaction.userName}",
                        fontSize = 10.sp,
                        color = TextSecondary
                    )
                    Surface(
                        shape = RoundedCornerShape(4.dp),
                        color = if (isMpesa) Color(0xFF10B981).copy(alpha = 0.12f) else Color(0xFFF59E0B).copy(alpha = 0.12f)
                    ) {
                        Text(
                            text = if (isMpesa) "M-PESA" else "CASH",
                            modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp),
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (isMpesa) Color(0xFF10B981) else Color(0xFFD97706)
                        )
                    }
                }

                Text(
                    text = "KES ${String.format("%,.0f", transaction.amount)}",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color(0xFF1E3A8A)
                )
            }
        }
    }
}

// ==================== 11. MODERN CHART CARD ====================

@Composable
fun ModernChartCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    gradientColors: List<Color>,
    content: @Composable () -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(
                elevation = 6.dp,
                shape = RoundedCornerShape(18.dp),
                spotColor = gradientColors.firstOrNull()?.copy(alpha = 0.15f) ?: Color.Black.copy(alpha = 0.05f)
            ),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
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
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .background(
                                Brush.linearGradient(gradientColors),
                                CircleShape
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            icon,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                    Column {
                        Text(
                            text = title,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = OnSurface
                        )
                        Text(
                            text = subtitle,
                            fontSize = 11.sp,
                            color = TextSecondary
                        )
                    }
                }
            }

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp)
            ) {
                content()
            }
        }
    }
}

