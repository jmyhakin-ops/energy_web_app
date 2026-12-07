package com.energyapp.ui.screens.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.SupabaseApiService
import com.energyapp.data.remote.models.FuelTypeResponse
import com.energyapp.data.remote.models.PumpResponse
import com.energyapp.data.remote.models.SaleResponse
import com.energyapp.data.remote.models.StationResponse
import com.energyapp.data.remote.models.UserResponse
import com.energyapp.ui.components.TransactionItem
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.*
import javax.inject.Inject

data class SalesRecord(
    val saleId: Int,
    val saleIdNo: String,
    val amount: Double,
    val saleTime: String,
    val customerMobileNo: String,
    val mpesaReceiptNumber: String?,
    val transactionStatus: String,
    val paymentMethod: String,
    val pumpId: Int,
    val pumpName: String,
    val attendantId: Int,
    val attendantName: String,
    val stationId: Int?,
    val stationName: String,
    val fuelTypeId: Int?,
    val fuelTypeName: String,
    val litersSold: Double,
    val pricePerLiter: Double
)

enum class DateFilter {
    TODAY,
    YESTERDAY,
    WEEK,
    MONTH,
    CUSTOM
}

enum class StatusFilter {
    ALL,
    SUCCESS,
    PENDING,
    FAILED
}

enum class ShiftFilter {
    ALL,
    DAY,
    NIGHT
}

enum class ReportTab(val title: String, val icon: String) {
    OVERVIEW("Overview & Trends", "📊"),
    STATIONS("Stations Report", "🏢"),
    PUMPS("Pumps & Fuel", "⛽"),
    DATAGRID("Transactions Grid", "📑")
}

data class StationReportData(
    val stationId: Int,
    val stationCode: String,
    val stationName: String,
    val city: String?,
    val totalRevenue: Double,
    val totalLiters: Double,
    val transactionCount: Int,
    val mpesaRevenue: Double,
    val cashRevenue: Double,
    val percentage: Double,
    val rank: Int = 0,
    val isOnline: Boolean = true
)

data class PumpReportData(
    val pumpId: Int,
    val pumpName: String,
    val stationId: Int,
    val stationName: String,
    val fuelTypeName: String,
    val fuelColor: String,
    val totalRevenue: Double,
    val totalLiters: Double,
    val transactionCount: Int,
    val avgTicketSize: Double,
    val sharePercentage: Double
)

data class FuelTypeReportData(
    val fuelTypeId: Int,
    val fuelName: String,
    val colorCode: String,
    val totalRevenue: Double,
    val totalLiters: Double,
    val transactionCount: Int,
    val avgPrice: Double,
    val percentage: Double
)

data class PaymentMethodBreakdown(
    val mpesaAmount: Double = 0.0,
    val mpesaCount: Int = 0,
    val mpesaPercentage: Double = 0.0,
    val cashAmount: Double = 0.0,
    val cashCount: Int = 0,
    val cashPercentage: Double = 0.0,
    val creditAmount: Double = 0.0,
    val creditCount: Int = 0,
    val creditPercentage: Double = 0.0
)

data class PumpChartData(
    val pumpName: String,
    val totalSales: Double
)

data class UserSalesChartData(
    val userName: String,
    val userId: Int,
    val totalSales: Double
)

data class HourlySalesData(
    val hour: Int,
    val label: String,
    val amount: Double
)

