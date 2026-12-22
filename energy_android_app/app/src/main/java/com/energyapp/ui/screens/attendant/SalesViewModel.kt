package com.energyapp.ui.screens.attendant

import android.content.Context
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.C2BTransactionResponse
import com.energyapp.data.remote.GasCartSaleLine
import com.energyapp.data.remote.GasResponse
import com.energyapp.data.remote.LubricantCartSaleLine
import com.energyapp.data.remote.LubricantResponse
import com.energyapp.data.remote.SupabaseApiService
import com.energyapp.data.remote.MpesaBackendService
import com.energyapp.data.remote.MpesaWebhookSupabaseService
import com.energyapp.data.remote.MpesaStkRequest
import com.energyapp.data.remote.SupabaseRealtimeService
import com.energyapp.data.remote.TransactionStatusEvent
import com.energyapp.data.remote.models.FuelTypeResponse
import com.energyapp.data.remote.models.NozzleMeterSnapshot
import com.energyapp.data.remote.models.PumpShiftResponse
import com.energyapp.data.remote.models.CreateSaleRequest
import com.energyapp.data.remote.models.StartShiftBaseline
import com.energyapp.util.BluetoothPrinterDevice
import com.energyapp.util.C2BNotificationTracker
import com.energyapp.util.CreditorC2BFilter
import com.energyapp.util.MpesaConfig
import com.energyapp.util.NotificationHelper
import com.energyapp.util.PosSoundPlayer
import com.energyapp.util.PreferencesManager
import com.energyapp.util.ReceiptTaxCategory
import com.energyapp.util.ThermalPrinterManager
import com.energyapp.util.ThermalReceiptData
import com.energyapp.util.ThermalReceiptLine
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.delay
import javax.inject.Inject

/**
 * Data class representing a fuel pump with fuel type, shift, and attendant info
 */
data class Pump(
    val pumpId: Int,
    val pumpName: String,
    val currentShiftId: Int?,
    val fuelTypeId: Int? = null,
    val pricePerLiter: Double = 0.0,
    val fuelTypeName: String = "",
    val shiftName: String = "",          // Shift name (Morning, Evening, Night)
    val attendantId: Int? = null,        // Attendant assigned to this pump
    val attendantName: String = "",      // Attendant name for display
    val assignedNozzles: List<String> = listOf("A", "B"),
    val pumpShiftIdByNozzle: Map<String, Int> = emptyMap()
) {
    fun shiftIdForNozzle(nozzle: String): Int? {
        val clean = if (nozzle.trim().equals("B", ignoreCase = true)) "B" else "A"
        return pumpShiftIdByNozzle[clean] ?: currentShiftId
    }
}

/**
 * Payment method enum
 */
enum class PaymentMethod {
    MPESA, CASH, CARD, CREDIT
}

/**
 * Represents a pending M-Pesa transaction that's processing in the background
 */
data class PendingTransaction(
    val checkoutRequestId: String,
    val saleId: String?,
    val phoneNumber: String,
    val amount: Double,
    val pumpName: String,
    val startTime: Long = System.currentTimeMillis(),
    val status: PendingStatus = PendingStatus.WAITING_FOR_PIN,
    val lastChecked: Long = 0L,
    val receiptNumber: String? = null,
    val errorMessage: String? = null
)

enum class PendingStatus {
    WAITING_FOR_PIN,    // Customer hasn't entered PIN yet
    PROCESSING,         // PIN entered, waiting for Safaricom
    COMPLETED,          // Payment successful
    CANCELLED,          // Customer cancelled
    FAILED,             // Payment failed
    TIMEOUT             // Timed out waiting
}

data class CombinedPendingC2BReconciliation(
    val transaction: C2BTransactionResponse,
    val grandTotal: Double,
    val mpesaAmount: Double,
    val printAfter: Boolean = false
) {
    val differenceAmount: Double get() = kotlin.math.round((grandTotal - mpesaAmount) * 100.0) / 100.0
    val isUnderpayment: Boolean get() = differenceAmount > 1.0
    val isOverpayment: Boolean get() = differenceAmount < -1.0
}

/**
 * UI State for Sales Screen - Modern Compact Design
 * Now includes logged-in user info, shift details, and station assignment
 */
data class SalesUiState(
    val pumps: List<Pump> = emptyList(),
    val selectedPump: Pump? = null,
    val selectedNozzle: String = "A",
    val isLoadingPumps: Boolean = true,
    val fuelTypes: List<FuelTypeResponse> = emptyList(),
    val receiptNumber: String = "",
    val amount: String = "",
    val litersSold: Double = 0.0,
    val pricePerLiter: Double = 0.0,
    val customerMobile: String = "",
    val paymentMethod: PaymentMethod = PaymentMethod.MPESA,
    val isProcessing: Boolean = false,
    val error: String? = null,
    val successMessage: String? = null,
    val mpesaReceipt: String? = null,
    val checkoutRequestId: String? = null,
    val validationError: String? = null,
    val saleId: String? = null,
    val pollingAttempt: Int = 0,
    val maxPollingAttempts: Int = 20,
    val salesCount: Int = 0,
    // User and Shift info for display
    val loggedInUserName: String = "",   // Logged-in user's full name
    val loggedInUserId: Int = 0,         // Logged-in user's ID
    val currentShiftName: String = "",   // Current shift name (from selected pump)
    // Station Assignment info (from attendant_stations + stations saved M-Pesa config)
    val assignedStationId: Int = 1,      // User's assigned station ID (default to 1)
    val assignedStationName: String = "", // Station name for display
    val assignedStationCode: String = "", // Station code (e.g., STN-001)
    val assignedMpesaTill: String = "",   // Saved DB stations.mpesa_till_number
    val assignedMpesaShortcode: String = "", // Saved DB stations.mpesa_shortcode
    val hasStationAssignment: Boolean = false, // Whether user has a valid assignment
    // Background/Pending Transactions Queue
    val pendingTransactions: List<PendingTransaction> = emptyList(),
    val showPendingDialog: Boolean = false,
    val selectedPendingTransaction: PendingTransaction? = null,
    // C2B Transaction Linking
    val c2bTransactions: List<com.energyapp.data.remote.C2BTransactionResponse> = emptyList(),
    val c2bSearchQuery: String = "",
    val c2bSearchResults: List<com.energyapp.data.remote.C2BTransactionResponse> = emptyList(),
    val isSearchingC2B: Boolean = false,
    val c2bVisibilityWindowMs: Long = CreditorC2BFilter.DEFAULT_APK_VISIBILITY_MS,
    val selectedC2BTransaction: com.energyapp.data.remote.C2BTransactionResponse? = null,
    val isLoadingC2B: Boolean = false,
    val c2bError: String? = null,
    val showOnlyTodayC2B: Boolean = true,
    // Role guard: hide customer balances, credit limits & phone numbers from pump attendants
    val isAttendantUser: Boolean = true,
    // Credit Sale fields (matches Web RecordCreditSaleModal: partial upfront + limit check + vehicle/LPO)
    val creditCustomerName: String = "",
    val showCreditDialog: Boolean = false,
    val creditCustomers: List<com.energyapp.data.remote.CreditCustomerResponse> = emptyList(),
    val selectedCreditCustomerId: Int? = null,
    val creditPaidUpfrontText: String = "",
    val creditUpfrontMethod: String = "cash",
    val creditUpfrontMpesaCode: String = "",
    val creditVehicleReg: String = "",
    val creditDriverOrLpo: String = "",
    val allowOverCreditLimitOverride: Boolean = false,
    // Reconcile: link a C2B payment to an earlier closed shift
    val showReconcileDialog: Boolean = false,
    val reconcilePastShifts: List<PumpShiftResponse> = emptyList(),
    val reconcileUnlinkedC2B: List<com.energyapp.data.remote.C2BTransactionResponse> = emptyList(),
    val reconcileSelectedC2B: com.energyapp.data.remote.C2BTransactionResponse? = null,
    val reconcileSelectedShift: PumpShiftResponse? = null,
    val isLoadingReconcile: Boolean = false,
    val isReconciling: Boolean = false,
    val reconcileError: String? = null,
    val reconcileSuccess: String? = null,
    // Underground tank stock & refill telemetry per fuelTypeId
    val tankStockByFuelType: Map<Int, StartShiftBaseline> = emptyMap(),
    // Live Start -> Running meter reading per pump (Nozzle A & Nozzle B)
    val nozzleMetersByPumpId: Map<Int, NozzleMeterSnapshot> = emptyMap(),
    // Lock attendant to their assigned pump in Record Sale
    val isPumpLocked: Boolean = false,
    val isAssignedPumpFiltered: Boolean = false,
    // Handover Sales-Locked state: previous shift left open (is_closed=false) for >3m C2B reconcile while sales are frozen
    val hasReconcileLockedShift: Boolean = false,
    val lockedReconShiftLabel: String = "",
    // Dual / Split Payment Mode (Cash First + Remaining M-Pesa C2B Awaiting Link)
    val isSplitPaymentMode: Boolean = false,
    val splitCashAmountText: String = "",
    // Combined Multi-Item Basket (Fuel + Lubricants + LPG Gases in ONE transaction)
    val lubricants: List<LubricantResponse> = emptyList(),
    val gases: List<GasResponse> = emptyList(),
    val cartLubeItems: List<LubricantCartItem> = emptyList(),
    val cartGasItems: List<GasCartItem> = emptyList(),
    val showAddLubesDialog: Boolean = false,
    val showAddGasesDialog: Boolean = false,
    val combinedPendingReconciliation: CombinedPendingC2BReconciliation? = null,
    // P58E 58mm Bluetooth Thermal Printer State
    val isPrintingReceipt: Boolean = false,
    val lastPrintableReceipt: ThermalReceiptData? = null,
    val printerStatusMessage: String? = null,
    val printerStatusIsError: Boolean = false,
    val showPrinterPickerDialog: Boolean = false,
    val pairedPrinters: List<BluetoothPrinterDevice> = emptyList(),
    val savedPrinterName: String? = null,
    val pendingPrintAfterSelection: ThermalReceiptData? = null,
    val needsBluetoothPermission: Boolean = false
) {
    val fuelAmountValue: Double get() = amount.trim().toDoubleOrNull()?.takeIf { it > 0.0 } ?: 0.0
    val cartLubesTotal: Double get() = cartLubeItems.sumOf { it.lineTotal }
    val cartGasesTotal: Double get() = cartGasItems.sumOf { it.lineTotal }
    val cartLubesUnits: Int get() = cartLubeItems.sumOf { it.quantity }
    val cartGasesUnits: Int get() = cartGasItems.sumOf { it.quantity }
    val hasCombinedItems: Boolean get() = cartLubeItems.isNotEmpty() || cartGasItems.isNotEmpty()
    val combinedGrandTotal: Double get() = kotlin.math.round((fuelAmountValue + cartLubesTotal + cartGasesTotal) * 100.0) / 100.0
    val splitCashVal: Double get() = splitCashAmountText.trim().toDoubleOrNull() ?: 0.0
    val splitAwaitingMpesaVal: Double get() = if (isSplitPaymentMode) kotlin.math.round(maxOf(0.0, combinedGrandTotal - splitCashVal) * 100.0) / 100.0 else 0.0
    val isSplitCashReady: Boolean get() = isSplitPaymentMode && combinedGrandTotal > 0.0 && splitCashVal > 0.0 && splitCashVal < combinedGrandTotal - 0.01
}

/**
 * ViewModel for Sales Screen with M-Pesa and Cash payment support
 * Optimized for faster STK Push and auto-calculation of liters
 */
