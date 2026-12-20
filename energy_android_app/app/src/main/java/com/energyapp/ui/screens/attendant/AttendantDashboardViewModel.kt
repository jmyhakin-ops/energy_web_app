package com.energyapp.ui.screens.attendant

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.*
import com.energyapp.data.remote.models.*
import com.energyapp.util.BluetoothPrinterDevice
import com.energyapp.util.CreditorC2BFilter
import com.energyapp.util.PreferencesManager
import com.energyapp.util.PrinterUiState
import com.energyapp.util.ShiftXReportData
import com.energyapp.util.ShiftXReportPumpLine
import com.energyapp.util.ThermalPrinterManager
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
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
    val totalCreditCount: Int = 0,
    val totalVisaCardSales: Double = 0.0,
    val totalVisaCardCount: Int = 0,
    val totalGasesSold: Double = 0.0,
    val totalGasesUnits: Int = 0,
    val totalLubesSold: Double = 0.0,
    val totalLubesUnits: Int = 0,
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
    // Start shift form — dual Automatic System Baseline vs Physical Readings
    val selectedPumpId: Int = 0,
    val selectedShiftId: Int = 0,
    val openingReading: String = "",          // Combined physical Litres meter reading at shift start (N1 + N2)
    val openingNozzle1Reading: String = "",   // Nozzle 1 physical meter reading at shift start
    val openingNozzle2Reading: String = "",   // Nozzle 2 physical meter reading at shift start
    val assignNozzleA: Boolean = true,        // Whether Nozzle A is linked to this shift
    val assignNozzleB: Boolean = true,        // Whether Nozzle B is linked to this shift
    val openingSalesReading: String = "",     // Physical Sales (KES) meter reading at shift start
    val openingDipReading: String = "",       // Physical Dip/tank level reading at shift start
    val openingCashFloat: String = "0",       // Physical Cash Float at shift start
    val fuelPricePerLiter: Double = 0.0,      // Locked unrounded tariff per liter
    val openingAuditNote: String = "",
    val baseline: StartShiftBaseline? = null,
    val isLoadingBaseline: Boolean = false,
    // Close shift form — per pump
    val selectedPumpShiftToClose: PumpShiftResponse? = null,
    val closingReading: String = "",          // Combined physical closing meter reading (N1 + N2)
    val closingNozzle1Reading: String = "",   // Nozzle 1 physical closing meter reading
    val closingNozzle2Reading: String = "",   // Nozzle 2 physical closing meter reading
    val closingSalesReading: String = "",     // Sales (KES) meter reading at shift end
    val closingDipReading: String = "",       // Dip/tank level reading at shift end
    val closingCashFloat: String = "0",
    val closeAuditNote: String = "",
    val closeBaseline: CloseShiftBaseline? = null,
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
    val customClosingMinute: Int = -1,
    // Individual Cash Drops (Attendant -> Office Safe Custody)
    val cashDropsToday: List<CashDropResponse> = emptyList(),
    val totalCashDroppedToday: Double = 0.0,
    val showCashDropDialog: Boolean = false,
    val dropAmountInput: String = "",
    val dropReceivedByInput: String = "Station Office",
    val dropNotesInput: String = "",
    val isSubmittingDrop: Boolean = false,
    // Fuel Prices & Return Fuel to Tank (RTT / Pump Testing / Excess Fueling)
    val fuelTypes: List<FuelTypeResponse> = emptyList(),
    val fuelReturnsToday: List<FuelReturnResponse> = emptyList(),
    val totalRttLitersToday: Double = 0.0,
    val totalRttAmountToday: Double = 0.0,
    val cashOffsetRttToday: Double = 0.0,
    val rttPumpId: Int = 0,
    val rttNozzleCode: String = "A",
    val rttLitersInput: String = "",
    val rttAmountInput: String = "",
    val rttReason: String = "pump_testing",
    val rttReturnedToTank: Boolean = true,
    val rttDeductFromPosCash: Boolean = false,
    val rttNotesInput: String = "",
    val isSubmittingRtt: Boolean = false,
    // Attendant Petty Cash / Shift Expenses
    val expensesToday: List<ExpenseResponse> = emptyList(),
    val totalExpensesToday: Double = 0.0,
    val expenseCategory: String = "supplies",
    val expenseDescriptionInput: String = "",
    val expenseAmountInput: String = "",
    val expenseVendorInput: String = "",
    val expenseNotesInput: String = "",
    val isSubmittingExpense: Boolean = false,
    // Close shift RTT auto-deduction
    val closingRttLiters: String = "0",
    val closingRttReturnTankLiters: String = "0",
    val closingRttPrice: Double = 0.0,
    // 58mm Shift X-Report Thermal Printer state
    val printer: PrinterUiState = PrinterUiState()
) {
    /** Backward-compat: first active shift (for the ShiftStatusCard display) */
    val activeShift: PumpShiftResponse? get() = activeShifts.firstOrNull()

    /** Remaining physical cash with the attendant after deducting office drops, shift cash expenses & any POS-rung RTT offsets */
    val remainingCashWithAttendant: Double
        get() = maxOf(0.0, totalCashSales - totalCashDroppedToday - totalExpensesToday - cashOffsetRttToday)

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
    private val preferencesManager: PreferencesManager,
    private val thermalPrinterManager: ThermalPrinterManager
) : ViewModel() {

    companion object {
        private const val TAG = "AttendantDashboardVM"
    }

    private val _uiState = MutableStateFlow(AttendantDashboardUiState())
    val uiState: StateFlow<AttendantDashboardUiState> = _uiState.asStateFlow()

    private var currentUserId: Int? = null
    private var loadDataJob: Job? = null

    private data class ShiftDateWindow(
        val shiftIds: Set<Int>,
        val earliestOpenMs: Long,
        val earliestOpenEatDate: String,
        val eatToday: String,
        val utcToday: String
    )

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

    private fun loadAllData(showLoading: Boolean = true) {
        val userId = currentUserId ?: return
        loadStationAndPumps()
        loadDataJob?.cancel()
        loadDataJob = viewModelScope.launch {
            if (showLoading) {
                _uiState.update { it.copy(isLoading = true, error = null) }
            }
            val shifts = try {
                val res = apiService.getActiveShiftsForAttendant(userId)
                if (res.isSuccess) {
                    val list = res.getOrNull() ?: emptyList()
                    _uiState.update { it.copy(activeShifts = list) }
                    Log.d(TAG, "✅ ${list.size} active shift(s) loaded")
                    list
                } else {
                    _uiState.value.activeShifts
                }
            } catch (e: Exception) {
                Log.e(TAG, "Error loading active shifts: ${e.message}")
                _uiState.value.activeShifts
            }
            coroutineScope {
                launch { loadSalesDataInternal(userId, shifts) }
                launch { loadCashDropsInternal(userId, shifts) }
                launch { loadFuelReturnsInternal(userId, shifts) }
                launch { loadAttendantExpensesInternal(userId, shifts) }
            }
        }
    }

    private suspend fun resolveActiveShifts(userId: Int, shiftsOverride: List<PumpShiftResponse>?): List<PumpShiftResponse> {
        if (shiftsOverride != null) return shiftsOverride
        val cached = _uiState.value.activeShifts
        if (cached.isNotEmpty()) return cached
        return try {
            val res = apiService.getActiveShiftsForAttendant(userId)
            val list = res.getOrNull() ?: emptyList()
            if (list.isNotEmpty()) {
                _uiState.update { it.copy(activeShifts = list) }
            }
            list
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun buildShiftDateWindow(shifts: List<PumpShiftResponse>): ShiftDateWindow {
        val eatFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("Africa/Nairobi")
        }
        val utcFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        val now = Date()
        val eatToday = eatFmt.format(now)
        val utcToday = utcFmt.format(now)
        val shiftIds = shifts.map { it.pumpShiftId }.filter { it > 0 }.toSet()
        val earliestOpenMs = shifts
            .mapNotNull { parseTimestampMs(it.openingTime).takeIf { ms -> ms > 0L } }
            .minOrNull() ?: 0L
        val earliestOpenEatDate = if (earliestOpenMs > 0L) {
            eatFmt.format(Date(earliestOpenMs))
        } else {
            eatToday
        }
        return ShiftDateWindow(
            shiftIds = shiftIds,
            earliestOpenMs = earliestOpenMs,
            earliestOpenEatDate = earliestOpenEatDate,
            eatToday = eatToday,
            utcToday = utcToday
        )
    }

    private fun isTodayInWindow(window: ShiftDateWindow, rawTimestamp: String?, recordDateOnly: String? = null): Boolean {
        val key = toEatDateKey(rawTimestamp)
        return key == window.eatToday ||
            rawTimestamp?.take(10) == window.eatToday ||
            rawTimestamp?.take(10) == window.utcToday ||
            recordDateOnly?.take(10) == window.eatToday
    }

    private fun isRecordInShiftWindow(
        window: ShiftDateWindow,
        rawTimestamp: String?,
        recordShiftId: Int? = null,
        recordDateOnly: String? = null
    ): Boolean {
        if (window.shiftIds.isNotEmpty()) {
            if (recordShiftId != null && recordShiftId > 0) {
                return recordShiftId in window.shiftIds
            }
            val ts = parseTimestampMs(rawTimestamp)
            if (ts > 0L && window.earliestOpenMs > 0L) {
                return ts >= (window.earliestOpenMs - 120_000L)
            }
            if (!recordDateOnly.isNullOrBlank()) {
                return recordDateOnly.take(10) >= window.earliestOpenEatDate
            }
            val eatKey = toEatDateKey(rawTimestamp)
            return eatKey.isNotBlank() && eatKey >= window.earliestOpenEatDate
        }
        return isTodayInWindow(window, rawTimestamp, recordDateOnly)
    }

    private fun loadCashDrops(shiftsOverride: List<PumpShiftResponse>? = null) {
        val userId = currentUserId ?: return
        viewModelScope.launch {
            val shifts = resolveActiveShifts(userId, shiftsOverride)
            loadCashDropsInternal(userId, shifts)
        }
    }

    private suspend fun loadCashDropsInternal(userId: Int, shifts: List<PumpShiftResponse>) {
        try {
            val res = apiService.getCashDropsForAttendant(userId)
            val allDrops = res.getOrNull() ?: emptyList()
            val window = buildShiftDateWindow(shifts)
            val activeDrops = allDrops.filter { d ->
                isRecordInShiftWindow(
                    window = window,
                    rawTimestamp = d.dropTime ?: d.createdAt,
                    recordShiftId = d.pumpShiftId
                )
            }
            _uiState.update {
                it.copy(
                    cashDropsToday = activeDrops,
                    totalCashDroppedToday = activeDrops.sumOf { drop -> drop.dropAmount }
                )
            }
        } catch (e: Exception) {
            Log.w(TAG, "Cash drops load skipped: ${e.message}")
        }
    }

    fun showCashDropDialog() {
        _uiState.update {
            it.copy(
                showCashDropDialog = true,
                dropAmountInput = "",
                dropNotesInput = "",
                error = null,
                successMessage = null
            )
        }
    }

    fun hideCashDropDialog() {
        _uiState.update {
            it.copy(
                showCashDropDialog = false,
                dropAmountInput = "",
                dropNotesInput = ""
            )
        }
    }

    fun updateDropAmountInput(value: String) {
        if (value.isEmpty() || Regex("^\\d*\\.?\\d*$").matches(value)) {
            _uiState.update { it.copy(dropAmountInput = value) }
        }
    }

    fun updateDropReceivedByInput(value: String) {
        _uiState.update { it.copy(dropReceivedByInput = value) }
    }

    fun updateDropNotesInput(value: String) {
        _uiState.update { it.copy(dropNotesInput = value) }
    }

    fun applyLeaveCashPreset(leaveInHandAmount: Double) {
        val cashAvailable = _uiState.value.remainingCashWithAttendant
        val dropVal = maxOf(0.0, cashAvailable - leaveInHandAmount)
        _uiState.update {
            it.copy(dropAmountInput = if (dropVal > 0.0) formatPlainDecimal(dropVal) else "")
        }
    }

    fun submitCashDrop() {
        val state = _uiState.value
        val dropAmount = state.dropAmountInput.toDoubleOrNull()
        if (dropAmount == null || dropAmount <= 0.0) {
            _uiState.update { it.copy(error = "Enter a valid drop amount greater than KES 0") }
            return
        }

        viewModelScope.launch {
            var userId = currentUserId
            if (userId == null || userId <= 0) {
                userId = preferencesManager.userId.firstOrNull()
                if (userId != null && userId > 0) currentUserId = userId
            }
            if (userId == null || userId <= 0) {
                _uiState.update { it.copy(error = "Session expired — please login again") }
                return@launch
            }

            _uiState.update { it.copy(isSubmittingDrop = true, error = null) }
            try {
                val nowFmt = SimpleDateFormat("yyyyMMdd", Locale.US).format(Date())
                val rand = (1000..9999).random()
                val dropCode = "DRP-$nowFmt-$rand"
                val cashSoldAtDrop = state.totalCashSales
                val totalDroppedAfter = state.totalCashDroppedToday + dropAmount
                val remainingAfter = maxOf(
                    0.0,
                    cashSoldAtDrop - state.totalExpensesToday - state.cashOffsetRttToday - totalDroppedAfter
                )
                val shiftId = state.activeShifts.firstOrNull()?.pumpShiftId
                val stationId = if (state.assignedStationId > 0) state.assignedStationId else state.activeShifts.firstOrNull()?.stationId

                val request = CashDropRequest(
                    dropCode = dropCode,
                    stationId = stationId,
                    pumpShiftId = shiftId,
                    attendantId = userId,
                    receivedByName = state.dropReceivedByInput.trim().ifBlank { "Station Office" },
                    dropAmount = dropAmount,
                    cashSalesAtDrop = cashSoldAtDrop,
                    remainingCashInHand = remainingAfter,
                    notesBreakdown = state.dropNotesInput.trim().ifBlank { null },
                    status = "confirmed",
                    dropTime = dateFormatter.format(Date())
                )
                val result = apiService.recordCashDrop(request)
                if (result.isSuccess) {
                    _uiState.update {
                        it.copy(
                            isSubmittingDrop = false,
                            showCashDropDialog = false,
                            dropAmountInput = "",
                            dropNotesInput = "",
                            successMessage = "✅ Dropped KES ${String.format("%,.0f", dropAmount)} (${dropCode}) • Cash Left With You: KES ${String.format("%,.0f", remainingAfter)}"
                        )
                    }
                    loadAllData(showLoading = false)
                } else {
                    _uiState.update {
                        it.copy(
                            isSubmittingDrop = false,
                            error = result.exceptionOrNull()?.message ?: "Failed to record cash drop"
                        )
                    }
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isSubmittingDrop = false,
                        error = e.message ?: "Error saving cash drop"
                    )
                }
            }
        }
    }

    // ==================== RETURN FUEL TO TANK (RTT / PUMP TEST / EXCESS FUELING) ====================

    private fun resolveFuelPriceForPump(pumpId: Int): Double {
        val state = _uiState.value
        val pump = state.pumps.find { it.pumpId == pumpId } ?: return 0.0
        val activeShiftPrice = state.activeShifts.find { it.pumpId == pumpId }?.fuelPricePerLiter?.takeIf { it > 0.0 }
        if (activeShiftPrice != null) return activeShiftPrice
        return state.fuelTypes.find { it.fuelTypeId == pump.fuelTypeId }?.pricePerLiter ?: 0.0
    }

    private fun loadFuelReturns(shiftsOverride: List<PumpShiftResponse>? = null) {
        val userId = currentUserId ?: return
        viewModelScope.launch {
            val shifts = resolveActiveShifts(userId, shiftsOverride)
            loadFuelReturnsInternal(userId, shifts)
        }
    }

    private suspend fun loadFuelReturnsInternal(userId: Int, shifts: List<PumpShiftResponse>) {
        try {
            val res = apiService.getFuelReturnsForAttendant(userId)
            val allReturns = res.getOrNull() ?: emptyList()
            val window = buildShiftDateWindow(shifts)
            val activeReturns = allReturns.filter { r ->
                isRecordInShiftWindow(
                    window = window,
                    rawTimestamp = r.returnTime ?: r.createdAt,
                    recordShiftId = r.pumpShiftId
                )
            }
            _uiState.update {
                it.copy(
                    fuelReturnsToday = activeReturns,
                    totalRttLitersToday = activeReturns.sumOf { r -> r.litersReturned },
                    totalRttAmountToday = activeReturns.sumOf { r -> r.amountValue },
                    cashOffsetRttToday = activeReturns.filter { r -> r.deductFromPosCash }.sumOf { r -> r.amountValue }
                )
            }
        } catch (e: Exception) {
            Log.w(TAG, "Fuel returns load skipped: ${e.message}")
        }
    }

    fun selectRttPump(pumpId: Int) {
        val price = resolveFuelPriceForPump(pumpId)
        val liters = _uiState.value.rttLitersInput.toDoubleOrNull()
        _uiState.update { cur ->
            cur.copy(
                rttPumpId = pumpId,
                rttAmountInput = if (liters != null && liters > 0.0 && price > 0.0) {
                    formatPlainDecimal(kotlin.math.round(liters * price * 100.0) / 100.0)
                } else cur.rttAmountInput,
                error = null
            )
        }
    }

    fun selectRttNozzle(nozzleCode: String) {
        _uiState.update { it.copy(rttNozzleCode = nozzleCode) }
    }

    fun updateRttLitersInput(value: String) {
        if (value.isNotEmpty() && !Regex("^\\d*\\.?\\d*$").matches(value)) return
        val liters = value.toDoubleOrNull()
        val price = resolveFuelPriceForPump(_uiState.value.rttPumpId)
        _uiState.update { cur ->
            cur.copy(
                rttLitersInput = value,
                rttAmountInput = if (liters != null && price > 0.0) {
                    formatPlainDecimal(kotlin.math.round(liters * price * 100.0) / 100.0)
                } else if (value.isEmpty()) "" else cur.rttAmountInput,
                error = null
            )
        }
    }

    fun updateRttAmountInput(value: String) {
        if (value.isNotEmpty() && !Regex("^\\d*\\.?\\d*$").matches(value)) return
        val amount = value.toDoubleOrNull()
        val price = resolveFuelPriceForPump(_uiState.value.rttPumpId)
        _uiState.update { cur ->
            cur.copy(
                rttAmountInput = value,
                rttLitersInput = if (amount != null && price > 0.0) {
                    formatPlainDecimal(kotlin.math.round((amount / price) * 1000.0) / 1000.0)
                } else if (value.isEmpty()) "" else cur.rttLitersInput,
                error = null
            )
        }
    }

    fun selectRttReason(reason: String) {
        _uiState.update { cur ->
            val defaultBackToTank = reason in setOf("pump_testing", "nozzle_flush", "customer_cancelled")
            cur.copy(
                rttReason = reason,
                rttReturnedToTank = if (reason == "pump_testing") true else defaultBackToTank
            )
        }
    }

    fun setRttReturnedToTank(returned: Boolean) {
        _uiState.update { it.copy(rttReturnedToTank = returned) }
    }

    fun setRttDeductFromPosCash(deduct: Boolean) {
        _uiState.update { it.copy(rttDeductFromPosCash = deduct) }
    }

    fun updateRttNotesInput(value: String) {
        _uiState.update { it.copy(rttNotesInput = value) }
    }

    fun applyQuickRttLitersPreset(liters: Double) {
        updateRttLitersInput(formatPlainDecimal(liters))
    }

    fun submitFuelReturn() {
        val state = _uiState.value
        val pumpId = state.rttPumpId.takeIf { it > 0 }
            ?: state.activeShifts.firstOrNull()?.pumpId
            ?: state.pumps.firstOrNull()?.pumpId
            ?: 0
        if (pumpId <= 0) {
            _uiState.update { it.copy(error = "Select a pump before logging Return Fuel") }
            return
        }
        val liters = state.rttLitersInput.toDoubleOrNull() ?: 0.0
        if (liters <= 0.0) {
            _uiState.update { it.copy(error = "Enter liters returned (> 0) or KES value") }
            return
        }
        val price = resolveFuelPriceForPump(pumpId)
        val amountVal = state.rttAmountInput.toDoubleOrNull()?.takeIf { it > 0.0 }
            ?: (kotlin.math.round(liters * price * 100.0) / 100.0)

        viewModelScope.launch {
            var userId = currentUserId
            if (userId == null || userId <= 0) {
                userId = preferencesManager.userId.firstOrNull()
                if (userId != null && userId > 0) currentUserId = userId
            }
            if (userId == null || userId <= 0) {
                _uiState.update { it.copy(error = "Session expired — please login again") }
                return@launch
            }
            _uiState.update { it.copy(isSubmittingRtt = true, error = null) }
            try {
                val nowFmt = SimpleDateFormat("yyyyMMdd", Locale.US).format(Date())
                val rand = (1000..9999).random()
                val returnCode = "RTT-$nowFmt-$rand"
                val matchingShift = state.activeShifts.find { it.pumpId == pumpId } ?: state.activeShifts.firstOrNull()
                val pump = state.pumps.find { it.pumpId == pumpId }
                val stationId = if (state.assignedStationId > 0) state.assignedStationId else (pump?.stationId ?: matchingShift?.stationId)

                val request = FuelReturnRequest(
                    returnCode = returnCode,
                    stationId = stationId,
                    pumpId = pumpId,
                    nozzleCode = state.rttNozzleCode,
                    fuelTypeId = pump?.fuelTypeId,
                    pumpShiftId = matchingShift?.pumpShiftId,
                    attendantId = userId,
                    litersReturned = kotlin.math.round(liters * 1000.0) / 1000.0,
                    pricePerLiter = price,
                    amountValue = kotlin.math.round(amountVal * 100.0) / 100.0,
                    reason = state.rttReason,
                    returnedToTank = state.rttReturnedToTank,
                    deductFromPosCash = state.rttDeductFromPosCash,
                    notes = state.rttNotesInput.trim().ifBlank { null },
                    returnTime = dateFormatter.format(Date())
                )
                val res = apiService.recordFuelReturn(request)
                if (res.isSuccess) {
                    val pumpLabel = pump?.pumpName ?: "Pump #$pumpId"
                    _uiState.update {
                        it.copy(
                            isSubmittingRtt = false,
                            rttLitersInput = "",
                            rttAmountInput = "",
                            rttNotesInput = "",
                            successMessage = "✅ Return Fuel ($returnCode) saved: ${String.format(Locale.US, "%.2f", liters)} L on $pumpLabel Nozzle ${state.rttNozzleCode} (KES ${String.format(Locale.US, "%,.0f", amountVal)})"
                        )
                    }
                    loadAllData(showLoading = false)
                } else {
                    _uiState.update {
                        it.copy(
                            isSubmittingRtt = false,
                            error = res.exceptionOrNull()?.message ?: "Failed to save return fuel"
                        )
                    }
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isSubmittingRtt = false,
                        error = e.message ?: "Error saving return fuel"
                    )
                }
            }
        }
    }

    // ==================== PUMP ATTENDANT SHIFT EXPENSES ====================

    private fun loadAttendantExpenses(shiftsOverride: List<PumpShiftResponse>? = null) {
        val userId = currentUserId ?: return
        viewModelScope.launch {
            val shifts = resolveActiveShifts(userId, shiftsOverride)
            loadAttendantExpensesInternal(userId, shifts)
        }
    }

    private suspend fun loadAttendantExpensesInternal(userId: Int, shifts: List<PumpShiftResponse>) {
        try {
            val res = apiService.getExpensesForAttendant(userId)
            val allExp = res.getOrNull() ?: emptyList()
            val window = buildShiftDateWindow(shifts)
            val shiftTagRegex = Regex("\\[SHIFT:#(\\d+)]")
            val activeExpenses = allExp.filter { ex ->
                if (ex.status.equals("rejected", ignoreCase = true)) return@filter false
                val noteShiftId = shiftTagRegex.find(ex.notes ?: "")?.groupValues?.getOrNull(1)?.toIntOrNull()
                isRecordInShiftWindow(
                    window = window,
                    rawTimestamp = ex.createdAt ?: ex.expenseDate,
                    recordShiftId = noteShiftId,
                    recordDateOnly = ex.expenseDate
                )
            }
            _uiState.update {
                it.copy(
                    expensesToday = activeExpenses,
                    totalExpensesToday = activeExpenses.sumOf { ex -> ex.amount }
                )
            }
        } catch (e: Exception) {
            Log.w(TAG, "Attendant expenses load skipped: ${e.message}")
        }
    }

    fun selectExpenseCategory(category: String) {
        _uiState.update { it.copy(expenseCategory = category) }
    }

    fun updateExpenseDescriptionInput(value: String) {
        _uiState.update { it.copy(expenseDescriptionInput = value) }
    }

    fun updateExpenseAmountInput(value: String) {
        if (value.isEmpty() || Regex("^\\d*\\.?\\d*$").matches(value)) {
            _uiState.update { it.copy(expenseAmountInput = value) }
        }
    }

    fun updateExpenseVendorInput(value: String) {
        _uiState.update { it.copy(expenseVendorInput = value) }
    }

    fun updateExpenseNotesInput(value: String) {
        _uiState.update { it.copy(expenseNotesInput = value) }
    }

    fun submitAttendantExpense() {
        val state = _uiState.value
        val desc = state.expenseDescriptionInput.trim()
        val amt = state.expenseAmountInput.toDoubleOrNull()
        if (desc.isEmpty()) {
            _uiState.update { it.copy(error = "Enter expense description (e.g. Generator fuel, Detergent, Airtime)") }
            return
        }
        if (amt == null || amt <= 0.0) {
            _uiState.update { it.copy(error = "Enter a valid expense amount greater than KES 0") }
            return
        }

        viewModelScope.launch {
            var userId = currentUserId
            if (userId == null || userId <= 0) {
                userId = preferencesManager.userId.firstOrNull()
                if (userId != null && userId > 0) currentUserId = userId
            }
            if (userId == null || userId <= 0) {
                _uiState.update { it.copy(error = "Session expired — please login again") }
                return@launch
            }
            _uiState.update { it.copy(isSubmittingExpense = true, error = null) }
            try {
                val eatToday = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
                    timeZone = TimeZone.getTimeZone("Africa/Nairobi")
                }.format(Date())
                val codeDate = SimpleDateFormat("yyyyMM", Locale.US).apply {
                    timeZone = TimeZone.getTimeZone("Africa/Nairobi")
                }.format(Date())
                val expCode = "EXP-$codeDate-${(1000..9999).random()}"
                val activeShiftId = state.activeShifts.firstOrNull()?.pumpShiftId
                val stationId = if (state.assignedStationId > 0) state.assignedStationId else state.activeShifts.firstOrNull()?.stationId
                val shiftNotePrefix = if (activeShiftId != null) "[SHIFT:#$activeShiftId] " else ""
                val extraNote = state.expenseNotesInput.trim()
                val fullNotes = "${shiftNotePrefix}Logged from Mobile Attendant POS${if (extraNote.isNotEmpty()) " • $extraNote" else ""}"

                val payload = mutableMapOf<String, Any?>(
                    "expense_code" to expCode,
                    "category" to state.expenseCategory,
                    "description" to desc,
                    "amount" to kotlin.math.round(amt * 100.0) / 100.0,
                    "station_id" to stationId,
                    "vendor_name" to state.expenseVendorInput.trim().ifBlank { null },
                    "expense_date" to eatToday,
                    "status" to "pending",
                    "created_by" to userId,
                    "notes" to fullNotes
                )

                val res = apiService.createExpense(payload)
                if (res.isSuccess) {
                    _uiState.update {
                        it.copy(
                            isSubmittingExpense = false,
                            expenseDescriptionInput = "",
                            expenseAmountInput = "",
                            expenseVendorInput = "",
                            expenseNotesInput = "",
                            successMessage = "✅ Shift Expense ($expCode) KES ${String.format(Locale.US, "%,.0f", amt)} saved & synced with Close Shift"
                        )
                    }
                    loadAllData(showLoading = false)
                } else {
                    _uiState.update {
                        it.copy(
                            isSubmittingExpense = false,
                            error = res.exceptionOrNull()?.message ?: "Failed to record expense"
                        )
                    }
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isSubmittingExpense = false,
                        error = e.message ?: "Error saving shift expense"
                    )
                }
            }
        }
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

                // 3. Load shift types & fuel pricing tiers (for RTT conversion & shift rates)
                val shiftsResult = apiService.getShifts()
                val fuelTypesResult = apiService.getAllFuelTypes()

                _uiState.update { cur ->
                    val defaultRttPump = cur.rttPumpId.takeIf { id -> id > 0 && pumps.any { it.pumpId == id } }
                        ?: cur.activeShifts.firstOrNull()?.pumpId
                        ?: pumps.firstOrNull()?.pumpId
                        ?: 0
                    cur.copy(
                        assignedStationId = stationId,
                        assignedStationName = stationName,
                        pumps = pumps,
                        fuelTypes = fuelTypesResult.getOrNull() ?: cur.fuelTypes,
                        rttPumpId = defaultRttPump,
                        shifts = shiftsResult.getOrNull() ?: emptyList()
                    )
                }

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
            openingNozzle1Reading = "",
            openingNozzle2Reading = "",
            assignNozzleA = true,
            assignNozzleB = true,
            openingSalesReading = "",
            openingDipReading = "",
            openingCashFloat = "0",
            fuelPricePerLiter = 0.0,
            openingAuditNote = "",
            baseline = null,
            isLoadingBaseline = false,
            customOpeningHour = -1,
            customOpeningMinute = -1
        ) }
    }

    /**
     * Show close shift dialog for a SPECIFIC pump shift
     */
    fun showCloseShiftDialogForPump(pumpShift: PumpShiftResponse) {
        val cal = java.util.Calendar.getInstance()
        val (openN1, openN2) = extractNozzlePairFromNotes(
            notes = pumpShift.handoverNotes,
            tag = "OPEN_AUDIT",
            preferredKeys = listOf("physicalMeter", "startMeter", "openingMeter", "openingReading", "autoMeter"),
            fallbackTotal = pumpShift.openingReading
        )
        _uiState.update { it.copy(
            showCloseShiftDialog = true,
            selectedPumpShiftToClose = pumpShift,
            error = null, successMessage = null,
            closingNozzle1Reading = formatPlainDecimal(openN1),
            closingNozzle2Reading = formatPlainDecimal(openN2),
            closingReading = formatPlainDecimal(openN1 + openN2),
            closingSalesReading = "",
            closingDipReading = "",
            closingCashFloat = formatPlainDecimal(pumpShift.openingCashFloat ?: 0.0),
            closeAuditNote = "",
            closeBaseline = null,
            totalSalesAmount = "",
            amountReceived = "",
            shiftExpenses = "",
            closingRttLiters = "0",
            closingRttReturnTankLiters = "0",
            closingRttPrice = 0.0,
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
            closingNozzle1Reading = "",
            closingNozzle2Reading = "",
            closingSalesReading = "",
            closingDipReading = "",
            closingCashFloat = "0",
            closeAuditNote = "",
            closeBaseline = null,
            totalSalesAmount = "",
            amountReceived = "",
            shiftExpenses = "",
            closingRttLiters = "0",
            closingRttReturnTankLiters = "0",
            closingRttPrice = 0.0,
            customClosingHour = -1,
            customClosingMinute = -1
        ) }
    }

    fun updateSelectedPump(pumpId: Int) {
        _uiState.update { it.copy(selectedPumpId = pumpId, isLoadingBaseline = true, error = null) }
        val state = _uiState.value
        val pump = state.pumps.find { it.pumpId == pumpId } ?: return
        val stationId = if (state.assignedStationId > 0) state.assignedStationId else (pump.stationId ?: 0)
        viewModelScope.launch {
            val res = apiService.getStartShiftBaseline(stationId, pumpId, pump.fuelTypeId)
            res.onSuccess { b ->
                _uiState.update { cur ->
                    if (cur.selectedPumpId != pumpId) cur
                    else {
                        val effAuto = (if (cur.assignNozzleA) b.autoOpeningNozzle1 else 0.0) +
                            (if (cur.assignNozzleB) b.autoOpeningNozzle2 else 0.0)
                        cur.copy(
                            baseline = b,
                            isLoadingBaseline = false,
                            fuelPricePerLiter = b.exactFuelPrice,
                            openingNozzle1Reading = formatPlainDecimal(b.autoOpeningNozzle1),
                            openingNozzle2Reading = formatPlainDecimal(b.autoOpeningNozzle2),
                            openingReading = formatPlainDecimal(effAuto),
                            openingDipReading = formatPlainDecimal(b.autoOpeningDipLiters),
                            openingCashFloat = formatPlainDecimal(b.autoCashFloat),
                            openingSalesReading = formatPlainDecimal(b.autoSalesDisplay)
                        )
                    }
                }
            }.onFailure {
                _uiState.update { cur -> cur.copy(isLoadingBaseline = false) }
            }
        }
    }

    fun syncPhysicalToAuto() {
        val b = _uiState.value.baseline ?: return
        _uiState.update { cur ->
            val effAuto = (if (cur.assignNozzleA) b.autoOpeningNozzle1 else 0.0) +
                (if (cur.assignNozzleB) b.autoOpeningNozzle2 else 0.0)
            cur.copy(
                openingNozzle1Reading = formatPlainDecimal(b.autoOpeningNozzle1),
                openingNozzle2Reading = formatPlainDecimal(b.autoOpeningNozzle2),
                openingReading = formatPlainDecimal(effAuto),
                openingDipReading = formatPlainDecimal(b.autoOpeningDipLiters),
                openingCashFloat = formatPlainDecimal(b.autoCashFloat),
                openingSalesReading = formatPlainDecimal(b.autoSalesDisplay)
            )
        }
    }

    fun toggleAssignNozzle(nozzleCode: String) {
        val upper = nozzleCode.trim().uppercase()
        _uiState.update { cur ->
            val nextA = if (upper == "A") !cur.assignNozzleA else cur.assignNozzleA
            val nextB = if (upper == "B") !cur.assignNozzleB else cur.assignNozzleB
            if (!nextA && !nextB) {
                cur.copy(error = "Keep at least Nozzle A or Nozzle B linked")
            } else {
                val n1 = if (nextA) (cur.openingNozzle1Reading.toDoubleOrNull() ?: 0.0) else 0.0
                val n2 = if (nextB) (cur.openingNozzle2Reading.toDoubleOrNull() ?: 0.0) else 0.0
                cur.copy(
                    assignNozzleA = nextA,
                    assignNozzleB = nextB,
                    openingReading = formatPlainDecimal(n1 + n2),
                    error = null
                )
            }
        }
    }

    fun updateOpeningCashFloat(value: String) {
        _uiState.update { it.copy(openingCashFloat = value) }
    }

    fun updateOpeningAuditNote(value: String) {
        _uiState.update { it.copy(openingAuditNote = value) }
    }

    private fun extractNozzlePairFromNotes(
        notes: String?,
        tag: String,
        preferredKeys: List<String>,
        fallbackTotal: Double
    ): Pair<Double, Double> {
        if (notes.isNullOrBlank()) return Pair(fallbackTotal, 0.0)
        return try {
            val startTag = "[$tag]"
            val endTag = "[/$tag]"
            val sIdx = notes.indexOf(startTag)
            val eIdx = notes.indexOf(endTag)
            if (sIdx < 0 || eIdx <= sIdx) return Pair(fallbackTotal, 0.0)
            val rawJson = notes.substring(sIdx + startTag.length, eIdx).trim()
            val root = org.json.JSONObject(rawJson)
            val arr = root.optJSONArray("nozzles") ?: return Pair(fallbackTotal, 0.0)
            var n1: Double? = null
            var n2: Double? = null
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val label = obj.optString("nozzleLabel", "").trim().uppercase()
                val num = when {
                    obj.has("nozzleNumber") -> obj.optInt("nozzleNumber", i + 1)
                    label.endsWith("NOZZLE A") || label == "A" -> 1
                    label.endsWith("NOZZLE B") || label == "B" -> 2
                    else -> i + 1
                }
                var valFound: Double? = null
                for (k in preferredKeys) {
                    if (obj.has(k) && !obj.isNull(k)) {
                        val d = obj.optDouble(k, Double.NaN)
                        if (!d.isNaN()) {
                            valFound = d
                            break
                        }
                    }
                }
                if (valFound != null) {
                    if (num == 1 && n1 == null) n1 = valFound
                    else if (num == 2 && n2 == null) n2 = valFound
                }
            }
            if (n1 != null || n2 != null) Pair(n1 ?: 0.0, n2 ?: 0.0)
            else Pair(fallbackTotal, 0.0)
        } catch (_: Exception) {
            Pair(fallbackTotal, 0.0)
        }
    }

    private fun formatPlainDecimal(v: Double): String {
        if (v == 0.0) return "0"
        return java.math.BigDecimal.valueOf(v).stripTrailingZeros().toPlainString()
    }

    fun updateSelectedShift(shiftId: Int) {
        _uiState.update { it.copy(selectedShiftId = shiftId) }
    }

    fun updateOpeningReading(value: String) {
        _uiState.update { it.copy(openingReading = value) }
    }

    fun updateOpeningNozzle1Reading(value: String) {
        _uiState.update { cur ->
            val n1 = if (cur.assignNozzleA) (value.toDoubleOrNull() ?: 0.0) else 0.0
            val n2 = if (cur.assignNozzleB) (cur.openingNozzle2Reading.toDoubleOrNull() ?: 0.0) else 0.0
            cur.copy(
                openingNozzle1Reading = value,
                openingReading = formatPlainDecimal(n1 + n2)
            )
        }
    }

    fun updateOpeningNozzle2Reading(value: String) {
        _uiState.update { cur ->
            val n1 = if (cur.assignNozzleA) (cur.openingNozzle1Reading.toDoubleOrNull() ?: 0.0) else 0.0
            val n2 = if (cur.assignNozzleB) (value.toDoubleOrNull() ?: 0.0) else 0.0
            cur.copy(
                openingNozzle2Reading = value,
                openingReading = formatPlainDecimal(n1 + n2)
            )
        }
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

    fun updateClosingNozzle1Reading(value: String) {
        _uiState.update { cur ->
            val n1 = value.toDoubleOrNull() ?: 0.0
            val n2 = cur.closingNozzle2Reading.toDoubleOrNull() ?: 0.0
            cur.copy(
                closingNozzle1Reading = value,
                closingReading = formatPlainDecimal(n1 + n2)
            )
        }
    }

    fun updateClosingNozzle2Reading(value: String) {
        _uiState.update { cur ->
            val n1 = cur.closingNozzle1Reading.toDoubleOrNull() ?: 0.0
            val n2 = value.toDoubleOrNull() ?: 0.0
            cur.copy(
                closingNozzle2Reading = value,
                closingReading = formatPlainDecimal(n1 + n2)
            )
        }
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

    fun updateClosingRttLiters(value: String) {
        if (value.isEmpty() || Regex("^\\d*\\.?\\d*$").matches(value)) {
            _uiState.update { cur ->
                val ltrs = value.toDoubleOrNull() ?: 0.0
                val tankPrev = cur.closingRttReturnTankLiters.toDoubleOrNull() ?: 0.0
                cur.copy(
                    closingRttLiters = value,
                    closingRttReturnTankLiters = if (tankPrev > ltrs || cur.closingRttReturnTankLiters == "0" || cur.closingRttReturnTankLiters.isEmpty()) value.ifBlank { "0" } else cur.closingRttReturnTankLiters
                )
            }
        }
    }

    fun syncClosePhysicalToExpected() {
        val shift = _uiState.value.selectedPumpShiftToClose ?: _uiState.value.activeShift ?: return
        val b = _uiState.value.closeBaseline ?: return
        val hasMeterMovement = b.posRecordedLiters > 0.0 || b.rttLiters > 0.0
        val n1 = if (hasMeterMovement) b.autoClosingNozzle1 else b.openingNozzle1
        val n2 = if (hasMeterMovement) b.autoClosingNozzle2 else b.openingNozzle2
        _uiState.update {
            it.copy(
                closingNozzle1Reading = formatPlainDecimal(n1),
                closingNozzle2Reading = formatPlainDecimal(n2),
                closingReading = formatPlainDecimal(if (hasMeterMovement) b.autoClosingMeter else shift.openingReading),
                closingDipReading = if (b.expectedClosingDipLiters > 0.0) formatPlainDecimal(b.expectedClosingDipLiters) else it.closingDipReading,
                closingCashFloat = formatPlainDecimal(shift.openingCashFloat ?: 0.0),
                closingRttLiters = formatPlainDecimal(b.rttLiters),
                closingRttReturnTankLiters = formatPlainDecimal(b.rttReturnToTankLiters),
                closingRttPrice = b.exactFuelPrice,
                shiftExpenses = if (b.attendantExpensesTotal > 0.0) formatPlainDecimal(b.attendantExpensesTotal) else it.shiftExpenses,
                totalSalesAmount = if (b.posTotalAmount > 0.0) formatPlainDecimal(b.posTotalAmount + b.rttAmount) else it.totalSalesAmount
            )
        }
    }

    fun updateClosingCashFloat(value: String) {
        _uiState.update { it.copy(closingCashFloat = value) }
    }

    fun updateCloseAuditNote(value: String) {
        _uiState.update { it.copy(closeAuditNote = value) }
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
        val pump = _uiState.value.pumps.find { it.pumpId == shift.pumpId }
        Log.d(TAG, "📊 loadShiftSalesData() called for pumpShiftId=${shift.pumpShiftId}, pumpId=${shift.pumpId}")
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingShiftSales = true) }
            try {
                val res = apiService.getCloseShiftBaseline(shift, pump?.fuelTypeId, _uiState.value.assignedStationId)
                res.onSuccess { b ->
                    _uiState.update { state ->
                        val hasMeterMovement = b.posRecordedLiters > 0.0 || b.rttLiters > 0.0
                        val suggestedMeter = if (hasMeterMovement) formatPlainDecimal(b.autoClosingMeter)
                        else state.closingReading.ifEmpty { formatPlainDecimal(shift.openingReading) }
                        val suggestedN1 = if (hasMeterMovement) formatPlainDecimal(b.autoClosingNozzle1)
                        else state.closingNozzle1Reading.ifEmpty { formatPlainDecimal(b.openingNozzle1) }
                        val suggestedN2 = if (hasMeterMovement) formatPlainDecimal(b.autoClosingNozzle2)
                        else state.closingNozzle2Reading.ifEmpty { formatPlainDecimal(b.openingNozzle2) }
                        val suggestedDip = if (state.closingDipReading.isEmpty() && b.expectedClosingDipLiters > 0.0)
                            formatPlainDecimal(b.expectedClosingDipLiters)
                        else state.closingDipReading
                        val suggestedTotal = if (state.totalSalesAmount.isEmpty() && (b.posTotalAmount > 0.0 || b.rttAmount > 0.0))
                            formatPlainDecimal(b.posTotalAmount + b.rttAmount)
                        else state.totalSalesAmount
                        val suggestedExpenses = if (state.shiftExpenses.isEmpty() && b.attendantExpensesTotal > 0.0)
                            formatPlainDecimal(b.attendantExpensesTotal)
                        else state.shiftExpenses

                        state.copy(
                            closeBaseline = b,
                            shiftMpesaSales = b.mpesaSales,
                            shiftCreditSales = b.creditSales,
                            shiftCashSales = b.cashSales,
                            shiftTotalSales = b.posTotalAmount,
                            shiftLitersSold = b.posRecordedLiters,
                            closingNozzle1Reading = suggestedN1,
                            closingNozzle2Reading = suggestedN2,
                            closingReading = suggestedMeter,
                            closingDipReading = suggestedDip,
                            totalSalesAmount = suggestedTotal,
                            shiftExpenses = suggestedExpenses,
                            closingRttLiters = formatPlainDecimal(b.rttLiters),
                            closingRttReturnTankLiters = formatPlainDecimal(b.rttReturnToTankLiters),
                            closingRttPrice = b.exactFuelPrice,
                            isLoadingShiftSales = false
                        )
                    }
                }.onFailure {
                    _uiState.update { it.copy(isLoadingShiftSales = false) }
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
                val physicalDip = state.openingDipReading.toDoubleOrNull() ?: (state.baseline?.autoOpeningDipLiters ?: 0.0)
                val physicalFloat = state.openingCashFloat.toDoubleOrNull() ?: 0.0
                val physicalSalesDisp = state.openingSalesReading.toDoubleOrNull() ?: 0.0
                val exactRate = state.fuelPricePerLiter.takeIf { it > 0.0 } ?: (state.baseline?.exactFuelPrice ?: 0.0)
                val b = state.baseline
                val hasA = state.assignNozzleA
                val hasB = state.assignNozzleB
                val assignedList = buildList {
                    if (hasA) add("A")
                    if (hasB) add("B")
                    if (isEmpty()) add("A")
                }
                val autoN1 = if (hasA) (b?.autoOpeningNozzle1 ?: (b?.autoOpeningMeter ?: 0.0)) else 0.0
                val autoN2 = if (hasB) (b?.autoOpeningNozzle2 ?: 0.0) else 0.0
                val autoMeter = autoN1 + autoN2
                val physN1 = if (hasA) (state.openingNozzle1Reading.toDoubleOrNull() ?: reading) else 0.0
                val physN2 = if (hasB) (state.openingNozzle2Reading.toDoubleOrNull() ?: 0.0) else 0.0
                val pumpName = state.pumps.find { it.pumpId == state.selectedPumpId }?.pumpName ?: "Pump ${state.selectedPumpId}"
                val nozzlesJson = org.json.JSONArray().apply {
                    put(org.json.JSONObject().apply {
                        put("nozzleNumber", 1)
                        put("nozzleCode", "A")
                        put("nozzleLabel", "$pumpName Nozzle A")
                        put("pricePerLiter", exactRate)
                        put("autoMeter", autoN1)
                        put("physicalMeter", physN1)
                        put("meterDiff", physN1 - autoN1)
                        put("isAssigned", hasA)
                    })
                    put(org.json.JSONObject().apply {
                        put("nozzleNumber", 2)
                        put("nozzleCode", "B")
                        put("nozzleLabel", "$pumpName Nozzle B")
                        put("pricePerLiter", exactRate)
                        put("autoMeter", autoN2)
                        put("physicalMeter", physN2)
                        put("meterDiff", physN2 - autoN2)
                        put("isAssigned", hasB)
                    })
                }
                val autoDip = b?.autoOpeningDipLiters ?: 0.0
                val autoFloat = b?.autoCashFloat ?: 0.0
                val autoSalesDisp = b?.autoSalesDisplay ?: 0.0

                val auditJson = org.json.JSONObject().apply {
                    put("version", 1)
                    put("autoMeter", autoMeter)
                    put("physicalMeter", reading)
                    put("meterDiff", reading - autoMeter)
                    put("autoDipLiters", autoDip)
                    put("physicalDipLiters", physicalDip)
                    put("dipDiffLiters", physicalDip - autoDip)
                    put("autoCashFloat", autoFloat)
                    put("physicalCashFloat", physicalFloat)
                    put("floatDiff", physicalFloat - autoFloat)
                    put("autoSalesDisplay", autoSalesDisp)
                    put("physicalSalesDisplay", physicalSalesDisp)
                    put("salesDisplayDiff", physicalSalesDisp - autoSalesDisp)
                    put("exactFuelPrice", exactRate)
                    put("nozzles", nozzlesJson)
                    put("assignedNozzles", org.json.JSONArray(assignedList))
                    put("baselineSource", b?.let { "${it.dipAnchorLabel} (${it.dipAnchorLiters} L) + Refills (${it.refillsSinceAnchor} L) - Sales (${it.salesSinceAnchor} L)" } ?: "Mobile Start")
                    if (!b?.latestRefillCode.isNullOrBlank()) put("latestRefillCode", b?.latestRefillCode)
                    put("recordedAt", openTimeStr)
                }
                val extraNote = state.openingAuditNote.trim()
                val handoverPayload = if (extraNote.isNotEmpty()) "[OPEN_AUDIT]${auditJson}[/OPEN_AUDIT]\n$extraNote" else "[OPEN_AUDIT]${auditJson}[/OPEN_AUDIT]"

                Log.d(TAG, "Opening shift: pump=${state.selectedPumpId}, shift=${state.selectedShiftId}, attendant=$userId, station=$stationId, meter=$reading (auto=$autoMeter), dip=$physicalDip (auto=$autoDip)")

                val request = OpenShiftRequest(
                    pumpId = state.selectedPumpId,
                    shiftId = state.selectedShiftId,
                    attendantId = userId,
                    stationId = stationId,
                    openingReading = reading,
                    openingTime = openTimeStr,
                    openingCashFloat = physicalFloat,
                    openingDipstickReading = physicalDip,
                    openingSalesAmount = physicalSalesDisp,
                    fuelPricePerLiter = exactRate,
                    handoverNotes = handoverPayload
                )
                val result = apiService.openShift(request)
                if (result.isSuccess) {
                    val pumpName = state.pumps.find { it.pumpId == state.selectedPumpId }?.pumpName ?: "Pump"
                    if (physicalDip > 0 || autoDip > 0) {
                        val pump = state.pumps.find { it.pumpId == state.selectedPumpId }
                        val fuelTypeId = pump?.fuelTypeId ?: 1
                        val dipDiff = physicalDip - autoDip
                        try {
                            apiService.saveDipReading(DipReadingRequest(
                                stationId = stationId ?: state.assignedStationId,
                                fuelTypeId = fuelTypeId,
                                readingLiters = physicalDip,
                                readingType = "shift_open",
                                recordedBy = userId,
                                notes = "Shift open $pumpName: Physical $physicalDip L vs Auto $autoDip L (Diff ${if (dipDiff >= 0) "+" else ""}${String.format(Locale.US, "%.2f", dipDiff)} L)"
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
                         openingNozzle1Reading = "",
                         openingNozzle2Reading = "",
                         assignNozzleA = true,
                         assignNozzleB = true,
                         openingSalesReading = "",
                        openingDipReading = "",
                        openingCashFloat = "0",
                        fuelPricePerLiter = 0.0,
                        openingAuditNote = "",
                        baseline = null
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
        val rttLitersVal = state.closingRttLiters.toDoubleOrNull() ?: 0.0
        val rttPriceVal = state.closingRttPrice.takeIf { it > 0.0 }
            ?: (state.closeBaseline?.exactFuelPrice ?: (shift.fuelPricePerLiter ?: 0.0))
        val rttAmountVal = rttLitersVal * rttPriceVal
        val rttReturnTankVal = minOf(rttLitersVal, state.closingRttReturnTankLiters.toDoubleOrNull() ?: rttLitersVal)

        // Total sales: use closing-sales-meter diff if both provided, else use auto-fetched total + RTT
        val closingSalesAmt = state.closingSalesReading.toDoubleOrNull()
        val openingSalesAmt = state.openingSalesReading.toDoubleOrNull() ?: 0.0
        val grossSalesVal = if (closingSalesAmt != null && closingSalesAmt > 0) {
            maxOf(0.0, closingSalesAmt - openingSalesAmt)
        } else {
            // Fall back to auto-fetched total from DB (or manually entered)
            state.totalSalesAmount.toDoubleOrNull() ?: state.shiftTotalSales
        }
        val netExpectedSalesVal = maxOf(0.0, grossSalesVal - rttAmountVal)
        val cashSales = maxOf(0.0, netExpectedSalesVal - state.shiftMpesaSales - state.shiftCreditSales - shiftExpensesVal)

        val pumpName = state.pumps.find { it.pumpId == shift.pumpId }?.pumpName ?: "Pump ${shift.pumpId}"

        viewModelScope.launch {
            _uiState.update { it.copy(isShiftLoading = true, error = null) }
            try {
                val closeTimeStr = buildCustomTime(state.customClosingHour, state.customClosingMinute)
                val closingDipVal = state.closingDipReading.toDoubleOrNull()
                val closingFloatVal = state.closingCashFloat.toDoubleOrNull()
                val cashVariance = amountReceivedVal - cashSales
                val b = state.closeBaseline
                val openDip = shift.openingDipstickReading ?: 0.0
                val midRefills = b?.midShiftRefillsLiters ?: 0.0
                val expectedCloseDip = if (openDip > 0.0 || midRefills > 0.0) {
                    maxOf(0.0, openDip + midRefills - totalLiters + rttReturnTankVal)
                } else 0.0
                val tankVariance = if (closingDipVal != null && (openDip > 0.0 || midRefills > 0.0)) {
                    closingDipVal - expectedCloseDip
                } else 0.0

                val exactRate = b?.exactFuelPrice ?: (shift.fuelPricePerLiter ?: 0.0)
                val (openN1, openN2) = extractNozzlePairFromNotes(
                    notes = shift.handoverNotes,
                    tag = "OPEN_AUDIT",
                    preferredKeys = listOf("physicalMeter", "startMeter", "openingMeter", "openingReading", "autoMeter"),
                    fallbackTotal = shift.openingReading
                )
                val stopN1 = state.closingNozzle1Reading.toDoubleOrNull() ?: closingReadingVal
                val stopN2 = state.closingNozzle2Reading.toDoubleOrNull() ?: 0.0
                val n1Sold = maxOf(0.0, stopN1 - openN1)
                val n2Sold = maxOf(0.0, stopN2 - openN2)
                val closeNozzlesJson = org.json.JSONArray().apply {
                    put(org.json.JSONObject().apply {
                        put("nozzleNumber", 1)
                        put("nozzleCode", "A")
                        put("nozzleLabel", "$pumpName Nozzle A")
                        put("startMeter", openN1)
                        put("stopMeter", stopN1)
                        put("soldLiters", n1Sold)
                        put("pricePerLiter", exactRate)
                        put("totalAmount", n1Sold * exactRate)
                    })
                    put(org.json.JSONObject().apply {
                        put("nozzleNumber", 2)
                        put("nozzleCode", "B")
                        put("nozzleLabel", "$pumpName Nozzle B")
                        put("startMeter", openN2)
                        put("stopMeter", stopN2)
                        put("soldLiters", n2Sold)
                        put("pricePerLiter", exactRate)
                        put("totalAmount", n2Sold * exactRate)
                    })
                }

                val closeAuditJson = org.json.JSONObject().apply {
                    put("version", 1)
                    put("autoClosingMeter", b?.autoClosingMeter ?: (shift.openingReading + state.shiftLitersSold + rttLitersVal))
                    put("physicalClosingMeter", closingReadingVal)
                    put("meterSoldLiters", totalLiters)
                    put("posRecordedLiters", b?.posRecordedLiters ?: state.shiftLitersSold)
                    put("rttLiters", rttLitersVal)
                    put("rttReturnToTankLiters", rttReturnTankVal)
                    put("rttAmount", rttAmountVal)
                    put("meterVsPosDiffLiters", totalLiters - rttLitersVal - (b?.posRecordedLiters ?: state.shiftLitersSold))
                    put("expectedClosingDipLiters", expectedCloseDip)
                    put("physicalClosingDipLiters", closingDipVal ?: 0.0)
                    put("tankVarianceLiters", tankVariance)
                    put("midShiftRefillsLiters", midRefills)
                    put("posSalesCount", b?.posSalesCount ?: 0)
                    put("posTotalAmount", b?.posTotalAmount ?: state.shiftTotalSales)
                    put("declaredTotalSales", netExpectedSalesVal)
                    put("expectedCashSales", cashSales)
                    put("physicalCashCollected", amountReceivedVal)
                    put("cashVariance", cashVariance)
                    put("exactFuelPrice", exactRate)
                    put("nozzles", closeNozzlesJson)
                    put("recordedAt", closeTimeStr)
                }

                val preservedOpenAudit = Regex("\\[OPEN_AUDIT][\\s\\S]*?\\[/OPEN_AUDIT]")
                    .find(shift.handoverNotes ?: "")?.value
                val preservedCashDrops = Regex("\\[CASH_DROPS][\\s\\S]*?\\[/CASH_DROPS]")
                    .find(shift.handoverNotes ?: "")?.value
                val preservedRttEvents = Regex("\\[RTT_EVENTS][\\s\\S]*?\\[/RTT_EVENTS]")
                    .find(shift.handoverNotes ?: "")?.value
                val noteRemark = state.closeAuditNote.trim()
                val handoverMerged = listOfNotNull(
                    preservedOpenAudit,
                    "[CLOSE_AUDIT]${closeAuditJson}[/CLOSE_AUDIT]",
                    preservedCashDrops,
                    preservedRttEvents,
                    noteRemark.ifEmpty { null }
                ).joinToString("\n")

                val request = CloseShiftRequest(
                    closingReading = closingReadingVal,
                    closingTime = closeTimeStr,
                    amountReceived = amountReceivedVal,
                    totalLiters = totalLiters,
                    totalSales = netExpectedSalesVal,
                    cashSales = cashSales,
                    mpesaSales = state.shiftMpesaSales,
                    creditSales = state.shiftCreditSales,
                    shiftExpenses = shiftExpensesVal,
                    closingDipstickReading = closingDipVal,
                    closingCashFloat = closingFloatVal,
                    actualCashCollected = amountReceivedVal,
                    cashVariance = cashVariance,
                    handoverNotes = handoverMerged,
                    isClosed = true
                )
                val result = apiService.closeShift(shift.pumpShiftId, request)
                if (result.isSuccess) {
                    // Save closing dip reading if provided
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
                                notes = "Close $pumpName: Physical $closingDipVal L vs Expected $expectedCloseDip L (Var ${if (tankVariance >= 0) "+" else ""}${String.format(Locale.US, "%.2f", tankVariance)} L)"
                            ))
                        } catch (_: Exception) { /* non-critical */ }
                    }
                    _uiState.update { it.copy(
                        isShiftLoading = false,
                        showCloseShiftDialog = false,
                        selectedPumpShiftToClose = null,
                        successMessage = "✅ $pumpName closed! Expected Cash: KES ${String.format("%,.0f", cashSales)}",
                        closingReading = "",
                        closingNozzle1Reading = "",
                        closingNozzle2Reading = "",
                        closingSalesReading = "",
                        closingDipReading = "",
                        closingCashFloat = "0",
                        closeAuditNote = "",
                        closeBaseline = null,
                        totalSalesAmount = "",
                        amountReceived = "",
                        shiftExpenses = "",
                        closingRttLiters = "0",
                        closingRttReturnTankLiters = "0",
                        closingRttPrice = 0.0,
                        shiftMpesaSales = 0.0,
                        shiftCreditSales = 0.0,
                        shiftCashSales = 0.0,
                        shiftTotalSales = 0.0
                    ) }
                    // Full refresh so dashboard shows new state (clears closed shift cards)
                    loadAllData()

                    // Lock Pump Attendant & block Android pop-up alerts if no other open shifts remain
                    val uid = currentUserId
                    if (uid != null && uid > 0) {
                        val remaining = apiService.getActiveShiftsForAttendant(uid).getOrNull()
                        if (remaining != null && remaining.isEmpty()) {
                            val role = preferencesManager.roleName.firstOrNull()
                            val perms = preferencesManager.userPermissions.firstOrNull() ?: emptySet()
                            if (CreditorC2BFilter.isAttendantRole(role, perms)) {
                                try {
                                    apiService.updateUser(userId = uid, isActive = false)
                                } catch (_: Exception) { /* ignore network failure */ }
                                preferencesManager.clearUserSessionWithLockout(
                                    "🔒 Shift Closed: POS access & Android pop-up alerts are locked until your next shift starts."
                                )
                            }
                        }
                    }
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

    private fun parseTimestampMs(rawTimestamp: String?): Long {
        val raw = rawTimestamp?.trim().orEmpty()
        if (raw.isEmpty()) return 0L
        val normalized = raw
            .replace(" ", "T")
            .replace(Regex("\\.\\d+"), "")
        val patterns = listOf(
            "yyyy-MM-dd'T'HH:mm:ssXXX",
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
            "yyyy-MM-dd'T'HH:mm:ss",
            "yyyy-MM-dd"
        )
        for (pattern in patterns) {
            try {
                val parser = SimpleDateFormat(pattern, Locale.US).apply {
                    when (pattern) {
                        "yyyy-MM-dd" -> timeZone = TimeZone.getTimeZone("Africa/Nairobi")
                        "yyyy-MM-dd'T'HH:mm:ss'Z'",
                        "yyyy-MM-dd'T'HH:mm:ss" -> timeZone = TimeZone.getTimeZone("UTC")
                    }
                }
                val candidate = if (pattern == "yyyy-MM-dd") normalized.take(10) else normalized
                val parsed = parser.parse(candidate)
                if (parsed != null) return parsed.time
            } catch (_: Exception) {
            }
        }
        return 0L
    }

    private fun toEatDateKey(rawTimestamp: String?): String {
        val raw = rawTimestamp?.trim().orEmpty()
        if (raw.isEmpty()) return ""
        val ts = parseTimestampMs(raw)
        if (ts > 0L) {
            return SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("Africa/Nairobi")
            }.format(Date(ts))
        }
        return raw.take(10)
    }

    private fun isVisaOrCardPayment(paymentMethod: String?, status: String? = null): Boolean {
        val pm = paymentMethod.orEmpty().trim().lowercase(Locale.US)
        val st = status.orEmpty().trim().lowercase(Locale.US)
        return pm in setOf("visa", "card", "visa_card", "pdq", "debit_card", "credit_card", "bank_card") ||
            st == "visa" || st == "card" || st == "visa_card" || st == "pdq"
    }

    private fun saleRowAmount(row: SaleResponse): Double =
        if (row.amount > 0.0) row.amount else (row.totalAmount ?: 0.0)

    private fun loadSalesData(shiftsOverride: List<PumpShiftResponse>? = null) {
        val userId = currentUserId ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            val shifts = resolveActiveShifts(userId, shiftsOverride)
            loadSalesDataInternal(userId, shifts)
        }
    }

    private suspend fun loadSalesDataInternal(userId: Int, shifts: List<PumpShiftResponse>) {
        try {
            val window = buildShiftDateWindow(shifts)

            // Fetch both attendant-attributed sales AND all sales linked to attendant's active pump_shift_ids
            // so active overnight / multi-day / multi-pump shifts always include every shift sale.
            val (attendantSales, shiftSalesList, lubesList, gasesList) = coroutineScope {
                val attDeferred = async { apiService.getSalesByAttendant(userId).getOrNull() ?: emptyList() }
                val shiftDeferred = async {
                    if (shifts.isNotEmpty()) {
                        shifts.map { shift ->
                            async { apiService.getSalesByPumpShift(shift.pumpShiftId).getOrNull() ?: emptyList() }
                        }.awaitAll().flatten()
                    } else {
                        emptyList()
                    }
                }
                val lubesDeferred = async {
                    try {
                        apiService.getRecentLubricantSales(limit = 200).getOrNull() ?: emptyList()
                    } catch (_: Exception) {
                        emptyList()
                    }
                }
                val gasesDeferred = async {
                    try {
                        apiService.getRecentGasSales(limit = 200).getOrNull() ?: emptyList()
                    } catch (_: Exception) {
                        emptyList()
                    }
                }
                Tuple4(
                    attDeferred.await(),
                    shiftDeferred.await(),
                    lubesDeferred.await(),
                    gasesDeferred.await()
                )
            }

            val mergedById = LinkedHashMap<Int, SaleResponse>()
            for (s in attendantSales) mergedById[s.saleId] = s
            for (s in shiftSalesList) mergedById[s.saleId] = s

            val activeFuelSales = mergedById.values.filter { row ->
                val statusUpper = row.transactionStatus.trim().uppercase(Locale.US)
                if (statusUpper in setOf("FAILED", "CANCELLED", "PENDING", "VOIDED")) return@filter false
                isRecordInShiftWindow(
                    window = window,
                    rawTimestamp = row.saleTime,
                    recordShiftId = row.pumpShiftId
                )
            }

            val creditFuelRows = activeFuelSales.filter {
                it.transactionStatus.equals("CREDIT", ignoreCase = true) ||
                    it.paymentMethod.equals("credit", ignoreCase = true)
            }
            val visaFuelRows = activeFuelSales.filter {
                it !in creditFuelRows && isVisaOrCardPayment(it.paymentMethod, it.transactionStatus)
            }
            val mpesaFuelRows = activeFuelSales.filter {
                it !in creditFuelRows && it !in visaFuelRows && (
                    !it.mpesaReceiptNumber.isNullOrEmpty() ||
                        it.paymentMethod.equals("mpesa", ignoreCase = true) ||
                        it.paymentMethod.equals("c2b", ignoreCase = true) ||
                        it.transactionStatus.equals("M-PESA", ignoreCase = true)
                    )
            }
            val cashFuelRows = activeFuelSales.filter {
                it !in creditFuelRows && it !in visaFuelRows && it !in mpesaFuelRows
            }

            val stationId = _uiState.value.assignedStationId
            val activeLubes = lubesList.filter { row ->
                val belongsToAttendant = row.attendantId == userId ||
                    (row.attendantId == null && (stationId <= 0 || row.stationId == null || row.stationId == stationId))
                belongsToAttendant && isRecordInShiftWindow(window, row.createdAt)
            }
            val activeGases = gasesList.filter { row ->
                val belongsToAttendant = row.attendantId == userId ||
                    (row.attendantId == null && (stationId <= 0 || row.stationId == null || row.stationId == stationId))
                belongsToAttendant && isRecordInShiftWindow(window, row.createdAt)
            }

            val lubesVisa = activeLubes.filter { isVisaOrCardPayment(it.paymentMethod) }
            val gasesVisa = activeGases.filter { isVisaOrCardPayment(it.paymentMethod) }
            val lubesCredit = activeLubes.filter { it.paymentMethod.equals("credit", ignoreCase = true) }
            val gasesCredit = activeGases.filter { it.paymentMethod.equals("credit", ignoreCase = true) }
            val lubesMpesa = activeLubes.filter {
                it.paymentMethod.equals("mpesa", ignoreCase = true) ||
                    it.paymentMethod.equals("c2b", ignoreCase = true)
            }
            val gasesMpesa = activeGases.filter {
                it.paymentMethod.equals("mpesa", ignoreCase = true) ||
                    it.paymentMethod.equals("c2b", ignoreCase = true)
            }
            val lubesCash = activeLubes.filter {
                it !in lubesVisa && it !in lubesCredit && it !in lubesMpesa
            }
            val gasesCash = activeGases.filter {
                it !in gasesVisa && it !in gasesCredit && it !in gasesMpesa
            }

            val mpesaSales = mpesaFuelRows.sumOf(::saleRowAmount)
            val cashSales = cashFuelRows.sumOf(::saleRowAmount) +
                lubesCash.sumOf { it.totalAmount } +
                gasesCash.sumOf { it.totalAmount }
            val creditSales = creditFuelRows.sumOf(::saleRowAmount) +
                lubesCredit.sumOf { it.totalAmount } +
                gasesCredit.sumOf { it.totalAmount }
            val creditCount = creditFuelRows.size + lubesCredit.size + gasesCredit.size

            val visaSales = visaFuelRows.sumOf(::saleRowAmount) +
                lubesVisa.sumOf { it.totalAmount } +
                gasesVisa.sumOf { it.totalAmount }
            val visaCount = visaFuelRows.size + lubesVisa.size + gasesVisa.size

            _uiState.update {
                it.copy(
                    isLoading = false,
                    totalMpesaSales = mpesaSales,
                    totalCashSales = cashSales,
                    totalCreditSales = creditSales,
                    totalCreditCount = creditCount,
                    totalVisaCardSales = visaSales,
                    totalVisaCardCount = visaCount,
                    totalLubesSold = activeLubes.sumOf { l -> l.totalAmount },
                    totalLubesUnits = activeLubes.sumOf { l -> l.quantity },
                    totalGasesSold = activeGases.sumOf { g -> g.totalAmount },
                    totalGasesUnits = activeGases.sumOf { g -> g.quantity }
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

    private data class Tuple4<A, B, C, D>(val a: A, val b: B, val c: C, val d: D)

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

    // ==================== 58MM SHIFT X-REPORT PRINTING ====================

    fun requiredBluetoothPermissions(): Array<String> = thermalPrinterManager.requiredBluetoothPermissions()

    fun printShiftXReport58mm(attendantNameFallback: String = "") {
        viewModelScope.launch {
            val st = _uiState.value
            val resolvedName = attendantNameFallback.ifBlank {
                preferencesManager.fullName.firstOrNull().orEmpty()
            }.ifBlank { "Attendant" }
            val hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
            val shiftLabel = if (hour in 6..17) "Day Shift" else "Night Shift"
            val pumpLines = st.activeShifts.map { sh ->
                val pName = st.pumps.find { it.pumpId == sh.pumpId }?.pumpName ?: "Pump ${sh.pumpId}"
                ShiftXReportPumpLine(pumpLabel = pName, openingLiters = sh.openingReading)
            }
            apiService.fetchStationTaxSettings(st.assignedStationId)?.let { remoteTax ->
                thermalPrinterManager.syncFromRemoteTaxSettings(remoteTax)
            }
            val report = ShiftXReportData(
                stationName = st.assignedStationName.ifBlank { "ALPHA ENERGY STATION" },
                attendantName = resolvedName,
                shiftLabel = shiftLabel,
                activePumps = pumpLines,
                fuelSales = st.totalMpesaSales + st.totalCashSales + st.totalVisaCardSales + st.totalCreditSales,
                lubesSales = st.totalLubesSold,
                gasesSales = st.totalGasesSold,
                mpesaSales = st.totalMpesaSales,
                cashSales = st.totalCashSales,
                visaSales = st.totalVisaCardSales,
                creditSales = st.totalCreditSales,
                cashDropsTotal = st.totalCashDroppedToday,
                expensesTotal = st.totalExpensesToday,
                rttOffsetTotal = st.cashOffsetRttToday,
                remainingCashInHand = st.remainingCashWithAttendant
            )
            triggerXReportPrint(report)
        }
    }

    private fun triggerXReportPrint(report: ShiftXReportData, overrideAddress: String? = null) {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    printer = it.printer.copy(
                        isPrintingReceipt = true,
                        statusMessage = "Printing 58mm Shift X-Report...",
                        statusIsError = false
                    )
                )
            }
            val nextPrinter = thermalPrinterManager.executePrintXReport(_uiState.value.printer, report, overrideAddress)
            _uiState.update { it.copy(printer = nextPrinter) }
        }
    }

    fun openPrinterPicker() {
        _uiState.update { it.copy(printer = thermalPrinterManager.openPickerState(it.printer)) }
    }

    fun refreshPairedPrinters() {
        _uiState.update { it.copy(printer = thermalPrinterManager.refreshPickerState(it.printer)) }
    }

    fun closePrinterPicker() {
        _uiState.update { it.copy(printer = it.printer.copy(showPickerDialog = false, pendingXReport = null)) }
    }

    fun selectPrinterAndPrintXReport(device: BluetoothPrinterDevice) {
        thermalPrinterManager.savePrinter(device.address, device.name)
        val pendingReport = _uiState.value.printer.pendingXReport
        _uiState.update {
            it.copy(
                printer = it.printer.copy(
                    savedPrinterName = device.name,
                    pairedPrinters = thermalPrinterManager.getPairedPrinters().getOrElse { _uiState.value.printer.pairedPrinters }
                )
            )
        }
        if (pendingReport != null) {
            triggerXReportPrint(pendingReport, device.address)
        } else {
            _uiState.update {
                it.copy(printer = it.printer.copy(statusMessage = "Default P58E printer: ${device.name}", statusIsError = false, showPickerDialog = false))
            }
        }
    }

    fun testPrintP58E() {
        viewModelScope.launch {
            _uiState.update { it.copy(printer = it.printer.copy(isPrintingReceipt = true)) }
            val nextPrinter = thermalPrinterManager.executeTestPrint(_uiState.value.printer, _uiState.value.assignedStationName)
            _uiState.update { it.copy(printer = nextPrinter) }
        }
    }

    fun clearSavedPrinter() {
        thermalPrinterManager.clearSavedPrinter()
        _uiState.update {
            it.copy(
                printer = it.printer.copy(
                    savedPrinterName = null,
                    pairedPrinters = thermalPrinterManager.getPairedPrinters().getOrElse { emptyList() },
                    statusMessage = "Saved printer cleared.",
                    statusIsError = false
                )
            )
        }
    }

    fun dismissPrinterStatus() {
        _uiState.update { it.copy(printer = it.printer.copy(statusMessage = null, statusIsError = false)) }
    }

    fun onBluetoothPermissionResult(granted: Boolean) {
        _uiState.update { it.copy(printer = it.printer.copy(needsBluetoothPermission = false)) }
        if (granted) {
            val pending = _uiState.value.printer.pendingXReport
            if (pending != null) triggerXReportPrint(pending) else openPrinterPicker()
        } else {
            _uiState.update {
                it.copy(
                    printer = it.printer.copy(
                        pendingXReport = null,
                        statusMessage = "Bluetooth permission required for 58mm Shift X-Report printing.",
                        statusIsError = true
                    )
                )
            }
        }
    }
}