data class ReportsUiState(
    val selectedTab: ReportTab = ReportTab.OVERVIEW,
    val sales: List<SalesRecord> = emptyList(),
    val filteredSales: List<SalesRecord> = emptyList(),
    val stations: List<StationResponse> = emptyList(),
    val pumps: List<PumpResponse> = emptyList(),
    val attendants: List<UserResponse> = emptyList(),
    val fuelTypes: List<FuelTypeResponse> = emptyList(),
    
    val selectedStation: StationResponse? = null,
    val selectedPump: PumpResponse? = null,
    val selectedAttendant: UserResponse? = null,
    val selectedFuelType: FuelTypeResponse? = null,
    val selectedPaymentMethod: String = "ALL", // ALL, MPESA, CASH, CREDIT
    
    val searchQuery: String = "",
    val totalSales: Double = 0.0,
    val totalLiters: Double = 0.0,
    val mpesaSales: Double = 0.0,
    val cashSales: Double = 0.0,
    val creditSales: Double = 0.0,
    val avgTicketSize: Double = 0.0,
    val transactionCount: Int = 0,
    val successfulCount: Int = 0,
    val pendingCount: Int = 0,
    val failedCount: Int = 0,
    val isLoading: Boolean = false,
    val error: String? = null,
    
    // Date filtering
    val dateFilter: DateFilter = DateFilter.TODAY,
    val startDate: Long = System.currentTimeMillis(),
    val endDate: Long = System.currentTimeMillis(),
    val startDateFormatted: String = "",
    val endDateFormatted: String = "",
    
    // Status filtering
    val statusFilter: StatusFilter = StatusFilter.ALL,
    
    // Shift filtering
    val shiftFilter: ShiftFilter = ShiftFilter.ALL,
    
    // Aggregated reports
    val leadingStations: List<StationReportData> = emptyList(),
    val allStationsReports: List<StationReportData> = emptyList(),
    val pumpsReports: List<PumpReportData> = emptyList(),
    val fuelTypeReports: List<FuelTypeReportData> = emptyList(),
    val paymentBreakdown: PaymentMethodBreakdown = PaymentMethodBreakdown(),
    
    // Chart data
    val salesTrendData: List<Double> = emptyList(),
    val salesTrendLabels: List<String> = emptyList(),
    val pumpChartData: List<PumpChartData> = emptyList(),
    val userSalesChartData: List<UserSalesChartData> = emptyList(),
    val salesDistributionData: List<Double> = emptyList(),
    val hourlySalesData: List<HourlySalesData> = emptyList(),
    
    // Filters visibility
    val showFilters: Boolean = false,
    
    // Pagination
    val currentPage: Int = 0,
    val pageSize: Int = 15,
    
    // Transaction items for DataGrid table
    val transactionItems: List<TransactionItem> = emptyList()
)

