package com.energyapp.ui.screens.attendant

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.*
import com.energyapp.data.remote.models.*
import com.energyapp.util.PreferencesManager
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import javax.inject.Inject

data class AttendantDashboardUiState(
    val isLoading: Boolean = false,
    val error: String? = null,
    val successMessage: String? = null,
    val totalMpesaSales: Double = 0.0,
    val totalCashSales: Double = 0.0,
    val totalCreditSales: Double = 0.0,
    // Station info
    val assignedStationId: Int = 0,
    val assignedStationName: String = "",
    // Shift management — supports MULTIPLE active shifts (one per pump)
    val activeShifts: List<PumpShiftResponse> = emptyList(),
    val pumps: List<PumpResponse> = emptyList(),      // Only pumps for assigned station
    val shifts: List<ShiftResponse> = emptyList(),
    val showStartShiftDialog: Boolean = false,
    val showCloseShiftDialog: Boolean = false,
    val isShiftLoading: Boolean = false,
    // Start shift form
    val selectedPumpId: Int = 0,
    val selectedShiftId: Int = 0,
    val openingReading: String = "",          // Litres meter reading at shift start
    val openingSalesReading: String = "",     // Sales (KES) meter reading at shift start
    val openingDipReading: String = "",       // Dip/tank level reading at shift start
    // Close shift form — per pump
    val selectedPumpShiftToClose: PumpShiftResponse? = null,
    val closingReading: String = "",
    val closingSalesReading: String = "",     // Sales (KES) meter reading at shift end
    val closingDipReading: String = "",       // Dip/tank level reading at shift end
    val totalSalesAmount: String = "",
    val amountReceived: String = "",
    val shiftMpesaSales: Double = 0.0,
    val shiftCreditSales: Double = 0.0,
    val shiftExpenses: String = "",
    val isLoadingShiftSales: Boolean = false,
    // Auto-fetched shift totals (populated when close shift dialog opens)
    val shiftTotalSales: Double = 0.0,
    val shiftCashSales: Double = 0.0,
    val shiftLitersSold: Double = 0.0,
    // Reset meter readings dialog
    val showResetMeterDialog: Boolean = false,
    // Custom time fields (hour:minute in 24h format, defaults to now)
    val customOpeningHour: Int = -1,
    val customOpeningMinute: Int = -1,
    val customClosingHour: Int = -1,
    val customClosingMinute: Int = -1
) {
    /** Backward-compat: first active shift (for the ShiftStatusCard display) */
    val activeShift: PumpShiftResponse? get() = activeShifts.firstOrNull()

    /** Pumps that do NOT have an active (open) shift yet */
    val availablePumpsForNewShift: List<PumpResponse>
        get() {
            val activePumpIds = activeShifts.map { it.pumpId }.toSet()
            return pumps.filter { it.pumpId !in activePumpIds }
        }

    /** True if ALL station pumps have active shifts */
    val allPumpsHaveShifts: Boolean get() = pumps.isNotEmpty() && availablePumpsForNewShift.isEmpty()
}

