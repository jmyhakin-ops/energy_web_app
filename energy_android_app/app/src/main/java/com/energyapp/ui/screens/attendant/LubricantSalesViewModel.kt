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
import com.energyapp.util.C2BNotificationTracker
import com.energyapp.util.CreditorC2BFilter
import com.energyapp.util.PosSoundPlayer
import com.energyapp.util.PreferencesManager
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
    val assignedMpesaShortcode: String = ""
) {
    val cartTotalAmount: Double get() = cartItems.sumOf { it.lineTotal }
    val cartTotalUnits: Int get() = cartItems.sumOf { it.quantity }
}

@HiltViewModel
class LubricantSalesViewModel @Inject constructor(
    @ApplicationContext private val appContext: Context,
    private val supabaseApiService: SupabaseApiService,
    private val preferencesManager: PreferencesManager
) : ViewModel() {

    private val TAG = "LubricantSalesVM"

    private val _uiState = MutableStateFlow(LubricantSalesUiState())
    val uiState: StateFlow<LubricantSalesUiState> = _uiState.asStateFlow()

    private var userId: Int = 0
    private var pollingJob: Job? = null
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
        )
    }

    fun loadInitialData() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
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
        _uiState.update { it.copy(isCashMode = cashMode, error = null) }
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
    fun selectC2BTransaction(tx: C2BTransactionResponse?) {
        if (tx == null) {
            _uiState.update { it.copy(selectedC2BTransaction = null, pendingC2BReconciliation = null) }
            return
        }
        tryLinkOrPromptReconciliation(tx)
    }

    fun linkC2BPaymentToCart() {
        val c2b = _uiState.value.selectedC2BTransaction ?: run {
            _uiState.update {
                it.copy(error = "M-Pesa C2B is default: tap LINK on an M-Pesa Till payment above to pay, or switch toggle to Cash Sale")
            }
            return
        }
        tryLinkOrPromptReconciliation(c2b)
    }

    private fun tryLinkOrPromptReconciliation(c2b: C2BTransactionResponse) {
        val state = _uiState.value
        if (state.cartItems.isEmpty()) {
            _uiState.update {
                it.copy(error = "Tap one or more lubricant cards below to add them to the Cart before linking M-Pesa")
            }
            return
        }
        val cartTotal = state.cartTotalAmount
        if (abs(c2b.amount - cartTotal) < 0.01) {
            _uiState.update { it.copy(selectedC2BTransaction = c2b, pendingC2BReconciliation = null, error = null) }
            submitCartSale(paymentMethod = "mpesa", c2b = c2b, includeCashSplitBalance = false)
        } else {
            _uiState.update {
                it.copy(
                    selectedC2BTransaction = c2b,
                    pendingC2BReconciliation = PendingC2BReconciliation(
                        transaction = c2b,
                        cartTotal = cartTotal,
                        mpesaAmount = c2b.amount
                    ),
                    error = null
                )
            }
        }
    }

    fun confirmSplitMpesaPlusCash() {
        val pending = _uiState.value.pendingC2BReconciliation ?: return
        if (!pending.isUnderpayment) {
            dismissPendingC2BReconciliation()
            return
        }
        _uiState.update { it.copy(pendingC2BReconciliation = null) }
        submitCartSale(
            paymentMethod = "mpesa",
            c2b = pending.transaction,
            includeCashSplitBalance = true
        )
    }

    fun dismissPendingC2BReconciliation() {
        _uiState.update {
            it.copy(
                pendingC2BReconciliation = null,
                selectedC2BTransaction = null
            )
        }
    }

    fun recordCashCartSale() {
        val state = _uiState.value
        if (!state.isCashMode) {
            _uiState.update {
                it.copy(error = "M-Pesa C2B is default: tap LINK on an M-Pesa Till payment above, or switch toggle to Cash Sale")
            }
            return
        }
        submitCartSale(paymentMethod = "cash", c2b = null, includeCashSplitBalance = false)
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
        includeCashSplitBalance: Boolean
    ) {
        val state = _uiState.value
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
                    prev.copy(
                        isProcessing = false,
                        lubricants = patchedLubricants,
                        cartItems = emptyList(),
                        selectedC2BTransaction = null,
                        pendingC2BReconciliation = null,
                        isCashMode = false, // Always revert to M-Pesa C2B default after checkout
                        successMessage = msg,
                        lastMpesaReceipt = c2b?.mpesaReceipt,
                        lastSaleRef = saleRef,
                        lastPaymentMethod = pMethodEnum
                    )
                }
                loadInitialData()
            } else {
                _uiState.update {
                    it.copy(
                        isProcessing = false,
                        error = result.exceptionOrNull()?.message ?: "Failed to save lubricant cart"
                    )
                }
            }
        }
    }

    fun clearMessages() {
        _uiState.update { it.copy(error = null, successMessage = null) }
    }
}