@HiltViewModel
class ReportsViewModel @Inject constructor(
    private val apiService: SupabaseApiService
) : ViewModel() {

    private val _uiState = MutableStateFlow(ReportsUiState())
    val uiState: StateFlow<ReportsUiState> = _uiState.asStateFlow()

    private var allSalesRaw: List<SaleResponse> = emptyList()
    private var allStationsMap: Map<Int, StationResponse> = emptyMap()
    private var allPumpsMap: Map<Int, PumpResponse> = emptyMap()
    private var allFuelTypesMap: Map<Int, FuelTypeResponse> = emptyMap()
    private var allUsersMap: Map<Int, UserResponse> = emptyMap()

    private val dateFormat = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())
    private val displayDateFormat = SimpleDateFormat("dd MMM yyyy", Locale.getDefault())

    init {
        // Initialize with Today's start and end timestamps
        initTodayDates()
        loadData()
    }

    private fun initTodayDates() {
        val calendar = Calendar.getInstance()
        calendar.set(Calendar.HOUR_OF_DAY, 0)
        calendar.set(Calendar.MINUTE, 0)
        calendar.set(Calendar.SECOND, 0)
        calendar.set(Calendar.MILLISECOND, 0)
        val startOfDay = calendar.timeInMillis
        
        calendar.set(Calendar.HOUR_OF_DAY, 23)
        calendar.set(Calendar.MINUTE, 59)
        calendar.set(Calendar.SECOND, 59)
        calendar.set(Calendar.MILLISECOND, 999)
        val endOfDay = calendar.timeInMillis

        _uiState.update {
            it.copy(
                startDate = startOfDay,
                endDate = endOfDay,
                startDateFormatted = displayDateFormat.format(Date(startOfDay)),
                endDateFormatted = displayDateFormat.format(Date(endOfDay))
            )
        }
    }

    fun loadData() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }

            try {
                // 1. Fetch Stations
                val stationsResult = apiService.getStations()
                val stations = stationsResult.getOrNull() ?: emptyList()
                allStationsMap = stations.associateBy { it.stationId }

                // 2. Fetch Pumps
                val pumpsResult = apiService.getPumps()
                val pumps = pumpsResult.getOrNull() ?: emptyList()
                allPumpsMap = pumps.associateBy { it.pumpId }

                // 3. Fetch Fuel Types
                val fuelTypesResult = apiService.getFuelTypes()
                val fuelTypes = fuelTypesResult.getOrNull() ?: emptyList()
                allFuelTypesMap = fuelTypes.associateBy { it.fuelTypeId }

                // 4. Fetch Users (Attendants)
                val usersResult = apiService.getAllUsers()
                val users = usersResult.getOrNull() ?: emptyList()
                val attendants = users.filter { it.roleName == "Pump Attendant" || it.roleName == "attendant" }
                allUsersMap = users.associateBy { it.userId }

                // 5. Fetch Sales
                val salesResult = apiService.getAllSales()
                allSalesRaw = salesResult.getOrNull() ?: emptyList()

                val salesRecords = mapSalesToRecords(allSalesRaw)

                _uiState.update {
                    it.copy(
                        stations = stations,
                        pumps = pumps,
                        fuelTypes = fuelTypes,
                        attendants = attendants,
                        sales = salesRecords,
                        isLoading = false
                    )
                }

                applyFilters()

            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        error = "Failed to load reports: ${e.message}"
                    )
                }
            }
        }
    }

    private fun mapSalesToRecords(sales: List<SaleResponse>): List<SalesRecord> {
        return sales.map { sale ->
            val pump = allPumpsMap[sale.pumpId]
            
            // Resolve station: sale.stationId -> pump.stationId -> Kaplong (1)
            val stationId = sale.stationId ?: pump?.stationId ?: 1
            val station = allStationsMap[stationId]
            val stationName = station?.stationName ?: "Station $stationId"

            // Resolve fuel type: sale.fuelTypeId -> pump.fuelTypeId -> Super Petrol (1)
            val fuelTypeId = sale.fuelTypeId ?: pump?.fuelTypeId ?: 1
            val fuelType = allFuelTypesMap[fuelTypeId]
            val fuelTypeName = fuelType?.fuelName ?: "Super Petrol"

            val attendant = allUsersMap[sale.attendantId]
            val attendantName = attendant?.fullName ?: "Staff #${sale.attendantId}"

            // Resolve price per liter
            val pricePerLiter = when {
                sale.pricePerLiter != null && sale.pricePerLiter > 0.0 -> sale.pricePerLiter
                fuelType != null && fuelType.pricePerLiter > 0.0 -> fuelType.pricePerLiter
                else -> 178.70
            }

            // Resolve liters sold
            val litersSold = when {
                sale.litersSold != null && sale.litersSold > 0.0 -> sale.litersSold
                pricePerLiter > 0.0 && sale.amount > 0.0 -> sale.amount / pricePerLiter
                else -> 0.0
            }

            // Normalize payment method
            val paymentMethod = when {
                sale.paymentMethod.isNotEmpty() -> sale.paymentMethod.lowercase()
                !sale.mpesaReceiptNumber.isNullOrEmpty() -> "mpesa"
                else -> "cash"
            }

            SalesRecord(
                saleId = sale.saleId,
                saleIdNo = sale.saleIdNo,
                amount = sale.amount,
                saleTime = sale.saleTime,
                customerMobileNo = sale.customerMobileNo ?: "",
                mpesaReceiptNumber = sale.mpesaReceiptNumber,
                transactionStatus = sale.transactionStatus.ifEmpty { "SUCCESS" },
                paymentMethod = paymentMethod,
                pumpId = sale.pumpId,
                pumpName = pump?.pumpName ?: "Pump ${sale.pumpId}",
                attendantId = sale.attendantId,
                attendantName = attendantName,
                stationId = stationId,
                stationName = stationName,
                fuelTypeId = fuelTypeId,
                fuelTypeName = fuelTypeName,
                litersSold = litersSold,
                pricePerLiter = pricePerLiter
            )
        }
    }

    fun selectTab(tab: ReportTab) {
        _uiState.update { it.copy(selectedTab = tab) }
    }

    fun selectStation(station: StationResponse?) {
        _uiState.update { it.copy(selectedStation = station, currentPage = 0) }
        applyFilters()
    }

    fun selectPump(pump: PumpResponse?) {
        _uiState.update { it.copy(selectedPump = pump, currentPage = 0) }
        applyFilters()
    }

    fun selectAttendant(attendant: UserResponse?) {
        _uiState.update { it.copy(selectedAttendant = attendant, currentPage = 0) }
        applyFilters()
    }

    fun selectFuelType(fuelType: FuelTypeResponse?) {
        _uiState.update { it.copy(selectedFuelType = fuelType, currentPage = 0) }
        applyFilters()
    }

    fun setPaymentMethodFilter(method: String) {
        _uiState.update { it.copy(selectedPaymentMethod = method, currentPage = 0) }
        applyFilters()
    }

    fun setDateFilter(filter: DateFilter) {
        val calendar = Calendar.getInstance()
        val now = calendar.timeInMillis
        
        val (startDate, endDate) = when (filter) {
            DateFilter.TODAY -> {
                calendar.set(Calendar.HOUR_OF_DAY, 0)
                calendar.set(Calendar.MINUTE, 0)
                calendar.set(Calendar.SECOND, 0)
                calendar.set(Calendar.MILLISECOND, 0)
                val s = calendar.timeInMillis
                calendar.set(Calendar.HOUR_OF_DAY, 23)
                calendar.set(Calendar.MINUTE, 59)
                calendar.set(Calendar.SECOND, 59)
                val e = calendar.timeInMillis
                Pair(s, e)
            }
            DateFilter.YESTERDAY -> {
                calendar.add(Calendar.DAY_OF_YEAR, -1)
                calendar.set(Calendar.HOUR_OF_DAY, 0)
                calendar.set(Calendar.MINUTE, 0)
                calendar.set(Calendar.SECOND, 0)
                calendar.set(Calendar.MILLISECOND, 0)
                val s = calendar.timeInMillis
                calendar.set(Calendar.HOUR_OF_DAY, 23)
                calendar.set(Calendar.MINUTE, 59)
                calendar.set(Calendar.SECOND, 59)
                val e = calendar.timeInMillis
                Pair(s, e)
            }
            DateFilter.WEEK -> {
                calendar.add(Calendar.DAY_OF_YEAR, -7)
                calendar.set(Calendar.HOUR_OF_DAY, 0)
                calendar.set(Calendar.MINUTE, 0)
                calendar.set(Calendar.SECOND, 0)
                val s = calendar.timeInMillis
                Pair(s, now)
            }
            DateFilter.MONTH -> {
                calendar.add(Calendar.DAY_OF_YEAR, -30)
                calendar.set(Calendar.HOUR_OF_DAY, 0)
                calendar.set(Calendar.MINUTE, 0)
                calendar.set(Calendar.SECOND, 0)
                val s = calendar.timeInMillis
                Pair(s, now)
            }
            DateFilter.CUSTOM -> {
                Pair(_uiState.value.startDate, _uiState.value.endDate)
            }
        }

        _uiState.update {
            it.copy(
                dateFilter = filter,
                startDate = startDate,
                endDate = endDate,
                startDateFormatted = displayDateFormat.format(Date(startDate)),
                endDateFormatted = displayDateFormat.format(Date(endDate)),
                currentPage = 0
            )
        }
        applyFilters()
    }

    fun setCustomDateRange(start: Long, end: Long) {
        val s = minOf(start, end)
        val e = maxOf(start, end)
        
        // Normalize end date to end of day if same day
        val cal = Calendar.getInstance()
        cal.timeInMillis = e
        cal.set(Calendar.HOUR_OF_DAY, 23)
        cal.set(Calendar.MINUTE, 59)
        cal.set(Calendar.SECOND, 59)
        val finalEnd = cal.timeInMillis

        _uiState.update {
            it.copy(
                dateFilter = DateFilter.CUSTOM,
                startDate = s,
                endDate = finalEnd,
                startDateFormatted = displayDateFormat.format(Date(s)),
                endDateFormatted = displayDateFormat.format(Date(finalEnd)),
                currentPage = 0
            )
        }
        applyFilters()
    }

    fun setStartDate(start: Long) {
        setCustomDateRange(start, _uiState.value.endDate)
    }

    fun setEndDate(end: Long) {
        setCustomDateRange(_uiState.value.startDate, end)
    }

    fun setStatusFilter(status: StatusFilter) {
        _uiState.update { it.copy(statusFilter = status, currentPage = 0) }
        applyFilters()
    }

    fun setShiftFilter(shift: ShiftFilter) {
        _uiState.update { it.copy(shiftFilter = shift, currentPage = 0) }
        applyFilters()
    }

    fun toggleFilters() {
        _uiState.update { it.copy(showFilters = !it.showFilters) }
    }

    fun onSearchChange(query: String) {
        _uiState.update { it.copy(searchQuery = query, currentPage = 0) }
        applyFilters()
    }

    fun setPage(page: Int) {
        _uiState.update { it.copy(currentPage = page) }
        updatePaginatedItems()
    }

    private fun applyFilters() {
        val state = _uiState.value
        val startDateStr = dateFormat.format(Date(state.startDate))
        val endDateStr = dateFormat.format(Date(state.endDate))

        val filteredSales = state.sales.filter { sale ->
            // Date filter comparison (ISO string comparison YYYY-MM-DD)
            val saleDate = sale.saleTime.take(10)
            val matchesDate = saleDate.isNotEmpty() && saleDate >= startDateStr && saleDate <= endDateStr

            // Station filter
            val matchesStation = state.selectedStation?.let { sale.stationId == it.stationId } ?: true

            // Pump filter
            val matchesPump = state.selectedPump?.let { sale.pumpId == it.pumpId } ?: true

            // Fuel Type filter
            val matchesFuelType = state.selectedFuelType?.let { sale.fuelTypeId == it.fuelTypeId } ?: true

            // Attendant filter
            val matchesAttendant = state.selectedAttendant?.let { sale.attendantId == it.userId } ?: true

            // Payment Method filter
            val matchesPaymentMethod = when (state.selectedPaymentMethod.uppercase()) {
                "ALL" -> true
                "MPESA" -> sale.paymentMethod.contains("mpesa", ignoreCase = true) || !sale.mpesaReceiptNumber.isNullOrEmpty()
                "CASH" -> sale.paymentMethod.contains("cash", ignoreCase = true) && sale.mpesaReceiptNumber.isNullOrEmpty()
                "CREDIT" -> sale.paymentMethod.contains("credit", ignoreCase = true) || sale.paymentMethod.contains("fleet", ignoreCase = true)
                else -> true
            }

            // Status filter
            val matchesStatus = when (state.statusFilter) {
                StatusFilter.ALL -> true
                StatusFilter.SUCCESS -> sale.transactionStatus.uppercase() == "SUCCESS"
                StatusFilter.PENDING -> sale.transactionStatus.uppercase() == "PENDING"
                StatusFilter.FAILED -> sale.transactionStatus.uppercase() in listOf("FAILED", "CANCELLED", "ERROR")
            }

            // Shift filter
            val matchesShift = when (state.shiftFilter) {
                ShiftFilter.ALL -> true
                ShiftFilter.DAY -> {
                    try {
                        val timeStr = sale.saleTime.substringAfter("T").substringAfter(" ").take(5)
                        val hour = timeStr.substringBefore(":").toIntOrNull() ?: 12
                        hour in 6..17
                    } catch (e: Exception) { true }
                }
                ShiftFilter.NIGHT -> {
                    try {
                        val timeStr = sale.saleTime.substringAfter("T").substringAfter(" ").take(5)
                        val hour = timeStr.substringBefore(":").toIntOrNull() ?: 12
                        hour < 6 || hour >= 18
                    } catch (e: Exception) { true }
                }
            }

            // Search query
            val matchesSearch = state.searchQuery.takeIf { it.isNotEmpty() }?.let { query ->
                sale.saleIdNo.contains(query, ignoreCase = true) ||
                sale.stationName.contains(query, ignoreCase = true) ||
                sale.pumpName.contains(query, ignoreCase = true) ||
                sale.fuelTypeName.contains(query, ignoreCase = true) ||
                sale.attendantName.contains(query, ignoreCase = true) ||
                sale.customerMobileNo.contains(query, ignoreCase = true) ||
                (sale.mpesaReceiptNumber?.contains(query, ignoreCase = true) == true) ||
                sale.amount.toString().contains(query)
            } ?: true

            matchesDate && matchesStation && matchesPump && matchesFuelType && matchesAttendant && matchesPaymentMethod && matchesStatus && matchesShift && matchesSearch
        }

        // Summary Aggregations
        val totalSales = filteredSales.sumOf { it.amount }
        val totalLiters = filteredSales.sumOf { it.litersSold }
        val transactionCount = filteredSales.size
        val avgTicketSize = if (transactionCount > 0) totalSales / transactionCount else 0.0

        val successfulCount = filteredSales.count { it.transactionStatus.uppercase() == "SUCCESS" }
        val pendingCount = filteredSales.count { it.transactionStatus.uppercase() == "PENDING" }
        val failedCount = filteredSales.count { it.transactionStatus.uppercase() in listOf("FAILED", "CANCELLED", "ERROR") }

        // Payment Split
        val mpesaSalesList = filteredSales.filter { it.paymentMethod.contains("mpesa", ignoreCase = true) || !it.mpesaReceiptNumber.isNullOrEmpty() }
        val mpesaSales = mpesaSalesList.sumOf { it.amount }
        val mpesaCount = mpesaSalesList.size
        val mpesaPercentage = if (totalSales > 0) (mpesaSales / totalSales) * 100.0 else 0.0

        val cashSalesList = filteredSales.filter { it.paymentMethod.contains("cash", ignoreCase = true) && it.mpesaReceiptNumber.isNullOrEmpty() }
        val cashSales = cashSalesList.sumOf { it.amount }
        val cashCount = cashSalesList.size
        val cashPercentage = if (totalSales > 0) (cashSales / totalSales) * 100.0 else 0.0

        val creditSalesList = filteredSales.filter { it.paymentMethod.contains("credit", ignoreCase = true) || it.paymentMethod.contains("fleet", ignoreCase = true) }
        val creditSales = creditSalesList.sumOf { it.amount }
        val creditCount = creditSalesList.size
        val creditPercentage = if (totalSales > 0) (creditSales / totalSales) * 100.0 else 0.0

        val paymentBreakdown = PaymentMethodBreakdown(
            mpesaAmount = mpesaSales,
            mpesaCount = mpesaCount,
            mpesaPercentage = mpesaPercentage,
            cashAmount = cashSales,
            cashCount = cashCount,
            cashPercentage = cashPercentage,
            creditAmount = creditSales,
            creditCount = creditCount,
            creditPercentage = creditPercentage
        )

        // 1. ALL STATIONS REPORT & LEADING STATIONS (Multi-Station Intelligence)
        val stationsReportsList = state.stations.map { station ->
            val stationSales = filteredSales.filter { it.stationId == station.stationId }
            val stationRevenue = stationSales.sumOf { it.amount }
            val stationLiters = stationSales.sumOf { it.litersSold }
            val stationMpesa = stationSales.filter { !it.mpesaReceiptNumber.isNullOrEmpty() || it.paymentMethod.contains("mpesa", ignoreCase = true) }.sumOf { it.amount }
            val stationCash = stationRevenue - stationMpesa
            val percentage = if (totalSales > 0) (stationRevenue / totalSales) * 100.0 else 0.0

            StationReportData(
                stationId = station.stationId,
                stationCode = station.stationCode,
                stationName = station.stationName,
                city = station.city,
                totalRevenue = stationRevenue,
                totalLiters = stationLiters,
                transactionCount = stationSales.size,
                mpesaRevenue = stationMpesa,
                cashRevenue = stationCash,
                percentage = percentage,
                isOnline = station.isOnline
            )
        }.sortedByDescending { it.totalRevenue }
         .mapIndexed { index, report -> report.copy(rank = index + 1) }

        val leadingStations = stationsReportsList.filter { it.totalRevenue > 0 || it.transactionCount > 0 }
            .ifEmpty { stationsReportsList.take(5) }

        // 2. PUMPS REPORT (Multi-Pump Intelligence)
        val relevantPumps = if (state.selectedStation != null) {
            state.pumps.filter { it.stationId == state.selectedStation.stationId }
        } else {
            state.pumps
        }

        val pumpsReportsList = relevantPumps.map { pump ->
            val pumpSales = filteredSales.filter { it.pumpId == pump.pumpId }
            val pumpRevenue = pumpSales.sumOf { it.amount }
            val pumpLiters = pumpSales.sumOf { it.litersSold }
            val pumpCount = pumpSales.size
            val avgTicket = if (pumpCount > 0) pumpRevenue / pumpCount else 0.0
            val share = if (totalSales > 0) (pumpRevenue / totalSales) * 100.0 else 0.0

            val fuelType = allFuelTypesMap[pump.fuelTypeId]
            val fuelName = fuelType?.fuelName ?: "Super Petrol"
            val fuelColor = fuelType?.colorCode ?: "#10B981"
            val station = allStationsMap[pump.stationId]
            val stationName = station?.stationName ?: "Station ${pump.stationId}"

            PumpReportData(
                pumpId = pump.pumpId,
                pumpName = pump.pumpName,
                stationId = pump.stationId ?: 1,
                stationName = stationName,
                fuelTypeName = fuelName,
                fuelColor = fuelColor,
                totalRevenue = pumpRevenue,
                totalLiters = pumpLiters,
                transactionCount = pumpCount,
                avgTicketSize = avgTicket,
                sharePercentage = share
            )
        }.sortedByDescending { it.totalRevenue }

        // 3. FUEL TYPES REPORT
        val fuelTypeReportsList = state.fuelTypes.map { fuelType ->
            val fuelSales = filteredSales.filter { it.fuelTypeId == fuelType.fuelTypeId }
            val fuelRevenue = fuelSales.sumOf { it.amount }
            val fuelLiters = fuelSales.sumOf { it.litersSold }
            val percentage = if (totalSales > 0) (fuelRevenue / totalSales) * 100.0 else 0.0

            FuelTypeReportData(
                fuelTypeId = fuelType.fuelTypeId,
                fuelName = fuelType.fuelName,
                colorCode = fuelType.colorCode ?: "#3B82F6",
                totalRevenue = fuelRevenue,
                totalLiters = fuelLiters,
                transactionCount = fuelSales.size,
                avgPrice = fuelType.pricePerLiter,
                percentage = percentage
            )
        }.filter { it.totalRevenue > 0 || it.totalLiters > 0 }

        // 4. CHART DATA
        // Sales Trend (Daily or 7 days)
        val trendData = mutableListOf<Double>()
        val trendLabels = mutableListOf<String>()
        val calendar = Calendar.getInstance()
        for (i in 6 downTo 0) {
            calendar.time = Date()
            calendar.add(Calendar.DAY_OF_MONTH, -i)
            val dayStr = dateFormat.format(calendar.time)
            val dayLabel = SimpleDateFormat("EEE", Locale.getDefault()).format(calendar.time)

            val daySales = state.sales.filter { sale ->
                sale.saleTime.startsWith(dayStr) &&
                (state.selectedStation == null || sale.stationId == state.selectedStation.stationId)
            }.sumOf { it.amount }

            trendData.add(daySales)
            trendLabels.add(dayLabel)
        }

        // Pump Bar Chart Data
        val pumpChartData = pumpsReportsList.map {
            PumpChartData(it.pumpName, it.totalRevenue)
        }.take(8)

        // Attendant Sales Chart Data
        val userSalesChartData = state.attendants.map { attendant ->
            UserSalesChartData(
                userName = attendant.fullName,
                userId = attendant.userId,
                totalSales = filteredSales.filter { it.attendantId == attendant.userId }.sumOf { it.amount }
            )
        }.filter { it.totalSales > 0 }.sortedByDescending { it.totalSales }

        // Sales distribution
        val salesDistributionData = filteredSales.map { it.amount }

        // Hourly sales
        val hourlySalesData = (0..23).map { hour ->
            val hourLabel = if (hour < 12) "${hour}AM" else if (hour == 12) "12PM" else "${hour - 12}PM"
            val hourSales = filteredSales.filter { sale ->
                try {
                    val timeStr = sale.saleTime.substringAfter("T").substringAfter(" ").take(5)
                    val saleHour = timeStr.substringBefore(":").toIntOrNull() ?: 0
                    saleHour == hour
                } catch (e: Exception) { false }
            }.sumOf { it.amount }
            HourlySalesData(hour, hourLabel, hourSales)
        }.filter { it.amount > 0 }

        _uiState.update {
            it.copy(
                filteredSales = filteredSales,
                totalSales = totalSales,
                totalLiters = totalLiters,
                mpesaSales = mpesaSales,
                cashSales = cashSales,
                creditSales = creditSales,
                avgTicketSize = avgTicketSize,
                transactionCount = transactionCount,
                successfulCount = successfulCount,
                pendingCount = pendingCount,
                failedCount = failedCount,
                paymentBreakdown = paymentBreakdown,
                leadingStations = leadingStations,
                allStationsReports = stationsReportsList,
                pumpsReports = pumpsReportsList,
                fuelTypeReports = fuelTypeReportsList,
                salesTrendData = trendData,
                salesTrendLabels = trendLabels,
                pumpChartData = pumpChartData,
                userSalesChartData = userSalesChartData,
                salesDistributionData = salesDistributionData,
                hourlySalesData = hourlySalesData,
                currentPage = 0
            )
        }

        updatePaginatedItems()
    }

    private fun updatePaginatedItems() {
        val state = _uiState.value
        val startIndex = state.currentPage * state.pageSize
        val endIndex = minOf(startIndex + state.pageSize, state.filteredSales.size)

        val paginatedSales = if (startIndex < state.filteredSales.size) {
            state.filteredSales.subList(startIndex, endIndex)
        } else {
            emptyList()
        }

        val transactionItems = paginatedSales.map { sale ->
            val datePart = sale.saleTime.substringBefore("T").substringBefore(" ")
            val timePart = sale.saleTime.substringAfter("T").substringAfter(" ").take(5)

            TransactionItem(
                saleId = sale.saleId,
                saleIdNo = sale.saleIdNo,
                userName = sale.attendantName,
                userId = sale.attendantId,
                mpesaReceipt = sale.mpesaReceiptNumber,
                amount = sale.amount,
                date = datePart,
                time = timePart,
                status = sale.transactionStatus,
                pumpName = sale.pumpName,
                stationName = sale.stationName,
                fuelTypeName = sale.fuelTypeName,
                litersSold = sale.litersSold,
                paymentMethod = sale.paymentMethod,
                customerMobile = sale.customerMobileNo
            )
        }

        _uiState.update { it.copy(transactionItems = transactionItems) }
    }

    fun clearFilters() {
        _uiState.update {
            it.copy(
                selectedStation = null,
                selectedPump = null,
                selectedAttendant = null,
                selectedFuelType = null,
                selectedPaymentMethod = "ALL",
                searchQuery = "",
                statusFilter = StatusFilter.ALL,
                shiftFilter = ShiftFilter.ALL
            )
        }
        setDateFilter(DateFilter.TODAY)
    }

    fun refresh() {
        loadData()
    }
}