@HiltViewModel
class AttendantDashboardViewModel @Inject constructor(
    private val apiService: SupabaseApiService,
    private val preferencesManager: PreferencesManager
) : ViewModel() {

    companion object {
        private const val TAG = "AttendantDashboardVM"
    }

    private val _uiState = MutableStateFlow(AttendantDashboardUiState())
    val uiState: StateFlow<AttendantDashboardUiState> = _uiState.asStateFlow()

    private var currentUserId: Int? = null

    private val dateFormatter = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }

    init {
        // Automatically resolve logged-in attendant user ID from DataStore session
        viewModelScope.launch {
            preferencesManager.userId.collect { id ->
                if (id != null && id > 0 && currentUserId != id) {
                    Log.d(TAG, "Attendant user ID resolved from preferences: $id")
                    currentUserId = id
                    loadAllData()
                }
            }
        }
    }

    fun setUserId(userId: Int) {
        if (currentUserId != userId) {
            currentUserId = userId
            loadAllData()
        }
    }

    fun refresh() {
        if (currentUserId != null) {
            loadAllData()
        } else {
            viewModelScope.launch {
                val id = preferencesManager.userId.firstOrNull()
                if (id != null && id > 0) {
                    currentUserId = id
                    loadAllData()
                }
            }
        }
    }

    private fun loadAllData() {
        loadStationAndPumps()
        loadActiveShifts()
        loadSalesData()
    }

    // ==================== STATION & PUMPS ====================

    /**
     * Load user's assigned station, then filter pumps for that station only
     */
    private fun loadStationAndPumps() {
        val userId = currentUserId ?: return
        viewModelScope.launch {
            try {
                // 1. Get station assignment (same approach as SalesViewModel)
                val assignmentResult = apiService.getUserStationAssignment(userId)
                var stationId = 0
                var stationName = ""
                val assignment = assignmentResult.getOrNull()
                if (assignment != null) {
                    stationId = assignment.stationId
                    stationName = assignment.stationName
                    Log.d(TAG, "✅ Station: $stationName (ID: $stationId)")
                }

                // 2. Load pumps for this station only
                val pumps = if (stationId > 0) {
                    val pumpsResult = apiService.getPumpsByStation(stationId)
                    pumpsResult.getOrNull() ?: emptyList()
                } else {
                    // Fallback: load all pumps
                    val pumpsResult = apiService.getPumps()
                    pumpsResult.getOrNull() ?: emptyList()
                }

                // 3. Load shift types
                val shiftsResult = apiService.getShifts()

                _uiState.update { it.copy(
                    assignedStationId = stationId,
                    assignedStationName = stationName,
                    pumps = pumps,
                    shifts = shiftsResult.getOrNull() ?: emptyList()
                ) }

                Log.d(TAG, "✅ Loaded ${pumps.size} pumps for station $stationName")
            } catch (e: Exception) {
                Log.e(TAG, "Error loading station/pumps: ${e.message}")
            }
        }
    }

    // ==================== SHIFT MANAGEMENT ====================

    /**
     * Load ALL active (unclosed) shifts for this attendant — one per pump
     */
    private fun loadActiveShifts() {
        val userId = currentUserId ?: return
        viewModelScope.launch {
            try {
                val result = apiService.getActiveShiftsForAttendant(userId)
                if (result.isSuccess) {
                    val shifts = result.getOrNull() ?: emptyList()
                    _uiState.update { it.copy(activeShifts = shifts) }
                    Log.d(TAG, "✅ ${shifts.size} active shift(s) loaded")
                }
            } catch (e: Exception) {
                Log.e(TAG, "Error loading active shifts: ${e.message}")
            }
        }
    }

    fun showStartShiftDialog() {
        val cal = java.util.Calendar.getInstance()
        _uiState.update { it.copy(
            showStartShiftDialog = true, error = null, successMessage = null,
            customOpeningHour = cal.get(java.util.Calendar.HOUR_OF_DAY),
            customOpeningMinute = cal.get(java.util.Calendar.MINUTE)
        ) }
    }

    fun hideStartShiftDialog() {
        _uiState.update { it.copy(
            showStartShiftDialog = false,
            selectedPumpId = 0,
            selectedShiftId = 0,
            openingReading = "",
            customOpeningHour = -1,
            customOpeningMinute = -1
        ) }
    }

    /**
     * Show close shift dialog for a SPECIFIC pump shift
     */
    fun showCloseShiftDialogForPump(pumpShift: PumpShiftResponse) {
        val cal = java.util.Calendar.getInstance()
        _uiState.update { it.copy(
            showCloseShiftDialog = true,
            selectedPumpShiftToClose = pumpShift,
            error = null, successMessage = null,
            closingReading = "",
            totalSalesAmount = "",
            amountReceived = "",
            shiftExpenses = "",
            customClosingHour = cal.get(java.util.Calendar.HOUR_OF_DAY),
            customClosingMinute = cal.get(java.util.Calendar.MINUTE)
        ) }
        loadShiftSalesData()
    }

    /** Backward-compat: show close shift for the first active shift */
    fun showCloseShiftDialog() {
        val shift = _uiState.value.activeShifts.firstOrNull() ?: return
        showCloseShiftDialogForPump(shift)
    }

    fun hideCloseShiftDialog() {
        _uiState.update { it.copy(
            showCloseShiftDialog = false,
            selectedPumpShiftToClose = null,
            closingReading = "",
            totalSalesAmount = "",
            amountReceived = "",
            shiftExpenses = "",
            customClosingHour = -1,
            customClosingMinute = -1
        ) }
    }

    fun updateSelectedPump(pumpId: Int) {
        _uiState.update { it.copy(selectedPumpId = pumpId) }
    }

    fun updateSelectedShift(shiftId: Int) {
        _uiState.update { it.copy(selectedShiftId = shiftId) }
    }

    fun updateOpeningReading(value: String) {
        _uiState.update { it.copy(openingReading = value) }
    }

    fun updateOpeningSalesReading(value: String) {
        _uiState.update { it.copy(openingSalesReading = value) }
    }

    fun updateOpeningDipReading(value: String) {
        _uiState.update { it.copy(openingDipReading = value) }
    }

    fun updateClosingReading(value: String) {
        _uiState.update { it.copy(closingReading = value) }
    }

    fun updateClosingSalesReading(value: String) {
        _uiState.update { it.copy(closingSalesReading = value) }
    }

    fun updateClosingDipReading(value: String) {
        _uiState.update { it.copy(closingDipReading = value) }
    }

    fun updateTotalSalesAmount(value: String) {
        _uiState.update { it.copy(totalSalesAmount = value) }
    }

    fun updateAmountReceived(value: String) {
        _uiState.update { it.copy(amountReceived = value) }
    }

    fun updateShiftExpenses(value: String) {
        _uiState.update { it.copy(shiftExpenses = value) }
    }

    fun updateCustomOpeningTime(hour: Int, minute: Int) {
        _uiState.update { it.copy(customOpeningHour = hour, customOpeningMinute = minute) }
    }

    fun updateCustomClosingTime(hour: Int, minute: Int) {
        _uiState.update { it.copy(customClosingHour = hour, customClosingMinute = minute) }
    }

    fun clearError() {
        _uiState.update { it.copy(error = null) }
    }

    fun clearSuccess() {
        _uiState.update { it.copy(successMessage = null) }
    }

    private fun loadShiftSalesData() {
        val shift = _uiState.value.selectedPumpShiftToClose ?: _uiState.value.activeShift ?: return
        Log.d(TAG, "📊 loadShiftSalesData() called for pumpShiftId=${shift.pumpShiftId}, pumpId=${shift.pumpId}")
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingShiftSales = true) }
            try {
                // ── Fetch ALL sales for THIS specific pump shift by pump_shift_id ──
                val shiftSales = try {
                    val result = apiService.getSalesByPumpShift(shift.pumpShiftId)
                    if (result.isSuccess) {
                        val sales = result.getOrNull() ?: emptyList()
                        Log.d(TAG, "✅ getSalesByPumpShift returned ${sales.size} sales")
                        sales.forEach { sale ->
                            Log.d(TAG, "  → Sale ${sale.saleIdNo}: amount=${sale.amount}, paymentMethod='${sale.paymentMethod}', status='${sale.transactionStatus}'")
                        }
                        sales
                    } else {
                        Log.e(TAG, "❌ getSalesByPumpShift failed: ${result.exceptionOrNull()?.message}")
                        emptyList()
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "❌ Error fetching shift sales: ${e.message}", e)
                    emptyList()
                }

                if (shiftSales.isNotEmpty()) {
                    val totalSales = shiftSales.sumOf { it.amount }

                    // ── Split by payment_method ──
                    val mpesaTotal = shiftSales
                        .filter { it.paymentMethod.equals("mpesa", ignoreCase = true) }
                        .sumOf { it.amount }
                    val creditTotal = shiftSales
                        .filter { it.paymentMethod.equals("credit", ignoreCase = true) }
                        .sumOf { it.amount }
                    val cashTotal = shiftSales
                        .filter { it.paymentMethod.equals("cash", ignoreCase = true) }
                        .sumOf { it.amount }

                    Log.d(TAG, "📊 Computed: Total=$totalSales, Mpesa=$mpesaTotal, Credit=$creditTotal, Cash=$cashTotal")

                    _uiState.update { state -> state.copy(
                        shiftMpesaSales = mpesaTotal,
                        shiftCreditSales = creditTotal,
                        shiftCashSales = cashTotal,
                        shiftTotalSales = totalSales,
                        totalSalesAmount = if (state.totalSalesAmount.isEmpty()) {
                            if (totalSales > 0) String.format("%.2f", totalSales) else ""
                        } else state.totalSalesAmount,
                        isLoadingShiftSales = false
                    ) }
                } else {
                    // Fallback: use the shift's own stored totals if no sale records found
                    Log.d(TAG, "⚠️ No sales records found — using shift stored values: mpesa=${shift.totalMpesaSales}, cash=${shift.totalCashSales}, total=${shift.totalSales}")
                    _uiState.update { state -> state.copy(
                        shiftMpesaSales = shift.totalMpesaSales ?: 0.0,
                        shiftCreditSales = 0.0,
                        shiftCashSales = shift.totalCashSales ?: 0.0,
                        shiftTotalSales = shift.totalSales ?: 0.0,
                        totalSalesAmount = if (state.totalSalesAmount.isEmpty()) {
                            val t = shift.totalSales ?: 0.0
                            if (t > 0) String.format("%.2f", t) else ""
                        } else state.totalSalesAmount,
                        isLoadingShiftSales = false
                    ) }
                }
            } catch (e: Exception) {
                Log.e(TAG, "❌ Error in loadShiftSalesData: ${e.message}", e)
                _uiState.update { it.copy(isLoadingShiftSales = false) }
            }
        }
    }

    fun startShift() {
        val state = _uiState.value

        if (state.selectedPumpId == 0) {
            _uiState.update { it.copy(error = "Please select a pump") }
            return
        }
        if (state.selectedShiftId == 0) {
            _uiState.update { it.copy(error = "Please select a shift type") }
            return
        }
        val reading = state.openingReading.toDoubleOrNull()
        if (reading == null || reading < 0) {
            _uiState.update { it.copy(error = "Please enter a valid opening reading") }
            return
        }

        val stationId = if (state.assignedStationId > 0) state.assignedStationId else {
            state.pumps.find { it.pumpId == state.selectedPumpId }?.stationId
        }

        viewModelScope.launch {
            var userId = currentUserId
            if (userId == null || userId <= 0) {
                userId = preferencesManager.userId.firstOrNull()
                if (userId != null && userId > 0) {
                    currentUserId = userId
                }
            }

            if (userId == null || userId <= 0) {
                _uiState.update { it.copy(error = "User session expired. Please log out and sign in again.") }
                return@launch
            }

            _uiState.update { it.copy(isShiftLoading = true, error = null) }
            try {
                val openTimeStr = buildCustomTime(state.customOpeningHour, state.customOpeningMinute)
                Log.d(TAG, "Opening shift: pump=${state.selectedPumpId}, shift=${state.selectedShiftId}, attendant=$userId, station=$stationId, reading=$reading, time=$openTimeStr")

                val request = OpenShiftRequest(
                    pumpId = state.selectedPumpId,
                    shiftId = state.selectedShiftId,
                    attendantId = userId,
                    stationId = stationId,
                    openingReading = reading,
                    openingTime = openTimeStr
                )
                val result = apiService.openShift(request)
                if (result.isSuccess) {
                    val pumpName = state.pumps.find { it.pumpId == state.selectedPumpId }?.pumpName ?: "Pump"
                    // Save opening dip reading if provided
                    val dipVal = state.openingDipReading.toDoubleOrNull()
                    if (dipVal != null && dipVal > 0) {
                        val pump = state.pumps.find { it.pumpId == state.selectedPumpId }
                        val fuelTypeId = pump?.fuelTypeId ?: 1
                        try {
                            apiService.saveDipReading(DipReadingRequest(
                                stationId = stationId ?: state.assignedStationId,
                                fuelTypeId = fuelTypeId,
                                readingLiters = dipVal,
                                readingType = "shift_open",
                                recordedBy = userId,
                                notes = "Opening dip for $pumpName"
                            ))
                        } catch (_: Exception) { /* non-critical */ }
                    }
                    _uiState.update { it.copy(
                        isShiftLoading = false,
                        showStartShiftDialog = false,
                        successMessage = "✅ Shift started on $pumpName!",
                        selectedPumpId = 0,
                        selectedShiftId = 0,
                        openingReading = "",
                        openingSalesReading = "",
                        openingDipReading = ""
                    ) }
                    loadActiveShifts()
                } else {
                    val errorMsg = result.exceptionOrNull()?.message ?: "Failed to start shift"
                    Log.e(TAG, "Failed to start shift: $errorMsg")
                    _uiState.update { it.copy(
                        isShiftLoading = false,
                        error = errorMsg
                    ) }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Exception opening shift: ${e.message}", e)
                _uiState.update { it.copy(isShiftLoading = false, error = e.message ?: "Failed to start shift") }
            }
        }
    }

    /**
     * Close the currently selected pump shift (from selectedPumpShiftToClose)
     */
    fun closeShift() {
        val shift = _uiState.value.selectedPumpShiftToClose ?: _uiState.value.activeShift ?: return
        val state = _uiState.value

        // Allow empty closing reading — defaults to opening reading (0 liters sold)
        val closingReadingVal = state.closingReading.toDoubleOrNull() ?: shift.openingReading
        if (closingReadingVal < shift.openingReading) {
            _uiState.update { it.copy(error = "Closing reading cannot be less than opening reading") }
            return
        }

        val totalLiters = closingReadingVal - shift.openingReading
        val amountReceivedVal = state.amountReceived.toDoubleOrNull() ?: 0.0
        val shiftExpensesVal = state.shiftExpenses.toDoubleOrNull() ?: 0.0

        // Total sales: use closing-sales-meter diff if both provided, else use auto-fetched total
        val closingSalesAmt = state.closingSalesReading.toDoubleOrNull()
        val openingSalesAmt = state.openingSalesReading.toDoubleOrNull() ?: 0.0
        val totalSalesVal = if (closingSalesAmt != null && closingSalesAmt > 0) {
            maxOf(0.0, closingSalesAmt - openingSalesAmt)
        } else {
            // Fall back to auto-fetched total from DB (or manually entered)
            state.totalSalesAmount.toDoubleOrNull() ?: state.shiftTotalSales
        }
        val cashSales = maxOf(0.0, totalSalesVal - state.shiftMpesaSales - state.shiftCreditSales - shiftExpensesVal)

        val pumpName = state.pumps.find { it.pumpId == shift.pumpId }?.pumpName ?: "Pump ${shift.pumpId}"

        viewModelScope.launch {
            _uiState.update { it.copy(isShiftLoading = true, error = null) }
            try {
                val request = CloseShiftRequest(
                    closingReading = closingReadingVal,
                    closingTime = buildCustomTime(state.customClosingHour, state.customClosingMinute),
                    amountReceived = amountReceivedVal,
                    totalLiters = totalLiters,
                    totalSales = totalSalesVal,
                    cashSales = cashSales,
                    mpesaSales = state.shiftMpesaSales,
                    creditSales = state.shiftCreditSales,
                    shiftExpenses = shiftExpensesVal,
                    isClosed = true
                )
                val result = apiService.closeShift(shift.pumpShiftId, request)
                if (result.isSuccess) {
                    // Save closing dip reading if provided
                    val closingDipVal = state.closingDipReading.toDoubleOrNull()
                    if (closingDipVal != null && closingDipVal > 0) {
                        val pump = state.pumps.find { it.pumpId == shift.pumpId }
                        val fuelTypeId = pump?.fuelTypeId ?: 1
                        val sId = shift.stationId ?: state.assignedStationId
                        try {
                            apiService.saveDipReading(DipReadingRequest(
                                stationId = sId,
                                fuelTypeId = fuelTypeId,
                                readingLiters = closingDipVal,
                                readingType = "shift_close",
                                recordedBy = currentUserId ?: 0,
                                notes = "Closing dip for $pumpName"
                            ))
                        } catch (_: Exception) { /* non-critical */ }
                    }
                    _uiState.update { it.copy(
                        isShiftLoading = false,
                        showCloseShiftDialog = false,
                        selectedPumpShiftToClose = null,
                        successMessage = "✅ $pumpName closed! Cash: KES ${String.format("%,.0f", cashSales)}",
                        closingReading = "",
                        closingSalesReading = "",
                        closingDipReading = "",
                        totalSalesAmount = "",
                        amountReceived = "",
                        shiftMpesaSales = 0.0,
                        shiftCreditSales = 0.0,
                        shiftCashSales = 0.0,
                        shiftTotalSales = 0.0
                    ) }
                    // Full refresh so dashboard shows new state (clears closed shift cards)
                    loadAllData()
                } else {
                    _uiState.update { it.copy(
                        isShiftLoading = false,
                        error = result.exceptionOrNull()?.message ?: "Failed to close shift"
                    ) }
                }
            } catch (e: Exception) {
                _uiState.update { it.copy(isShiftLoading = false, error = e.message ?: "Failed to close shift") }
            }
        }
    }

    // ==================== SALES DATA ====================

    private fun loadSalesData() {
        val userId = currentUserId ?: return

        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }

            try {
                val salesResult = apiService.getSalesByAttendant(userId)
                val sales = salesResult.getOrNull() ?: emptyList()

                val today = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())

                val todaySales = sales.filter { sale ->
                    try {
                        sale.saleTime.take(10) == today
                    } catch (e: Exception) {
                        false
                    }
                }

                val mpesaSales = todaySales
                    .filter { !it.mpesaReceiptNumber.isNullOrEmpty() && !it.transactionStatus.equals("CREDIT", ignoreCase = true) }
                    .sumOf { it.amount }

                val creditSales = todaySales
                    .filter { it.transactionStatus.equals("CREDIT", ignoreCase = true) }
                    .sumOf { it.amount }

                val cashSales = todaySales
                    .filter { it.mpesaReceiptNumber.isNullOrEmpty() && !it.transactionStatus.equals("CREDIT", ignoreCase = true) }
                    .sumOf { it.amount }

                _uiState.update {
                    it.copy(
                        isLoading = false,
                        totalMpesaSales = mpesaSales,
                        totalCashSales = cashSales,
                        totalCreditSales = creditSales
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        error = "Failed to load sales: ${e.message}"
                    )
                }
            }
        }
    }

    /**
     * Build an ISO-8601 UTC time string from custom hour:minute on today's date.
     * If hour is -1 (default), uses the current time.
     */
    private fun buildCustomTime(hour: Int, minute: Int): String {
        val cal = java.util.Calendar.getInstance()
        if (hour >= 0 && minute >= 0) {
            cal.set(java.util.Calendar.HOUR_OF_DAY, hour)
            cal.set(java.util.Calendar.MINUTE, minute)
            cal.set(java.util.Calendar.SECOND, 0)
            cal.set(java.util.Calendar.MILLISECOND, 0)
        }
        return dateFormatter.format(cal.time)
    }
}