@HiltViewModel
class SalesViewModel @Inject constructor(
    @ApplicationContext private val appContext: Context,
    private val supabaseApiService: SupabaseApiService,
    private val mpesaBackendService: MpesaBackendService,
    private val mpesaWebhookSupabaseService: MpesaWebhookSupabaseService,
    private val supabaseRealtimeService: SupabaseRealtimeService,
    private val preferencesManager: PreferencesManager,
    private val thermalPrinterManager: ThermalPrinterManager
) : ViewModel() {

    private val TAG = "SalesViewModel"

    private val _uiState = MutableStateFlow(SalesUiState())
    val uiState: StateFlow<SalesUiState> = _uiState.asStateFlow()

    private var userId: Int = 0
    
    // Track realtime subscription job for cleanup
    private var realtimeJob: Job? = null
    
    // Track payment start time for performance measurement
    private var paymentStartTime: Long = 0L
    
    // Background job to check pending transactions
    private var backgroundPollingJob: Job? = null

    // Track known unlinked C2B IDs so new incoming Till payments trigger audio chime
    private var hasLoadedC2BOnce: Boolean = false
    private var knownUnlinkedC2BIds: Set<Int> = emptySet()
    private var c2bSearchJob: Job? = null

    // Cached stations for Web-configured APK unlinked C2B timeout (max 3 mins)
    private var cachedStations: List<com.energyapp.data.remote.models.StationResponse> = emptyList()
    private var lastStationsFetchMs: Long = 0L

    private suspend fun getMaxApkVisibilityMs(): Long {
        val now = System.currentTimeMillis()
        if (cachedStations.isEmpty() || now - lastStationsFetchMs > 30_000L) {
            supabaseApiService.getStations().getOrNull()?.let {
                cachedStations = it
                lastStationsFetchMs = now
            }
        }
        val windowMs = CreditorC2BFilter.resolveVisibilityWindowMillis(cachedStations, _uiState.value.assignedStationId)
        if (_uiState.value.c2bVisibilityWindowMs != windowMs) {
            _uiState.value = _uiState.value.copy(c2bVisibilityWindowMs = windowMs)
        }
        return windowMs
    }

    init {
        _uiState.value = _uiState.value.copy(
            savedPrinterName = thermalPrinterManager.getSavedPrinterName()
        )
        startBackgroundPolling()
        loadC2BTransactions() // Load unlinked M-Pesa payments
        loadCreditCustomers() // Load credit customers for dropdown
        observeExternalC2BSignals()
    }

    private fun observeExternalC2BSignals() {
        viewModelScope.launch {
            C2BNotificationTracker.c2bArrivedSignal.collect {
                loadC2BTransactions(silent = true)
            }
        }
    }

    fun setUserId(id: Int) {
        userId = id
        Log.d(TAG, "User ID set to: $userId")
        // Reload data when user is set to get proper user info
        loadData()
    }

    /**
     * Set user info directly (from login)
     */
    fun setUserInfo(id: Int, name: String) {
        val userChanged = userId != id
        userId = id
        _uiState.value = _uiState.value.copy(
            loggedInUserId = id,
            loggedInUserName = name
        )
        Log.d(TAG, "User info set: $name (ID: $id)")
        if (userChanged || _uiState.value.pumps.isEmpty()) {
            loadData()
            refreshReceiptNumber()
        }
    }

    /**
     * Load pumps, fuel types, shifts, user station assignment together
     */
    private fun loadData() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoadingPumps = true)
            try {
                // Load all base data
                val fuelTypesResult = supabaseApiService.getFuelTypes()
                val fuelTypes = fuelTypesResult.getOrNull() ?: _uiState.value.fuelTypes
                
                val shiftsResult = supabaseApiService.getShifts()
                val shifts = shiftsResult.getOrNull() ?: emptyList()

                val loadedLubs = try { supabaseApiService.getLubricants().getOrNull() } catch (_: Exception) { null }
                    ?: _uiState.value.lubricants
                val loadedGases = try { supabaseApiService.getGases().getOrNull() } catch (_: Exception) { null }
                    ?: _uiState.value.gases
                
                // Load user's station assignment (from attendant_stations table)
                var assignedStationId = _uiState.value.assignedStationId
                var assignedStationName = _uiState.value.assignedStationName
                var assignedStationCode = _uiState.value.assignedStationCode
                var assignedMpesaTill = _uiState.value.assignedMpesaTill
                var assignedMpesaShortcode = _uiState.value.assignedMpesaShortcode
                var hasAssignment = _uiState.value.hasStationAssignment
                
                if (userId > 0) {
                    Log.d(TAG, "🔗 Loading station assignment for user: $userId")
                    val assignmentResult = supabaseApiService.getUserStationAssignment(userId)
                    val assignment = assignmentResult.getOrNull()
                    if (assignment != null) {
                        assignedStationId = assignment.stationId
                        assignedStationName = assignment.stationName
                        assignedStationCode = assignment.stationCode
                        assignedMpesaTill = assignment.mpesaTillNumber?.trim().orEmpty()
                        assignedMpesaShortcode = assignment.mpesaShortcode?.trim().orEmpty()
                        hasAssignment = true
                        Log.d(TAG, "✅ User assigned to station: ${assignment.stationName} (ID: ${assignment.stationId}, Till: $assignedMpesaTill)")
                    }
                }
                if (assignedMpesaTill.isBlank() && assignedStationId > 0) {
                    supabaseApiService.getStationById(assignedStationId).getOrNull()?.let { st ->
                        assignedMpesaTill = st.mpesaTillNumber?.trim().orEmpty()
                        assignedMpesaShortcode = st.mpesaShortcode?.trim().orEmpty()
                        if (assignedStationName.isBlank()) assignedStationName = st.stationName
                        if (assignedStationCode.isBlank()) assignedStationCode = st.stationCode
                    }
                }
                
                // Load pumps — SERVER-SIDE filtered by station, with clean retry/fallback if needed
                var pumpsResult = if (hasAssignment) {
                    Log.d(TAG, "🔍 Loading pumps for station $assignedStationId ($assignedStationName) only")
                    supabaseApiService.getPumpsByStation(assignedStationId)
                } else {
                    Log.w(TAG, "⚠️ No station assignment — loading all pumps")
                    supabaseApiService.getPumps()
                }
                if (pumpsResult.isFailure || pumpsResult.getOrNull().isNullOrEmpty()) {
                    val allResult = supabaseApiService.getPumps()
                    if (allResult.isSuccess) {
                        val allList = allResult.getOrThrow()
                        val stationFiltered = if (hasAssignment) {
                            allList.filter { it.stationId == assignedStationId }.ifEmpty { allList }
                        } else allList
                        if (stationFiltered.isNotEmpty()) {
                            pumpsResult = Result.success(stationFiltered)
                        }
                    }
                }

                if (pumpsResult.isSuccess) {
                    val pumpResponses = pumpsResult.getOrThrow()
                    val openShiftsResult = supabaseApiService.getOpenShifts()
                    val openShifts = openShiftsResult.getOrNull() ?: emptyList()

                    val roleName = preferencesManager.roleName.first()
                    val perms = preferencesManager.userPermissions.first()
                    val isAttendant = CreditorC2BFilter.isAttendantRole(roleName, perms)
                    _uiState.value = _uiState.value.copy(isAttendantUser = isAttendant)

                    val allUnclosedShifts = openShifts.filter { !it.isClosed }
                    val activeOpenShifts = allUnclosedShifts.filter { !it.isHandoverLocked() }
                    val userLockedReconShifts = if (userId > 0) {
                        allUnclosedShifts.filter { it.attendantId == userId && it.isHandoverLocked() }
                    } else {
                        emptyList()
                    }
                    // Strictly scope to the logged-in user's live (unlocked) open shift(s) and ONLY the nozzle(s) linked at shift start
                    val userOpenShifts = if (userId > 0) {
                        activeOpenShifts.filter { it.attendantId == userId }
                    } else {
                        emptyList()
                    }

                    val hasReconOnlyShift = userOpenShifts.isEmpty() && userLockedReconShifts.isNotEmpty()
                    val lockedShiftSummary = if (hasReconOnlyShift) {
                        userLockedReconShifts.joinToString(", ") { sh ->
                            val pName = pumpResponses.find { it.pumpId == sh.pumpId }?.pumpName ?: "Pump #${sh.pumpId}"
                            "$pName (#${sh.pumpShiftId})"
                        }
                    } else ""

                    val strictUserScoping = isAttendant || userOpenShifts.isNotEmpty() || hasReconOnlyShift
                    val effectiveOpenShifts = if (strictUserScoping) userOpenShifts else activeOpenShifts

                    fun mapPumpWithOpenShifts(
                        pumpResponse: com.energyapp.data.remote.models.PumpResponse,
                        shiftsForPump: List<com.energyapp.data.remote.models.PumpShiftResponse>
                    ): Pump {
                        val fuelType = fuelTypes.find { it.fuelTypeId == pumpResponse.fuelTypeId }
                        val primaryShift = shiftsForPump.firstOrNull()
                        val shiftDef = if (primaryShift != null) shifts.find { it.shiftId == primaryShift.shiftId } else null

                        val nozzleShiftMap = linkedMapOf<String, Int>()
                        val mergedNozzles = linkedSetOf<String>()
                        shiftsForPump.forEach { s ->
                            supabaseApiService.extractAssignedNozzlesFromShift(s).forEach { nz ->
                                val norm = if (nz.equals("B", ignoreCase = true)) "B" else "A"
                                mergedNozzles.add(norm)
                                nozzleShiftMap.putIfAbsent(norm, s.pumpShiftId)
                            }
                        }
                        val orderedNozzles = if (shiftsForPump.isNotEmpty()) {
                            listOf("A", "B").filter { it in mergedNozzles }.ifEmpty { listOf("A") }
                        } else {
                            listOf("A", "B")
                        }

                        return Pump(
                            pumpId = pumpResponse.pumpId,
                            pumpName = pumpResponse.pumpName,
                            currentShiftId = primaryShift?.pumpShiftId,
                            fuelTypeId = pumpResponse.fuelTypeId,
                            pricePerLiter = primaryShift?.fuelPricePerLiter?.takeIf { it > 0.0 }
                                ?: fuelType?.pricePerLiter ?: 0.0,
                            fuelTypeName = fuelType?.fuelName ?: "",
                            shiftName = shiftDef?.shiftName ?: "",
                            attendantId = primaryShift?.attendantId,
                            attendantName = "",
                            assignedNozzles = orderedNozzles,
                            pumpShiftIdByNozzle = nozzleShiftMap
                        )
                    }

                    // For Attendants (or any user with active open shifts): STRICTLY ONLY show pumps & nozzles opened for them — zero fallback
                    val attendantScopedPumps = if (strictUserScoping) {
                        val shiftsByPump = effectiveOpenShifts.groupBy { it.pumpId }
                        pumpResponses
                            .mapNotNull { pr ->
                                val matching = shiftsByPump[pr.pumpId].orEmpty()
                                if (matching.isEmpty()) null else mapPumpWithOpenShifts(pr, matching)
                            }
                    } else {
                        val shiftsByPump = effectiveOpenShifts.groupBy { it.pumpId }
                        pumpResponses
                            .map { pr -> mapPumpWithOpenShifts(pr, shiftsByPump[pr.pumpId].orEmpty()) }
                            .sortedByDescending { it.currentShiftId != null }
                    }
                    val isAssignedFiltered = strictUserScoping
                    val shouldLockPump = strictUserScoping && attendantScopedPumps.size <= 1

                    val salesCountResult = supabaseApiService.getLatestSalesCount()
                    val salesCount = salesCountResult.getOrNull() ?: _uiState.value.salesCount
                    val selected = attendantScopedPumps.find { it.pumpId == _uiState.value.selectedPump?.pumpId }
                        ?: attendantScopedPumps.firstOrNull()
                    val currentShift = selected?.shiftName ?: ""
                    val resolvedSelectedNozzle = selected?.let { sel ->
                        val curNz = _uiState.value.selectedNozzle
                        if (sel.assignedNozzles.any { it.equals(curNz, ignoreCase = true) }) curNz
                        else sel.assignedNozzles.firstOrNull() ?: "A"
                    } ?: "A"

                    val lubById = loadedLubs.associateBy { it.lubricantId }
                    val gasById = loadedGases.associateBy { it.gasId }
                    val syncedLubeCart = _uiState.value.cartLubeItems.mapNotNull { item ->
                        val fresh = lubById[item.lubricant.lubricantId] ?: item.lubricant
                        if (fresh.stockQuantity <= 0) null
                        else item.copy(lubricant = fresh, quantity = item.quantity.coerceIn(1, fresh.stockQuantity))
                    }
                    val syncedGasCart = _uiState.value.cartGasItems.mapNotNull { item ->
                        val fresh = gasById[item.gas.gasId] ?: item.gas
                        if (fresh.stockQuantity <= 0) null
                        else item.copy(gas = fresh, quantity = item.quantity.coerceIn(1, fresh.stockQuantity))
                    }

                    _uiState.value = _uiState.value.copy(
                        pumps = attendantScopedPumps,
                        selectedPump = selected,
                        selectedNozzle = resolvedSelectedNozzle,
                        isLoadingPumps = false,
                        fuelTypes = fuelTypes,
                        lubricants = loadedLubs,
                        gases = loadedGases,
                        cartLubeItems = syncedLubeCart,
                        cartGasItems = syncedGasCart,
                        pricePerLiter = selected?.pricePerLiter ?: fuelTypes.firstOrNull()?.pricePerLiter ?: 0.0,
                        salesCount = salesCount,
                        currentShiftName = currentShift,
                        assignedStationId = assignedStationId,
                        assignedStationName = assignedStationName,
                        assignedStationCode = assignedStationCode,
                        assignedMpesaTill = assignedMpesaTill,
                        assignedMpesaShortcode = assignedMpesaShortcode,
                        hasStationAssignment = hasAssignment,
                        isPumpLocked = shouldLockPump,
                        isAssignedPumpFiltered = isAssignedFiltered,
                        hasReconcileLockedShift = hasReconOnlyShift,
                        lockedReconShiftLabel = lockedShiftSummary
                    )
                    
                    generateReceiptNumber(salesCount)
                    selected?.let {
                        refreshTankStockForPump(it, assignedStationId)
                        refreshNozzleMetersForPump(it, resolvedSelectedNozzle)
                    }
                    supabaseApiService.fetchStationTaxSettings(assignedStationId)?.let { remoteTax ->
                        thermalPrinterManager.syncFromRemoteTaxSettings(remoteTax)
                    }
                    loadC2BTransactions(silent = true)

                    Log.d(TAG, "✅ Loaded ${attendantScopedPumps.size} pumps (locked=$shouldLockPump), ${fuelTypes.size} fuel types")
                } else {
                    _uiState.value = _uiState.value.copy(
                        isLoadingPumps = false,
                        fuelTypes = fuelTypes,
                        lubricants = loadedLubs,
                        gases = loadedGases,
                        assignedStationId = assignedStationId,
                        assignedStationName = assignedStationName,
                        assignedStationCode = assignedStationCode,
                        assignedMpesaTill = assignedMpesaTill,
                        assignedMpesaShortcode = assignedMpesaShortcode,
                        hasStationAssignment = hasAssignment
                    )
                }
            } catch (e: Exception) {
                Log.e(TAG, "❌ Failed to load data: ${e.message}")
                _uiState.value = _uiState.value.copy(
                    isLoadingPumps = false,
                    error = "Failed to load data: ${e.message}"
                )
            }
        }
    }

    fun loadPumps() = loadData()

    /**
     * Generate receipt number like RCP-00001
     */
    private fun generateReceiptNumber(count: Int) {
        val nextNum = count + 1
        val paddedNum = nextNum.toString().padStart(5, '0')
        val receiptNumber = "RCP-$paddedNum"
        _uiState.value = _uiState.value.copy(receiptNumber = receiptNumber)
        Log.d(TAG, "📝 Generated receipt: $receiptNumber")
    }

    /**
     * Public method to refresh the receipt number from the database.
     * Called when navigating to POS screen to ensure it has the latest.
     */
    fun refreshReceiptNumber() {
        viewModelScope.launch {
            try {
                val salesCountResult = supabaseApiService.getLatestSalesCount()
                val salesCount = salesCountResult.getOrNull() ?: _uiState.value.salesCount
                _uiState.value = _uiState.value.copy(salesCount = salesCount)
                generateReceiptNumber(salesCount)
                Log.d(TAG, "🔄 Receipt number refreshed from DB — count: $salesCount")
            } catch (e: Exception) {
                Log.e(TAG, "❌ Failed to refresh receipt number: ${e.message}")
            }
        }
    }

    fun selectPump(pump: Pump) {
        if (_uiState.value.isPumpLocked) {
            Log.d(TAG, "🔒 Pump locked to assigned attendant pump — ignoring switch to ${pump.pumpName}")
            return
        }
        val allowed = _uiState.value.pumps.any { it.pumpId == pump.pumpId }
        if (!allowed) {
            Log.w(TAG, "⛔ Blocked attempt to select unassigned pump ${pump.pumpName}")
            return
        }
        val curNz = _uiState.value.selectedNozzle
        val resolvedNozzle = if (pump.assignedNozzles.any { it.equals(curNz, ignoreCase = true) }) {
            curNz
        } else {
            pump.assignedNozzles.firstOrNull() ?: "A"
        }
        _uiState.value = _uiState.value.copy(
            selectedPump = pump,
            selectedNozzle = resolvedNozzle,
            pricePerLiter = pump.pricePerLiter,
            currentShiftName = pump.shiftName,
            error = null
        )
        // Recalculate liters with new price
        calculateLiters(_uiState.value.amount)
        refreshTankStockForPump(pump, _uiState.value.assignedStationId)
        refreshNozzleMetersForPump(pump, resolvedNozzle)
        Log.d(TAG, "Pump selected: ${pump.pumpName} Nozzle $resolvedNozzle, Shift: ${pump.shiftName}, Price: ${pump.pricePerLiter}/L")
    }

    fun selectNozzle(nozzle: String) {
        val clean = if (nozzle.trim().equals("B", ignoreCase = true)) "B" else "A"
        val curPump = _uiState.value.selectedPump
        if (curPump != null && curPump.assignedNozzles.none { it.equals(clean, ignoreCase = true) }) {
            Log.w(TAG, "🔒 Blocked attempt to select unlinked Nozzle $clean on ${curPump.pumpName}")
            return
        }
        _uiState.value = _uiState.value.copy(
            selectedNozzle = clean,
            error = null
        )
        curPump?.let { p ->
            val targetShiftId = p.shiftIdForNozzle(clean)
            val snap = _uiState.value.nozzleMetersByPumpId[p.pumpId]
            if (snap == null || (targetShiftId != null && snap.pumpShiftId != targetShiftId)) {
                refreshNozzleMetersForPump(p, clean)
            }
        }
        val pName = _uiState.value.selectedPump?.pumpName ?: "Pump"
        Log.d(TAG, "🔫 Nozzle selected: $pName Nozzle $clean")
    }

    fun refreshActiveNozzleMeters() {
        _uiState.value.selectedPump?.let { refreshNozzleMetersForPump(it, _uiState.value.selectedNozzle) }
    }

    fun refreshNozzleMetersForPump(pump: Pump, nozzleCode: String = _uiState.value.selectedNozzle) {
        val ftId = pump.fuelTypeId
        val baselineFallback = ftId?.let { _uiState.value.tankStockByFuelType[it] }
        val targetShiftId = pump.shiftIdForNozzle(nozzleCode)
        viewModelScope.launch {
            supabaseApiService.getLiveNozzleMeterSnapshot(
                pumpShiftId = targetShiftId,
                pumpId = pump.pumpId,
                attendantId = pump.attendantId ?: userId,
                fallbackStartA = baselineFallback?.autoOpeningNozzle1 ?: 0.0,
                fallbackStartB = baselineFallback?.autoOpeningNozzle2 ?: 0.0
            ).onSuccess { snapshot ->
                _uiState.value = _uiState.value.copy(
                    nozzleMetersByPumpId = _uiState.value.nozzleMetersByPumpId + (pump.pumpId to snapshot)
                )
            }
        }
    }

    private fun bumpLiveNozzleReading(pump: Pump, nozzleCode: String, soldLiters: Double) {
        val shiftId = pump.shiftIdForNozzle(nozzleCode) ?: return
        if (soldLiters <= 0.0) return
        val isB = nozzleCode.trim().equals("B", ignoreCase = true)
        val existing = _uiState.value.nozzleMetersByPumpId[pump.pumpId] ?: NozzleMeterSnapshot(pumpShiftId = shiftId)
        val optimistic = if (isB) {
            existing.copy(soldNozzleB = kotlin.math.round((existing.soldNozzleB + soldLiters) * 1000.0) / 1000.0)
        } else {
            existing.copy(soldNozzleA = kotlin.math.round((existing.soldNozzleA + soldLiters) * 1000.0) / 1000.0)
        }
        _uiState.value = _uiState.value.copy(
            nozzleMetersByPumpId = _uiState.value.nozzleMetersByPumpId + (pump.pumpId to optimistic)
        )
        viewModelScope.launch {
            supabaseApiService.recordNozzleSaleIncrement(shiftId, nozzleCode, soldLiters)
            refreshNozzleMetersForPump(pump, nozzleCode)
        }
    }

    private fun refreshTankStockForPump(pump: Pump, stationId: Int) {
        val ftId = pump.fuelTypeId ?: return
        viewModelScope.launch {
            supabaseApiService.getStartShiftBaseline(stationId, pump.pumpId, ftId)
                .onSuccess { baseline ->
                    val currentSnapshot = _uiState.value.nozzleMetersByPumpId[pump.pumpId]
                    val updatedMeters = if (currentSnapshot == null || (currentSnapshot.pumpShiftId == 0 && currentSnapshot.startNozzleA == 0.0 && currentSnapshot.startNozzleB == 0.0)) {
                        _uiState.value.nozzleMetersByPumpId + (
                            pump.pumpId to NozzleMeterSnapshot(
                                pumpShiftId = pump.currentShiftId ?: 0,
                                startNozzleA = baseline.autoOpeningNozzle1,
                                startNozzleB = baseline.autoOpeningNozzle2
                            )
                        )
                    } else {
                        _uiState.value.nozzleMetersByPumpId
                    }
                    _uiState.value = _uiState.value.copy(
                        tankStockByFuelType = _uiState.value.tankStockByFuelType + (ftId to baseline),
                        nozzleMetersByPumpId = updatedMeters
                    )
                }
        }
    }

/**
 * Switch to a different fuel type — auto-selects the first pump with that fuel type
 */
