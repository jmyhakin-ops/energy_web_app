package com.energyapp.ui.screens.attendant

import android.content.Context
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.C2BTransactionResponse
import com.energyapp.data.remote.CreditCustomerResponse
import com.energyapp.data.remote.LubricantCartSaleLine
import com.energyapp.data.remote.LubricantResponse
import com.energyapp.data.remote.LubricantSaleResponse
import com.energyapp.data.remote.SupabaseApiService
import com.energyapp.data.remote.models.StationResponse
import com.energyapp.util.BluetoothPrinterDevice
import com.energyapp.util.C2BNotificationTracker
import com.energyapp.util.CreditorC2BFilter
import com.energyapp.util.PosSoundPlayer
import com.energyapp.util.PreferencesManager
import com.energyapp.util.PrinterUiState
import com.energyapp.util.ReceiptTaxCategory
import com.energyapp.util.ThermalPrinterManager
import com.energyapp.util.ThermalReceiptData
import com.energyapp.util.ThermalReceiptLine
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.Locale
import javax.inject.Inject
import kotlin.math.abs
import kotlin.math.round

data class LubricantCartItem(
    val lubricant: LubricantResponse,
    val quantity: Int = 1
) {
    val lineTotal: Double get() = lubricant.sellingPrice * quantity
}

data class PendingC2BReconciliation(
    val transaction: C2BTransactionResponse,
    val cartTotal: Double,
    val mpesaAmount: Double
) {
    val differenceAmount: Double get() = round((cartTotal - mpesaAmount) * 100.0) / 100.0
    val isUnderpayment: Boolean get() = differenceAmount > 0.01
    val isOverpayment: Boolean get() = differenceAmount < -0.01
}

data class LubricantSalesUiState(
    val lubricants: List<LubricantResponse> = emptyList(),
    val cartItems: List<LubricantCartItem> = emptyList(),
    val lastSelectedLubricantId: Int? = null,
    val isCashMode: Boolean = false, // M-Pesa C2B is strictly default
    val isSplitMode: Boolean = false, // Cash First + Remaining M-Pesa C2B Awaiting Link
    val splitCashAmountText: String = "",
    val showHistoryDialog: Boolean = false,
    val searchQuery: String = "",
    val recentSales: List<LubricantSaleResponse> = emptyList(),
    val c2bTransactions: List<C2BTransactionResponse> = emptyList(),
    val selectedC2BTransaction: C2BTransactionResponse? = null,
    val pendingC2BReconciliation: PendingC2BReconciliation? = null,
    val creditCustomers: List<CreditCustomerResponse> = emptyList(),
    val isLoading: Boolean = true,
    val isLoadingC2B: Boolean = false,
    val isProcessing: Boolean = false,
    val c2bError: String? = null,
    val error: String? = null,
    val successMessage: String? = null,
    val lastMpesaReceipt: String? = null,
    val lastSaleRef: String = "",
    val lastPaymentMethod: PaymentMethod = PaymentMethod.MPESA,
    val loggedInUserId: Int = 0,
    val loggedInUserName: String = "",
    val assignedStationId: Int = 1,
    val assignedStationName: String = "",
    val assignedMpesaTill: String = "",
    val assignedMpesaShortcode: String = "",
    val pendingPrintAfterReconcile: Boolean = false,
    val printer: PrinterUiState = PrinterUiState(),
    // Standalone Lubes Credit Sale state
    val showCreditDialog: Boolean = false,
    val creditCustomerName: String = "",
    val selectedCreditCustomerId: Int? = null,
    val creditPaidUpfrontText: String = "",
    val creditUpfrontMethod: String = "cash",
    val creditUpfrontMpesaCode: String = "",
    val creditVehicleReg: String = "",
    val creditDriverOrLpo: String = "",
    val allowOverCreditLimitOverride: Boolean = false,
    // Role guard + C2B remote code/name search beyond 3-min window
    val isAttendantUser: Boolean = true,
    val c2bSearchQuery: String = "",
    val c2bSearchResults: List<C2BTransactionResponse> = emptyList(),
    val isSearchingC2B: Boolean = false,
    val c2bVisibilityWindowMs: Long = CreditorC2BFilter.DEFAULT_APK_VISIBILITY_MS
) {
    val cartTotalAmount: Double get() = cartItems.sumOf { it.lineTotal }
    val cartTotalUnits: Int get() = cartItems.sumOf { it.quantity }
    val splitCashAmountVal: Double get() = splitCashAmountText.trim().toDoubleOrNull() ?: 0.0
    val splitMpesaRemainingVal: Double get() = if (isSplitMode) round(maxOf(0.0, cartTotalAmount - splitCashAmountVal) * 100.0) / 100.0 else 0.0
    val isSplitCashReady: Boolean get() = isSplitMode && cartItems.isNotEmpty() && splitCashAmountVal > 0.0 && splitCashAmountVal < cartTotalAmount - 0.01
}

