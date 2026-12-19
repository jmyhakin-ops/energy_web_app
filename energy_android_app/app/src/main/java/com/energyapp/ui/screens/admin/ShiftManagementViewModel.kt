package com.energyapp.ui.screens.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.SupabaseApiService
import com.energyapp.data.remote.models.CloseShiftBaseline
import com.energyapp.data.remote.models.CloseShiftRequest
import com.energyapp.data.remote.models.DipReadingRequest
import com.energyapp.data.remote.models.OpenShiftRequest
import com.energyapp.data.remote.models.PumpShiftResponse
import com.energyapp.data.remote.models.StartShiftBaseline
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.*
import javax.inject.Inject

data class Pump(
    val pumpId: Int,
    val pumpName: String,
    val isShiftOpen: Boolean,
    val pumpShiftId: Int? = null,
    val stationId: Int = 0,
    val fuelTypeId: Int? = null,
    val openNozzles: Set<String> = emptySet(),
    val isFullyOccupied: Boolean = false
)

data class Shift(
    val shiftId: Int,
    val shiftName: String
)

data class ShiftManagementUiState(
    val pumps: List<Pump> = emptyList(),
    val shifts: List<Shift> = emptyList(),
    val openShiftsByPumpId: Map<Int, PumpShiftResponse> = emptyMap(),
    val selectedPump: Pump? = null,
    val selectedShift: Shift? = null,
    val openingMeterReading: String = "",
    val openingNozzle1Reading: String = "",
    val openingNozzle2Reading: String = "",
    val assignNozzleA: Boolean = true,
    val assignNozzleB: Boolean = true,
    val openingDipReading: String = "",
    val openingCashFloat: String = "0",
    val openingSalesDisplay: String = "0",
    val baseline: StartShiftBaseline? = null,
    val isLoadingBaseline: Boolean = false,
    val activeClosePump: Pump? = null,
    val activeCloseShift: PumpShiftResponse? = null,
    val closeBaseline: CloseShiftBaseline? = null,
    val isLoadingCloseBaseline: Boolean = false,
    val closingMeterReading: String = "",
    val closingNozzle1Reading: String = "",
    val closingNozzle2Reading: String = "",
    val closingDipReading: String = "",
    val closingCashFloat: String = "0",
    val closingTotalSales: String = "",
    val closingAmountReceived: String = "",
    val closingExpenses: String = "0",
    val closingRttLiters: String = "0",
    val closeAuditNote: String = "",
    val isLoading: Boolean = false,
    val error: String? = null,
    val successMessage: String? = null
)