fun switchToFuelType(fuelTypeId: Int) {
    val matchingPump = _uiState.value.pumps.firstOrNull { it.fuelTypeId == fuelTypeId }
    if (matchingPump != null) {
        selectPump(matchingPump)
        Log.d(TAG, "🔄 Switched to fuel type: ${matchingPump.fuelTypeName}, pump: ${matchingPump.pumpName}")
    } else {
        Log.w(TAG, "⚠️ No pump found for fuel type ID: $fuelTypeId")
    }
}    

    fun onAmountChange(amount: String) {
        _uiState.value = _uiState.value.copy(amount = amount, validationError = null, error = null)
        calculateLiters(amount)
    }

    fun toggleSplitPaymentMode(enabled: Boolean) {
        _uiState.value = _uiState.value.copy(
            isSplitPaymentMode = enabled,
            splitCashAmountText = if (enabled) _uiState.value.splitCashAmountText else "",
            selectedC2BTransaction = if (enabled) null else _uiState.value.selectedC2BTransaction,
            validationError = null,
            error = null
        )
    }

    fun onSplitCashAmountChange(cashStr: String) {
        val cleaned = cashStr.filter { it.isDigit() || it == '.' }
        _uiState.value = _uiState.value.copy(
            splitCashAmountText = cleaned,
            validationError = null,
            error = null
        )
    }

    // ==================== COMBINED MULTI-ITEM BASKET (FUEL + LUBES + GASES) ====================

    fun toggleAddLubesDialog(show: Boolean) {
        _uiState.value = _uiState.value.copy(showAddLubesDialog = show, error = null)
        if (show && _uiState.value.lubricants.isEmpty()) {
            viewModelScope.launch {
                supabaseApiService.getLubricants().getOrNull()?.let { list ->
                    _uiState.value = _uiState.value.copy(lubricants = list)
                }
            }
        }
    }

    fun toggleAddGasesDialog(show: Boolean) {
        _uiState.value = _uiState.value.copy(showAddGasesDialog = show, error = null)
        if (show && _uiState.value.gases.isEmpty()) {
            viewModelScope.launch {
                supabaseApiService.getGases().getOrNull()?.let { list ->
                    _uiState.value = _uiState.value.copy(gases = list)
                }
            }
        }
    }

    fun addOrIncrementCartLube(lub: LubricantResponse) {
        if (lub.stockQuantity <= 0) {
            _uiState.value = _uiState.value.copy(error = "${lub.lubricantName} is out of stock")
            return
        }
        val prev = _uiState.value
        val idx = prev.cartLubeItems.indexOfFirst { it.lubricant.lubricantId == lub.lubricantId }
        val nextCart = if (idx >= 0) {
            val existing = prev.cartLubeItems[idx]
            if (existing.quantity >= lub.stockQuantity) {
                _uiState.value = prev.copy(error = "Only ${lub.stockQuantity} unit(s) of ${lub.lubricantName} in stock")
                return
            }
            prev.cartLubeItems.toMutableList().apply {
                this[idx] = existing.copy(lubricant = lub, quantity = existing.quantity + 1)
            }
        } else {
            prev.cartLubeItems + LubricantCartItem(lubricant = lub, quantity = 1)
        }
        _uiState.value = prev.copy(cartLubeItems = nextCart, error = null, validationError = null)
    }

    fun incrementCartLube(lubricantId: Int) {
        val prev = _uiState.value
        val idx = prev.cartLubeItems.indexOfFirst { it.lubricant.lubricantId == lubricantId }
        if (idx < 0) return
        val item = prev.cartLubeItems[idx]
        if (item.quantity >= item.lubricant.stockQuantity) {
            _uiState.value = prev.copy(error = "Only ${item.lubricant.stockQuantity} unit(s) left in stock")
            return
        }
        val next = prev.cartLubeItems.toMutableList().apply { this[idx] = item.copy(quantity = item.quantity + 1) }
        _uiState.value = prev.copy(cartLubeItems = next, error = null)
    }

    fun decrementCartLube(lubricantId: Int) {
        val prev = _uiState.value
        val idx = prev.cartLubeItems.indexOfFirst { it.lubricant.lubricantId == lubricantId }
        if (idx < 0) return
        val item = prev.cartLubeItems[idx]
        val next = if (item.quantity <= 1) {
            prev.cartLubeItems.filterNot { it.lubricant.lubricantId == lubricantId }
        } else {
            prev.cartLubeItems.toMutableList().apply { this[idx] = item.copy(quantity = item.quantity - 1) }
        }
        _uiState.value = prev.copy(cartLubeItems = next, error = null)
    }

    fun removeCartLube(lubricantId: Int) {
        _uiState.value = _uiState.value.copy(
            cartLubeItems = _uiState.value.cartLubeItems.filterNot { it.lubricant.lubricantId == lubricantId },
            error = null
        )
    }

    fun addOrIncrementCartGas(gas: GasResponse) {
        if (gas.stockQuantity <= 0) {
            _uiState.value = _uiState.value.copy(error = "${gas.gasName} is out of stock")
            return
        }
        val prev = _uiState.value
        val idx = prev.cartGasItems.indexOfFirst { it.gas.gasId == gas.gasId }
        val nextCart = if (idx >= 0) {
            val existing = prev.cartGasItems[idx]
            if (existing.quantity >= gas.stockQuantity) {
                _uiState.value = prev.copy(error = "Only ${gas.stockQuantity} unit(s) of ${gas.gasName} in stock")
                return
            }
            prev.cartGasItems.toMutableList().apply {
                this[idx] = existing.copy(gas = gas, quantity = existing.quantity + 1)
            }
        } else {
            prev.cartGasItems + GasCartItem(gas = gas, quantity = 1)
        }
        _uiState.value = prev.copy(cartGasItems = nextCart, error = null, validationError = null)
    }

    fun incrementCartGas(gasId: Int) {
        val prev = _uiState.value
        val idx = prev.cartGasItems.indexOfFirst { it.gas.gasId == gasId }
        if (idx < 0) return
        val item = prev.cartGasItems[idx]
        if (item.quantity >= item.gas.stockQuantity) {
            _uiState.value = prev.copy(error = "Only ${item.gas.stockQuantity} unit(s) left in stock")
            return
        }
        val next = prev.cartGasItems.toMutableList().apply { this[idx] = item.copy(quantity = item.quantity + 1) }
        _uiState.value = prev.copy(cartGasItems = next, error = null)
    }

    fun decrementCartGas(gasId: Int) {
        val prev = _uiState.value
        val idx = prev.cartGasItems.indexOfFirst { it.gas.gasId == gasId }
        if (idx < 0) return
        val item = prev.cartGasItems[idx]
        val next = if (item.quantity <= 1) {
            prev.cartGasItems.filterNot { it.gas.gasId == gasId }
        } else {
            prev.cartGasItems.toMutableList().apply { this[idx] = item.copy(quantity = item.quantity - 1) }
        }
        _uiState.value = prev.copy(cartGasItems = next, error = null)
    }

    fun removeCartGas(gasId: Int) {
        _uiState.value = _uiState.value.copy(
            cartGasItems = _uiState.value.cartGasItems.filterNot { it.gas.gasId == gasId },
            error = null
        )
    }

    fun clearCombinedBasket() {
        _uiState.value = _uiState.value.copy(
            cartLubeItems = emptyList(),
            cartGasItems = emptyList(),
            combinedPendingReconciliation = null,
            error = null,
            validationError = null
        )
    }

    /**
     * Add a Kenyan Shilling denomination (500, 1000, 2000, 3000, 5000, 5, 10, 20, 50, 100, 200) onto the current amount.
     */
    fun addCashDenomination(denomination: Int) {
        val current = _uiState.value.amount.trim().toDoubleOrNull() ?: 0.0
        val updated = kotlin.math.round((current + denomination) * 100.0) / 100.0
        val formatted = if (updated % 1.0 == 0.0) {
            updated.toLong().toString()
        } else {
            String.format(java.util.Locale.US, "%.2f", updated)
        }
        onAmountChange(formatted)
    }

    /**
     * Calculate liters sold based on amount and price per liter
     */
    private fun calculateLiters(amountStr: String) {
        val amount = amountStr.toDoubleOrNull() ?: 0.0
        val pricePerLiter = _uiState.value.pricePerLiter
        val liters = if (pricePerLiter > 0) amount / pricePerLiter else 0.0
        _uiState.value = _uiState.value.copy(litersSold = liters)
    }

    fun onCustomerMobileChange(mobile: String) {
        _uiState.value = _uiState.value.copy(customerMobile = mobile, validationError = null, error = null)
    }

    fun setPaymentMethod(method: PaymentMethod) {
        _uiState.value = _uiState.value.copy(paymentMethod = method, error = null)
        Log.d(TAG, "Payment method: $method")
    }

    fun onCreditCustomerNameChange(name: String) {
        _uiState.value = _uiState.value.copy(
            creditCustomerName = name,
            selectedCreditCustomerId = null,
            validationError = null,
            error = null
        )
    }

    fun selectCreditCustomer(customer: com.energyapp.data.remote.CreditCustomerResponse) {
        _uiState.value = _uiState.value.copy(
            creditCustomerName = customer.customerName,
            selectedCreditCustomerId = customer.creditCustomerId,
            validationError = null,
            error = null
        )
    }

    fun toggleCreditDialog() {
        val newShow = !_uiState.value.showCreditDialog
        _uiState.value = _uiState.value.copy(
            showCreditDialog = newShow,
            creditPaidUpfrontText = if (!newShow) "" else _uiState.value.creditPaidUpfrontText,
            creditUpfrontMpesaCode = if (!newShow) "" else _uiState.value.creditUpfrontMpesaCode,
            creditVehicleReg = if (!newShow) "" else _uiState.value.creditVehicleReg,
            creditDriverOrLpo = if (!newShow) "" else _uiState.value.creditDriverOrLpo,
            allowOverCreditLimitOverride = if (!newShow) false else _uiState.value.allowOverCreditLimitOverride
        )
        if (newShow) loadCreditCustomers() // Refresh customers & balances when opening
    }

    fun onCreditPaidUpfrontChange(value: String) {
        _uiState.value = _uiState.value.copy(creditPaidUpfrontText = value)
    }

    fun onCreditUpfrontMethodChange(method: String) {
        _uiState.value = _uiState.value.copy(creditUpfrontMethod = method)
    }

    fun onCreditUpfrontMpesaCodeChange(code: String) {
        _uiState.value = _uiState.value.copy(creditUpfrontMpesaCode = code.uppercase(java.util.Locale.US))
    }

    fun onCreditVehicleRegChange(reg: String) {
        _uiState.value = _uiState.value.copy(creditVehicleReg = reg.uppercase(java.util.Locale.US))
    }

    fun onCreditDriverOrLpoChange(value: String) {
        _uiState.value = _uiState.value.copy(creditDriverOrLpo = value)
    }

    fun toggleAllowOverCreditLimit(allow: Boolean) {
        _uiState.value = _uiState.value.copy(allowOverCreditLimitOverride = allow)
    }

    private fun loadCreditCustomers() {
        viewModelScope.launch {
            try {
                val result = supabaseApiService.getCreditCustomers()
                val customers = result.getOrNull() ?: emptyList()
                _uiState.value = _uiState.value.copy(creditCustomers = customers)
                Log.d(TAG, "🏢 Loaded ${customers.size} credit customers")
            } catch (e: Exception) {
                Log.e(TAG, "❌ Error loading credit customers: ${e.message}")
            }
        }
    }

    /**
     * Process Credit Sale - Save with customer/company name
     */
    fun processCreditPayment(print58mmAfter: Boolean = false) {
        val currentState = _uiState.value
        if (currentState.isProcessing) {
            Log.d(TAG, "⚠️ Ignoring duplicate processCreditPayment tap while already processing")
            return
        }
        Log.d(TAG, "🏢 Processing credit sale...")

        if (currentState.hasCombinedItems) {
            val creditCustomer = currentState.creditCustomerName.trim()
            if (creditCustomer.isEmpty()) {
                _uiState.value = currentState.copy(
                    showCreditDialog = false,
                    validationError = "Please enter customer/company name for credit sale",
                    error = "Please enter customer/company name for credit sale"
                )
                return
            }
            val basketErr = validateCombinedBasketForSave(currentState)
            if (basketErr != null) {
                _uiState.value = currentState.copy(
                    showCreditDialog = false,
                    validationError = basketErr,
                    error = basketErr
                )
                return
            }
            val grandTotal = currentState.combinedGrandTotal
            val paidUpfront = (currentState.creditPaidUpfrontText.trim().toDoubleOrNull() ?: 0.0).coerceIn(0.0, grandTotal)
            if (paidUpfront > 0.01 && currentState.creditUpfrontMethod == "mpesa" && currentState.creditUpfrontMpesaCode.trim().length < 4) {
                _uiState.value = currentState.copy(
                    validationError = "Enter upfront M-Pesa receipt code (min 4 chars)",
                    error = "Enter upfront M-Pesa receipt code (min 4 chars)"
                )
                return
            }
            val selCust = currentState.creditCustomers.find { it.creditCustomerId == currentState.selectedCreditCustomerId }
            val limit = selCust?.creditLimit ?: 0.0
            val curBal = selCust?.outstandingBalance ?: 0.0
            val netDebt = maxOf(0.0, grandTotal - paidUpfront)
            if (limit > 0.0 && netDebt > 0.01 && curBal + netDebt > limit + 0.01 && !currentState.allowOverCreditLimitOverride) {
                val msg = if (currentState.isAttendantUser) {
                    "This credit sale requires manager approval."
                } else {
                    "Credit limit exceeded. Approve override or collect more upfront."
                }
                _uiState.value = currentState.copy(
                    validationError = msg,
                    error = msg
                )
                return
            }
            _uiState.value = currentState.copy(showCreditDialog = false, error = null, validationError = null, successMessage = null)
            processCombinedSale(
                paymentMode = "credit",
                c2bTransaction = null,
                cashAmount = 0.0,
                creditCustomerName = creditCustomer,
                selectedCustomerId = currentState.selectedCreditCustomerId,
                print58mmAfter = print58mmAfter
            )
            return
        }

        val pump = currentState.selectedPump
        val amountStr = currentState.amount.trim()
        val creditCustomer = currentState.creditCustomerName.trim()
        val selectedCustomerId = currentState.selectedCreditCustomerId
        val rawAmt = amountStr.toDoubleOrNull() ?: 0.0
        val paidUpfront = (currentState.creditPaidUpfrontText.trim().toDoubleOrNull() ?: 0.0).coerceIn(0.0, rawAmt)
        val upfrontMethod = currentState.creditUpfrontMethod
        val upfrontCode = currentState.creditUpfrontMpesaCode.trim().takeIf { it.isNotBlank() }
        val vehicleReg = currentState.creditVehicleReg.trim().takeIf { it.isNotBlank() }
        val driverOrLpo = currentState.creditDriverOrLpo.trim().takeIf { it.isNotBlank() }
        val selCust = currentState.creditCustomers.find { it.creditCustomerId == selectedCustomerId }
        val custLimit = selCust?.creditLimit ?: 0.0
        val custBalance = selCust?.outstandingBalance ?: 0.0
        val netDebt = maxOf(0.0, rawAmt - paidUpfront)

        val validationError = when {
            currentState.hasReconcileLockedShift && currentState.pumps.none { it.currentShiftId != null } ->
                "Shift sales are locked for handover reconciliation. New sales are blocked."
            pump == null -> "Please select a dispenser pump above"
            pump.shiftIdForNozzle(currentState.selectedNozzle) == null -> "Please select a pump & nozzle with an active shift"
            amountStr.isEmpty() -> "Please enter an amount"
            amountStr.toDoubleOrNull() == null -> "Please enter a valid amount"
            rawAmt <= 0 -> "Amount must be greater than 0"
            creditCustomer.isEmpty() -> "Please enter customer/company name for credit sale"
            paidUpfront > 0.01 && upfrontMethod == "mpesa" && (upfrontCode?.length ?: 0) < 4 ->
                "Please enter upfront M-Pesa code (min 4 characters)"
            custLimit > 0.0 && netDebt > 0.01 && custBalance + netDebt > custLimit + 0.01 && !currentState.allowOverCreditLimitOverride ->
                if (currentState.isAttendantUser) {
                    "This credit sale requires manager approval."
                } else {
                    "Exceeds credit limit (${String.format(java.util.Locale.US, "%,.0f", custLimit)} KES). Collect upfront or enable Manager Override."
                }
            else -> null
        }

        if (validationError != null) {
            Log.w(TAG, "⚠️ Credit validation failed: $validationError")
            _uiState.value = currentState.copy(
                showCreditDialog = false,
                validationError = validationError,
                error = validationError
            )
            return
        }

        _uiState.value = currentState.copy(
            error = null,
            validationError = null,
            successMessage = null,
            showCreditDialog = false
        )

        val amount = rawAmt
        val litersSold = currentState.litersSold
        val pricePerLiter = currentState.pricePerLiter

        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isProcessing = true)

            try {
                val shiftId = pump!!.shiftIdForNozzle(_uiState.value.selectedNozzle) ?: 0
                val currentTime = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).format(java.util.Date())

                // Always refresh receipt number from DB before saving to prevent 409 duplicate key
                val freshCountResult = supabaseApiService.getLatestSalesCount()
                val freshCount = freshCountResult.getOrNull() ?: _uiState.value.salesCount
                _uiState.value = _uiState.value.copy(salesCount = freshCount)
                generateReceiptNumber(freshCount)
                var saleIdNo = _uiState.value.receiptNumber
                Log.d(TAG, "📝 Fresh receipt for credit sale: $saleIdNo (count=$freshCount)")

                fun buildCreditSaleRequest(receiptNo: String) = com.energyapp.data.remote.models.CreateSaleRequest(
                    saleIdNo = receiptNo,
                    pumpShiftId = shiftId,
                    pumpId = pump.pumpId,
                    attendantId = userId,
                    amount = amount,
                    customerMobileNo = creditCustomer,
                    transactionStatus = "CREDIT",
                    stationId = _uiState.value.assignedStationId,
                    fuelTypeId = pump.fuelTypeId,
                    litersSold = litersSold,
                    pricePerLiter = pricePerLiter,
                    totalAmount = amount,
                    paymentMethod = "credit",
                    saleTime = currentTime,
                    mpesaReceiptNumber = if (paidUpfront > 0.01 && upfrontMethod == "mpesa") upfrontCode else null
                )

                var result = supabaseApiService.createSale(buildCreditSaleRequest(saleIdNo))

                // Auto-retry on 409 duplicate key
                if (result.isFailure) {
                    val errMsg = result.exceptionOrNull()?.message ?: ""
                    if (errMsg.contains("409") || errMsg.contains("duplicate") || errMsg.contains("23505")) {
                        Log.w(TAG, "⚠️ 409 duplicate key on credit sale ($saleIdNo), retrying...")
                        val retryCountResult = supabaseApiService.getLatestSalesCount()
                        val retryCount = (retryCountResult.getOrNull() ?: freshCount).coerceAtLeast(freshCount + 1)
                        _uiState.value = _uiState.value.copy(salesCount = retryCount)
                        generateReceiptNumber(retryCount)
                        saleIdNo = _uiState.value.receiptNumber
                        result = supabaseApiService.createSale(buildCreditSaleRequest(saleIdNo))

                        // Final guaranteed-unique receipt fallback if lagged count still collides
                        if (result.isFailure) {
                            val retryErr = result.exceptionOrNull()?.message ?: ""
                            if (retryErr.contains("409") || retryErr.contains("duplicate") || retryErr.contains("23505")) {
                                val uniqueSuffix = (System.currentTimeMillis() % 1_000_000L).toString().padStart(6, '0')
                                saleIdNo = "RCP-CR$uniqueSuffix"
                                _uiState.value = _uiState.value.copy(receiptNumber = saleIdNo)
                                Log.w(TAG, "⚠️ Second 409 collision, using unique fallback receipt: $saleIdNo")
                                result = supabaseApiService.createSale(buildCreditSaleRequest(saleIdNo))
                            }
                        }
                    }
                }

                if (result.isSuccess) {
                    val newSalesCount = _uiState.value.salesCount + 1
                    val usedReceipt = saleIdNo
                    val debtResult = supabaseApiService.addCreditSaleDebt(
                        customerId = selectedCustomerId,
                        customerIdentifier = creditCustomer,
                        amountAdded = netDebt,
                        paidUpfront = paidUpfront,
                        upfrontMethod = upfrontMethod,
                        upfrontReference = upfrontCode,
                        receiptNo = usedReceipt,
                        vehicleReg = vehicleReg,
                        driverOrLpo = driverOrLpo,
                        receivedByName = _uiState.value.loggedInUserName.ifBlank { "Attendant #$userId" }
                    )
                    loadCreditCustomers()

                    val updatedTotalDebt = if (debtResult.isSuccess) debtResult.getOrNull() else null
                    val hideDebtInfo = _uiState.value.isAttendantUser
                    val debtSummaryLine = buildString {
                        if (paidUpfront > 0.01) {
                            append("\nPaid Upfront ($upfrontMethod): KES ${String.format("%,.2f", paidUpfront)}")
                            append("\nNet Added Debt: KES ${String.format("%,.2f", netDebt)}")
                        }
                        if (!vehicleReg.isNullOrBlank()) {
                            append("\nVehicle: $vehicleReg")
                        }
                        if (!hideDebtInfo) {
                            if (updatedTotalDebt != null) {
                                append("\nUpdated Balance: KES ${String.format("%,.2f", updatedTotalDebt)}")
                            } else {
                                append("\n⚠️ Debt sync note: ${debtResult.exceptionOrNull()?.message ?: "Could not update balance"}")
                            }
                        } else if (debtResult.isFailure) {
                            append("\n⚠️ Debt sync note: ${debtResult.exceptionOrNull()?.message ?: "Could not update account"}")
                        }
                    }

                    val payLabel = if (paidUpfront > 0.01) {
                        "CREDIT (${upfrontMethod.uppercase(java.util.Locale.US)} PARTIAL)"
                    } else {
                        "CREDIT SALE"
                    }

                    val receiptPayload = buildFuelReceipt(
                        receiptNo = usedReceipt,
                        pump = pump,
                        amount = amount,
                        litersSold = litersSold,
                        pricePerLiter = pricePerLiter,
                        paymentMethodLabel = payLabel,
                        isCreditSale = true,
                        mpesaReceiptCode = if (paidUpfront > 0.01 && upfrontMethod == "mpesa") upfrontCode else null,
                        customerName = creditCustomer,
                        creditPaidAmount = paidUpfront,
                        todayDebtAmount = netDebt,
                        totalOutstandingDebt = if (hideDebtInfo) null else updatedTotalDebt,
                        vehicleReg = vehicleReg.orEmpty()
                    )

                    Log.d(TAG, "✅ Credit sale recorded successfully: $usedReceipt for $creditCustomer")
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        successMessage = "🏢 Credit Sale Recorded!\nCustomer: $creditCustomer\nNozzle: ${pump.pumpName} Nozzle ${_uiState.value.selectedNozzle}\nReceipt: $usedReceipt\nAmount: KES ${String.format("%,.2f", amount)}\nLiters: ${String.format("%.2f", litersSold)} L$debtSummaryLine",
                        mpesaReceipt = usedReceipt,
                        salesCount = newSalesCount,
                        creditPaidUpfrontText = "",
                        creditUpfrontMpesaCode = "",
                        creditVehicleReg = "",
                        creditDriverOrLpo = "",
                        allowOverCreditLimitOverride = false,
                        lastPrintableReceipt = receiptPayload
                    )
                    generateReceiptNumber(newSalesCount)
                    bumpLiveNozzleReading(pump, _uiState.value.selectedNozzle, litersSold)
                    refreshTankStockForPump(pump, _uiState.value.assignedStationId)
                    if (print58mmAfter) {
                        trigger58mmPrint(receiptPayload)
                    }
                } else {
                    throw Exception(result.exceptionOrNull()?.message ?: "Failed to record credit sale")
                }

            } catch (e: Exception) {
                Log.e(TAG, "❌ Credit sale error: ${e.message}")
                _uiState.value = _uiState.value.copy(
                    isProcessing = false,
                    error = e.message ?: "Failed to record credit sale"
                )
            }
        }
    }

    fun clearForm() {
        val currentState = _uiState.value
        _uiState.value = currentState.copy(
            amount = "",
            litersSold = 0.0,
            customerMobile = "",
            creditCustomerName = "",
            selectedCreditCustomerId = null,
            showCreditDialog = false,
            error = null,
            validationError = null,
            successMessage = null,
            mpesaReceipt = null,
            checkoutRequestId = null,
            selectedPump = currentState.pumps.firstOrNull(),
            selectedC2BTransaction = null,
            isSplitPaymentMode = false,
            splitCashAmountText = "",
            cartLubeItems = emptyList(),
            cartGasItems = emptyList(),
            combinedPendingReconciliation = null,
            paymentMethod = PaymentMethod.MPESA,
            pollingAttempt = 0
        )
        generateReceiptNumber(currentState.salesCount + 1)
        Log.d(TAG, "Form cleared")
    }

    /**
     * Validate all inputs before payment
     */
    private fun validateInputs(): String? {
        val pump = _uiState.value.selectedPump
        val amountStr = _uiState.value.amount.trim()
        val mobile = _uiState.value.customerMobile.trim()
        val paymentMethod = _uiState.value.paymentMethod

        return when {
            _uiState.value.hasReconcileLockedShift && _uiState.value.pumps.none { it.currentShiftId != null } ->
                "Shift sales are locked for handover reconciliation. Tap Reconcile to link >3 min M-Pesa payments."
            pump == null -> "Please select a dispenser pump above"
            pump.shiftIdForNozzle(_uiState.value.selectedNozzle) == null -> "Please select a pump & nozzle with an active shift"
            amountStr.isEmpty() -> "Please enter an amount"
            amountStr.toDoubleOrNull() == null -> "Please enter a valid amount"
            amountStr.toDouble() <= 0 -> "Amount must be greater than 0"
            amountStr.toDouble() > 150000 -> "Amount cannot exceed KES 150,000"
            paymentMethod == PaymentMethod.MPESA && mobile.isEmpty() -> "Please enter customer mobile number for M-Pesa"
            paymentMethod == PaymentMethod.MPESA && !MpesaConfig.isValidKenyanPhone(mobile) -> {
                "Invalid mobile format. Use 07XXXXXXXX, 0110XXXXXX, 0119XXXXXX, or 254XXXXXXXXX"
            }
            else -> null
        }
    }

    /**
     * Process payment - M-Pesa STK Push or Cash
     */
    fun processPayment(print58mmAfter: Boolean = false) {
        val state = _uiState.value
        if (state.isProcessing) return
        if (state.isSplitPaymentMode) {
            val splitErr = validateSplitCashInputs(state)
            if (splitErr != null) {
                _uiState.value = state.copy(validationError = splitErr, error = null)
                return
            }
            val totalAmt = state.combinedGrandTotal
            val cashAmt = state.splitCashVal
            val remMpesa = state.splitAwaitingMpesaVal
            val selectedC2b = state.selectedC2BTransaction
            if (selectedC2b == null) {
                _uiState.value = state.copy(
                    validationError = "Awaiting M-Pesa C2B link for remaining KES ${String.format(java.util.Locale.US, "%,.0f", remMpesa)}. Tap LINK on the M-Pesa payment above before saving."
                )
                return
            }
            if (kotlin.math.abs(selectedC2b.amount - remMpesa) > 1.0) {
                _uiState.value = state.copy(
                    validationError = "Remaining M-Pesa is KES ${String.format(java.util.Locale.US, "%,.0f", remMpesa)}, but selected payment is KES ${String.format(java.util.Locale.US, "%,.0f", selectedC2b.amount)}."
                )
                return
            }
            if (state.hasCombinedItems) {
                processCombinedSale(
                    paymentMode = "split",
                    c2bTransaction = selectedC2b,
                    cashAmount = cashAmt,
                    creditCustomerName = null,
                    selectedCustomerId = null,
                    print58mmAfter = print58mmAfter
                )
            } else {
                processSplitCashAndC2BPayment(selectedC2b, cashAmt, totalAmt, print58mmAfter)
            }
            return
        }
        if (state.hasCombinedItems && state.paymentMethod != PaymentMethod.MPESA) {
            val basketErr = validateCombinedBasketForSave(state)
            if (basketErr != null) {
                _uiState.value = state.copy(validationError = basketErr, error = null)
                return
            }
            val isCard = state.paymentMethod == PaymentMethod.CARD
            processCombinedSale(
                paymentMode = if (isCard) "card" else "cash",
                c2bTransaction = null,
                cashAmount = if (isCard) 0.0 else state.combinedGrandTotal,
                creditCustomerName = null,
                selectedCustomerId = null,
                print58mmAfter = print58mmAfter
            )
            return
        }
        val paymentMethod = state.paymentMethod
        when (paymentMethod) {
            PaymentMethod.MPESA -> initiateMpesaPayment()
            PaymentMethod.CARD -> processCashPayment(print58mmAfter = print58mmAfter, isCard = true)
            else -> processCashPayment(print58mmAfter = print58mmAfter, isCard = false)
        }
    }

    private fun validateCombinedBasketForSave(state: SalesUiState): String? {
        if (state.hasReconcileLockedShift && state.pumps.none { it.currentShiftId != null }) {
            return "Shift sales are locked for handover reconciliation. You cannot record new sales — use Reconcile for >3 min M-Pesa."
        }
        val totalAmt = state.combinedGrandTotal
        if (totalAmt <= 0.0) return "Enter Fuel amount and/or add Lubes or Gases items first"
        if (state.fuelAmountValue > 0.0) {
            val pump = state.selectedPump ?: return "Please select a dispenser pump above for fuel"
            if (pump.shiftIdForNozzle(state.selectedNozzle) == null) return "Please select a pump & nozzle with an active shift for fuel"
        }
        for (item in state.cartLubeItems) {
            if (item.quantity > item.lubricant.stockQuantity) {
                return "Only ${item.lubricant.stockQuantity} unit(s) left for ${item.lubricant.lubricantName}"
            }
        }
        for (item in state.cartGasItems) {
            if (item.quantity > item.gas.stockQuantity) {
                return "Only ${item.gas.stockQuantity} unit(s) left for ${item.gas.gasName}"
            }
        }
        return null
    }

    private fun validateSplitCashInputs(state: SalesUiState): String? {
        val basketErr = validateCombinedBasketForSave(state)
        if (basketErr != null) return basketErr
        val totalAmt = state.combinedGrandTotal
        val cashAmt = state.splitCashVal
        return when {
            totalAmt > 500000.0 -> "Total Sale Amount cannot exceed KES 500,000"
            cashAmt <= 0.0 -> "Enter Cash Paid First (e.g. 200) so remaining balance awaits M-Pesa linking"
            cashAmt >= totalAmt - 0.01 -> "Cash Paid (KES ${String.format(java.util.Locale.US, "%,.0f", cashAmt)}) must be less than Total Sale (KES ${String.format(java.util.Locale.US, "%,.0f", totalAmt)}) to split with M-Pesa"
            else -> null
        }
    }

    /**
     * Process Cash or Card (Visa/PDQ) Payment - Direct save without M-Pesa
     */
    private fun processCashPayment(print58mmAfter: Boolean = false, isCard: Boolean = false) {
        val methodCode = if (isCard) "card" else "cash"
        val statusCode = if (isCard) "CARD" else "CASH"
        val defaultCustomer = if (isCard) "CARD" else "CASH"
        val receiptLabel = if (isCard) "CARD / VISA" else "CASH"
        Log.d(TAG, if (isCard) "💳 Processing card payment..." else "💵 Processing cash payment...")

        _uiState.value = _uiState.value.copy(
            error = null,
            validationError = null,
            successMessage = null
        )

        val validationError = validateInputs()
        if (validationError != null) {
            Log.w(TAG, "⚠️ Validation failed: $validationError")
            _uiState.value = _uiState.value.copy(validationError = validationError)
            return
        }

        val pump = _uiState.value.selectedPump ?: return
        val amount = _uiState.value.amount.trim().toDoubleOrNull() ?: return
        val litersSold = _uiState.value.litersSold
        val pricePerLiter = _uiState.value.pricePerLiter

        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isProcessing = true)

            try {
                val shiftId = pump.shiftIdForNozzle(_uiState.value.selectedNozzle) ?: 0
                val currentTime = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).format(java.util.Date())

                // Always refresh receipt number from DB before saving to prevent 409 duplicate key
                val freshCountResult = supabaseApiService.getLatestSalesCount()
                val freshCount = freshCountResult.getOrNull() ?: _uiState.value.salesCount
                _uiState.value = _uiState.value.copy(salesCount = freshCount)
                generateReceiptNumber(freshCount)
                val saleIdNo = _uiState.value.receiptNumber
                Log.d(TAG, "📝 Fresh receipt for $methodCode sale: $saleIdNo (count=$freshCount)")

                // Create sale with ALL fields matching web app
                var result = supabaseApiService.createSale(
                    com.energyapp.data.remote.models.CreateSaleRequest(
                        saleIdNo = saleIdNo,
                        pumpShiftId = shiftId,
                        pumpId = pump.pumpId,
                        attendantId = userId,
                        amount = amount,
                        customerMobileNo = _uiState.value.customerMobile.ifEmpty { defaultCustomer },
                        transactionStatus = statusCode,
                        stationId = _uiState.value.assignedStationId,
                        fuelTypeId = pump.fuelTypeId,
                        litersSold = litersSold,
                        pricePerLiter = pricePerLiter,
                        totalAmount = amount,
                        paymentMethod = methodCode,
                        saleTime = currentTime
                    )
                )

                // Auto-retry on 409 duplicate key: refresh and try once more
                if (result.isFailure) {
                    val errMsg = result.exceptionOrNull()?.message ?: ""
                    if (errMsg.contains("409") || errMsg.contains("duplicate") || errMsg.contains("23505")) {
                        Log.w(TAG, "⚠️ 409 duplicate key detected, retrying with fresh receipt number...")
                        val retryCountResult = supabaseApiService.getLatestSalesCount()
                        val retryCount = retryCountResult.getOrNull() ?: (freshCount + 1)
                        _uiState.value = _uiState.value.copy(salesCount = retryCount)
                        generateReceiptNumber(retryCount)
                        val retrySaleIdNo = _uiState.value.receiptNumber
                        Log.d(TAG, "📝 Retry receipt: $retrySaleIdNo (count=$retryCount)")

                        result = supabaseApiService.createSale(
                            com.energyapp.data.remote.models.CreateSaleRequest(
                                saleIdNo = retrySaleIdNo,
                                pumpShiftId = shiftId,
                                pumpId = pump.pumpId,
                                attendantId = userId,
                                amount = amount,
                                customerMobileNo = _uiState.value.customerMobile.ifEmpty { defaultCustomer },
                                transactionStatus = statusCode,
                                stationId = _uiState.value.assignedStationId,
                                fuelTypeId = pump.fuelTypeId,
                                litersSold = litersSold,
                                pricePerLiter = pricePerLiter,
                                totalAmount = amount,
                                paymentMethod = methodCode,
                                saleTime = currentTime
                            )
                        )
                    }
                }

                if (result.isSuccess) {
                    val newSalesCount = _uiState.value.salesCount + 1
                    val usedReceipt = _uiState.value.receiptNumber
                    val receiptPayload = buildFuelReceipt(
                        receiptNo = usedReceipt,
                        pump = pump,
                        amount = amount,
                        litersSold = litersSold,
                        pricePerLiter = pricePerLiter,
                        paymentMethodLabel = receiptLabel,
                        isCreditSale = false,
                        customerName = _uiState.value.customerMobile.ifBlank { if (isCard) "Card Customer" else "Walk-in Customer" }
                    )
                    Log.d(TAG, "✅ $receiptLabel sale recorded successfully: $usedReceipt")
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        paymentMethod = if (isCard) PaymentMethod.CARD else PaymentMethod.CASH,
                        successMessage = "${if (isCard) "💳 Card / Visa" else "💵 Cash"} Payment Recorded!\nNozzle: ${pump.pumpName} Nozzle ${_uiState.value.selectedNozzle}\nReceipt: $usedReceipt\nAmount: KES ${String.format("%,.2f", amount)}\nLiters: ${String.format("%.2f", litersSold)} L",
                        mpesaReceipt = usedReceipt,
                        salesCount = newSalesCount,
                        lastPrintableReceipt = receiptPayload
                    )
                    generateReceiptNumber(newSalesCount)
                    bumpLiveNozzleReading(pump, _uiState.value.selectedNozzle, litersSold)
                    refreshTankStockForPump(pump, _uiState.value.assignedStationId)
                    if (print58mmAfter) {
                        trigger58mmPrint(receiptPayload)
                    }
                } else {
                    throw Exception(result.exceptionOrNull()?.message ?: "Failed to record sale")
                }

            } catch (e: Exception) {
                Log.e(TAG, "❌ $receiptLabel payment error: ${e.message}")
                _uiState.value = _uiState.value.copy(
                    isProcessing = false,
                    error = e.message ?: "Failed to record $methodCode payment"
                )
            }
        }
    }

    /**
     * Initiate M-Pesa STK Push - Optimized for speed
     */
    fun initiateMpesaPayment() {
        Log.d(TAG, "🚀 Initiating M-Pesa payment...")

        _uiState.value = _uiState.value.copy(
            error = null,
            validationError = null,
            successMessage = null,
            pollingAttempt = 0
        )

        val validationError = validateInputs()
        if (validationError != null) {
            Log.w(TAG, "⚠️ Validation failed: $validationError")
            _uiState.value = _uiState.value.copy(validationError = validationError)
            return
        }

        val pump = _uiState.value.selectedPump ?: return
        val amount = _uiState.value.amount.trim().toDoubleOrNull() ?: return
        val mobile = _uiState.value.customerMobile.trim()

        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isProcessing = true)
            
            // Start tracking payment time
            paymentStartTime = System.currentTimeMillis()

            try {
                val shiftId = pump.shiftIdForNozzle(_uiState.value.selectedNozzle) ?: 0
                val formattedPhone = MpesaConfig.formatPhoneNumber(mobile)

                Log.d(TAG, "📞 Formatted phone: $formattedPhone")
                Log.d(TAG, "💰 Amount: KES $amount")
                Log.d(TAG, "⛽ Pump: ${pump.pumpName} (ID: ${pump.pumpId})")

                val activeNozzle = _uiState.value.selectedNozzle
                val shortAccountReference = "P${pump.pumpId}$activeNozzle".take(4)

                // Call STK Push - Optimized request
                Log.d(TAG, "📡 Calling STK Push API...")
                val stkResponse = try {
                    mpesaBackendService.initiateStkPush(
                        MpesaStkRequest(
                            amount = amount,
                            phone = formattedPhone,
                            account = shortAccountReference,
                            description = "Fuel - ${pump.pumpName} Nozzle $activeNozzle",
                            userId = userId.toString(),
                            pumpId = pump.pumpId.toString(),
                            shiftId = shiftId.toString(),
                            stationId = _uiState.value.assignedStationId.toString(),
                            fuelType = pump.fuelTypeId?.toString(),
                            quantity = _uiState.value.litersSold  // Send liters to backend
                        )
                    )
                } catch (e: Exception) {
                    Log.e(TAG, "❌ Network error: ${e.message}")
                    throw Exception("Failed to reach payment service: ${e.message}")
                }

                Log.d(TAG, "📥 STK Response received: success=${stkResponse.success}")

                if (!stkResponse.success) {
                    Log.e(TAG, "❌ STK Push rejected: ${stkResponse.message}")
                    throw Exception(stkResponse.message)
                }

                val checkoutRequestID = stkResponse.checkoutRequestID
                if (checkoutRequestID.isNullOrEmpty()) {
                    Log.e(TAG, "❌ FATAL: No CheckoutRequestID in response")
                    throw Exception("Payment request incomplete - no checkout ID received. Please try again.")
                }

                val saleId = stkResponse.saleId
                Log.d(TAG, "✅ STK Push successful!")
                Log.d(TAG, "🎫 CheckoutRequestID: $checkoutRequestID")

                _uiState.value = _uiState.value.copy(
                    isProcessing = true,
                    checkoutRequestId = checkoutRequestID,
                    saleId = saleId,
                    error = null
                )

                // 🔄 Use reliable polling for transaction status
                // (Realtime requires additional server configuration)
                pollTransactionStatus(checkoutRequestID, saleId)

            } catch (e: Exception) {
                Log.e(TAG, "❌ Payment initiation error: ${e.message}")
                e.printStackTrace()

                // Handle "Similar Transaction" error gracefully
                val errorMessage = e.message ?: "Payment request failed. Please try again."
                val userFriendlyError = when {
                    errorMessage.contains("similar", ignoreCase = true) ||
                    errorMessage.contains("duplicate", ignoreCase = true) ||
                    errorMessage.contains("already", ignoreCase = true) -> {
                        "⚠️ Similar transaction detected!\n\n" +
                        "This happens when the same amount is sent to the same number within 2 minutes.\n\n" +
                        "Solutions:\n" +
                        "1️⃣ Wait 2 minutes and try again\n" +
                        "2️⃣ Add KES 1 to the amount (e.g., 1001 instead of 1000)\n" +
                        "3️⃣ Use Cash payment instead"
                    }
                    errorMessage.contains("timeout", ignoreCase = true) ||
                    errorMessage.contains("timed out", ignoreCase = true) -> {
                        "⏱️ Request timed out. Please check your internet connection and try again."
                    }
                    errorMessage.contains("network", ignoreCase = true) ||
                    errorMessage.contains("connection", ignoreCase = true) -> {
                        "📶 Network error. Please check your internet connection and try again."
                    }
                    else -> errorMessage
                }

                _uiState.value = _uiState.value.copy(
                    isProcessing = false,
                    error = userFriendlyError
                )
            }
        }
    }

    /**
     * Poll for transaction status - ULTRA FAST polling method
     */
    private fun pollTransactionStatus(checkoutRequestID: String, saleId: String?) {
        viewModelScope.launch {
            Log.d(TAG, "🔄 Starting ULTRA FAST status polling for: $checkoutRequestID")

            // ULTRA FAST Polling: 30 attempts × 2 seconds = 1 minute timeout
            val maxAttempts = MpesaConfig.MAX_POLLING_ATTEMPTS
            val pollingInterval = MpesaConfig.POLLING_INTERVAL.toLong()
            
            repeat(maxAttempts) { attempt ->
                delay(pollingInterval) // 2 second intervals (ULTRA FAST)

                val attemptNum = attempt + 1
                _uiState.value = _uiState.value.copy(pollingAttempt = attemptNum)
                Log.d(TAG, "🔍 Polling attempt $attemptNum/$maxAttempts...")

                try {
                    val statusResult = mpesaBackendService.checkTransactionStatus(checkoutRequestID)

                    Log.d(TAG, "📊 Status: success=${statusResult.success}, resultCode=${statusResult.resultCode}")

                    if (statusResult.success) {
                        when (statusResult.resultCode) {
                            null -> {
                                Log.d(TAG, "⏳ Payment pending (attempt $attemptNum/$maxAttempts)")
                            }

                            0 -> {
                                // ✅ SUCCESS
                                Log.d(TAG, "✅ PAYMENT SUCCESSFUL!")
                                Log.d(TAG, "💳 Receipt: ${statusResult.mpesaReceiptNumber}")

                                // If receipt is null/empty, wait briefly and retry once
                                var receipt = statusResult.mpesaReceiptNumber
                                if (receipt.isNullOrEmpty()) {
                                    Log.d(TAG, "⏳ Receipt not available, waiting for callback...")
                                    delay(2000) // Wait for callback to process
                                    try {
                                        val retryResult = mpesaBackendService.checkTransactionStatus(checkoutRequestID)
                                        if (!retryResult.mpesaReceiptNumber.isNullOrEmpty()) {
                                            receipt = retryResult.mpesaReceiptNumber
                                            Log.d(TAG, "✅ Got receipt on retry: $receipt")
                                        }
                                    } catch (e: Exception) {
                                        Log.w(TAG, "⚠️ Retry for receipt failed: ${e.message}")
                                    }
                                }

                                saleId?.toIntOrNull()?.let { id ->
                                    try {
                                        supabaseApiService.updateSaleTransactionStatus(
                                            id, "SUCCESS", receipt
                                        )
                                    } catch (e: Exception) {
                                        Log.w(TAG, "⚠️ Sale update failed: ${e.message}")
                                    }
                                }

                                val amount = _uiState.value.amount.toDoubleOrNull() ?: 0.0
                                val elapsedSeconds = (System.currentTimeMillis() - paymentStartTime) / 1000.0
                                val receiptDisplay = receipt ?: "Processing..."
                                val activePump = _uiState.value.selectedPump
                                val activeMobile = _uiState.value.customerMobile.trim()
                                val stkReceiptPayload = activePump?.let { p ->
                                    buildFuelReceipt(
                                        receiptNo = _uiState.value.receiptNumber,
                                        pump = p,
                                        amount = amount,
                                        litersSold = _uiState.value.litersSold,
                                        pricePerLiter = _uiState.value.pricePerLiter,
                                        paymentMethodLabel = "M-PESA (STK)",
                                        isMpesaSale = true,
                                        mpesaReceiptCode = receipt,
                                        customerName = if (activeMobile.isNotBlank()) MpesaConfig.formatPhoneNumber(activeMobile) else "M-Pesa Customer"
                                    )
                                }
                                _uiState.value = _uiState.value.copy(
                                    isProcessing = false,
                                    successMessage = "✅ M-Pesa Payment Successful!\nAmount: KES ${String.format("%,.2f", amount)}\nLiters: ${String.format("%.2f", _uiState.value.litersSold)} L\nReceipt: $receiptDisplay\n⚡ Completed in ${String.format("%.1f", elapsedSeconds)} seconds",
                                    mpesaReceipt = receipt,
                                    error = null,
                                    salesCount = _uiState.value.salesCount + 1,
                                    lastPrintableReceipt = stkReceiptPayload ?: _uiState.value.lastPrintableReceipt
                                )
                                activePump?.let {
                                    bumpLiveNozzleReading(it, _uiState.value.selectedNozzle, _uiState.value.litersSold)
                                    refreshTankStockForPump(it, _uiState.value.assignedStationId)
                                }
                                return@launch
                            }

                            1032 -> {
                                Log.d(TAG, "❌ Payment cancelled by user")
                                saleId?.toIntOrNull()?.let { id ->
                                    try { supabaseApiService.updateSaleTransactionStatus(id, "CANCELLED") } 
                                    catch (e: Exception) { Log.w(TAG, "⚠️ Sale update failed") }
                                }
                                _uiState.value = _uiState.value.copy(
                                    isProcessing = false,
                                    error = "Payment was cancelled by user"
                                )
                                return@launch
                            }

                            1 -> {
                                Log.d(TAG, "❌ Insufficient funds")
                                _uiState.value = _uiState.value.copy(
                                    isProcessing = false,
                                    error = "Insufficient funds in M-Pesa account"
                                )
                                return@launch
                            }

                            1037 -> {
                                Log.d(TAG, "⏱️ Transaction timeout")
                                _uiState.value = _uiState.value.copy(
                                    isProcessing = false,
                                    error = "Payment request timed out"
                                )
                                return@launch
                            }

                            else -> {
                                Log.d(TAG, "❌ Payment failed: ${statusResult.resultDesc}")
                                _uiState.value = _uiState.value.copy(
                                    isProcessing = false,
                                    error = "Payment failed: ${statusResult.resultDesc}"
                                )
                                return@launch
                            }
                        }
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "❌ Status check error (attempt $attemptNum): ${e.message}")
                }
            }

            // Polling timeout
            Log.d(TAG, "⏰ Polling timeout after $maxAttempts attempts")
            _uiState.value = _uiState.value.copy(
                isProcessing = false,
                error = "Payment confirmation timeout. Please check M-Pesa messages."
            )
        }
    }

    /**
     * ⚡ REALTIME: Subscribe to instant transaction updates via Supabase Realtime
     * (Currently disabled - requires additional server configuration)
     * 
     * This replaces the old polling method and provides:
     * - INSTANT payment confirmation (< 1 second)
     * - Lower battery usage (no repeated API calls)
     * - Better user experience
     */
    private fun subscribeToRealtimeUpdates(checkoutRequestID: String, saleId: String?) {
        Log.d(TAG, "⚡ Starting REALTIME subscription for: $checkoutRequestID")
        
        // Cancel any existing subscription
        realtimeJob?.cancel()
        
        // Subscribe to realtime updates
        realtimeJob = supabaseRealtimeService.subscribeToTransactionStatus(
            checkoutRequestId = checkoutRequestID,
            scope = viewModelScope
        ) { event ->
            Log.d(TAG, "📥 Realtime event received: $event")
            
            when (event) {
                is TransactionStatusEvent.Completed -> {
                    Log.d(TAG, "✅ INSTANT PAYMENT CONFIRMATION!")
                    Log.d(TAG, "💳 Receipt: ${event.receiptNumber}")
                    
                    // Update sale status in database
                    saleId?.toIntOrNull()?.let { id ->
                        viewModelScope.launch {
                            try {
                                supabaseApiService.updateSaleTransactionStatus(
                                    id, "SUCCESS", event.receiptNumber
                                )
                            } catch (e: Exception) {
                                Log.w(TAG, "⚠️ Sale update failed: ${e.message}")
                            }
                        }
                    }
                    
                    val amount = _uiState.value.amount.toDoubleOrNull() ?: event.amount
                    val soldL = _uiState.value.litersSold.takeIf { it > 0.0 }
                        ?: _uiState.value.pricePerLiter.takeIf { it > 0.0 }?.let { amount / it }
                        ?: 0.0
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        successMessage = "✅ M-Pesa Payment Successful!\n" +
                            "Amount: KES ${String.format("%,.2f", amount)}\n" +
                            "Liters: ${String.format("%.2f", _uiState.value.litersSold)} L\n" +
                            "Receipt: ${event.receiptNumber}",
                        mpesaReceipt = event.receiptNumber,
                        error = null,
                        salesCount = _uiState.value.salesCount + 1
                    )
                    _uiState.value.selectedPump?.let { p ->
                        bumpLiveNozzleReading(p, _uiState.value.selectedNozzle, soldL)
                        refreshTankStockForPump(p, _uiState.value.assignedStationId)
                    }
                }
                
                is TransactionStatusEvent.Cancelled -> {
                    Log.d(TAG, "❌ Payment cancelled")
                    saleId?.toIntOrNull()?.let { id ->
                        viewModelScope.launch {
                            try { 
                                supabaseApiService.updateSaleTransactionStatus(id, "CANCELLED") 
                            } catch (e: Exception) { 
                                Log.w(TAG, "⚠️ Sale update failed") 
                            }
                        }
                    }
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        error = "Payment was cancelled by user"
                    )
                }
                
                is TransactionStatusEvent.Failed -> {
                    Log.d(TAG, "❌ Payment failed: ${event.reason}")
                    
                    val errorMessage = when (event.resultCode) {
                        1 -> "Insufficient funds in M-Pesa account"
                        1037 -> "Payment request timed out"
                        else -> "Payment failed: ${event.reason}"
                    }
                    
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        error = errorMessage
                    )
                }
                
                is TransactionStatusEvent.Timeout -> {
                    Log.d(TAG, "⏰ Realtime timeout - falling back to final check")
                    // Do one final status check
                    viewModelScope.launch {
                        performFinalStatusCheck(checkoutRequestID, saleId)
                    }
                }
                
                is TransactionStatusEvent.Error -> {
                    Log.e(TAG, "❌ Realtime error: ${event.message}")
                    // Fall back to polling on realtime error
                    fallbackToPollling(checkoutRequestID, saleId)
                }
                
                is TransactionStatusEvent.Pending -> {
                    // Still waiting, update UI
                    val currentAttempt = _uiState.value.pollingAttempt + 1
                    _uiState.value = _uiState.value.copy(pollingAttempt = currentAttempt)
                    Log.d(TAG, "⏳ Payment still pending...")
                }
            }
        }
    }
    
    /**
     * Perform a final status check when realtime times out
     */
    private suspend fun performFinalStatusCheck(checkoutRequestID: String, saleId: String?) {
        try {
            val statusResult = mpesaBackendService.checkTransactionStatus(checkoutRequestID)
            
            when (statusResult.resultCode) {
                0 -> {
                    Log.d(TAG, "✅ Final check: Payment successful!")
                    saleId?.toIntOrNull()?.let { id ->
                        try {
                            supabaseApiService.updateSaleTransactionStatus(
                                id, "SUCCESS", statusResult.mpesaReceiptNumber
                            )
                        } catch (e: Exception) { }
                    }
                    val amount = _uiState.value.amount.toDoubleOrNull() ?: 0.0
                    val soldL = _uiState.value.litersSold.takeIf { it > 0.0 }
                        ?: _uiState.value.pricePerLiter.takeIf { it > 0.0 }?.let { amount / it }
                        ?: 0.0
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        successMessage = "✅ M-Pesa Payment Successful!\nReceipt: ${statusResult.mpesaReceiptNumber}",
                        mpesaReceipt = statusResult.mpesaReceiptNumber,
                        salesCount = _uiState.value.salesCount + 1
                    )
                    _uiState.value.selectedPump?.let { p ->
                        bumpLiveNozzleReading(p, _uiState.value.selectedNozzle, soldL)
                        refreshTankStockForPump(p, _uiState.value.assignedStationId)
                    }
                }
                1032 -> {
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        error = "Payment was cancelled by user"
                    )
                }
                else -> {
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        error = "Payment confirmation timeout. Please check M-Pesa messages."
                    )
                }
            }
        } catch (e: Exception) {
            _uiState.value = _uiState.value.copy(
                isProcessing = false,
                error = "Payment confirmation timeout. Please check M-Pesa messages."
            )
        }
    }
    
    /**
     * Fallback to polling if realtime connection fails
     */
    private fun fallbackToPollling(checkoutRequestID: String, saleId: String?) {
        Log.d(TAG, "🔄 Falling back to polling...")
        
        viewModelScope.launch {
            // Simpler polling with fewer attempts since realtime failed
            repeat(10) { attempt ->
                delay(3000)
                
                try {
                    val statusResult = mpesaBackendService.checkTransactionStatus(checkoutRequestID)
                    
                    when (statusResult.resultCode) {
                        0 -> {
                            Log.d(TAG, "✅ Polling: Payment successful!")
                            saleId?.toIntOrNull()?.let { id ->
                                try {
                                    supabaseApiService.updateSaleTransactionStatus(
                                        id, "SUCCESS", statusResult.mpesaReceiptNumber
                                    )
                                } catch (e: Exception) { }
                            }
                            val amount = _uiState.value.amount.toDoubleOrNull() ?: 0.0
                            val soldL = _uiState.value.litersSold.takeIf { it > 0.0 }
                                ?: _uiState.value.pricePerLiter.takeIf { it > 0.0 }?.let { amount / it }
                                ?: 0.0
                            _uiState.value = _uiState.value.copy(
                                isProcessing = false,
                                successMessage = "✅ M-Pesa Payment Successful!\nReceipt: ${statusResult.mpesaReceiptNumber}",
                                mpesaReceipt = statusResult.mpesaReceiptNumber,
                                salesCount = _uiState.value.salesCount + 1
                            )
                            _uiState.value.selectedPump?.let { p ->
                                bumpLiveNozzleReading(p, _uiState.value.selectedNozzle, soldL)
                                refreshTankStockForPump(p, _uiState.value.assignedStationId)
                            }
                            return@launch
                        }
                        1032, 1, 1037 -> {
                            _uiState.value = _uiState.value.copy(
                                isProcessing = false,
                                error = statusResult.resultDesc ?: "Payment failed"
                            )
                            return@launch
                        }
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "Polling error: ${e.message}")
                }
            }
            
            // Timeout
            _uiState.value = _uiState.value.copy(
                isProcessing = false,
                error = "Payment confirmation timeout. Please check M-Pesa messages."
            )
        }
    }
    
    /**
     * Cleanup when ViewModel is destroyed
     */
    override fun onCleared() {
        super.onCleared()
        realtimeJob?.cancel()
        backgroundPollingJob?.cancel()
        supabaseRealtimeService.disconnect()
        Log.d(TAG, "🧹 ViewModel cleared, realtime disconnected")
    }

    fun clearMessages() {
        _uiState.value = _uiState.value.copy(
            error = null,
            successMessage = null,
            mpesaReceipt = null,
            validationError = null
        )
    }

    /**
     * Refresh data
     */
    fun refresh() {
        loadData()
    }
    
    // ==================== PENDING TRANSACTIONS MANAGEMENT ====================
    
    /**
     * Move current transaction to background and allow serving next customer
     * This is the key function to prevent queues at the station!
     */
    fun moveToBackground() {
        val checkoutId = _uiState.value.checkoutRequestId ?: return
        val pump = _uiState.value.selectedPump ?: return
        val amount = _uiState.value.amount.toDoubleOrNull() ?: 0.0
        val phone = _uiState.value.customerMobile
        
        Log.d(TAG, "📦 Moving transaction to background: $checkoutId")
        
        val pendingTransaction = PendingTransaction(
            checkoutRequestId = checkoutId,
            saleId = _uiState.value.saleId,
            phoneNumber = phone,
            amount = amount,
            pumpName = pump.pumpName,
            startTime = paymentStartTime
        )
        
        val updatedPending = _uiState.value.pendingTransactions + pendingTransaction
        
        _uiState.value = _uiState.value.copy(
            isProcessing = false,
            pendingTransactions = updatedPending,
            // Reset form for next customer
            amount = "",
            customerMobile = "",
            litersSold = 0.0,
            checkoutRequestId = null,
            saleId = null,
            error = null,
            successMessage = "⏳ Payment moved to background. Serve next customer!"
        )
        
        Log.d(TAG, "✅ Transaction moved to background. Pending count: ${updatedPending.size}")
    }
    
    /**
     * Resend STK Push for a pending transaction that was cancelled
     */
    fun resendStkPush(transaction: PendingTransaction) {
        Log.d(TAG, "🔄 Resending STK Push for: ${transaction.checkoutRequestId}")
        
        viewModelScope.launch {
            try {
                // Remove old pending transaction
                val updatedPending = _uiState.value.pendingTransactions.filter { 
                    it.checkoutRequestId != transaction.checkoutRequestId 
                }
                _uiState.value = _uiState.value.copy(pendingTransactions = updatedPending)
                
                // Set up for new STK push
                _uiState.value = _uiState.value.copy(
                    customerMobile = transaction.phoneNumber,
                    amount = transaction.amount.toString(),
                    isProcessing = true
                )
                
                paymentStartTime = System.currentTimeMillis()
                
                val stkResponse = mpesaBackendService.initiateStkPush(
                    MpesaStkRequest(
                        amount = transaction.amount,
                        phone = transaction.phoneNumber,
                        account = "RESEND",
                        description = "Fuel - ${transaction.pumpName}",
                        stationId = _uiState.value.assignedStationId.toString()
                    )
                )
                
                if (stkResponse.success && stkResponse.checkoutRequestID != null) {
                    // Add new pending transaction
                    val newPending = PendingTransaction(
                        checkoutRequestId = stkResponse.checkoutRequestID,
                        saleId = stkResponse.saleId,
                        phoneNumber = transaction.phoneNumber,
                        amount = transaction.amount,
                        pumpName = transaction.pumpName,
                        startTime = System.currentTimeMillis()
                    )
                    
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        pendingTransactions = _uiState.value.pendingTransactions + newPending,
                        successMessage = "📱 STK Push resent! Check customer's phone."
                    )
                } else {
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        error = "Failed to resend: ${stkResponse.message}"
                    )
                }
            } catch (e: Exception) {
                Log.e(TAG, "❌ Resend error: ${e.message}")
                _uiState.value = _uiState.value.copy(
                    isProcessing = false,
                    error = "Resend failed: ${e.message}"
                )
            }
        }
    }
    
    /**
     * Start background polling for all pending transactions
     */
    private fun startBackgroundPolling() {
        backgroundPollingJob?.cancel()
        backgroundPollingJob = viewModelScope.launch {
            while (true) {
                delay(4000) // Super auto-refresh every 4 seconds
                
                // 1. Process pending STK push if any
                val pending = _uiState.value.pendingTransactions
                if (pending.isNotEmpty()) {
                    Log.d(TAG, "🔄 Background checking ${pending.size} pending transactions...")
                    pending.forEach { transaction ->
                        if (transaction.status == PendingStatus.WAITING_FOR_PIN || 
                            transaction.status == PendingStatus.PROCESSING) {
                            checkPendingTransactionStatus(transaction)
                        }
                    }
                    val fiveMinutesAgo = System.currentTimeMillis() - (5 * 60 * 1000)
                    val cleanedPending = _uiState.value.pendingTransactions.filter { tx ->
                        when (tx.status) {
                            PendingStatus.COMPLETED, PendingStatus.FAILED, 
                            PendingStatus.CANCELLED, PendingStatus.TIMEOUT -> tx.lastChecked > fiveMinutesAgo
                            else -> true
                        }
                    }
                    if (cleanedPending.size != _uiState.value.pendingTransactions.size) {
                        _uiState.value = _uiState.value.copy(pendingTransactions = cleanedPending)
                    }
                }
                
                // 2. Super Auto-Refresh unlinked C2B transactions in background
                if (!_uiState.value.isProcessing) {
                    try {
                        val stIdFilter = _uiState.value.assignedStationId.takeIf { it > 0 }
                        val result = supabaseApiService.getUnlinkedC2BTransactions(stationId = stIdFilter)
                        if (result.isSuccess) {
                            val freshTx = filterVisibleC2BTransactions(result.getOrThrow())
                            processUnlinkedC2BTransactions(freshTx)
                            val currentIds = _uiState.value.c2bTransactions.map { it.id }
                            val freshIds = freshTx.map { it.id }
                            if (currentIds != freshIds) {
                                val currentSelectedId = _uiState.value.selectedC2BTransaction?.id
                                val preserved = if (currentSelectedId != null) {
                                    freshTx.find { it.id == currentSelectedId }
                                        ?: _uiState.value.c2bSearchResults.find { it.id == currentSelectedId }
                                } else null
                                _uiState.value = _uiState.value.copy(
                                    c2bTransactions = freshTx,
                                    selectedC2BTransaction = preserved
                                )
                                Log.d(TAG, "⚡ Super Auto-Refresh updated ${freshTx.size} visible unlinked C2B transactions")
                            }
                        }
                    } catch (e: Exception) {
                        // Silent background refresh error ignored
                    }
                }
            }
        }
    }

    /**
     * Check status of a single pending transaction
     */
    private suspend fun checkPendingTransactionStatus(transaction: PendingTransaction) {
        try {
            val statusResult = mpesaBackendService.checkTransactionStatus(transaction.checkoutRequestId)
            
            val updatedTransaction = when (statusResult.resultCode) {
                0 -> {
                    Log.d(TAG, "✅ Background: Payment successful for ${transaction.checkoutRequestId}")
                    transaction.copy(
                        status = PendingStatus.COMPLETED,
                        receiptNumber = statusResult.mpesaReceiptNumber,
                        lastChecked = System.currentTimeMillis()
                    )
                }
                1032 -> {
                    Log.d(TAG, "❌ Background: Payment cancelled for ${transaction.checkoutRequestId}")
                    transaction.copy(
                        status = PendingStatus.CANCELLED,
                        errorMessage = "Customer cancelled",
                        lastChecked = System.currentTimeMillis()
                    )
                }
                1, 1037 -> {
                    transaction.copy(
                        status = PendingStatus.FAILED,
                        errorMessage = statusResult.resultDesc ?: "Payment failed",
                        lastChecked = System.currentTimeMillis()
                    )
                }
                null -> {
                    // Still pending - check if timed out (2 minutes)
                    val elapsed = System.currentTimeMillis() - transaction.startTime
                    if (elapsed > 120000) {
                        transaction.copy(
                            status = PendingStatus.TIMEOUT,
                            errorMessage = "Timed out waiting for customer",
                            lastChecked = System.currentTimeMillis()
                        )
                    } else {
                        transaction.copy(lastChecked = System.currentTimeMillis())
                    }
                }
                else -> transaction.copy(
                    status = PendingStatus.FAILED,
                    errorMessage = statusResult.resultDesc,
                    lastChecked = System.currentTimeMillis()
                )
            }
            
            // Update transactions list
            val updatedList = _uiState.value.pendingTransactions.map { tx ->
                if (tx.checkoutRequestId == transaction.checkoutRequestId) updatedTransaction else tx
            }
            _uiState.value = _uiState.value.copy(pendingTransactions = updatedList)
            
            // Update sale in database if completed
            if (updatedTransaction.status == PendingStatus.COMPLETED) {
                transaction.saleId?.toIntOrNull()?.let { id ->
                    try {
                        supabaseApiService.updateSaleTransactionStatus(
                            id, "SUCCESS", statusResult.mpesaReceiptNumber
                        )
                    } catch (e: Exception) {
                        Log.w(TAG, "⚠️ Failed to update sale: ${e.message}")
                    }
                }
                
                _uiState.value = _uiState.value.copy(
                    salesCount = _uiState.value.salesCount + 1
                )
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Background status check error: ${e.message}")
        }
    }
    
    /**
     * Show/hide pending transactions dialog
     */
    fun togglePendingDialog() {
        _uiState.value = _uiState.value.copy(
            showPendingDialog = !_uiState.value.showPendingDialog
        )
    }
    
    /**
     * Remove a pending transaction from the list
     */
    fun removePendingTransaction(checkoutRequestId: String) {
        val updatedPending = _uiState.value.pendingTransactions.filter { 
            it.checkoutRequestId != checkoutRequestId 
        }
        _uiState.value = _uiState.value.copy(pendingTransactions = updatedPending)
    }
    
    /**
     * Get count of active pending transactions
     */
    fun getPendingCount(): Int {
        return _uiState.value.pendingTransactions.count { 
            it.status == PendingStatus.WAITING_FOR_PIN || it.status == PendingStatus.PROCESSING 
        }
    }

    // ==================== C2B TRANSACTION LINKING ====================
    
    private fun processUnlinkedC2BTransactions(txs: List<com.energyapp.data.remote.C2BTransactionResponse>) {
        val trackedNew = C2BNotificationTracker.filterNewlyArrived(appContext, txs)
        val newIds = txs.map { it.id }.toSet()
        val vmNew = if (hasLoadedC2BOnce) txs.filter { it.id !in knownUnlinkedC2BIds } else emptyList()
        val newlyArrived = if (trackedNew.isNotEmpty()) trackedNew else vmNew

        if (newlyArrived.isNotEmpty()) {
            NotificationHelper.showNewUnlinkedTransactionNotification(appContext, newlyArrived)
            PosSoundPlayer.playNewUnlinkedTransactionChime()
        }
        knownUnlinkedC2BIds = newIds
        hasLoadedC2BOnce = true
    }

    private suspend fun filterVisibleC2BTransactions(
        rawTxs: List<com.energyapp.data.remote.C2BTransactionResponse>
    ): List<com.energyapp.data.remote.C2BTransactionResponse> {
        val creditors = _uiState.value.creditCustomers.ifEmpty {
            supabaseApiService.getCreditCustomers().getOrNull()?.also {
                _uiState.value = _uiState.value.copy(creditCustomers = it)
            } ?: emptyList()
        }
        val role = preferencesManager.roleName.first()
        val perms = preferencesManager.userPermissions.first()
        val enforceExpiry = CreditorC2BFilter.isAttendantRole(role, perms)
        val maxAgeMs = getMaxApkVisibilityMs()
        return CreditorC2BFilter.filterVisibleForAttendantApk(
            context = appContext,
            transactions = rawTxs,
            creditors = creditors,
            maxAgeMillis = maxAgeMs,
            enforceExpiryWindow = enforceExpiry
        )
    }

    /**
     * Search unlinked C2B transactions STRICTLY by M-Pesa transaction code (mpesa_receipt) only —
     * never by customer name (customers can share names). Bypasses the 3-minute visibility expiry
     * window so attendants can locate payments made from home before arrival while STILL hiding creditors.
     */
    fun onC2BSearchQueryChange(query: String) {
        _uiState.value = _uiState.value.copy(c2bSearchQuery = query)
        c2bSearchJob?.cancel()
        val cleanCode = query.trim().replace(Regex("[^A-Za-z0-9_-]"), "").uppercase(java.util.Locale.US)
        if (cleanCode.length < 4) {
            _uiState.value = _uiState.value.copy(c2bSearchResults = emptyList(), isSearchingC2B = false)
            return
        }
        c2bSearchJob = viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isSearchingC2B = true)
            delay(250L)
            try {
                val stIdFilter = _uiState.value.assignedStationId.takeIf { it > 0 }
                val res = supabaseApiService.searchUnlinkedC2BTransactions(query = cleanCode, stationId = stIdFilter)
                val currentCode = _uiState.value.c2bSearchQuery.trim().replace(Regex("[^A-Za-z0-9_-]"), "").uppercase(java.util.Locale.US)
                if (currentCode != cleanCode) return@launch
                if (res.isSuccess) {
                    val creditors = _uiState.value.creditCustomers.ifEmpty {
                        supabaseApiService.getCreditCustomers().getOrNull()?.also {
                            _uiState.value = _uiState.value.copy(creditCustomers = it)
                        } ?: emptyList()
                    }
                    val maxAgeMs = getMaxApkVisibilityMs()
                    val filtered = CreditorC2BFilter.filterVisibleForAttendantApk(
                        context = appContext,
                        transactions = res.getOrThrow(),
                        creditors = creditors,
                        maxAgeMillis = maxAgeMs,
                        enforceExpiryWindow = false // Bypass 3-min window strictly on unique transaction code search; creditors remain hidden!
                    )
                    _uiState.value = _uiState.value.copy(
                        c2bSearchResults = filtered,
                        isSearchingC2B = false
                    )
                } else {
                    _uiState.value = _uiState.value.copy(isSearchingC2B = false)
                }
            } catch (_: Exception) {
                val currentCode = _uiState.value.c2bSearchQuery.trim().replace(Regex("[^A-Za-z0-9_-]"), "").uppercase(java.util.Locale.US)
                if (currentCode == cleanCode) {
                    _uiState.value = _uiState.value.copy(isSearchingC2B = false)
                }
            }
        }
    }

    /**
     * Load unlinked C2B transactions (M-Pesa payments waiting to be linked)
     */
    fun loadC2BTransactions(silent: Boolean = false) {
        viewModelScope.launch {
            if (!silent) _uiState.value = _uiState.value.copy(isLoadingC2B = true, c2bError = null)
            try {
                val stIdFilter = _uiState.value.assignedStationId.takeIf { it > 0 }
                val result = supabaseApiService.getUnlinkedC2BTransactions(stationId = stIdFilter)
                if (result.isSuccess) {
                    val txs = filterVisibleC2BTransactions(result.getOrThrow())
                    Log.d(TAG, "📥 Loaded ${txs.size} visible unlinked C2B transactions")
                    processUnlinkedC2BTransactions(txs)
                    val preservedSel = _uiState.value.selectedC2BTransaction?.id?.let { id ->
                        txs.find { it.id == id } ?: _uiState.value.c2bSearchResults.find { it.id == id }
                    }
                    _uiState.value = _uiState.value.copy(
                        c2bTransactions = txs,
                        selectedC2BTransaction = preservedSel,
                        isLoadingC2B = false
                    )
                } else if (!silent) {
                    _uiState.value = _uiState.value.copy(
                        isLoadingC2B = false,
                        c2bError = "Failed to load payments: ${result.exceptionOrNull()?.message}"
                    )
                } else {
                    _uiState.value = _uiState.value.copy(isLoadingC2B = false)
                }
            } catch (e: Exception) {
                Log.e(TAG, "❌ Error loading C2B transactions: ${e.message}")
                if (!silent) _uiState.value = _uiState.value.copy(isLoadingC2B = false, c2bError = "Error: ${e.message}")
                else _uiState.value = _uiState.value.copy(isLoadingC2B = false)
            }
        }
    }
    /**
     * Select a C2B transaction — auto-link immediately for speed!
     * One-tap flow: select → link → auto-dismiss
     */
    fun selectC2BTransaction(transaction: com.energyapp.data.remote.C2BTransactionResponse?) {
        if (transaction == null) {
            _uiState.value = _uiState.value.copy(selectedC2BTransaction = null, combinedPendingReconciliation = null)
            return
        }

        val state = _uiState.value
        if (state.isSplitPaymentMode) {
            handleSplitC2BSelection(transaction, print58mmAfter = false)
            return
        }
        if (state.hasCombinedItems) {
            handleCombinedBasketC2BSelection(transaction, print58mmAfter = false)
            return
        }

        // Set the transaction and auto-populate amount
        _uiState.value = _uiState.value.copy(
            selectedC2BTransaction = transaction,
            amount = transaction.amount.toString()
        )
        calculateLiters(transaction.amount.toString())

        // Auto-link immediately (saves only — does NOT print 58mm)
        linkC2BPayment(print58mmAfter = false)
    }

    /**
     * Save / link C2B payment AND immediately print 58mm thermal receipt on P58E.
     */
    fun selectAndPrintC2BTransaction(transaction: com.energyapp.data.remote.C2BTransactionResponse) {
        val state = _uiState.value
        if (state.isSplitPaymentMode) {
            handleSplitC2BSelection(transaction, print58mmAfter = true)
            return
        }
        if (state.hasCombinedItems) {
            handleCombinedBasketC2BSelection(transaction, print58mmAfter = true)
            return
        }

        _uiState.value = _uiState.value.copy(
            selectedC2BTransaction = transaction,
            amount = transaction.amount.toString()
        )
        calculateLiters(transaction.amount.toString())
        linkC2BPayment(print58mmAfter = true)
    }

    private fun handleCombinedBasketC2BSelection(
        transaction: C2BTransactionResponse,
        print58mmAfter: Boolean
    ) {
        val state = _uiState.value
        val basketErr = validateCombinedBasketForSave(state)
        if (basketErr != null) {
            _uiState.value = state.copy(validationError = basketErr, error = basketErr)
            return
        }
        val grandTotal = state.combinedGrandTotal
        if (kotlin.math.abs(transaction.amount - grandTotal) <= 1.0) {
            _uiState.value = state.copy(
                selectedC2BTransaction = transaction,
                combinedPendingReconciliation = null,
                validationError = null,
                error = null
            )
            processCombinedSale(
                paymentMode = "mpesa",
                c2bTransaction = transaction,
                cashAmount = 0.0,
                creditCustomerName = null,
                selectedCustomerId = null,
                print58mmAfter = print58mmAfter
            )
        } else {
            _uiState.value = state.copy(
                selectedC2BTransaction = transaction,
                combinedPendingReconciliation = CombinedPendingC2BReconciliation(
                    transaction = transaction,
                    grandTotal = grandTotal,
                    mpesaAmount = transaction.amount,
                    printAfter = print58mmAfter
                ),
                error = null,
                validationError = null
            )
        }
    }

    fun confirmCombinedPendingSplit() {
        val pending = _uiState.value.combinedPendingReconciliation ?: return
        if (!pending.isUnderpayment) {
            dismissCombinedPendingSplit()
            return
        }
        _uiState.value = _uiState.value.copy(combinedPendingReconciliation = null)
        processCombinedSale(
            paymentMode = "split",
            c2bTransaction = pending.transaction,
            cashAmount = pending.differenceAmount,
            creditCustomerName = null,
            selectedCustomerId = null,
            print58mmAfter = pending.printAfter
        )
    }

    fun dismissCombinedPendingSplit() {
        _uiState.value = _uiState.value.copy(
            combinedPendingReconciliation = null,
            selectedC2BTransaction = null
        )
    }

    private fun handleSplitC2BSelection(
        transaction: com.energyapp.data.remote.C2BTransactionResponse,
        print58mmAfter: Boolean
    ) {
        val state = _uiState.value
        val splitErr = validateSplitCashInputs(state)
        if (splitErr != null) {
            _uiState.value = state.copy(validationError = splitErr, error = splitErr)
            return
        }
        val cashAmt = state.splitCashVal
        val remainingMpesa = state.splitAwaitingMpesaVal

        if (kotlin.math.abs(transaction.amount - remainingMpesa) > 1.0) {
            val msg = "Split Mismatch: Cash is KES ${String.format(java.util.Locale.US, "%,.0f", cashAmt)}, so remaining M-Pesa awaiting link is KES ${String.format(java.util.Locale.US, "%,.0f", remainingMpesa)} — tapped M-Pesa payment is KES ${String.format(java.util.Locale.US, "%,.0f", transaction.amount)}."
            _uiState.value = state.copy(validationError = msg, error = msg)
            return
        }
        _uiState.value = state.copy(selectedC2BTransaction = transaction, validationError = null, error = null)
        if (state.hasCombinedItems) {
            processCombinedSale(
                paymentMode = "split",
                c2bTransaction = transaction,
                cashAmount = cashAmt,
                creditCustomerName = null,
                selectedCustomerId = null,
                print58mmAfter = print58mmAfter
            )
        } else {
            processSplitCashAndC2BPayment(transaction, cashAmt, state.combinedGrandTotal, print58mmAfter)
        }
    }

    private suspend fun insertFuelSaleWithRetry(
        fallbackPrefix: String,
        baseReceipt: String,
        requestBuilder: (String) -> CreateSaleRequest
    ): Pair<String, Int> {
        var rcp = baseReceipt
        var res = supabaseApiService.createSale(requestBuilder(rcp))
        if (res.isFailure) {
            val err = res.exceptionOrNull()?.message ?: ""
            if (err.contains("409") || err.contains("duplicate") || err.contains("23505")) {
                val suffix = (System.currentTimeMillis() % 1_000_000L).toString().padStart(6, '0')
                rcp = "$fallbackPrefix$suffix"
                res = supabaseApiService.createSale(requestBuilder(rcp))
            }
        }
        val created = res.getOrElse { throw Exception(it.message ?: "Failed to record fuel leg") }
        return Pair(rcp, created.saleId)
    }

    /**
     * Atomically record a Combined Multi-Item Sale (Fuel + Lubricants + LPG Gases in ONE transaction)
     * across Cash, Full M-Pesa C2B Link, Split Cash + M-Pesa C2B, or Customer Credit,
     * with exact waterfall allocation so DB totals & inventory counts stay 100% accurate.
     */
    private fun processCombinedSale(
        paymentMode: String, // "cash" | "mpesa" | "split" | "credit"
        c2bTransaction: C2BTransactionResponse?,
        cashAmount: Double,
        creditCustomerName: String?,
        selectedCustomerId: Int?,
        print58mmAfter: Boolean
    ) {
        val state = _uiState.value
        val fuelAmt = state.fuelAmountValue
        val lubesItems = state.cartLubeItems
        val gasItems = state.cartGasItems
        val grandTotal = state.combinedGrandTotal
        val pump = state.selectedPump
        val pricePerLiter = state.pricePerLiter

        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isProcessing = true, error = null, validationError = null)
            var claimedC2bHere = false
            var salesInsertedCount = 0
            var anyStockCommitted = false
            try {
                // 0. If M-Pesa C2B involved, atomically claim the C2B row FIRST BEFORE touching sales or inventory!
                if (c2bTransaction != null) {
                    val claimRes = supabaseApiService.atomicClaimC2BTransaction(c2bTransaction.id, userId)
                    if (claimRes.isFailure) {
                        val claimErr = claimRes.exceptionOrNull()?.message
                            ?: "M-Pesa payment already linked by another attendant"
                        _uiState.value = _uiState.value.copy(
                            isProcessing = false,
                            selectedC2BTransaction = null,
                            error = claimErr
                        )
                        loadC2BTransactions(silent = true)
                        return@launch
                    }
                    claimedC2bHere = true
                }

                val currentTime = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).format(java.util.Date())
                val freshCountResult = supabaseApiService.getLatestSalesCount()
                val freshCount = freshCountResult.getOrNull() ?: _uiState.value.salesCount
                _uiState.value = _uiState.value.copy(salesCount = freshCount)
                generateReceiptNumber(freshCount)
                val baseReceipt = _uiState.value.receiptNumber

                val isCredit = paymentMode == "credit"
                val isCard = paymentMode == "card"
                val isSplit = paymentMode == "split" && c2bTransaction != null
                val isFullMpesa = paymentMode == "mpesa" && c2bTransaction != null

                var mpesaRemaining = when {
                    isSplit || isFullMpesa -> kotlin.math.round((c2bTransaction?.amount ?: 0.0) * 100.0) / 100.0
                    else -> 0.0
                }

                // 1. FUEL LEG (if fuel > 0)
                var linkedFuelSaleId: Int? = null
                val fuelShiftId = pump?.shiftIdForNozzle(state.selectedNozzle)
                if (fuelAmt > 0.0 && pump != null && fuelShiftId != null) {
                    val shiftId = fuelShiftId
                    val totalFuelLiters = if (pricePerLiter > 0.0) fuelAmt / pricePerLiter else 0.0
                    if (isCredit) {
                        insertFuelSaleWithRetry("RCP-CCR", "${baseReceipt}F") { rcp ->
                            CreateSaleRequest(
                                saleIdNo = rcp,
                                pumpShiftId = shiftId,
                                pumpId = pump.pumpId,
                                attendantId = userId,
                                amount = fuelAmt,
                                customerMobileNo = creditCustomerName ?: "CREDIT",
                                transactionStatus = "CREDIT",
                                stationId = state.assignedStationId,
                                fuelTypeId = pump.fuelTypeId,
                                litersSold = totalFuelLiters,
                                pricePerLiter = pricePerLiter,
                                totalAmount = fuelAmt,
                                paymentMethod = "credit",
                                saleTime = currentTime
                            )
                        }
                        salesInsertedCount++
                    } else if (c2bTransaction != null) {
                        val fuelMpesa = kotlin.math.round(minOf(fuelAmt, mpesaRemaining) * 100.0) / 100.0
                        val fuelCash = kotlin.math.round((fuelAmt - fuelMpesa) * 100.0) / 100.0
                        mpesaRemaining = kotlin.math.round((mpesaRemaining - fuelMpesa) * 100.0) / 100.0
                        val fuelMpesaLiters = if (pricePerLiter > 0.0) kotlin.math.round((fuelMpesa / pricePerLiter) * 10000.0) / 10000.0 else 0.0
                        val fuelCashLiters = maxOf(0.0, totalFuelLiters - fuelMpesaLiters)

                        if (fuelMpesa > 0.009) {
                            val (_, saleId) = insertFuelSaleWithRetry("RCP-CM", "${baseReceipt}FM") { rcp ->
                                CreateSaleRequest(
                                    saleIdNo = rcp,
                                    pumpShiftId = shiftId,
                                    pumpId = pump.pumpId,
                                    attendantId = userId,
                                    amount = fuelMpesa,
                                    customerMobileNo = c2bTransaction.maskedPhone,
                                    transactionStatus = "M-PESA",
                                    stationId = state.assignedStationId,
                                    fuelTypeId = pump.fuelTypeId,
                                    litersSold = fuelMpesaLiters,
                                    pricePerLiter = pricePerLiter,
                                    totalAmount = fuelMpesa,
                                    paymentMethod = "mpesa",
                                    saleTime = currentTime,
                                    mpesaReceiptNumber = c2bTransaction.mpesaReceipt
                                )
                            }
                            linkedFuelSaleId = saleId
                            salesInsertedCount++
                        }
                        if (fuelCash > 0.009) {
                            insertFuelSaleWithRetry("RCP-CC", "${baseReceipt}FC") { rcp ->
                                CreateSaleRequest(
                                    saleIdNo = rcp,
                                    pumpShiftId = shiftId,
                                    pumpId = pump.pumpId,
                                    attendantId = userId,
                                    amount = fuelCash,
                                    customerMobileNo = "COMBO ${c2bTransaction.mpesaReceipt}",
                                    transactionStatus = "CASH",
                                    stationId = state.assignedStationId,
                                    fuelTypeId = pump.fuelTypeId,
                                    litersSold = fuelCashLiters,
                                    pricePerLiter = pricePerLiter,
                                    totalAmount = fuelCash,
                                    paymentMethod = "cash",
                                    saleTime = currentTime
                                )
                            }
                            salesInsertedCount++
                        }
                    } else {
                        insertFuelSaleWithRetry(if (isCard) "RCP-CD" else "RCP-CH", "${baseReceipt}F") { rcp ->
                            CreateSaleRequest(
                                saleIdNo = rcp,
                                pumpShiftId = shiftId,
                                pumpId = pump.pumpId,
                                attendantId = userId,
                                amount = fuelAmt,
                                customerMobileNo = state.customerMobile.ifEmpty { if (isCard) "CARD" else "CASH" },
                                transactionStatus = if (isCard) "CARD" else "CASH",
                                stationId = state.assignedStationId,
                                fuelTypeId = pump.fuelTypeId,
                                litersSold = totalFuelLiters,
                                pricePerLiter = pricePerLiter,
                                totalAmount = fuelAmt,
                                paymentMethod = if (isCard) "card" else "cash",
                                saleTime = currentTime
                            )
                        }
                        salesInsertedCount++
                    }
                }

                // 2. LUBRICANTS LEG (if any lube SKUs in basket)
                val updatedLubeStocks = mutableMapOf<Int, Int>()
                if (lubesItems.isNotEmpty()) {
                    val lubeLines = mutableListOf<LubricantCartSaleLine>()
                    for (item in lubesItems) {
                        val lineTotal = kotlin.math.round(item.lineTotal * 100.0) / 100.0
                        if (isCredit) {
                            lubeLines += LubricantCartSaleLine(
                                lubricant = item.lubricant,
                                quantity = item.quantity,
                                lineTotalAmount = lineTotal,
                                paymentMethod = "credit",
                                mpesaReceipt = null,
                                deductStockUnits = item.quantity
                            )
                        } else if (c2bTransaction != null) {
                            val mpPart = kotlin.math.round(minOf(lineTotal, mpesaRemaining) * 100.0) / 100.0
                            val csPart = kotlin.math.round((lineTotal - mpPart) * 100.0) / 100.0
                            mpesaRemaining = kotlin.math.round((mpesaRemaining - mpPart) * 100.0) / 100.0
                            val hasMp = mpPart > 0.009
                            if (hasMp) {
                                lubeLines += LubricantCartSaleLine(
                                    lubricant = item.lubricant,
                                    quantity = item.quantity,
                                    lineTotalAmount = mpPart,
                                    paymentMethod = "mpesa",
                                    mpesaReceipt = c2bTransaction.mpesaReceipt,
                                    deductStockUnits = item.quantity
                                )
                            }
                            if (csPart > 0.009) {
                                val csQty = if (hasMp) 0 else item.quantity
                                lubeLines += LubricantCartSaleLine(
                                    lubricant = item.lubricant,
                                    quantity = csQty,
                                    lineTotalAmount = csPart,
                                    paymentMethod = "cash",
                                    mpesaReceipt = null,
                                    deductStockUnits = csQty
                                )
                            }
                        } else {
                            lubeLines += LubricantCartSaleLine(
                                lubricant = item.lubricant,
                                quantity = item.quantity,
                                lineTotalAmount = lineTotal,
                                paymentMethod = if (isCard) "card" else "cash",
                                mpesaReceipt = null,
                                deductStockUnits = item.quantity
                            )
                        }
                    }
                    val lubeRes = supabaseApiService.recordLubricantCartSale(
                        lines = lubeLines,
                        paymentMethod = if (isCredit) "credit" else if (isCard) "card" else if (c2bTransaction != null) "mpesa" else "cash",
                        stationId = state.assignedStationId,
                        attendantId = userId,
                        c2bTransaction = c2bTransaction,
                        markC2BLinked = false
                    )
                    val lubeOut = lubeRes.getOrElse { throw Exception(it.message ?: "Failed to save lubricant items") }
                    anyStockCommitted = true
                    updatedLubeStocks.putAll(lubeOut.updatedStockByLubricantId)
                }

                // 3. LPG GASES LEG (if any gas cylinders in basket)
                val updatedGasStocks = mutableMapOf<Int, Int>()
                if (gasItems.isNotEmpty()) {
                    val gasLines = mutableListOf<GasCartSaleLine>()
                    for (item in gasItems) {
                        val lineTotal = kotlin.math.round(item.lineTotal * 100.0) / 100.0
                        if (isCredit) {
                            gasLines += GasCartSaleLine(
                                gas = item.gas,
                                quantity = item.quantity,
                                lineTotalAmount = lineTotal,
                                paymentMethod = "credit",
                                mpesaReceipt = null,
                                deductStockUnits = item.quantity
                            )
                        } else if (c2bTransaction != null) {
                            val mpPart = kotlin.math.round(minOf(lineTotal, mpesaRemaining) * 100.0) / 100.0
                            val csPart = kotlin.math.round((lineTotal - mpPart) * 100.0) / 100.0
                            mpesaRemaining = kotlin.math.round((mpesaRemaining - mpPart) * 100.0) / 100.0
                            val hasMp = mpPart > 0.009
                            if (hasMp) {
                                gasLines += GasCartSaleLine(
                                    gas = item.gas,
                                    quantity = item.quantity,
                                    lineTotalAmount = mpPart,
                                    paymentMethod = "mpesa",
                                    mpesaReceipt = c2bTransaction.mpesaReceipt,
                                    deductStockUnits = item.quantity
                                )
                            }
                            if (csPart > 0.009) {
                                val csQty = if (hasMp) 0 else item.quantity
                                gasLines += GasCartSaleLine(
                                    gas = item.gas,
                                    quantity = csQty,
                                    lineTotalAmount = csPart,
                                    paymentMethod = "cash",
                                    mpesaReceipt = null,
                                    deductStockUnits = csQty
                                )
                            }
                        } else {
                            gasLines += GasCartSaleLine(
                                gas = item.gas,
                                quantity = item.quantity,
                                lineTotalAmount = lineTotal,
                                paymentMethod = if (isCard) "card" else "cash",
                                mpesaReceipt = null,
                                deductStockUnits = item.quantity
                            )
                        }
                    }
                    val gasRes = supabaseApiService.recordGasCartSale(
                        lines = gasLines,
                        paymentMethod = if (isCredit) "credit" else if (isCard) "card" else if (c2bTransaction != null) "mpesa" else "cash",
                        stationId = state.assignedStationId,
                        attendantId = userId,
                        c2bTransaction = c2bTransaction,
                        markC2BLinked = false
                    )
                    val gasOut = gasRes.getOrElse { throw Exception(it.message ?: "Failed to save LPG gas items") }
                    anyStockCommitted = true
                    updatedGasStocks.putAll(gasOut.updatedStockByGasId)
                }

                // 4. ATTACH LINKED FUEL SALE ID ON ALREADY-CLAIMED C2B ROW
                if (c2bTransaction != null) {
                    if (linkedFuelSaleId != null) {
                        supabaseApiService.attachSaleIdToClaimedC2B(c2bTransaction.id, linkedFuelSaleId)
                    }
                    C2BNotificationTracker.markIdsRemoved(appContext, listOf(c2bTransaction.id))
                    C2BNotificationTracker.clearPendingOpenPos(appContext)
                    knownUnlinkedC2BIds = knownUnlinkedC2BIds - c2bTransaction.id
                }

                // 5. UPDATE CUSTOMER CREDIT BALANCE ONCE (when Credit Sale) with partial upfront & vehicle ref
                var updatedTotalDebt: Double? = null
                val combinedPaidUpfront = if (isCredit) {
                    (state.creditPaidUpfrontText.trim().toDoubleOrNull() ?: 0.0).coerceIn(0.0, grandTotal)
                } else 0.0
                val combinedNetDebt = if (isCredit) maxOf(0.0, grandTotal - combinedPaidUpfront) else 0.0
                val combinedVehicleReg = state.creditVehicleReg.trim()
                val combinedDriverLpo = state.creditDriverOrLpo.trim()
                val combinedUpfrontMethod = state.creditUpfrontMethod
                val combinedUpfrontMpesa = state.creditUpfrontMpesaCode.trim().takeIf { it.isNotBlank() }

                if (isCredit && !creditCustomerName.isNullOrBlank()) {
                    val debtResult = supabaseApiService.addCreditSaleDebt(
                        customerId = selectedCustomerId,
                        customerIdentifier = creditCustomerName,
                        amountAdded = combinedNetDebt,
                        paidUpfront = combinedPaidUpfront,
                        upfrontMethod = combinedUpfrontMethod,
                        upfrontReference = combinedUpfrontMpesa,
                        receiptNo = baseReceipt,
                        vehicleReg = combinedVehicleReg.takeIf { it.isNotBlank() },
                        driverOrLpo = combinedDriverLpo.takeIf { it.isNotBlank() },
                        receivedByName = state.loggedInUserName.ifBlank { "Attendant #$userId" }
                    )
                    loadCreditCustomers()
                    updatedTotalDebt = debtResult.getOrNull()
                }

                // 6. BUILD ONE COMBINED 58MM THERMAL RECEIPT FOR ALL ITEMS
                val station = cachedStations.firstOrNull { it.stationId == state.assignedStationId }
                val address = listOfNotNull(station?.physicalAddress?.takeIf { it.isNotBlank() }, station?.city?.takeIf { it.isNotBlank() })
                    .joinToString(", ")
                val receiptLines = mutableListOf<ThermalReceiptLine>()
                if (fuelAmt > 0.0 && pump != null) {
                    val fuelTitle = "${pump.fuelTypeName.ifBlank { "Fuel" }} (${pump.pumpName} ${state.selectedNozzle})"
                    val totalFuelLiters = if (pricePerLiter > 0.0) fuelAmt / pricePerLiter else 0.0
                    receiptLines += ThermalReceiptLine(
                        name = fuelTitle,
                        quantityText = "${String.format(java.util.Locale.US, "%.2f", totalFuelLiters)} L",
                        unitPrice = pricePerLiter,
                        lineTotal = fuelAmt,
                        taxCategory = ReceiptTaxCategory.FUEL
                    )
                }
                lubesItems.forEach { item ->
                    receiptLines += ThermalReceiptLine(
                        name = item.lubricant.lubricantName,
                        quantityText = "${item.quantity}x",
                        unitPrice = item.lubricant.sellingPrice,
                        lineTotal = item.lineTotal,
                        taxCategory = ReceiptTaxCategory.LUBES
                    )
                }
                gasItems.forEach { item ->
                    receiptLines += ThermalReceiptLine(
                        name = item.gas.gasName,
                        quantityText = "${item.quantity}x",
                        unitPrice = item.gas.sellingPrice,
                        lineTotal = item.lineTotal,
                        taxCategory = ReceiptTaxCategory.GASES
                    )
                }

                val payLabel = when {
                    isCredit -> "CREDIT SALE"
                    isCard -> "CARD / VISA"
                    isSplit -> "CASH + M-PESA"
                    isFullMpesa -> "M-PESA (C2B)"
                    else -> "CASH"
                }
                val unitLabel = buildList {
                    if (fuelAmt > 0.0 && pump != null) add("${pump.pumpName} Nozzle ${state.selectedNozzle}")
                    if (lubesItems.isNotEmpty()) add("Lubes(${lubesItems.sumOf { it.quantity }})")
                    if (gasItems.isNotEmpty()) add("Gas(${gasItems.sumOf { it.quantity }})")
                }.joinToString(" + ").ifBlank { "Combined POS" }

                val customerDisplay = when {
                    isCredit && !creditCustomerName.isNullOrBlank() -> creditCustomerName
                    c2bTransaction != null -> c2bTransaction.customerName?.takeIf { it.isNotBlank() } ?: c2bTransaction.maskedPhone
                    else -> state.customerMobile.ifBlank { "Walk-in Customer" }
                }

                val primaryTaxCategory = when {
                    fuelAmt > 0.0 -> ReceiptTaxCategory.FUEL
                    gasItems.isNotEmpty() -> ReceiptTaxCategory.GASES
                    else -> ReceiptTaxCategory.LUBES
                }

                val receiptPayload = ThermalReceiptData(
                    receiptNumber = baseReceipt,
                    stationName = state.assignedStationName.ifBlank { station?.stationName ?: "ALPHA ENERGY STATION" },
                    stationCode = state.assignedStationCode.ifBlank { station?.stationCode ?: "" },
                    stationAddress = address,
                    stationPhone = station?.stationPhone?.trim().orEmpty(),
                    mpesaTill = state.assignedMpesaTill.ifBlank { state.assignedMpesaShortcode },
                    attendantName = state.loggedInUserName.ifBlank { "Attendant #$userId" },
                    pumpOrCounterLabel = unitLabel,
                    paymentMethodLabel = payLabel,
                    isCreditSale = isCredit,
                    isMpesaSale = c2bTransaction != null,
                    mpesaReceiptCode = c2bTransaction?.mpesaReceipt ?: if (isCredit && combinedPaidUpfront > 0.01 && combinedUpfrontMethod == "mpesa") combinedUpfrontMpesa else null,
                    customerName = customerDisplay,
                    items = receiptLines,
                    totalAmount = grandTotal,
                    cashSupplementAmount = if (isSplit) cashAmount else 0.0,
                    mpesaPaidAmount = if (isSplit || isFullMpesa) (c2bTransaction?.amount ?: 0.0) else 0.0,
                    creditPaidAmount = combinedPaidUpfront,
                    todayDebtAmount = combinedNetDebt,
                    totalOutstandingDebt = if (isCredit && !state.isAttendantUser) updatedTotalDebt else null,
                    taxCategory = primaryTaxCategory,
                    vehicleReg = if (isCredit) combinedVehicleReg else "",
                    qrVerificationUrl = "https://energy-web-app-sage.vercel.app/verify?rcp=${baseReceipt}&amt=${String.format(java.util.Locale.US, "%.2f", grandTotal)}"
                )

                PosSoundPlayer.playPaymentLinkedSuccessChime()
                val summaryMsg = buildString {
                    append(
                        when {
                            isCredit -> "Combined Credit Sale Saved!"
                            isCard -> "Combined Card / Visa Sale Saved!"
                            isSplit -> "Combined Split Cash + M-Pesa Saved!"
                            isFullMpesa -> "Combined M-Pesa C2B Sale Linked!"
                            else -> "Combined Cash Sale Saved!"
                        }
                    )
                    append("\nReceipt: $baseReceipt")
                    if (fuelAmt > 0.0 && pump != null) append("\n• Fuel (${pump.pumpName} ${state.selectedNozzle}): KES ${String.format("%,.0f", fuelAmt)}")
                    if (lubesItems.isNotEmpty()) append("\n• Lubes (${lubesItems.sumOf { it.quantity }}×): KES ${String.format("%,.0f", state.cartLubesTotal)}")
                    if (gasItems.isNotEmpty()) append("\n• Gases (${gasItems.sumOf { it.quantity }}×): KES ${String.format("%,.0f", state.cartGasesTotal)}")
                    append("\nTotal: KES ${String.format("%,.0f", grandTotal)}")
                    if (isSplit && c2bTransaction != null) {
                        append("\nCash Paid: KES ${String.format("%,.0f", cashAmount)} • M-Pesa: KES ${String.format("%,.0f", c2bTransaction.amount)} (${c2bTransaction.mpesaReceipt})")
                    } else if (c2bTransaction != null) {
                        append("\nM-Pesa: ${c2bTransaction.mpesaReceipt}")
                    }
                    if (isCredit && combinedPaidUpfront > 0.01) {
                        append("\nPaid Upfront ($combinedUpfrontMethod): KES ${String.format("%,.2f", combinedPaidUpfront)} • Debt: KES ${String.format("%,.2f", combinedNetDebt)}")
                    }
                    if (isCredit && !state.isAttendantUser && updatedTotalDebt != null) {
                        append("\nUpdated Balance: KES ${String.format("%,.2f", updatedTotalDebt)}")
                    }
                }

                val nextSalesCount = state.salesCount + salesInsertedCount
                val patchedLubs = state.lubricants.map { l -> updatedLubeStocks[l.lubricantId]?.let { l.copy(stockQuantity = it) } ?: l }
                val patchedGases = state.gases.map { g -> updatedGasStocks[g.gasId]?.let { g.copy(stockQuantity = it) } ?: g }
                val remainingC2b = if (c2bTransaction != null) state.c2bTransactions.filter { it.id != c2bTransaction.id } else state.c2bTransactions
                val remainingC2bSearch = if (c2bTransaction != null) state.c2bSearchResults.filter { it.id != c2bTransaction.id } else state.c2bSearchResults

                _uiState.value = state.copy(
                    isProcessing = false,
                    lubricants = patchedLubs,
                    gases = patchedGases,
                    cartLubeItems = emptyList(),
                    cartGasItems = emptyList(),
                    amount = "",
                    litersSold = 0.0,
                    isSplitPaymentMode = false,
                    splitCashAmountText = "",
                    selectedC2BTransaction = null,
                    combinedPendingReconciliation = null,
                    c2bTransactions = remainingC2b,
                    c2bSearchResults = remainingC2bSearch,
                    salesCount = nextSalesCount,
                    paymentMethod = if (isCredit) PaymentMethod.CREDIT else if (isCard) PaymentMethod.CARD else if (c2bTransaction != null) PaymentMethod.MPESA else PaymentMethod.CASH,
                    mpesaReceipt = c2bTransaction?.mpesaReceipt ?: baseReceipt,
                    creditPaidUpfrontText = "",
                    creditUpfrontMpesaCode = "",
                    creditVehicleReg = "",
                    creditDriverOrLpo = "",
                    allowOverCreditLimitOverride = false,
                    successMessage = summaryMsg,
                    lastPrintableReceipt = receiptPayload
                )
                generateReceiptNumber(nextSalesCount)
                if (fuelAmt > 0.0 && pump != null) {
                    val combinedFuelLiters = if (pricePerLiter > 0.0) fuelAmt / pricePerLiter else 0.0
                    bumpLiveNozzleReading(pump, state.selectedNozzle, combinedFuelLiters)
                    refreshTankStockForPump(pump, state.assignedStationId)
                }
                if (c2bTransaction != null) loadC2BTransactions()
                if (print58mmAfter) trigger58mmPrint(receiptPayload)
            } catch (e: Exception) {
                if (claimedC2bHere && salesInsertedCount == 0 && !anyStockCommitted && c2bTransaction != null) {
                    supabaseApiService.releaseC2BClaim(c2bTransaction.id)
                }
                Log.e(TAG, "❌ Combined sale error: ${e.message}")
                _uiState.value = _uiState.value.copy(
                    isProcessing = false,
                    error = "Combined sale failed: ${supabaseApiService.friendlyNetworkError(e)}"
                )
            }
        }
    }

    /**
     * Atomically save Split Payment: partial Cash leg + remaining M-Pesa C2B leg linked with its M-Pesa code.
     */
    private fun processSplitCashAndC2BPayment(
        c2bTransaction: com.energyapp.data.remote.C2BTransactionResponse,
        cashAmount: Double,
        totalAmount: Double,
        print58mmAfter: Boolean
    ) {
        val pump = _uiState.value.selectedPump ?: return
        val shiftId = pump.shiftIdForNozzle(_uiState.value.selectedNozzle) ?: return
        val pricePerLiter = _uiState.value.pricePerLiter

        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isProcessing = true, error = null, validationError = null)
            var claimedC2bHere = false
            var cashInserted = false
            try {
                // 0. Atomically claim C2B transaction FIRST BEFORE saving the Cash leg!
                val claimRes = supabaseApiService.atomicClaimC2BTransaction(c2bTransaction.id, userId)
                if (claimRes.isFailure) {
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        selectedC2BTransaction = null,
                        error = claimRes.exceptionOrNull()?.message ?: "M-Pesa payment already linked by another attendant"
                    )
                    loadC2BTransactions(silent = true)
                    return@launch
                }
                claimedC2bHere = true

                val currentTime = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).format(java.util.Date())
                val freshCountResult = supabaseApiService.getLatestSalesCount()
                val freshCount = freshCountResult.getOrNull() ?: _uiState.value.salesCount
                _uiState.value = _uiState.value.copy(salesCount = freshCount)
                generateReceiptNumber(freshCount)
                val baseReceipt = _uiState.value.receiptNumber

                val totalLiters = if (pricePerLiter > 0.0) totalAmount / pricePerLiter else 0.0
                val cashLiters = if (pricePerLiter > 0.0) kotlin.math.round((cashAmount / pricePerLiter) * 10000.0) / 10000.0 else 0.0
                val mpesaLiters = maxOf(0.0, totalLiters - cashLiters)

                // 1. Save Cash portion (e.g., KES 200)
                var cashReceiptNo = "${baseReceipt}C"
                fun buildCashLeg(rcp: String) = com.energyapp.data.remote.models.CreateSaleRequest(
                    saleIdNo = rcp,
                    pumpShiftId = shiftId,
                    pumpId = pump.pumpId,
                    attendantId = userId,
                    amount = cashAmount,
                    customerMobileNo = "SPLIT ${c2bTransaction.mpesaReceipt}",
                    transactionStatus = "CASH",
                    stationId = _uiState.value.assignedStationId,
                    fuelTypeId = pump.fuelTypeId,
                    litersSold = cashLiters,
                    pricePerLiter = pricePerLiter,
                    totalAmount = cashAmount,
                    paymentMethod = "cash",
                    saleTime = currentTime
                )
                var cashRes = supabaseApiService.createSale(buildCashLeg(cashReceiptNo))
                if (cashRes.isFailure) {
                    val err = cashRes.exceptionOrNull()?.message ?: ""
                    if (err.contains("409") || err.contains("duplicate") || err.contains("23505")) {
                        val suffix = (System.currentTimeMillis() % 1_000_000L).toString().padStart(6, '0')
                        cashReceiptNo = "RCP-SC$suffix"
                        cashRes = supabaseApiService.createSale(buildCashLeg(cashReceiptNo))
                    }
                }
                if (cashRes.isFailure) {
                    throw Exception(cashRes.exceptionOrNull()?.message ?: "Failed to save Cash split portion")
                }
                cashInserted = true

                // 2. Save Remaining M-Pesa C2B portion (e.g., KES 800) & attach to claimed C2B row
                var mpesaReceiptIdNo = "${baseReceipt}M"
                fun buildMpesaLeg(rcp: String) = com.energyapp.data.remote.models.CreateSaleRequest(
                    saleIdNo = rcp,
                    pumpShiftId = shiftId,
                    pumpId = pump.pumpId,
                    attendantId = userId,
                    amount = c2bTransaction.amount,
                    customerMobileNo = c2bTransaction.maskedPhone,
                    transactionStatus = "M-PESA",
                    stationId = _uiState.value.assignedStationId,
                    fuelTypeId = pump.fuelTypeId,
                    litersSold = mpesaLiters,
                    pricePerLiter = pricePerLiter,
                    totalAmount = c2bTransaction.amount,
                    paymentMethod = "mpesa",
                    saleTime = currentTime,
                    mpesaReceiptNumber = c2bTransaction.mpesaReceipt
                )
                var mpesaRes = supabaseApiService.createSale(buildMpesaLeg(mpesaReceiptIdNo))
                if (mpesaRes.isFailure) {
                    val err = mpesaRes.exceptionOrNull()?.message ?: ""
                    if (err.contains("409") || err.contains("duplicate") || err.contains("23505")) {
                        val suffix = ((System.currentTimeMillis() + 7L) % 1_000_000L).toString().padStart(6, '0')
                        mpesaReceiptIdNo = "RCP-SM$suffix"
                        mpesaRes = supabaseApiService.createSale(buildMpesaLeg(mpesaReceiptIdNo))
                    }
                }
                val mpesaSale = mpesaRes.getOrElse {
                    throw Exception(it.message ?: "Cash KES $cashAmount saved, but M-Pesa split leg failed")
                }
                supabaseApiService.attachSaleIdToClaimedC2B(c2bTransaction.id, mpesaSale.saleId)

                PosSoundPlayer.playPaymentLinkedSuccessChime()
                val newSalesCount = _uiState.value.salesCount + 2
                val c2bCustomer = c2bTransaction.customerName?.takeIf { it.isNotBlank() } ?: c2bTransaction.maskedPhone
                val receiptPayload = buildFuelReceipt(
                    receiptNo = baseReceipt,
                    pump = pump,
                    amount = totalAmount,
                    litersSold = totalLiters,
                    pricePerLiter = pricePerLiter,
                    paymentMethodLabel = "CASH + M-PESA",
                    isMpesaSale = true,
                    mpesaReceiptCode = c2bTransaction.mpesaReceipt,
                    customerName = c2bCustomer,
                    cashSupplementAmount = cashAmount,
                    mpesaPaidAmount = c2bTransaction.amount
                )

                val remaining = _uiState.value.c2bTransactions.filter { it.id != c2bTransaction.id }
                val remainingSearch = _uiState.value.c2bSearchResults.filter { it.id != c2bTransaction.id }
                knownUnlinkedC2BIds = knownUnlinkedC2BIds - c2bTransaction.id
                C2BNotificationTracker.markIdsRemoved(appContext, listOf(c2bTransaction.id))
                C2BNotificationTracker.clearPendingOpenPos(appContext)

                _uiState.value = _uiState.value.copy(
                    isProcessing = false,
                    successMessage = "Split Cash + M-Pesa Saved!\nNozzle: ${pump.pumpName} Nozzle ${_uiState.value.selectedNozzle}\nTotal Sale: KES ${String.format(java.util.Locale.US, "%,.0f", totalAmount)} (${String.format("%.2f", totalLiters)} L)\nCash Paid: KES ${String.format(java.util.Locale.US, "%,.0f", cashAmount)}\nM-Pesa Linked: KES ${String.format(java.util.Locale.US, "%,.0f", c2bTransaction.amount)} (${c2bTransaction.mpesaReceipt})",
                    mpesaReceipt = c2bTransaction.mpesaReceipt,
                    paymentMethod = PaymentMethod.MPESA,
                    salesCount = newSalesCount,
                    selectedC2BTransaction = null,
                    c2bTransactions = remaining,
                    c2bSearchResults = remainingSearch,
                    isSplitPaymentMode = false,
                    splitCashAmountText = "",
                    lastPrintableReceipt = receiptPayload
                )
                generateReceiptNumber(newSalesCount)
                bumpLiveNozzleReading(pump, _uiState.value.selectedNozzle, totalLiters)
                refreshTankStockForPump(pump, _uiState.value.assignedStationId)
                loadC2BTransactions()
                if (print58mmAfter) {
                    trigger58mmPrint(receiptPayload)
                }
            } catch (e: Exception) {
                if (claimedC2bHere) {
                    supabaseApiService.releaseC2BClaim(c2bTransaction.id)
                }
                Log.e(TAG, "❌ Split Cash+M-Pesa error: ${e.message}")
                val prefix = if (cashInserted) "Cash saved, but M-Pesa failed (claim released): " else "Split save failed: "
                _uiState.value = _uiState.value.copy(
                    isProcessing = false,
                    error = "$prefix${supabaseApiService.friendlyNetworkError(e)}"
                )
            }
        }
    }

    /**
     * Link a single selected C2B transaction to a sale on the current pump
     * Uses atomic conditional claim + 409 receipt collision recovery
     */
    fun linkC2BPayment(print58mmAfter: Boolean = false) {
        if (_uiState.value.isProcessing) return
        val c2bTransaction = _uiState.value.selectedC2BTransaction ?: return
        val pump = _uiState.value.selectedPump
        if (_uiState.value.hasReconcileLockedShift && _uiState.value.pumps.none { it.currentShiftId != null }) {
            _uiState.value = _uiState.value.copy(
                validationError = "Shift sales are locked for handover reconciliation. Tap Reconcile to link >3 min M-Pesa."
            )
            return
        }
        if (pump == null) {
            _uiState.value = _uiState.value.copy(validationError = "Please select a pump")
            return
        }
        val linkShiftId = pump.shiftIdForNozzle(_uiState.value.selectedNozzle)
        if (linkShiftId == null) {
            _uiState.value = _uiState.value.copy(validationError = "No active shift for selected pump & nozzle")
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isProcessing = true, error = null, validationError = null)
            try {
                val shiftId = linkShiftId
                val pricePerLiter = _uiState.value.pricePerLiter
                val litersSold = if (pricePerLiter > 0) c2bTransaction.amount / pricePerLiter else 0.0
                val currentTime = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).format(java.util.Date())
                val freshCountResult = supabaseApiService.getLatestSalesCount()
                val freshCount = freshCountResult.getOrNull() ?: _uiState.value.salesCount
                _uiState.value = _uiState.value.copy(salesCount = freshCount)
                generateReceiptNumber(freshCount)
                val saleIdNo = _uiState.value.receiptNumber
                Log.d(TAG, "Fresh receipt for C2B link: $saleIdNo (count=$freshCount)")
                val maskedMobileNo = c2bTransaction.maskedPhone
                val saleRequest = com.energyapp.data.remote.models.CreateSaleRequest(
                    saleIdNo = saleIdNo,
                    pumpShiftId = shiftId,
                    pumpId = pump.pumpId,
                    attendantId = userId,
                    amount = c2bTransaction.amount,
                    customerMobileNo = maskedMobileNo,
                    transactionStatus = "M-PESA",
                    stationId = _uiState.value.assignedStationId,
                    fuelTypeId = pump.fuelTypeId,
                    litersSold = litersSold,
                    pricePerLiter = pricePerLiter,
                    totalAmount = c2bTransaction.amount,
                    paymentMethod = "mpesa",
                    saleTime = currentTime,
                    mpesaReceiptNumber = c2bTransaction.mpesaReceipt
                )
                var result = supabaseApiService.createSaleWithC2BPayment(
                    request = saleRequest,
                    c2bTransaction = c2bTransaction,
                    linkedBy = userId
                )
                if (result.isFailure) {
                    val errMsg = result.exceptionOrNull()?.message ?: ""
                    if (errMsg.contains("409") || errMsg.contains("duplicate") || errMsg.contains("23505")) {
                        Log.w(TAG, "409 duplicate key on C2B link, retrying...")
                        val retryCountResult = supabaseApiService.getLatestSalesCount()
                        val retryCount = retryCountResult.getOrNull() ?: (freshCount + 1)
                        _uiState.value = _uiState.value.copy(salesCount = retryCount)
                        generateReceiptNumber(retryCount)
                        val retrySaleIdNo = _uiState.value.receiptNumber
                        val retryRequest = com.energyapp.data.remote.models.CreateSaleRequest(
                            saleIdNo = retrySaleIdNo,
                            pumpShiftId = shiftId,
                            pumpId = pump.pumpId,
                            attendantId = userId,
                            amount = c2bTransaction.amount,
                            customerMobileNo = maskedMobileNo,
                            transactionStatus = "M-PESA",
                            stationId = _uiState.value.assignedStationId,
                            fuelTypeId = pump.fuelTypeId,
                            litersSold = litersSold,
                            pricePerLiter = pricePerLiter,
                            totalAmount = c2bTransaction.amount,
                            paymentMethod = "mpesa",
                            saleTime = currentTime,
                            mpesaReceiptNumber = c2bTransaction.mpesaReceipt
                        )
                        result = supabaseApiService.createSaleWithC2BPayment(
                            request = retryRequest,
                            c2bTransaction = c2bTransaction,
                            linkedBy = userId
                        )
                    }
                }
                if (result.isSuccess) {
                    PosSoundPlayer.playPaymentLinkedSuccessChime()
                    val newSalesCount = _uiState.value.salesCount + 1
                    val usedReceipt = _uiState.value.receiptNumber
                    val c2bCustomer = c2bTransaction.customerName?.takeIf { it.isNotBlank() }
                        ?: c2bTransaction.maskedPhone
                    val c2bReceiptPayload = buildFuelReceipt(
                        receiptNo = usedReceipt,
                        pump = pump,
                        amount = c2bTransaction.amount,
                        litersSold = litersSold,
                        pricePerLiter = pricePerLiter,
                        paymentMethodLabel = "M-PESA (C2B)",
                        isMpesaSale = true,
                        mpesaReceiptCode = c2bTransaction.mpesaReceipt,
                        customerName = c2bCustomer
                    )
                    Log.d(TAG, "C2B payment linked: $usedReceipt")
                    val remaining = _uiState.value.c2bTransactions.filter { it.id != c2bTransaction.id }
                    val remainingSearch = _uiState.value.c2bSearchResults.filter { it.id != c2bTransaction.id }
                    knownUnlinkedC2BIds = knownUnlinkedC2BIds - c2bTransaction.id
                    C2BNotificationTracker.markIdsRemoved(appContext, listOf(c2bTransaction.id))
                    C2BNotificationTracker.clearPendingOpenPos(appContext)
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        successMessage = "M-Pesa Payment Linked!\nNozzle: ${pump.pumpName} Nozzle ${_uiState.value.selectedNozzle}\nReceipt: $usedReceipt\nAmount: KES ${String.format("%,.0f", c2bTransaction.amount)}\nM-Pesa: ${c2bTransaction.mpesaReceipt}",
                        mpesaReceipt = usedReceipt,
                        salesCount = newSalesCount,
                        selectedC2BTransaction = null,
                        c2bTransactions = remaining,
                        c2bSearchResults = remainingSearch,
                        lastPrintableReceipt = c2bReceiptPayload
                    )
                    generateReceiptNumber(newSalesCount)
                    bumpLiveNozzleReading(pump, _uiState.value.selectedNozzle, litersSold)
                    refreshTankStockForPump(pump, _uiState.value.assignedStationId)
                    loadC2BTransactions()
                    if (print58mmAfter) {
                        trigger58mmPrint(c2bReceiptPayload)
                    }
                } else {
                    throw Exception(result.exceptionOrNull()?.message ?: "Failed to link C2B payment")
                }
            } catch (e: Exception) {
                Log.e(TAG, "C2B link error: ${e.message}")
                val friendly = supabaseApiService.friendlyNetworkError(e)
                val alreadyClaimed = friendly.contains("already linked", ignoreCase = true) ||
                    friendly.contains("already claimed", ignoreCase = true)
                if (alreadyClaimed) {
                    val remaining = _uiState.value.c2bTransactions.filter { it.id != c2bTransaction.id }
                    val remainingSearch = _uiState.value.c2bSearchResults.filter { it.id != c2bTransaction.id }
                    knownUnlinkedC2BIds = knownUnlinkedC2BIds - c2bTransaction.id
                    C2BNotificationTracker.markIdsRemoved(appContext, listOf(c2bTransaction.id))
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        selectedC2BTransaction = null,
                        c2bTransactions = remaining,
                        c2bSearchResults = remainingSearch,
                        error = friendly
                    )
                    loadC2BTransactions(silent = true)
                } else {
                    _uiState.value = _uiState.value.copy(
                        isProcessing = false,
                        error = "Failed to link payment: $friendly"
                    )
                }
            }
        }
    }
    
    /**
     * Refresh C2B transactions
     */
    fun refreshC2BTransactions() {
        loadC2BTransactions()
    }
    
    /**
     * Bulk link ALL unlinked C2B transactions to sales on the current pump
     * Each transaction gets its own sale record with its respective receipt, phone, and details
     */
    fun linkAllC2BTransactions() {
        if (_uiState.value.isProcessing) return
        val pump = _uiState.value.selectedPump
        if (_uiState.value.hasReconcileLockedShift && _uiState.value.pumps.none { it.currentShiftId != null }) {
            _uiState.value = _uiState.value.copy(
                validationError = "Shift sales are locked for handover reconciliation. Tap Reconcile to link >3 min M-Pesa."
            )
            return
        }
        if (pump == null) {
            _uiState.value = _uiState.value.copy(validationError = "Please select a pump")
            return
        }
        val bulkShiftId = pump.shiftIdForNozzle(_uiState.value.selectedNozzle)
        if (bulkShiftId == null) {
            _uiState.value = _uiState.value.copy(validationError = "No active shift for selected pump & nozzle")
            return
        }
        
        val transactions = _uiState.value.c2bTransactions
        if (transactions.isEmpty()) {
            _uiState.value = _uiState.value.copy(validationError = "No unlinked transactions to link")
            return
        }
        
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isProcessing = true, error = null)
            
            var successCount = 0
            var failCount = 0
            var totalLinkedAmount = 0.0
            
            try {
                val baseSeq = supabaseApiService.getLatestSalesCount().getOrNull() ?: _uiState.value.salesCount
                var offset = 0
                for (c2bTransaction in transactions) {
                    try {
                        val shiftId = bulkShiftId
                        offset++
                        val saleIdNo = "RCP-${(baseSeq + offset).toString().padStart(5, '0')}"
                        val currentTime = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).format(java.util.Date())
                        
                        // Calculate liters from amount and price
                        val pricePerLiter = _uiState.value.pricePerLiter
                        val litersSold = if (pricePerLiter > 0) c2bTransaction.amount / pricePerLiter else 0.0
                        
                        val saleRequest = com.energyapp.data.remote.models.CreateSaleRequest(
                            saleIdNo = saleIdNo,
                            pumpShiftId = shiftId,
                            pumpId = pump.pumpId,
                            attendantId = userId,
                            amount = c2bTransaction.amount,
                            customerMobileNo = c2bTransaction.phone ?: "C2B",
                            transactionStatus = "M-PESA",
                            stationId = _uiState.value.assignedStationId,
                            fuelTypeId = pump.fuelTypeId,
                            litersSold = litersSold,
                            pricePerLiter = pricePerLiter,
                            totalAmount = c2bTransaction.amount,
                            paymentMethod = "mpesa",
                            saleTime = currentTime,
                            mpesaReceiptNumber = c2bTransaction.mpesaReceipt
                        )
                        
                        val result = supabaseApiService.createSaleWithC2BPayment(
                            request = saleRequest,
                            c2bTransaction = c2bTransaction,
                            linkedBy = userId
                        )
                        
                        if (result.isSuccess) {
                            successCount++
                            totalLinkedAmount += c2bTransaction.amount
                            Log.d(TAG, "✅ Linked C2B #${c2bTransaction.id}: ${c2bTransaction.mpesaReceipt} (KES ${c2bTransaction.amount})")
                        } else {
                            failCount++
                            Log.e(TAG, "❌ Failed to link C2B #${c2bTransaction.id}: ${result.exceptionOrNull()?.message}")
                        }
                    } catch (e: Exception) {
                        failCount++
                        Log.e(TAG, "❌ Error linking C2B #${c2bTransaction.id}: ${e.message}")
                    }
                }
                
                // Update state
                if (successCount > 0) {
                    PosSoundPlayer.playPaymentLinkedSuccessChime()
                    C2BNotificationTracker.markIdsRemoved(appContext, transactions.map { it.id })
                    C2BNotificationTracker.clearPendingOpenPos(appContext)
                    knownUnlinkedC2BIds = emptySet()
                }
                val message = if (failCount == 0) {
                    "✅ All $successCount payments linked!\nTotal: KES ${String.format("%,.0f", totalLinkedAmount)}"
                } else {
                    "⚠️ Linked $successCount of ${transactions.size} payments.\n$failCount failed."
                }
                
                _uiState.value = _uiState.value.copy(
                    isProcessing = false,
                    successMessage = message,
                    salesCount = _uiState.value.salesCount + successCount,
                    c2bTransactions = emptyList(), // Clear linked transactions
                    selectedC2BTransaction = null
                )
                
                // Reload C2B transactions to get fresh unlinked list
                loadC2BTransactions()
                
                Log.d(TAG, "✅ Bulk link complete: $successCount success, $failCount failed")
                
            } catch (e: Exception) {
                Log.e(TAG, "❌ Bulk link error: ${e.message}")
                _uiState.value = _uiState.value.copy(
                    isProcessing = false,
                    error = "Bulk link failed: ${e.message}"
                )
            }
        }
    }

    // ==================== RECONCILE: Link C2B to Past Shift ====================

    /**
     * Open the reconcile dialog — loads past closed shifts and unlinked C2B transactions.
     */
    fun openReconcileDialog() {
        val stationId = _uiState.value.assignedStationId
        _uiState.value = _uiState.value.copy(
            showReconcileDialog = true,
            isLoadingReconcile = true,
            reconcileError = null,
            reconcileSuccess = null,
            reconcileSelectedC2B = null,
            reconcileSelectedShift = null
        )
        viewModelScope.launch {
            try {
                // Load BOTH Sales-Locked open shifts (unclosed for >3m C2B recon) & past closed / Temp-Closed shifts
                val openShifts = supabaseApiService.getOpenShifts().getOrNull() ?: emptyList()
                val handoverLockedShifts = openShifts.filter {
                    !it.isClosed &&
                        it.isHandoverLocked() &&
                        (it.stationId == null || it.stationId == stationId)
                }
                val closedShifts = supabaseApiService.getPastClosedShiftsForStation(stationId).getOrNull() ?: emptyList()
                val combinedShifts = (handoverLockedShifts + closedShifts)
                    .distinctBy { it.pumpShiftId }
                    .sortedWith(
                        compareByDescending<PumpShiftResponse> { it.attendantId == userId }
                            .thenByDescending { it.isHandoverLocked() }
                            .thenByDescending { it.isTempClosed() }
                            .thenByDescending { it.closingTime ?: it.openingTime }
                    )

                // Bypass the 3-minute expiry window inside Reconcile so >3 min passed C2B & past unlinked sales can be linked cleanly
                // while still filtering out saved Credit Customer payments!
                val c2bResult = supabaseApiService.getUnlinkedC2BTransactions(stationId, null)
                val rawUnlinkedC2B = c2bResult.getOrNull() ?: emptyList()
                val creditors = _uiState.value.creditCustomers.ifEmpty {
                    supabaseApiService.getCreditCustomers().getOrNull()?.also {
                        _uiState.value = _uiState.value.copy(creditCustomers = it)
                    } ?: emptyList()
                }
                val unlinkedC2B = CreditorC2BFilter.filterVisibleForAttendantApk(
                    context = appContext,
                    transactions = rawUnlinkedC2B,
                    creditors = creditors,
                    maxAgeMillis = CreditorC2BFilter.MAX_APK_VISIBILITY_MS,
                    enforceExpiryWindow = false
                )

                val defaultShiftSelection = handoverLockedShifts.firstOrNull { it.attendantId == userId }
                    ?: combinedShifts.firstOrNull { it.attendantId == userId }

                _uiState.value = _uiState.value.copy(
                    reconcilePastShifts = combinedShifts,
                    reconcileUnlinkedC2B = unlinkedC2B,
                    reconcileSelectedShift = defaultShiftSelection,
                    isLoadingReconcile = false
                )
                Log.d(TAG, "📋 Reconcile: ${handoverLockedShifts.size} handover-locked + ${closedShifts.size} closed shifts, ${unlinkedC2B.size} unlinked C2B (including >3m)")
            } catch (e: Exception) {
                Log.e(TAG, "❌ Error loading reconcile data: ${e.message}")
                _uiState.value = _uiState.value.copy(
                    isLoadingReconcile = false,
                    reconcileError = "Failed to load data: ${e.message}"
                )
            }
        }
    }

    fun closeReconcileDialog() {
        _uiState.value = _uiState.value.copy(
            showReconcileDialog = false,
            reconcileSelectedC2B = null,
            reconcileSelectedShift = null,
            reconcileError = null,
            reconcileSuccess = null
        )
    }

    fun selectReconcileC2B(txn: com.energyapp.data.remote.C2BTransactionResponse) {
        _uiState.value = _uiState.value.copy(reconcileSelectedC2B = txn)
    }

    fun selectReconcileShift(shift: PumpShiftResponse) {
        _uiState.value = _uiState.value.copy(reconcileSelectedShift = shift)
    }

    /**
     * Confirm reconciliation: create a sale record on the selected past shift
     * and mark the C2B transaction as linked.
     */
    fun confirmReconcile() {
        val c2b = _uiState.value.reconcileSelectedC2B ?: return
        val shift = _uiState.value.reconcileSelectedShift ?: return
        val userId = _uiState.value.loggedInUserId
        val state = _uiState.value

        _uiState.value = state.copy(isReconciling = true, reconcileError = null)

        viewModelScope.launch {
            try {
                // 1. Find the pump for this shift to get fuel info
                val pump = state.pumps.find { it.pumpId == shift.pumpId }
                val pricePerLiter = shift.fuelPricePerLiter?.takeIf { it > 0.0 }
                    ?: pump?.pricePerLiter?.takeIf { it > 0.0 }
                    ?: state.fuelTypes.firstOrNull()?.pricePerLiter?.takeIf { it > 0.0 }
                    ?: state.pricePerLiter
                val litersSold = if (pricePerLiter > 0) kotlin.math.round((c2b.amount / pricePerLiter) * 1000.0) / 1000.0 else 0.0

                // 2. Create a sale record linked to the handed-over / past shift
                val saleIdNo = "RCN-${System.currentTimeMillis().toString().takeLast(5)}"
                val currentTime = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).apply {
                    timeZone = java.util.TimeZone.getTimeZone("UTC")
                }.format(java.util.Date())

                val saleRequest = CreateSaleRequest(
                    saleIdNo = saleIdNo,
                    pumpShiftId = shift.pumpShiftId,
                    pumpId = shift.pumpId,
                    attendantId = shift.attendantId,
                    amount = c2b.amount,
                    customerMobileNo = c2b.maskedPhone,
                    transactionStatus = "M-PESA",
                    stationId = shift.stationId ?: state.assignedStationId,
                    fuelTypeId = pump?.fuelTypeId,
                    litersSold = litersSold,
                    pricePerLiter = pricePerLiter,
                    totalAmount = c2b.amount,
                    paymentMethod = "mpesa",
                    saleTime = currentTime,
                    mpesaReceiptNumber = c2b.mpesaReceipt
                )

                val saleResult = supabaseApiService.createSaleWithC2BPayment(
                    request = saleRequest,
                    c2bTransaction = c2b,
                    linkedBy = userId
                )

                if (saleResult.isSuccess) {
                    PosSoundPlayer.playPaymentLinkedSuccessChime()
                    C2BNotificationTracker.markIdsRemoved(appContext, listOf(c2b.id))
                    C2BNotificationTracker.clearPendingOpenPos(appContext)
                    knownUnlinkedC2BIds = knownUnlinkedC2BIds - c2b.id
                    // 3. Update the past shift's mpesa_sales total
                    supabaseApiService.addMpesaSalesToShift(shift.pumpShiftId, c2b.amount)

                    // 4. Remove the reconciled C2B from the list
                    val updatedC2B = _uiState.value.reconcileUnlinkedC2B.filter { it.id != c2b.id }
                    _uiState.value = _uiState.value.copy(
                        isReconciling = false,
                        reconcileSelectedC2B = null,
                        reconcileSelectedShift = null,
                        reconcileUnlinkedC2B = updatedC2B,
                        reconcileSuccess = "✅ KES ${String.format("%,.0f", c2b.amount)} from ${c2b.displayPhone} linked to Shift #${shift.pumpShiftId}"
                    )
                    // Also refresh the main C2B list
                    loadC2BTransactions()
                    Log.d(TAG, "✅ Reconciled C2B #${c2b.id} to shift #${shift.pumpShiftId}")
                } else {
                    _uiState.value = _uiState.value.copy(
                        isReconciling = false,
                        reconcileError = "Failed to create sale: ${saleResult.exceptionOrNull()?.message}"
                    )
                }
            } catch (e: Exception) {
                Log.e(TAG, "❌ Reconcile error: ${e.message}")
                _uiState.value = _uiState.value.copy(
                    isReconciling = false,
                    reconcileError = "Error: ${e.message}"
                )
            }
        }
    }

    // ==================== P58E 58mm BLUETOOTH THERMAL PRINTING ====================

    private fun buildFuelReceipt(
        receiptNo: String,
        pump: Pump,
        amount: Double,
        litersSold: Double,
        pricePerLiter: Double,
        paymentMethodLabel: String,
        isCreditSale: Boolean = false,
        isMpesaSale: Boolean = false,
        mpesaReceiptCode: String? = null,
        customerName: String = "Walk-in Customer",
        creditPaidAmount: Double = 0.0,
        todayDebtAmount: Double = 0.0,
        totalOutstandingDebt: Double? = null,
        cashSupplementAmount: Double = 0.0,
        mpesaPaidAmount: Double = 0.0,
        vehicleReg: String = ""
    ): ThermalReceiptData {
        val state = _uiState.value
        val station = cachedStations.firstOrNull { it.stationId == state.assignedStationId }
        val address = listOfNotNull(station?.physicalAddress?.takeIf { it.isNotBlank() }, station?.city?.takeIf { it.isNotBlank() })
            .joinToString(", ")
        val fuelTitle = pump.fuelTypeName.ifBlank { "Fuel" }
        return ThermalReceiptData(
            receiptNumber = receiptNo,
            stationName = state.assignedStationName.ifBlank { station?.stationName ?: "ALPHA ENERGY STATION" },
            stationCode = state.assignedStationCode.ifBlank { station?.stationCode ?: "" },
            stationAddress = address,
            stationPhone = station?.stationPhone?.trim().orEmpty(),
            mpesaTill = state.assignedMpesaTill.ifBlank { state.assignedMpesaShortcode },
            attendantName = state.loggedInUserName.ifBlank { "Attendant #$userId" },
            pumpOrCounterLabel = "${pump.pumpName} Nozzle ${state.selectedNozzle} ($fuelTitle)",
            paymentMethodLabel = paymentMethodLabel,
            isCreditSale = isCreditSale,
            isMpesaSale = isMpesaSale,
            mpesaReceiptCode = mpesaReceiptCode,
            customerName = customerName,
            items = listOf(
                ThermalReceiptLine(
                    name = fuelTitle,
                    quantityText = "${String.format(java.util.Locale.US, "%.2f", litersSold)} L",
                    unitPrice = pricePerLiter,
                    lineTotal = amount
                )
            ),
            totalAmount = amount,
            cashSupplementAmount = cashSupplementAmount,
            mpesaPaidAmount = mpesaPaidAmount,
            creditPaidAmount = creditPaidAmount,
            todayDebtAmount = todayDebtAmount,
            totalOutstandingDebt = totalOutstandingDebt,
            taxCategory = ReceiptTaxCategory.FUEL,
            vehicleReg = vehicleReg,
            qrVerificationUrl = "https://energy-web-app-sage.vercel.app/verify?rcp=${receiptNo}&amt=${String.format(java.util.Locale.US, "%.2f", amount)}"
        )
    }

    fun reprintLastReceipt58mm() {
        val receipt = _uiState.value.lastPrintableReceipt ?: run {
            _uiState.value = _uiState.value.copy(
                printerStatusMessage = "Record or link a sale first, or run Test Print in P58E setup.",
                printerStatusIsError = true
            )
            return
        }
        trigger58mmPrint(receipt)
    }

    private fun trigger58mmPrint(receipt: ThermalReceiptData, overrideAddress: String? = null) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(
                isPrintingReceipt = true,
                printerStatusMessage = "Printing 58mm receipt on P58E...",
                printerStatusIsError = false
            )
            val result = thermalPrinterManager.printReceipt58mm(receipt, overrideAddress)
            if (result.success) {
                _uiState.value = _uiState.value.copy(
                    isPrintingReceipt = false,
                    printerStatusMessage = result.message,
                    printerStatusIsError = false,
                    savedPrinterName = result.printerName ?: thermalPrinterManager.getSavedPrinterName(),
                    pendingPrintAfterSelection = null,
                    showPrinterPickerDialog = false
                )
            } else if (result.needsPermission) {
                _uiState.value = _uiState.value.copy(
                    isPrintingReceipt = false,
                    needsBluetoothPermission = true,
                    pendingPrintAfterSelection = receipt,
                    printerStatusMessage = result.message,
                    printerStatusIsError = true
                )
            } else if (result.needsPrinterSelection) {
                val printers = thermalPrinterManager.getPairedPrinters().getOrElse { emptyList() }
                _uiState.value = _uiState.value.copy(
                    isPrintingReceipt = false,
                    showPrinterPickerDialog = true,
                    pairedPrinters = printers,
                    savedPrinterName = thermalPrinterManager.getSavedPrinterName(),
                    pendingPrintAfterSelection = receipt,
                    printerStatusMessage = result.message,
                    printerStatusIsError = true
                )
            } else {
                _uiState.value = _uiState.value.copy(
                    isPrintingReceipt = false,
                    printerStatusMessage = result.message,
                    printerStatusIsError = true,
                    savedPrinterName = thermalPrinterManager.getSavedPrinterName()
                )
            }
        }
    }

    fun openPrinterPicker() {
        if (!thermalPrinterManager.hasBluetoothPermissions()) {
            _uiState.value = _uiState.value.copy(needsBluetoothPermission = true)
            return
        }
        val printers = thermalPrinterManager.getPairedPrinters().getOrElse { err ->
            _uiState.value = _uiState.value.copy(
                printerStatusMessage = err.message ?: "Unable to read paired printers",
                printerStatusIsError = true,
                pairedPrinters = emptyList(),
                showPrinterPickerDialog = true,
                savedPrinterName = thermalPrinterManager.getSavedPrinterName()
            )
            return
        }
        _uiState.value = _uiState.value.copy(
            showPrinterPickerDialog = true,
            pairedPrinters = printers,
            savedPrinterName = thermalPrinterManager.getSavedPrinterName()
        )
    }

    fun refreshPairedPrinters() {
        if (!thermalPrinterManager.hasBluetoothPermissions()) {
            _uiState.value = _uiState.value.copy(needsBluetoothPermission = true)
            return
        }
        val printers = thermalPrinterManager.getPairedPrinters().getOrElse { emptyList() }
        _uiState.value = _uiState.value.copy(
            pairedPrinters = printers,
            savedPrinterName = thermalPrinterManager.getSavedPrinterName()
        )
    }

    fun closePrinterPicker() {
        _uiState.value = _uiState.value.copy(
            showPrinterPickerDialog = false,
            pendingPrintAfterSelection = null
        )
    }

    fun selectPrinterAndPrint(device: BluetoothPrinterDevice) {
        thermalPrinterManager.savePrinter(device.address, device.name)
        val pending = _uiState.value.pendingPrintAfterSelection
        val refreshed = thermalPrinterManager.getPairedPrinters().getOrElse { _uiState.value.pairedPrinters }
        _uiState.value = _uiState.value.copy(
            savedPrinterName = device.name,
            pairedPrinters = refreshed
        )
        if (pending != null) {
            trigger58mmPrint(pending, device.address)
        } else {
            _uiState.value = _uiState.value.copy(
                printerStatusMessage = "Default P58E printer set: ${device.name}",
                printerStatusIsError = false,
                showPrinterPickerDialog = false
            )
        }
    }

    fun testPrintP58E() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isPrintingReceipt = true)
            val result = thermalPrinterManager.printTest58mm(_uiState.value.assignedStationName)
            _uiState.value = _uiState.value.copy(
                isPrintingReceipt = false,
                printerStatusMessage = result.message,
                printerStatusIsError = !result.success,
                savedPrinterName = result.printerName ?: thermalPrinterManager.getSavedPrinterName()
            )
        }
    }

    fun clearSavedPrinter() {
        thermalPrinterManager.clearSavedPrinter()
        val refreshed = thermalPrinterManager.getPairedPrinters().getOrElse { emptyList() }
        _uiState.value = _uiState.value.copy(
            savedPrinterName = null,
            pairedPrinters = refreshed,
            printerStatusMessage = "Saved printer cleared.",
            printerStatusIsError = false
        )
    }

    fun dismissPrinterStatus() {
        _uiState.value = _uiState.value.copy(printerStatusMessage = null, printerStatusIsError = false)
    }

    fun onBluetoothPermissionResult(granted: Boolean) {
        _uiState.value = _uiState.value.copy(needsBluetoothPermission = false)
        if (granted) {
            val pending = _uiState.value.pendingPrintAfterSelection
            if (pending != null) {
                trigger58mmPrint(pending)
            } else {
                openPrinterPicker()
            }
        } else {
            _uiState.value = _uiState.value.copy(
                pendingPrintAfterSelection = null,
                printerStatusMessage = "Bluetooth permission is required to connect to the P58E 58mm printer.",
                printerStatusIsError = true
            )
        }
    }

    fun requiredBluetoothPermissions(): Array<String> = thermalPrinterManager.requiredBluetoothPermissions()
}