@HiltViewModel
class LubricantSalesViewModel @Inject constructor(
    @ApplicationContext private val appContext: Context,
    private val supabaseApiService: SupabaseApiService,
    private val preferencesManager: PreferencesManager,
    private val thermalPrinterManager: ThermalPrinterManager
) : ViewModel() {

    private val TAG = "LubricantSalesVM"

    private val _uiState = MutableStateFlow(LubricantSalesUiState())
    val uiState: StateFlow<LubricantSalesUiState> = _uiState.asStateFlow()

    private var userId: Int = 0
    private var pollingJob: Job? = null
    private var c2bSearchJob: Job? = null
    private var hasLoadedC2BOnce = false
    private var knownUnlinkedC2BIds: Set<Int> = emptySet()
    private var cachedStations: List<StationResponse> = emptyList()
    private var lastStationsFetchMs: Long = 0L

    fun setUserInfo(id: Int, name: String) {
        if (userId == id && _uiState.value.lubricants.isNotEmpty()) return
        userId = id
        _uiState.update {
            it.copy(
                loggedInUserId = id,
                loggedInUserName = name
            )
        }
        loadInitialData()
        startC2BPolling()
    }

    private suspend fun getMaxApkVisibilityMs(): Long {
        val now = System.currentTimeMillis()
        if (cachedStations.isEmpty() || now - lastStationsFetchMs > 30_000L) {
            supabaseApiService.getStations().getOrNull()?.let {
                cachedStations = it
                lastStationsFetchMs = now
            }
        }
        return CreditorC2BFilter.resolveVisibilityWindowMillis(
            stations = cachedStations,
            assignedStationId = _uiState.value.assignedStationId
        ).also { windowMs ->
            if (_uiState.value.c2bVisibilityWindowMs != windowMs) {
                _uiState.update { it.copy(c2bVisibilityWindowMs = windowMs) }
            }
        }
    }

    fun onC2BSearchQueryChange(query: String) {
        _uiState.update { it.copy(c2bSearchQuery = query) }
        c2bSearchJob?.cancel()
        val cleanCode = query.trim().replace(Regex("[^A-Za-z0-9_-]"), "").uppercase(Locale.US)
        if (cleanCode.length < 4) {
            _uiState.update { it.copy(c2bSearchResults = emptyList(), isSearchingC2B = false) }
            return
        }
        c2bSearchJob = viewModelScope.launch {
            _uiState.update { it.copy(isSearchingC2B = true) }
            delay(250L)
            try {
                val stIdFilter = _uiState.value.assignedStationId.takeIf { it > 0 }
                val res = supabaseApiService.searchUnlinkedC2BTransactions(query = cleanCode, stationId = stIdFilter)
                val currentCode = _uiState.value.c2bSearchQuery.trim().replace(Regex("[^A-Za-z0-9_-]"), "").uppercase(Locale.US)
                if (currentCode != cleanCode) return@launch
                if (res.isSuccess) {
                    val creditors = _uiState.value.creditCustomers.ifEmpty {
                        supabaseApiService.getCreditCustomers().getOrNull()?.also { list ->
                            _uiState.update { it.copy(creditCustomers = list) }
                        } ?: emptyList()
                    }
                    val maxAgeMs = getMaxApkVisibilityMs()
                    val filtered = CreditorC2BFilter.filterVisibleForAttendantApk(
                        context = appContext,
                        transactions = res.getOrThrow(),
                        creditors = creditors,
                        maxAgeMillis = maxAgeMs,
                        enforceExpiryWindow = false
                    )
                    _uiState.update { it.copy(c2bSearchResults = filtered, isSearchingC2B = false) }
                } else {
                    _uiState.update { it.copy(isSearchingC2B = false) }
                }
            } catch (_: Exception) {
                val currentCode = _uiState.value.c2bSearchQuery.trim().replace(Regex("[^A-Za-z0-9_-]"), "").uppercase(Locale.US)
                if (currentCode == cleanCode) {
                    _uiState.update { it.copy(isSearchingC2B = false) }
                }
            }
        }
    }

    fun loadInitialData() {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isLoading = true,
                    error = null,
                    printer = it.printer.copy(savedPrinterName = thermalPrinterManager.getSavedPrinterName())
                )
            }
            try {
                if (userId > 0) {
                    val assignment = supabaseApiService.getUserStationAssignment(userId).getOrNull()
                    if (assignment != null) {
                        _uiState.update {
                            it.copy(
                                assignedStationId = assignment.stationId,
                                assignedStationName = assignment.stationName,
                                assignedMpesaTill = assignment.mpesaTillNumber?.trim().orEmpty(),
                                assignedMpesaShortcode = assignment.mpesaShortcode?.trim().orEmpty()
                            )
                        }
                    } else {
                        supabaseApiService.getStationById(_uiState.value.assignedStationId).getOrNull()?.let { st ->
                            _uiState.update {
                                it.copy(
                                    assignedMpesaTill = st.mpesaTillNumber?.trim().orEmpty(),
                                    assignedMpesaShortcode = st.mpesaShortcode?.trim().orEmpty()
                                )
                            }
                        }
                    }
                }

                val role = preferencesManager.roleName.first()
                val perms = preferencesManager.userPermissions.first()
                _uiState.update { it.copy(isAttendantUser = CreditorC2BFilter.isAttendantRole(role, perms)) }
                val lubs = supabaseApiService.getLubricants().getOrNull() ?: emptyList()
                val recent = supabaseApiService.getRecentLubricantSales(30).getOrNull() ?: emptyList()
                val lubsById = lubs.associateBy { it.lubricantId }

                _uiState.update { prev ->
                    // Refresh stock snapshots inside any items currently sitting in Cart
                    val syncedCart = prev.cartItems.mapNotNull { item ->
                        val fresh = lubsById[item.lubricant.lubricantId] ?: item.lubricant
                        if (fresh.stockQuantity <= 0) null
                        else item.copy(
                            lubricant = fresh,
                            quantity = item.quantity.coerceIn(1, fresh.stockQuantity)
                        )
                    }
                    prev.copy(
                        lubricants = lubs,
                        cartItems = syncedCart,
                        recentSales = recent,
                        isLoading = false
                    )
                }
                // Sync Web VAT/Tax & KRA PIN settings for accurate thermal receipts
                supabaseApiService.fetchStationTaxSettings(_uiState.value.assignedStationId)?.let { remoteTax ->
                    thermalPrinterManager.syncFromRemoteTaxSettings(remoteTax)
                }
                supabaseApiService.getCreditCustomers().getOrNull()?.let { custs ->
                    _uiState.update { it.copy(creditCustomers = custs) }
                }
                loadC2BTransactions()
            } catch (e: Exception) {
                Log.e(TAG, "Error loading lubricants: ${e.message}")
                _uiState.update { it.copy(isLoading = false, error = "Failed to load lubricants: ${e.message}") }
            }
        }
    }

    fun loadC2BTransactions(silent: Boolean = false) {
        viewModelScope.launch {
            if (!silent) {
                _uiState.update { it.copy(isLoadingC2B = true, c2bError = null) }
            }
            try {
                val stIdFilter = _uiState.value.assignedStationId.takeIf { it > 0 }
                val result = supabaseApiService.getUnlinkedC2BTransactions(stationId = stIdFilter)
                if (result.isSuccess) {
                    val rawTxs = result.getOrThrow()
                    val creditors = _uiState.value.creditCustomers.ifEmpty {
                        supabaseApiService.getCreditCustomers().getOrNull()?.also { list ->
                            _uiState.update { it.copy(creditCustomers = list) }
                        } ?: emptyList()
                    }
                    val maxAgeMs = getMaxApkVisibilityMs()
                    val role = preferencesManager.roleName.first()
                    val perms = preferencesManager.userPermissions.first()
                    val enforceExpiry = CreditorC2BFilter.isAttendantRole(role, perms)
                    val visibleTxs = CreditorC2BFilter.filterVisibleForAttendantApk(
                        context = appContext,
                        transactions = rawTxs,
                        creditors = creditors,
                        maxAgeMillis = maxAgeMs,
                        enforceExpiryWindow = enforceExpiry
                    )
                    val newIds = visibleTxs.map { it.id }.toSet()
                    if (hasLoadedC2BOnce && (newIds - knownUnlinkedC2BIds).isNotEmpty()) {
                        PosSoundPlayer.playNewUnlinkedTransactionChime()
                    }
                    hasLoadedC2BOnce = true
                    knownUnlinkedC2BIds = newIds

                    _uiState.update { state ->
                        val refreshedSelected = state.selectedC2BTransaction?.let { sel ->
                            visibleTxs.find { it.id == sel.id }
                                ?: state.c2bSearchResults.find { it.id == sel.id }
                        }
                        state.copy(
                            c2bTransactions = visibleTxs,
                            selectedC2BTransaction = refreshedSelected,
                            isLoadingC2B = false,
                            c2bError = null
                        )
                    }
                } else if (!silent) {
                    _uiState.update {
                        it.copy(
                            isLoadingC2B = false,
                            c2bError = result.exceptionOrNull()?.message ?: "Failed to load M-Pesa Till queue"
                        )
                    }
                }
            } catch (e: Exception) {
                if (!silent) {
                    _uiState.update { it.copy(isLoadingC2B = false, c2bError = e.message) }
                }
            }
        }
    }

    private fun startC2BPolling() {
        pollingJob?.cancel()
        pollingJob = viewModelScope.launch {
            while (true) {
                delay(10_000L)
                loadC2BTransactions(silent = true)
            }
        }
    }

    override fun onCleared() {
        pollingJob?.cancel()
        super.onCleared()
    }

    fun updateSearchQuery(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
    }

    fun setPaymentMode(cashMode: Boolean) {
        _uiState.update { it.copy(isCashMode = cashMode, isSplitMode = false, error = null) }
    }

    fun setSplitMode(enabled: Boolean) {
        _uiState.update {
            it.copy(
                isSplitMode = enabled,
                isCashMode = false,
                splitCashAmountText = if (enabled) it.splitCashAmountText else "",
                selectedC2BTransaction = null,
                pendingC2BReconciliation = null,
                error = null
            )
        }
    }

    fun onSplitCashAmountChange(cashStr: String) {
        val cleaned = cashStr.filter { it.isDigit() || it == '.' }
        _uiState.update { it.copy(splitCashAmountText = cleaned, error = null) }
    }

    fun setShowHistoryDialog(show: Boolean) {
        _uiState.update { it.copy(showHistoryDialog = show) }
    }

    /**
     * Tapping a Lubricant card adds it to the Cart (or increments qty if already in Cart).
     * Allows mixing multiple different lubricants in the same transaction.
     */
    fun addOrIncrementLubricant(lub: LubricantResponse) {
        if (lub.stockQuantity <= 0) {
            _uiState.update { it.copy(error = "${lub.lubricantName} is out of stock") }
            return
        }
        _uiState.update { prev ->
            val idx = prev.cartItems.indexOfFirst { it.lubricant.lubricantId == lub.lubricantId }
            val nextCart = if (idx >= 0) {
                val existing = prev.cartItems[idx]
                if (existing.quantity >= lub.stockQuantity) {
                    return@update prev.copy(
                        lastSelectedLubricantId = lub.lubricantId,
                        error = "Only ${lub.stockQuantity} unit(s) of ${lub.lubricantName} in stock"
                    )
                }
                prev.cartItems.toMutableList().apply {
                    this[idx] = existing.copy(lubricant = lub, quantity = existing.quantity + 1)
                }
            } else {
                prev.cartItems + LubricantCartItem(lubricant = lub, quantity = 1)
            }
            prev.copy(
                cartItems = nextCart,
                lastSelectedLubricantId = lub.lubricantId,
                error = null
            )
        }
    }

    fun incrementCartItem(lubricantId: Int) {
        _uiState.update { prev ->
            val idx = prev.cartItems.indexOfFirst { it.lubricant.lubricantId == lubricantId }
            if (idx < 0) return@update prev
            val item = prev.cartItems[idx]
            if (item.quantity >= item.lubricant.stockQuantity) {
                return@update prev.copy(error = "Only ${item.lubricant.stockQuantity} unit(s) left in stock")
            }
            val next = prev.cartItems.toMutableList().apply {
                this[idx] = item.copy(quantity = item.quantity + 1)
            }
            prev.copy(cartItems = next, error = null)
        }
    }

    fun decrementCartItem(lubricantId: Int) {
        _uiState.update { prev ->
            val idx = prev.cartItems.indexOfFirst { it.lubricant.lubricantId == lubricantId }
            if (idx < 0) return@update prev
            val item = prev.cartItems[idx]
            val next = if (item.quantity <= 1) {
                prev.cartItems.filterNot { it.lubricant.lubricantId == lubricantId }
            } else {
                prev.cartItems.toMutableList().apply {
                    this[idx] = item.copy(quantity = item.quantity - 1)
                }
            }
            prev.copy(cartItems = next, error = null)
        }
    }

    fun removeCartItem(lubricantId: Int) {
        _uiState.update { prev ->
            prev.copy(
                cartItems = prev.cartItems.filterNot { it.lubricant.lubricantId == lubricantId },
                error = null
            )
        }
    }

    fun clearCart() {
        _uiState.update { it.copy(cartItems = emptyList(), error = null) }
    }

    /**
     * One-tap M-Pesa C2B linking for the active Lubricant Cart (supports 1 or multiple SKUs).
     */
    fun selectC2BTransaction(tx: C2BTransactionResponse?, print58mmAfter: Boolean = false) {
        if (tx == null) {
            _uiState.update { it.copy(selectedC2BTransaction = null, pendingC2BReconciliation = null, pendingPrintAfterReconcile = false) }
            return
        }
        tryLinkOrPromptReconciliation(tx, print58mmAfter)
    }

    fun selectAndPrintC2BTransaction(tx: C2BTransactionResponse) {
        tryLinkOrPromptReconciliation(tx, print58mmAfter = true)
    }

    fun linkC2BPaymentToCart(print58mmAfter: Boolean = false) {
        val state = _uiState.value
        val c2b = state.selectedC2BTransaction ?: run {
            if (state.isSplitMode) {
                if (state.cartItems.isEmpty()) {
                    _uiState.update { it.copy(error = "Add lubricant items to the Cart first") }
                } else if (!state.isSplitCashReady) {
                    _uiState.update {
                        it.copy(error = "Enter Cash Received First (less than Cart Total KES ${String.format(Locale.US, "%,.0f", state.cartTotalAmount)}) before linking remaining M-Pesa.")
                    }
                } else {
                    _uiState.update {
                        it.copy(error = "Awaiting M-Pesa C2B link for remaining KES ${String.format(Locale.US, "%,.0f", state.splitMpesaRemainingVal)} — tap LINK on that M-Pesa payment above before saving.")
                    }
                }
                return
            }
            _uiState.update {
                it.copy(error = "M-Pesa C2B is default: tap LINK on an M-Pesa Till payment above to pay, or switch toggle to Cash Sale")
            }
            return
        }
        tryLinkOrPromptReconciliation(c2b, print58mmAfter)
    }

    private fun tryLinkOrPromptReconciliation(c2b: C2BTransactionResponse, print58mmAfter: Boolean) {
        val state = _uiState.value
        if (state.isProcessing) {
            Log.d(TAG, "⚠️ Ignoring duplicate tryLinkOrPromptReconciliation tap while processing")
            return
        }
        if (state.cartItems.isEmpty()) {
            _uiState.update {
                it.copy(error = "Tap one or more lubricant cards below to add them to the Cart before linking M-Pesa")
            }
            return
        }
        if (state.isSplitMode) {
            val cartTotal = state.cartTotalAmount
            val cashVal = state.splitCashAmountVal
            if (cashVal <= 0.0 || cashVal >= cartTotal - 0.01) {
                _uiState.update {
                    it.copy(error = "Enter partial Cash received first (less than Cart KES ${String.format(Locale.US, "%,.0f", cartTotal)}) before linking remaining M-Pesa.")
                }
                return
            }
            val expectedMpesa = state.splitMpesaRemainingVal
            if (abs(c2b.amount - expectedMpesa) > 1.0) {
                _uiState.update {
                    it.copy(error = "Split Mismatch: Cash is KES ${String.format(Locale.US, "%,.0f", cashVal)}, so remaining M-Pesa awaiting link is KES ${String.format(Locale.US, "%,.0f", expectedMpesa)} — tapped M-Pesa payment is KES ${String.format(Locale.US, "%,.0f", c2b.amount)}.")
                }
                return
            }
            _uiState.update {
                it.copy(
                    selectedC2BTransaction = c2b,
                    pendingC2BReconciliation = null,
                    pendingPrintAfterReconcile = false,
                    error = null
                )
            }
            submitCartSale(
                paymentMethod = "mpesa",
                c2b = c2b,
                includeCashSplitBalance = true,
                print58mmAfter = print58mmAfter
            )
            return
        }
        val cartTotal = state.cartTotalAmount
        if (abs(c2b.amount - cartTotal) < 0.01) {
            _uiState.update {
                it.copy(
                    selectedC2BTransaction = c2b,
                    pendingC2BReconciliation = null,
                    pendingPrintAfterReconcile = false,
                    error = null
                )
            }
            submitCartSale(
                paymentMethod = "mpesa",
                c2b = c2b,
                includeCashSplitBalance = false,
                print58mmAfter = print58mmAfter
            )
        } else {
            _uiState.update {
                it.copy(
                    selectedC2BTransaction = c2b,
                    pendingC2BReconciliation = PendingC2BReconciliation(
                        transaction = c2b,
                        cartTotal = cartTotal,
                        mpesaAmount = c2b.amount
                    ),
                    pendingPrintAfterReconcile = print58mmAfter,
                    error = null
                )
            }
        }
    }

    fun confirmSplitMpesaPlusCash() {
        if (_uiState.value.isProcessing) return
        val pending = _uiState.value.pendingC2BReconciliation ?: return
        val printAfter = _uiState.value.pendingPrintAfterReconcile
        if (!pending.isUnderpayment) {
            dismissPendingC2BReconciliation()
            return
        }
        _uiState.update { it.copy(pendingC2BReconciliation = null, pendingPrintAfterReconcile = false) }
        submitCartSale(
            paymentMethod = "mpesa",
            c2b = pending.transaction,
            includeCashSplitBalance = true,
            print58mmAfter = printAfter
        )
    }

    fun dismissPendingC2BReconciliation() {
        _uiState.update {
            it.copy(
                pendingC2BReconciliation = null,
                selectedC2BTransaction = null,
                pendingPrintAfterReconcile = false
            )
        }
    }

    fun recordCashCartSale(print58mmAfter: Boolean = false) {
        val state = _uiState.value
        if (state.isProcessing) return
        if (state.isSplitMode) {
            linkC2BPaymentToCart(print58mmAfter)
            return
        }
        if (!state.isCashMode) {
            _uiState.update {
                it.copy(error = "M-Pesa C2B is default: tap LINK on an M-Pesa Till payment above, or switch toggle to Cash Sale")
            }
            return
        }
        submitCartSale(
            paymentMethod = "cash",
            c2b = null,
            includeCashSplitBalance = false,
            print58mmAfter = print58mmAfter
        )
    }

    // ==================== STANDALONE CREDIT SALE (LUBRICANTS) ====================

    fun openCreditDialog() {
        if (_uiState.value.cartItems.isEmpty()) {
            _uiState.update { it.copy(error = "Add lubricant items to the Cart first before recording Credit Sale.") }
            return
        }
        _uiState.update {
            it.copy(
                showCreditDialog = true,
                creditPaidUpfrontText = "",
                creditUpfrontMpesaCode = "",
                creditVehicleReg = "",
                creditDriverOrLpo = "",
                allowOverCreditLimitOverride = false,
                error = null
            )
        }
        viewModelScope.launch {
            supabaseApiService.getCreditCustomers().getOrNull()?.let { custs ->
                _uiState.update { it.copy(creditCustomers = custs) }
            }
        }
    }

    fun dismissCreditDialog() {
        _uiState.update { it.copy(showCreditDialog = false) }
    }

    fun onCreditCustomerNameChange(name: String) {
        _uiState.update { it.copy(creditCustomerName = name, selectedCreditCustomerId = null) }
    }

    fun selectCreditCustomer(customer: CreditCustomerResponse) {
        _uiState.update {
            it.copy(
                creditCustomerName = customer.customerName,
                selectedCreditCustomerId = customer.creditCustomerId
            )
        }
    }

    fun onCreditPaidUpfrontChange(v: String) = _uiState.update { it.copy(creditPaidUpfrontText = v) }
    fun onCreditUpfrontMethodChange(m: String) = _uiState.update { it.copy(creditUpfrontMethod = m) }
    fun onCreditUpfrontMpesaCodeChange(c: String) = _uiState.update { it.copy(creditUpfrontMpesaCode = c.uppercase(Locale.US)) }
    fun onCreditVehicleRegChange(r: String) = _uiState.update { it.copy(creditVehicleReg = r.uppercase(Locale.US)) }
    fun onCreditDriverOrLpoChange(v: String) = _uiState.update { it.copy(creditDriverOrLpo = v) }
    fun toggleAllowOverCreditLimit(allow: Boolean) = _uiState.update { it.copy(allowOverCreditLimitOverride = allow) }

    fun recordCreditCartSale(print58mmAfter: Boolean = false) {
        val state = _uiState.value
        if (state.isProcessing) return
        if (state.cartItems.isEmpty()) {
            _uiState.update { it.copy(showCreditDialog = false, error = "Cart is empty.") }
            return
        }
        val custName = state.creditCustomerName.trim()
        if (custName.isEmpty()) {
            _uiState.update { it.copy(error = "Select or enter a credit customer name.") }
            return
        }
        val grossTotal = state.cartTotalAmount
        val paidUpfront = (state.creditPaidUpfrontText.trim().toDoubleOrNull() ?: 0.0).coerceIn(0.0, grossTotal)
        val upfrontMethod = state.creditUpfrontMethod
        val upfrontCode = state.creditUpfrontMpesaCode.trim().takeIf { it.isNotBlank() }
        if (paidUpfront > 0.01 && upfrontMethod == "mpesa" && (upfrontCode?.length ?: 0) < 4) {
            _uiState.update { it.copy(error = "Enter upfront M-Pesa code (min 4 characters).") }
            return
        }
        val netDebt = maxOf(0.0, round((grossTotal - paidUpfront) * 100.0) / 100.0)
        val selCust = state.creditCustomers.find { it.creditCustomerId == state.selectedCreditCustomerId }
        val limit = selCust?.creditLimit ?: 0.0
        val curBal = selCust?.outstandingBalance ?: 0.0
        if (limit > 0.0 && netDebt > 0.01 && curBal + netDebt > limit + 0.01 && !state.allowOverCreditLimitOverride) {
            val errMsg = if (state.isAttendantUser) {
                "This credit sale requires manager approval."
            } else {
                "Credit limit exceeded. Collect more upfront or approve Manager Override."
            }
            _uiState.update { it.copy(error = errMsg) }
            return
        }

        val vehicleReg = state.creditVehicleReg.trim().takeIf { it.isNotBlank() }
        val driverOrLpo = state.creditDriverOrLpo.trim().takeIf { it.isNotBlank() }
        val customerTag = buildString {
            append("CR:${custName.take(18)}")
            if (!vehicleReg.isNullOrBlank()) append("|${vehicleReg.take(10)}")
        }
        val saleLines = state.cartItems.map { item ->
            LubricantCartSaleLine(
                lubricant = item.lubricant,
                quantity = item.quantity,
                lineTotalAmount = round(item.lineTotal * 100.0) / 100.0,
                paymentMethod = "credit",
                mpesaReceipt = customerTag,
                deductStockUnits = item.quantity
            )
        }
        val summaryNames = state.cartItems.joinToString(", ") { "${it.quantity}× ${it.lubricant.lubricantName}" }

        viewModelScope.launch {
            _uiState.update { it.copy(isProcessing = true, showCreditDialog = false, error = null) }
            val result = supabaseApiService.recordLubricantCartSale(
                lines = saleLines,
                paymentMethod = "credit",
                stationId = state.assignedStationId,
                attendantId = state.loggedInUserId,
                c2bTransaction = null,
                markC2BLinked = false
            )
            if (result.isSuccess) {
                val outcome = result.getOrThrow()
                val saleRef = "LUBE-CR${outcome.firstSaleId ?: System.currentTimeMillis().toString().takeLast(4)}"
                val debtRes = supabaseApiService.addCreditSaleDebt(
                    customerId = state.selectedCreditCustomerId,
                    customerIdentifier = custName,
                    amountAdded = netDebt,
                    paidUpfront = paidUpfront,
                    upfrontMethod = upfrontMethod,
                    upfrontReference = upfrontCode,
                    receiptNo = saleRef,
                    vehicleReg = vehicleReg,
                    driverOrLpo = driverOrLpo,
                    receivedByName = state.loggedInUserName.ifBlank { "Attendant #${state.loggedInUserId}" }
                )
                val updatedBalance = debtRes.getOrNull()
                PosSoundPlayer.playPaymentLinkedSuccessChime()

                val stockSummary = outcome.updatedStockByLubricantId.entries.joinToString(" · ") { (id, stock) ->
                    val code = state.cartItems.find { it.lubricant.lubricantId == id }?.lubricant?.lubricantCode ?: "#$id"
                    "$code: $stock left"
                }
                val station = cachedStations.firstOrNull { it.stationId == state.assignedStationId }
                val address = listOfNotNull(station?.physicalAddress?.takeIf { it.isNotBlank() }, station?.city?.takeIf { it.isNotBlank() })
                    .joinToString(", ")
                val receiptPayload = ThermalReceiptData(
                    receiptNumber = saleRef,
                    stationName = state.assignedStationName.ifBlank { station?.stationName ?: "ALPHA ENERGY STATION" },
                    stationCode = station?.stationCode.orEmpty(),
                    stationAddress = address,
                    stationPhone = station?.stationPhone?.trim().orEmpty(),
                    mpesaTill = state.assignedMpesaTill.ifBlank { state.assignedMpesaShortcode },
                    attendantName = state.loggedInUserName.ifBlank { "Attendant #${state.loggedInUserId}" },
                    pumpOrCounterLabel = "Lubricants Counter",
                    paymentMethodLabel = if (paidUpfront > 0.01) "CREDIT (${upfrontMethod.uppercase(Locale.US)} PARTIAL)" else "CREDIT SALE",
                    isCreditSale = true,
                    mpesaReceiptCode = if (paidUpfront > 0.01 && upfrontMethod == "mpesa") upfrontCode else null,
                    customerName = custName,
                    items = state.cartItems.map { item ->
                        ThermalReceiptLine(
                            name = item.lubricant.lubricantName,
                            quantityText = "${item.quantity}x",
                            unitPrice = item.lubricant.sellingPrice,
                            lineTotal = item.lineTotal
                        )
                    },
                    totalAmount = grossTotal,
                    creditPaidAmount = paidUpfront,
                    todayDebtAmount = netDebt,
                    totalOutstandingDebt = if (state.isAttendantUser) null else updatedBalance,
                    taxCategory = ReceiptTaxCategory.LUBES,
                    vehicleReg = vehicleReg.orEmpty(),
                    qrVerificationUrl = "https://energy-web-app-sage.vercel.app/verify?rcp=${saleRef}&amt=${String.format(Locale.US, "%.2f", grossTotal)}"
                )
                val msg = buildString {
                    append("Lubricants Credit Sale Recorded!\nCustomer: $custName\n$summaryNames\nTotal: KES ${String.format(Locale.US, "%,.0f", grossTotal)}")
                    if (paidUpfront > 0.01) append("\nPaid Upfront ($upfrontMethod): KES ${String.format(Locale.US, "%,.0f", paidUpfront)} • Debt: KES ${String.format(Locale.US, "%,.0f", netDebt)}")
                    if (!state.isAttendantUser && updatedBalance != null) append("\nUpdated Balance: KES ${String.format(Locale.US, "%,.2f", updatedBalance)}")
                    append("\n$stockSummary")
                }
                _uiState.update { prev ->
                    val patchedLubricants = prev.lubricants.map { lub ->
                        outcome.updatedStockByLubricantId[lub.lubricantId]?.let { lub.copy(stockQuantity = it) } ?: lub
                    }
                    prev.copy(
                        isProcessing = false,
                        lubricants = patchedLubricants,
                        cartItems = emptyList(),
                        creditPaidUpfrontText = "",
                        creditUpfrontMpesaCode = "",
                        creditVehicleReg = "",
                        creditDriverOrLpo = "",
                        allowOverCreditLimitOverride = false,
                        successMessage = msg,
                        lastMpesaReceipt = saleRef,
                        lastSaleRef = saleRef,
                        lastPaymentMethod = PaymentMethod.CREDIT,
                        printer = prev.printer.copy(lastPrintableReceipt = receiptPayload)
                    )
                }
                if (print58mmAfter) trigger58mmPrint(receiptPayload)
                loadInitialData()
            } else {
                _uiState.update {
                    it.copy(
                        isProcessing = false,
                        error = supabaseApiService.friendlyNetworkError(result.exceptionOrNull())
                    )
                }
            }
        }
    }

    private fun allocateCartLines(
        items: List<LubricantCartItem>,
        c2b: C2BTransactionResponse?,
        includeCashSplitBalance: Boolean
    ): List<LubricantCartSaleLine> {
        if (c2b == null) {
            return items.map {
                LubricantCartSaleLine(
                    lubricant = it.lubricant,
                    quantity = it.quantity,
                    lineTotalAmount = it.lineTotal,
                    paymentMethod = "cash",
                    mpesaReceipt = null,
                    deductStockUnits = it.quantity
                )
            }
        }

        if (!includeCashSplitBalance) {
            return items.map {
                LubricantCartSaleLine(
                    lubricant = it.lubricant,
                    quantity = it.quantity,
                    lineTotalAmount = it.lineTotal,
                    paymentMethod = "mpesa",
                    mpesaReceipt = c2b.mpesaReceipt,
                    deductStockUnits = it.quantity
                )
            }
        }

        // Waterfall allocation across cart SKUs: M-Pesa covers up to c2b.amount, remaining difference posts explicitly as Cash
        val lines = mutableListOf<LubricantCartSaleLine>()
        var mpesaRemaining = round(c2b.amount * 100.0) / 100.0
        for (item in items) {
            val lineTotal = round(item.lineTotal * 100.0) / 100.0
            val mpesaPart = round(minOf(lineTotal, mpesaRemaining) * 100.0) / 100.0
            val cashPart = round((lineTotal - mpesaPart) * 100.0) / 100.0
            mpesaRemaining = round((mpesaRemaining - mpesaPart) * 100.0) / 100.0

            val hasMpesaLeg = mpesaPart > 0.009
            if (hasMpesaLeg) {
                lines += LubricantCartSaleLine(
                    lubricant = item.lubricant,
                    quantity = item.quantity,
                    lineTotalAmount = mpesaPart,
                    paymentMethod = "mpesa",
                    mpesaReceipt = c2b.mpesaReceipt,
                    deductStockUnits = item.quantity
                )
            }
            if (cashPart > 0.009) {
                // Avoid double-counting unit quantity/stock when the same item was already recorded under M-Pesa leg
                val cashQty = if (hasMpesaLeg) 0 else item.quantity
                lines += LubricantCartSaleLine(
                    lubricant = item.lubricant,
                    quantity = cashQty,
                    lineTotalAmount = cashPart,
                    paymentMethod = "cash",
                    mpesaReceipt = null,
                    deductStockUnits = cashQty
                )
            }
        }
        return lines
    }

    private fun submitCartSale(
        paymentMethod: String,
        c2b: C2BTransactionResponse?,
        includeCashSplitBalance: Boolean,
        print58mmAfter: Boolean = false
    ) {
        val state = _uiState.value
        if (state.isProcessing) {
            Log.d(TAG, "⚠️ Ignoring duplicate submitCartSale tap while already processing")
            return
        }
        if (state.cartItems.isEmpty()) {
            _uiState.update { it.copy(error = "Cart is empty. Tap lubricant product cards to add items.") }
            return
        }
        for (item in state.cartItems) {
            if (item.lubricant.stockQuantity < item.quantity) {
                _uiState.update {
                    it.copy(error = "Only ${item.lubricant.stockQuantity} left for ${item.lubricant.lubricantName}")
                }
                return
            }
        }

        val saleLines = allocateCartLines(state.cartItems, c2b, includeCashSplitBalance)
        val totalSoldAmount = state.cartTotalAmount
        val cashBalanceAmount = if (c2b != null && includeCashSplitBalance) {
            maxOf(0.0, round((totalSoldAmount - c2b.amount) * 100.0) / 100.0)
        } else 0.0
        val summaryNames = state.cartItems.joinToString(", ") { "${it.quantity}× ${it.lubricant.lubricantName}" }
        val pMethodEnum = if (c2b != null) PaymentMethod.MPESA else PaymentMethod.CASH

        viewModelScope.launch {
            _uiState.update { it.copy(isProcessing = true, error = null) }
            val result = supabaseApiService.recordLubricantCartSale(
                lines = saleLines,
                paymentMethod = paymentMethod,
                stationId = state.assignedStationId,
                attendantId = state.loggedInUserId,
                c2bTransaction = c2b
            )
            if (result.isSuccess) {
                val outcome = result.getOrThrow()
                PosSoundPlayer.playPaymentLinkedSuccessChime()
                if (c2b != null) {
                    C2BNotificationTracker.markIdsRemoved(appContext, listOf(c2b.id))
                    knownUnlinkedC2BIds = knownUnlinkedC2BIds - c2b.id
                }
                val stockSummary = outcome.updatedStockByLubricantId.entries.joinToString(" · ") { (id, stock) ->
                    val code = state.cartItems.find { it.lubricant.lubricantId == id }?.lubricant?.lubricantCode ?: "#$id"
                    "$code: $stock left"
                }
                val saleRef = "LUBE-${outcome.firstSaleId ?: System.currentTimeMillis().toString().takeLast(4)}"
                val station = cachedStations.firstOrNull { it.stationId == state.assignedStationId }
                val address = listOfNotNull(station?.physicalAddress?.takeIf { it.isNotBlank() }, station?.city?.takeIf { it.isNotBlank() })
                    .joinToString(", ")
                val receiptPayload = ThermalReceiptData(
                    receiptNumber = saleRef,
                    stationName = state.assignedStationName.ifBlank { station?.stationName ?: "ALPHA ENERGY STATION" },
                    stationCode = station?.stationCode.orEmpty(),
                    stationAddress = address,
                    stationPhone = station?.stationPhone?.trim().orEmpty(),
                    mpesaTill = state.assignedMpesaTill.ifBlank { state.assignedMpesaShortcode },
                    attendantName = state.loggedInUserName.ifBlank { "Attendant #${state.loggedInUserId}" },
                    pumpOrCounterLabel = "Lubricants Counter",
                    paymentMethodLabel = when {
                        c2b != null && includeCashSplitBalance -> "M-PESA + CASH"
                        c2b != null -> "M-PESA (C2B)"
                        else -> "CASH"
                    },
                    isMpesaSale = c2b != null,
                    mpesaReceiptCode = c2b?.mpesaReceipt,
                    customerName = c2b?.customerName?.takeIf { it.isNotBlank() } ?: c2b?.maskedPhone ?: "Walk-in Customer",
                    items = state.cartItems.map { item ->
                        ThermalReceiptLine(
                            name = item.lubricant.lubricantName,
                            quantityText = "${item.quantity}x",
                            unitPrice = item.lubricant.sellingPrice,
                            lineTotal = item.lineTotal
                        )
                    },
                    totalAmount = totalSoldAmount,
                    cashSupplementAmount = cashBalanceAmount,
                    mpesaPaidAmount = c2b?.amount ?: 0.0,
                    taxCategory = ReceiptTaxCategory.LUBES,
                    qrVerificationUrl = "https://energy-web-app-sage.vercel.app/verify?rcp=${saleRef}&amt=${String.format(Locale.US, "%.2f", totalSoldAmount)}"
                )
                val msg = when {
                    c2b != null && includeCashSplitBalance ->
                        "Split M-Pesa + Cash Recorded!\n$summaryNames\nM-Pesa: KES ${String.format(Locale.US, "%,.0f", c2b.amount)} (${c2b.mpesaReceipt})\nCash Balance: KES ${String.format(Locale.US, "%,.0f", cashBalanceAmount)}\nCart Total: KES ${String.format(Locale.US, "%,.0f", totalSoldAmount)}\n$stockSummary"
                    c2b != null ->
                        "M-Pesa Linked to Lubes Cart!\n$summaryNames\nKES ${String.format(Locale.US, "%,.0f", totalSoldAmount)} • ${c2b.mpesaReceipt}\n$stockSummary"
                    else ->
                        "Cash Lubes Cart Recorded!\n$summaryNames\nKES ${String.format(Locale.US, "%,.0f", totalSoldAmount)}\n$stockSummary"
                }
                _uiState.update { prev ->
                    val patchedLubricants = prev.lubricants.map { lub ->
                        val nextStock = outcome.updatedStockByLubricantId[lub.lubricantId]
                        if (nextStock != null) lub.copy(stockQuantity = nextStock) else lub
                    }
                    val claimedId = c2b?.id
                    prev.copy(
                        isProcessing = false,
                        lubricants = patchedLubricants,
                        cartItems = emptyList(),
                        selectedC2BTransaction = null,
                        c2bTransactions = if (claimedId != null) prev.c2bTransactions.filter { it.id != claimedId } else prev.c2bTransactions,
                        c2bSearchResults = if (claimedId != null) prev.c2bSearchResults.filter { it.id != claimedId } else prev.c2bSearchResults,
                        pendingC2BReconciliation = null,
                        pendingPrintAfterReconcile = false,
                        isCashMode = false, // Always revert to M-Pesa C2B default after checkout
                        isSplitMode = false,
                        splitCashAmountText = "",
                        successMessage = msg,
                        lastMpesaReceipt = c2b?.mpesaReceipt,
                        lastSaleRef = saleRef,
                        lastPaymentMethod = pMethodEnum,
                        printer = prev.printer.copy(lastPrintableReceipt = receiptPayload)
                    )
                }
                if (print58mmAfter) {
                    trigger58mmPrint(receiptPayload)
                }
                loadInitialData()
            } else {
                val rawErr = result.exceptionOrNull()?.message.orEmpty()
                val friendlyErr = if (rawErr.contains("already", ignoreCase = true)) {
                    rawErr
                } else {
                    supabaseApiService.friendlyNetworkError(result.exceptionOrNull())
                }
                val wasAlreadyClaimed = rawErr.contains("already linked", ignoreCase = true) ||
                    rawErr.contains("already claimed", ignoreCase = true)
                _uiState.update {
                    val claimedId = c2b?.id
                    it.copy(
                        isProcessing = false,
                        selectedC2BTransaction = if (wasAlreadyClaimed) null else it.selectedC2BTransaction,
                        c2bSearchResults = if (wasAlreadyClaimed && claimedId != null) it.c2bSearchResults.filter { tx -> tx.id != claimedId } else it.c2bSearchResults,
                        error = friendlyErr
                    )
                }
                if (wasAlreadyClaimed) {
                    loadC2BTransactions(silent = true)
                }
            }
        }
    }

    fun clearMessages() {
        _uiState.update { it.copy(error = null, successMessage = null) }
    }

    // ==================== P58E 58mm PRINTING ====================

    fun requiredBluetoothPermissions(): Array<String> = thermalPrinterManager.requiredBluetoothPermissions()

    fun reprintLastReceipt58mm() {
        val receipt = _uiState.value.printer.lastPrintableReceipt ?: return
        trigger58mmPrint(receipt)
    }

    private fun trigger58mmPrint(receipt: ThermalReceiptData, overrideAddress: String? = null) {
        viewModelScope.launch {
            _uiState.update { it.copy(printer = it.printer.copy(isPrintingReceipt = true, statusMessage = "Printing 58mm on P58E...", statusIsError = false)) }
            val nextPrinter = thermalPrinterManager.executePrint(_uiState.value.printer, receipt, overrideAddress)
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
        _uiState.update { it.copy(printer = it.printer.copy(showPickerDialog = false, pendingReceipt = null)) }
    }

    fun selectPrinterAndPrint(device: BluetoothPrinterDevice) {
        thermalPrinterManager.savePrinter(device.address, device.name)
        val pending = _uiState.value.printer.pendingReceipt
        _uiState.update {
            it.copy(
                printer = it.printer.copy(
                    savedPrinterName = device.name,
                    pairedPrinters = thermalPrinterManager.getPairedPrinters().getOrElse { _uiState.value.printer.pairedPrinters }
                )
            )
        }
        if (pending != null) {
            trigger58mmPrint(pending, device.address)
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
            val pending = _uiState.value.printer.pendingReceipt
            if (pending != null) trigger58mmPrint(pending) else openPrinterPicker()
        } else {
            _uiState.update {
                it.copy(
                    printer = it.printer.copy(
                        pendingReceipt = null,
                        statusMessage = "Bluetooth permission required for P58E 58mm printing.",
                        statusIsError = true
                    )
                )
            }
        }
    }
}