@HiltViewModel
class ShiftManagementViewModel @Inject constructor(
    private val apiService: SupabaseApiService
) : ViewModel() {

    private val _uiState = MutableStateFlow(ShiftManagementUiState())
    val uiState: StateFlow<ShiftManagementUiState> = _uiState.asStateFlow()

    private var userId: Int = 0

    // Date formatter compatible with API 24+
    private val dateFormatter = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.getDefault())

    init {
        loadData()
    }

    fun setUserId(id: Int) {
        userId = id
    }

    private fun loadData() {
        viewModelScope.launch {
            try {
                // Load pumps
                val pumpsResult = apiService.getPumps()
                val pumpResponses = pumpsResult.getOrNull() ?: emptyList()

                // Load open shifts
                val openShiftsResult = apiService.getOpenShifts()
                val openShifts = openShiftsResult.getOrNull() ?: emptyList()

                val pumps = pumpResponses.map { pump ->
                    val pumpOpenShifts = openShifts.filter { it.pumpId == pump.pumpId && !it.isClosed }
                    val openShift = pumpOpenShifts.firstOrNull()
                    val occupiedNozzles = pumpOpenShifts
                        .flatMap { apiService.extractAssignedNozzlesFromShift(it) }
                        .toSet()
                    Pump(
                        pumpId = pump.pumpId,
                        pumpName = pump.pumpName,
                        isShiftOpen = openShift != null,
                        pumpShiftId = openShift?.pumpShiftId,
                        stationId = pump.stationId ?: 0,
                        fuelTypeId = pump.fuelTypeId,
                        openNozzles = occupiedNozzles,
                        isFullyOccupied = ("A" in occupiedNozzles && "B" in occupiedNozzles)
                    )
                }

                // Load shifts (now only Day and Night)
                val shiftsResult = apiService.getShifts()
                val shiftResponses = shiftsResult.getOrNull() ?: emptyList()
                val shifts = shiftResponses.map { Shift(it.shiftId, it.shiftName) }
                val openShiftsMap = openShifts.filter { !it.isClosed }.associateBy { it.pumpId }

                _uiState.value = _uiState.value.copy(
                    pumps = pumps,
                    shifts = shifts,
                    openShiftsByPumpId = openShiftsMap
                )
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    error = "Failed to load data: ${e.message}"
                )
            }
        }
    }

    fun selectPump(pump: Pump) {
        val freeA = "A" !in pump.openNozzles
        val freeB = "B" !in pump.openNozzles
        _uiState.value = _uiState.value.copy(
            selectedPump = pump,
            assignNozzleA = freeA,
            assignNozzleB = freeB,
            isLoadingBaseline = true,
            error = null
        )
        viewModelScope.launch {
            apiService.getStartShiftBaseline(pump.stationId, pump.pumpId, pump.fuelTypeId)
                .onSuccess { b ->
                    if (_uiState.value.selectedPump?.pumpId == pump.pumpId) {
                        val cur = _uiState.value
                        val effAuto = (if (cur.assignNozzleA) b.autoOpeningNozzle1 else 0.0) +
                            (if (cur.assignNozzleB) b.autoOpeningNozzle2 else 0.0)
                        _uiState.value = cur.copy(
                            baseline = b,
                            isLoadingBaseline = false,
                            openingNozzle1Reading = plainDec(b.autoOpeningNozzle1),
                            openingNozzle2Reading = plainDec(b.autoOpeningNozzle2),
                            openingMeterReading = plainDec(effAuto),
                            openingDipReading = plainDec(b.autoOpeningDipLiters),
                            openingCashFloat = plainDec(b.autoCashFloat),
                            openingSalesDisplay = plainDec(b.autoSalesDisplay)
                        )
                    }
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(isLoadingBaseline = false)
                }
        }
    }

    fun selectShift(shift: Shift) {
        _uiState.value = _uiState.value.copy(selectedShift = shift, error = null)
    }

    fun toggleAssignNozzle(nozzleCode: String) {
        val cur = _uiState.value
        val pump = cur.selectedPump
        val upper = nozzleCode.trim().uppercase()
        if (pump != null && upper in pump.openNozzles) {
            _uiState.value = cur.copy(error = "Nozzle $upper is already active in an open shift")
            return
        }
        val nextA = if (upper == "A") !cur.assignNozzleA else cur.assignNozzleA
        val nextB = if (upper == "B") !cur.assignNozzleB else cur.assignNozzleB
        if (!nextA && !nextB) {
            _uiState.value = cur.copy(error = "Keep at least Nozzle A or Nozzle B linked")
            return
        }
        val n1 = if (nextA) (cur.openingNozzle1Reading.toDoubleOrNull() ?: 0.0) else 0.0
        val n2 = if (nextB) (cur.openingNozzle2Reading.toDoubleOrNull() ?: 0.0) else 0.0
        _uiState.value = cur.copy(
            assignNozzleA = nextA,
            assignNozzleB = nextB,
            openingMeterReading = plainDec(n1 + n2),
            error = null
        )
    }

    fun onOpeningMeterReadingChange(reading: String) {
        _uiState.value = _uiState.value.copy(openingMeterReading = reading, error = null)
    }

    fun onOpeningNozzle1ReadingChange(reading: String) {
        val cur = _uiState.value
        val n1 = if (cur.assignNozzleA) (reading.toDoubleOrNull() ?: 0.0) else 0.0
        val n2 = if (cur.assignNozzleB) (cur.openingNozzle2Reading.toDoubleOrNull() ?: 0.0) else 0.0
        _uiState.value = cur.copy(
            openingNozzle1Reading = reading,
            openingMeterReading = plainDec(n1 + n2),
            error = null
        )
    }

    fun onOpeningNozzle2ReadingChange(reading: String) {
        val cur = _uiState.value
        val n1 = if (cur.assignNozzleA) (cur.openingNozzle1Reading.toDoubleOrNull() ?: 0.0) else 0.0
        val n2 = if (cur.assignNozzleB) (reading.toDoubleOrNull() ?: 0.0) else 0.0
        _uiState.value = cur.copy(
            openingNozzle2Reading = reading,
            openingMeterReading = plainDec(n1 + n2),
            error = null
        )
    }

    fun onOpeningDipReadingChange(reading: String) {
        _uiState.value = _uiState.value.copy(openingDipReading = reading, error = null)
    }

    fun onOpeningCashFloatChange(value: String) {
        _uiState.value = _uiState.value.copy(openingCashFloat = value, error = null)
    }

    fun syncPhysicalToAuto() {
        val cur = _uiState.value
        val b = cur.baseline ?: return
        val effAuto = (if (cur.assignNozzleA) b.autoOpeningNozzle1 else 0.0) +
            (if (cur.assignNozzleB) b.autoOpeningNozzle2 else 0.0)
        _uiState.value = cur.copy(
            openingNozzle1Reading = plainDec(b.autoOpeningNozzle1),
            openingNozzle2Reading = plainDec(b.autoOpeningNozzle2),
            openingMeterReading = plainDec(effAuto),
            openingDipReading = plainDec(b.autoOpeningDipLiters),
            openingCashFloat = plainDec(b.autoCashFloat),
            openingSalesDisplay = plainDec(b.autoSalesDisplay)
        )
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

    private fun plainDec(v: Double): String {
        if (v == 0.0) return "0"
        return java.math.BigDecimal.valueOf(v).stripTrailingZeros().toPlainString()
    }

    fun prepareCloseShift(pump: Pump) {
        val shift = _uiState.value.openShiftsByPumpId[pump.pumpId]
        val openPair = if (shift != null) {
            extractNozzlePairFromNotes(
                notes = shift.handoverNotes,
                tag = "OPEN_AUDIT",
                preferredKeys = listOf("physicalMeter", "startMeter", "openingMeter", "openingReading", "autoMeter"),
                fallbackTotal = shift.openingReading
            )
        } else Pair(0.0, 0.0)
        _uiState.value = _uiState.value.copy(
            activeClosePump = pump,
            activeCloseShift = shift,
            closeBaseline = null,
            isLoadingCloseBaseline = shift != null,
            closingNozzle1Reading = if (shift != null) plainDec(openPair.first) else "",
            closingNozzle2Reading = if (shift != null) plainDec(openPair.second) else "",
            closingMeterReading = shift?.let { plainDec(it.openingReading) } ?: "",
            closingDipReading = shift?.openingDipstickReading?.let { plainDec(it) } ?: "",
            closingCashFloat = shift?.openingCashFloat?.let { plainDec(it) } ?: "0",
            closingTotalSales = "",
            closingAmountReceived = "",
            closingExpenses = "0",
            closingRttLiters = "0",
            closeAuditNote = "",
            error = null
        )
        if (shift == null) return
        viewModelScope.launch {
            apiService.getCloseShiftBaseline(shift, pump.fuelTypeId, pump.stationId)
                .onSuccess { cb ->
                    if (_uiState.value.activeClosePump?.pumpId == pump.pumpId) {
                        val expectedCashWithExp = maxOf(0.0, cb.posTotalAmount - cb.mpesaSales - cb.creditSales - cb.attendantExpensesTotal)
                        _uiState.value = _uiState.value.copy(
                            closeBaseline = cb,
                            isLoadingCloseBaseline = false,
                            closingNozzle1Reading = plainDec(cb.autoClosingNozzle1),
                            closingNozzle2Reading = plainDec(cb.autoClosingNozzle2),
                            closingMeterReading = plainDec(cb.autoClosingMeter),
                            closingDipReading = plainDec(cb.expectedClosingDipLiters),
                            closingCashFloat = plainDec(shift.openingCashFloat ?: 0.0),
                            closingExpenses = if (cb.attendantExpensesTotal > 0.0) plainDec(cb.attendantExpensesTotal) else "0",
                            closingRttLiters = if (cb.rttLiters > 0.0) plainDec(cb.rttLiters) else "0",
                            closingTotalSales = plainDec(cb.posTotalAmount + cb.rttAmount),
                            closingAmountReceived = plainDec(expectedCashWithExp)
                        )
                    }
                }
                .onFailure {
                    _uiState.value = _uiState.value.copy(isLoadingCloseBaseline = false)
                }
        }
    }

    fun dismissCloseShift() {
        _uiState.value = _uiState.value.copy(
            activeClosePump = null,
            activeCloseShift = null,
            closeBaseline = null,
            isLoadingCloseBaseline = false,
            error = null
        )
    }

    fun onClosingMeterReadingChange(reading: String) {
        _uiState.value = _uiState.value.copy(closingMeterReading = reading, error = null)
    }

    fun onClosingNozzle1ReadingChange(reading: String) {
        val cur = _uiState.value
        val n1 = reading.toDoubleOrNull() ?: 0.0
        val n2 = cur.closingNozzle2Reading.toDoubleOrNull() ?: 0.0
        _uiState.value = cur.copy(
            closingNozzle1Reading = reading,
            closingMeterReading = plainDec(n1 + n2),
            error = null
        )
    }

    fun onClosingNozzle2ReadingChange(reading: String) {
        val cur = _uiState.value
        val n1 = cur.closingNozzle1Reading.toDoubleOrNull() ?: 0.0
        val n2 = reading.toDoubleOrNull() ?: 0.0
        _uiState.value = cur.copy(
            closingNozzle2Reading = reading,
            closingMeterReading = plainDec(n1 + n2),
            error = null
        )
    }

    fun onClosingDipReadingChange(value: String) {
        _uiState.value = _uiState.value.copy(closingDipReading = value, error = null)
    }

    fun onClosingCashFloatChange(value: String) {
        _uiState.value = _uiState.value.copy(closingCashFloat = value, error = null)
    }

    fun onClosingTotalSalesChange(value: String) {
        _uiState.value = _uiState.value.copy(closingTotalSales = value, error = null)
    }

    fun onClosingAmountReceivedChange(value: String) {
        _uiState.value = _uiState.value.copy(closingAmountReceived = value, error = null)
    }

    fun onClosingExpensesChange(value: String) {
        _uiState.value = _uiState.value.copy(closingExpenses = value, error = null)
    }

    fun onClosingRttLitersChange(value: String) {
        if (value.isEmpty() || Regex("^\\d*\\.?\\d*$").matches(value)) {
            _uiState.value = _uiState.value.copy(closingRttLiters = value, error = null)
        }
    }

    fun onCloseAuditNoteChange(value: String) {
        _uiState.value = _uiState.value.copy(closeAuditNote = value, error = null)
    }

    fun syncClosePhysicalToExpected() {
        val cb = _uiState.value.closeBaseline ?: return
        val shift = _uiState.value.activeCloseShift
        val expectedCashWithExp = maxOf(0.0, cb.posTotalAmount - cb.mpesaSales - cb.creditSales - cb.attendantExpensesTotal)
        _uiState.value = _uiState.value.copy(
            closingNozzle1Reading = plainDec(cb.autoClosingNozzle1),
            closingNozzle2Reading = plainDec(cb.autoClosingNozzle2),
            closingMeterReading = plainDec(cb.autoClosingMeter),
            closingDipReading = plainDec(cb.expectedClosingDipLiters),
            closingCashFloat = plainDec(shift?.openingCashFloat ?: 0.0),
            closingExpenses = if (cb.attendantExpensesTotal > 0.0) plainDec(cb.attendantExpensesTotal) else _uiState.value.closingExpenses,
            closingRttLiters = if (cb.rttLiters > 0.0) plainDec(cb.rttLiters) else _uiState.value.closingRttLiters,
            closingTotalSales = plainDec(cb.posTotalAmount + cb.rttAmount),
            closingAmountReceived = plainDec(expectedCashWithExp)
        )
    }

    fun matchCloseExpectedCash() {
        val state = _uiState.value
        val cb = state.closeBaseline
        val shift = state.activeCloseShift
        val meterVal = state.closingMeterReading.toDoubleOrNull() ?: (shift?.openingReading ?: 0.0)
        val totalLiters = maxOf(0.0, meterVal - (shift?.openingReading ?: 0.0))
        val exactRate = cb?.exactFuelPrice ?: (shift?.fuelPricePerLiter ?: 0.0)
        val grossSalesVal = state.closingTotalSales.toDoubleOrNull() ?: ((cb?.posTotalAmount ?: (totalLiters * exactRate)) + (cb?.rttAmount ?: 0.0))
        val rttLitersVal = state.closingRttLiters.toDoubleOrNull() ?: (cb?.rttLiters ?: 0.0)
        val netSalesVal = maxOf(0.0, grossSalesVal - (rttLitersVal * exactRate))
        val expensesVal = state.closingExpenses.toDoubleOrNull() ?: 0.0
        val expectedCash = maxOf(0.0, netSalesVal - (cb?.mpesaSales ?: 0.0) - (cb?.creditSales ?: 0.0) - expensesVal)
        _uiState.value = state.copy(closingAmountReceived = plainDec(expectedCash), error = null)
    }

    fun openShift() {
        val pump = _uiState.value.selectedPump
        val shift = _uiState.value.selectedShift
        val reading = _uiState.value.openingMeterReading.toDoubleOrNull()

        if (pump == null) {
            _uiState.value = _uiState.value.copy(error = "Please select a pump")
            return
        }

        if (pump.isFullyOccupied) {
            _uiState.value = _uiState.value.copy(error = "Both nozzles on this pump already have open shifts")
            return
        }

        val state = _uiState.value
        val hasA = state.assignNozzleA && ("A" !in pump.openNozzles)
        val hasB = state.assignNozzleB && ("B" !in pump.openNozzles)
        if (!hasA && !hasB) {
            _uiState.value = _uiState.value.copy(error = "Select at least one available nozzle (A or B)")
            return
        }

        if (shift == null) {
            _uiState.value = _uiState.value.copy(error = "Please select a shift type")
            return
        }

        if (reading == null || reading < 0) {
            _uiState.value = _uiState.value.copy(error = "Please enter a valid meter reading")
            return
        }

        val physicalDip = state.openingDipReading.toDoubleOrNull() ?: (state.baseline?.autoOpeningDipLiters ?: 0.0)
        val physicalFloat = state.openingCashFloat.toDoubleOrNull() ?: 0.0
        val physicalSalesDisp = state.openingSalesDisplay.toDoubleOrNull() ?: 0.0
        val exactRate = state.baseline?.exactFuelPrice ?: 0.0
        val autoN1 = if (hasA) (state.baseline?.autoOpeningNozzle1 ?: (state.baseline?.autoOpeningMeter ?: 0.0)) else 0.0
        val autoN2 = if (hasB) (state.baseline?.autoOpeningNozzle2 ?: 0.0) else 0.0
        val autoMeter = autoN1 + autoN2
        val autoDip = state.baseline?.autoOpeningDipLiters ?: 0.0
        val autoFloat = state.baseline?.autoCashFloat ?: 0.0
        val autoSalesDisp = state.baseline?.autoSalesDisplay ?: 0.0

        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)

            try {
                // Use API 24+ compatible date formatting
                val currentTime = dateFormatter.format(Date())
                val assignedList = buildList {
                    if (hasA) add("A")
                    if (hasB) add("B")
                }
                val physN1 = if (hasA) (state.openingNozzle1Reading.toDoubleOrNull() ?: reading) else 0.0
                val physN2 = if (hasB) (state.openingNozzle2Reading.toDoubleOrNull() ?: 0.0) else 0.0
                val nozzlesJson = org.json.JSONArray().apply {
                    put(org.json.JSONObject().apply {
                        put("nozzleNumber", 1)
                        put("nozzleCode", "A")
                        put("nozzleLabel", "${pump.pumpName} Nozzle A")
                        put("pricePerLiter", exactRate)
                        put("autoMeter", autoN1)
                        put("physicalMeter", physN1)
                        put("meterDiff", physN1 - autoN1)
                        put("isAssigned", hasA)
                    })
                    put(org.json.JSONObject().apply {
                        put("nozzleNumber", 2)
                        put("nozzleCode", "B")
                        put("nozzleLabel", "${pump.pumpName} Nozzle B")
                        put("pricePerLiter", exactRate)
                        put("autoMeter", autoN2)
                        put("physicalMeter", physN2)
                        put("meterDiff", physN2 - autoN2)
                        put("isAssigned", hasB)
                    })
                }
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
                    put("baselineSource", state.baseline?.let { "${it.dipAnchorLabel} (${it.dipAnchorLiters} L) + Refills (${it.refillsSinceAnchor} L) - Sales (${it.salesSinceAnchor} L)" } ?: "Admin Start")
                    if (!state.baseline?.latestRefillCode.isNullOrBlank()) put("latestRefillCode", state.baseline?.latestRefillCode)
                    put("recordedAt", currentTime)
                }

                val request = OpenShiftRequest(
                    pumpId = pump.pumpId,
                    shiftId = shift.shiftId,
                    attendantId = userId,
                    stationId = if (pump.stationId > 0) pump.stationId else null,
                    openingReading = reading,
                    openingTime = currentTime,
                    openingCashFloat = physicalFloat,
                    openingDipstickReading = physicalDip,
                    openingSalesAmount = physicalSalesDisp,
                    fuelPricePerLiter = exactRate,
                    handoverNotes = "[OPEN_AUDIT]${auditJson}[/OPEN_AUDIT]"
                )

                val result = apiService.openShift(request)

                if (result.isSuccess) {
                    if (physicalDip > 0 || autoDip > 0) {
                        val dipDiff = physicalDip - autoDip
                        try {
                            apiService.saveDipReading(
                                DipReadingRequest(
                                    stationId = if (pump.stationId > 0) pump.stationId else 1,
                                    fuelTypeId = pump.fuelTypeId ?: 1,
                                    readingLiters = physicalDip,
                                    readingType = "shift_open",
                                    recordedBy = userId,
                                    notes = "Admin shift open ${pump.pumpName}: Physical $physicalDip L vs Auto $autoDip L (Diff ${if (dipDiff >= 0) "+" else ""}${String.format(Locale.US, "%.2f", dipDiff)} L)"
                                )
                            )
                        } catch (_: Exception) { /* non-critical */ }
                    }
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        successMessage = "Shift opened for ${pump.pumpName} (Nozzle A & Nozzle B)",
                         selectedPump = null,
                         selectedShift = null,
                         openingMeterReading = "",
                         openingNozzle1Reading = "",
                         openingNozzle2Reading = "",
                         assignNozzleA = true,
                         assignNozzleB = true,
                         openingDipReading = "",
                        openingCashFloat = "0",
                        openingSalesDisplay = "0",
                        baseline = null
                    )
                    if (userId > 0) {
                        try { apiService.updateUser(userId = userId, isActive = true) } catch (_: Exception) {}
                    }
                    loadData()
                } else {
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = result.exceptionOrNull()?.message ?: "Failed to open shift"
                    )
                }
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    error = e.message ?: "Failed to open shift"
                )
            }
        }
    }

    fun closeShift(pumpShiftId: Int) {
        val state = _uiState.value
        val shift = state.activeCloseShift?.takeIf { it.pumpShiftId == pumpShiftId }
            ?: state.openShiftsByPumpId.values.find { it.pumpShiftId == pumpShiftId }
        val pump = state.activeClosePump?.takeIf { it.pumpShiftId == pumpShiftId }
            ?: state.pumps.find { it.pumpShiftId == pumpShiftId }
        val reading = state.closingMeterReading.toDoubleOrNull()
        val openingMeter = shift?.openingReading ?: 0.0

        if (reading == null || reading < openingMeter) {
            _uiState.value = _uiState.value.copy(
                error = if (shift != null) {
                    "Closing reading cannot be less than opening reading ($openingMeter)"
                } else {
                    "Please enter a valid meter reading"
                }
            )
            return
        }

        val totalLiters = maxOf(0.0, reading - openingMeter)
        val cb = state.closeBaseline
        val exactRate = cb?.exactFuelPrice ?: (shift?.fuelPricePerLiter ?: 0.0)
        val rttLitersVal = state.closingRttLiters.toDoubleOrNull() ?: (cb?.rttLiters ?: 0.0)
        val rttTankBack = cb?.rttReturnToTankLiters?.takeIf { it > 0.0 } ?: rttLitersVal
        val rttAmountVal = rttLitersVal * exactRate
        val grossSalesVal = state.closingTotalSales.toDoubleOrNull()
            ?: ((cb?.posTotalAmount ?: (totalLiters * exactRate)) + rttAmountVal)
        val totalSalesVal = maxOf(0.0, grossSalesVal - rttAmountVal)
        val mpesaSales = cb?.mpesaSales ?: 0.0
        val creditSales = cb?.creditSales ?: 0.0
        val expensesVal = state.closingExpenses.toDoubleOrNull() ?: 0.0
        val expectedCash = maxOf(0.0, totalSalesVal - mpesaSales - creditSales - expensesVal)
        val amountReceivedVal = state.closingAmountReceived.toDoubleOrNull() ?: expectedCash
        val cashVariance = amountReceivedVal - expectedCash
        val closingDipVal = state.closingDipReading.toDoubleOrNull()
        val closingFloatVal = state.closingCashFloat.toDoubleOrNull()
        val openDip = shift?.openingDipstickReading ?: 0.0
        val midRefills = cb?.midShiftRefillsLiters ?: 0.0
        val expectedCloseDip = if (openDip > 0.0 || midRefills > 0.0) {
            maxOf(0.0, openDip + midRefills - totalLiters + rttTankBack)
        } else 0.0
        val tankVariance = if (closingDipVal != null && (openDip > 0.0 || midRefills > 0.0)) {
            closingDipVal - expectedCloseDip
        } else 0.0

        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, error = null)

            try {
                // Use API 24+ compatible date formatting
                val currentTime = dateFormatter.format(Date())
                val (openN1, openN2) = extractNozzlePairFromNotes(
                    notes = shift?.handoverNotes,
                    tag = "OPEN_AUDIT",
                    preferredKeys = listOf("physicalMeter", "startMeter", "openingMeter", "openingReading", "autoMeter"),
                    fallbackTotal = openingMeter
                )
                val stopN1 = state.closingNozzle1Reading.toDoubleOrNull() ?: reading
                val stopN2 = state.closingNozzle2Reading.toDoubleOrNull() ?: 0.0
                val n1Sold = maxOf(0.0, stopN1 - openN1)
                val n2Sold = maxOf(0.0, stopN2 - openN2)
                val pLabel = pump?.pumpName ?: "Pump ${shift?.pumpId ?: ""}"
                val closeNozzlesJson = org.json.JSONArray().apply {
                    put(org.json.JSONObject().apply {
                        put("nozzleNumber", 1)
                        put("nozzleCode", "A")
                        put("nozzleLabel", "$pLabel Nozzle A")
                        put("startMeter", openN1)
                        put("stopMeter", stopN1)
                        put("soldLiters", n1Sold)
                        put("pricePerLiter", exactRate)
                        put("totalAmount", n1Sold * exactRate)
                    })
                    put(org.json.JSONObject().apply {
                        put("nozzleNumber", 2)
                        put("nozzleCode", "B")
                        put("nozzleLabel", "$pLabel Nozzle B")
                        put("startMeter", openN2)
                        put("stopMeter", stopN2)
                        put("soldLiters", n2Sold)
                        put("pricePerLiter", exactRate)
                        put("totalAmount", n2Sold * exactRate)
                    })
                }
                val closeAuditJson = org.json.JSONObject().apply {
                    put("version", 1)
                    put("autoClosingMeter", cb?.autoClosingMeter ?: (openingMeter + totalLiters))
                    put("physicalClosingMeter", reading)
                    put("meterSoldLiters", totalLiters)
                    put("posRecordedLiters", cb?.posRecordedLiters ?: totalLiters)
                    put("rttLiters", rttLitersVal)
                    put("rttReturnToTankLiters", rttTankBack)
                    put("rttAmount", rttAmountVal)
                    put("meterVsPosDiffLiters", totalLiters - rttLitersVal - (cb?.posRecordedLiters ?: totalLiters))
                    put("expectedClosingDipLiters", expectedCloseDip)
                    put("physicalClosingDipLiters", closingDipVal ?: 0.0)
                    put("tankVarianceLiters", tankVariance)
                    put("midShiftRefillsLiters", midRefills)
                    put("posSalesCount", cb?.posSalesCount ?: 0)
                    put("posTotalAmount", cb?.posTotalAmount ?: totalSalesVal)
                    put("declaredTotalSales", totalSalesVal)
                    put("expectedCashSales", expectedCash)
                    put("physicalCashCollected", amountReceivedVal)
                    put("cashVariance", cashVariance)
                    put("exactFuelPrice", exactRate)
                    put("nozzles", closeNozzlesJson)
                    put("recordedAt", currentTime)
                }

                val preservedOpenAudit = Regex("\\[OPEN_AUDIT][\\s\\S]*?\\[/OPEN_AUDIT]")
                    .find(shift?.handoverNotes ?: "")?.value
                val preservedCashDrops = Regex("\\[CASH_DROPS][\\s\\S]*?\\[/CASH_DROPS]")
                    .find(shift?.handoverNotes ?: "")?.value
                val preservedRttEvents = Regex("\\[RTT_EVENTS][\\s\\S]*?\\[/RTT_EVENTS]")
                    .find(shift?.handoverNotes ?: "")?.value
                val noteRemark = state.closeAuditNote.trim()
                val handoverMerged = listOfNotNull(
                    preservedOpenAudit,
                    "[CLOSE_AUDIT]${closeAuditJson}[/CLOSE_AUDIT]",
                    preservedCashDrops,
                    preservedRttEvents,
                    noteRemark.ifEmpty { null }
                ).joinToString("\n")

                val request = CloseShiftRequest(
                    closingReading = reading,
                    closingTime = currentTime,
                    amountReceived = amountReceivedVal,
                    totalLiters = totalLiters,
                    totalSales = totalSalesVal,
                    cashSales = expectedCash,
                    mpesaSales = mpesaSales,
                    creditSales = creditSales,
                    shiftExpenses = expensesVal,
                    closingDipstickReading = closingDipVal,
                    closingCashFloat = closingFloatVal,
                    actualCashCollected = amountReceivedVal,
                    cashVariance = cashVariance,
                    handoverNotes = handoverMerged,
                    isClosed = true
                )

                val result = apiService.closeShift(pumpShiftId, request)

                if (result.isSuccess) {
                    val dipNoteLabel = pump?.pumpName ?: "Pump ${shift?.pumpId ?: ""}"
                    if (closingDipVal != null && closingDipVal > 0.0) {
                        val sId = shift?.stationId ?: (pump?.stationId?.takeIf { it > 0 } ?: 1)
                        val fId = pump?.fuelTypeId ?: 1
                        try {
                            apiService.saveDipReading(
                                DipReadingRequest(
                                    stationId = sId,
                                    fuelTypeId = fId,
                                    readingLiters = closingDipVal,
                                    readingType = "shift_close",
                                    recordedBy = userId,
                                    notes = "Admin shift close $dipNoteLabel: Physical $closingDipVal L vs Expected $expectedCloseDip L (Var ${if (tankVariance >= 0) "+" else ""}${String.format(Locale.US, "%.2f", tankVariance)} L)"
                                )
                            )
                        } catch (_: Exception) { /* non-critical */ }
                    }
                    val attId = shift?.attendantId
                    if (attId != null && attId > 0) {
                        try {
                            val remaining = apiService.getActiveShiftsForAttendant(attId).getOrNull()
                            if (remaining != null && remaining.isEmpty()) {
                                val attUser = apiService.getAllUsers().getOrNull()?.find { it.userId == attId }
                                if (attUser != null && attUser.roleId == 2) {
                                    apiService.updateUser(userId = attId, isActive = false)
                                }
                            }
                        } catch (_: Exception) { /* non-critical */ }
                    }
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        successMessage = "Shift closed & reconciled${pump?.let { " for ${it.pumpName} (Nozzle A & B)" } ?: ""}",
                        activeClosePump = null,
                        activeCloseShift = null,
                         closeBaseline = null,
                         closingMeterReading = "",
                         closingNozzle1Reading = "",
                         closingNozzle2Reading = "",
                         closingDipReading = "",
                        closingCashFloat = "0",
                        closingTotalSales = "",
                        closingAmountReceived = "",
                        closingExpenses = "0",
                        closeAuditNote = ""
                    )
                    loadData()
                } else {
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        error = result.exceptionOrNull()?.message ?: "Failed to close shift"
                    )
                }
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    error = e.message ?: "Failed to close shift"
                )
            }
        }
    }

    fun clearMessages() {
        _uiState.value = _uiState.value.copy(error = null, successMessage = null)
    }
}