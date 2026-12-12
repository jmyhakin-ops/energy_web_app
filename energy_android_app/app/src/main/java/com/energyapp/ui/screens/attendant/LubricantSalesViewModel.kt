package com.energyapp.ui.screens.attendant

import android.content.Context
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.C2BTransactionResponse
import com.energyapp.data.remote.CreditCustomerResponse
import com.energyapp.data.remote.LubricantResponse
import com.energyapp.data.remote.LubricantSaleResponse
import com.energyapp.data.remote.SupabaseApiService
import com.energyapp.data.remote.models.StationResponse
import com.energyapp.util.C2BNotificationTracker
import com.energyapp.util.CreditorC2BFilter
import com.energyapp.util.PosSoundPlayer
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject
import kotlin.math.roundToInt

data class LubricantSalesUiState(
    val lubricants: List<LubricantResponse> = emptyList(),
    val selectedLubricant: LubricantResponse? = null,
    val quantity: Int = 1,
    val searchQuery: String = "",
    val recentSales: List<LubricantSaleResponse> = emptyList(),
    val c2bTransactions: List<C2BTransactionResponse> = emptyList(),
    val selectedC2BTransaction: C2BTransactionResponse? = null,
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
    val assignedStationName: String = ""
)

@HiltViewModel
class LubricantSalesViewModel @Inject constructor(
    @ApplicationContext private val appContext: Context,
    private val supabaseApiService: SupabaseApiService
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
                                assignedStationName = assignment.stationName
                            )
                        }
                    }
                }

                val lubs = supabaseApiService.getLubricants().getOrNull() ?: emptyList()
                val recent = supabaseApiService.getRecentLubricantSales(25).getOrNull() ?: emptyList()
                val firstInStock = lubs.firstOrNull { it.stockQuantity > 0 } ?: lubs.firstOrNull()

                _uiState.update { prev ->
                    val preserved = prev.selectedLubricant?.let { sel ->
                        lubs.find { it.lubricantId == sel.lubricantId }
                    } ?: firstInStock
                    prev.copy(
                        lubricants = lubs,
                        selectedLubricant = preserved,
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
                val result = supabaseApiService.getUnlinkedC2BTransactions()
                if (result.isSuccess) {
                    val rawTxs = result.getOrThrow()
                    val creditors = _uiState.value.creditCustomers.ifEmpty {
                        supabaseApiService.getCreditCustomers().getOrNull()?.also { list ->
                            _uiState.update { it.copy(creditCustomers = list) }
                        } ?: emptyList()
                    }
                    val maxAgeMs = getMaxApkVisibilityMs()
                    val visibleTxs = CreditorC2BFilter.filterVisibleForAttendantApk(
                        context = appContext,
                        transactions = rawTxs,
                        creditors = creditors,
                        maxAgeMillis = maxAgeMs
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

    fun selectLubricant(lub: LubricantResponse) {
        val currentC2b = _uiState.value.selectedC2BTransaction
        val suggestedQty = computeSuggestedQty(lub, currentC2b)
        _uiState.update {
            it.copy(
                selectedLubricant = lub,
                quantity = suggestedQty,
                error = null
            )
        }
    }

    fun incrementQuantity() {
        val lub = _uiState.value.selectedLubricant ?: return
        val maxStock = maxOf(1, lub.stockQuantity)
        _uiState.update {
            if (it.quantity < maxStock) it.copy(quantity = it.quantity + 1) else it
        }
    }

    fun decrementQuantity() {
        _uiState.update {
            if (it.quantity > 1) it.copy(quantity = it.quantity - 1) else it
        }
    }

    fun selectC2BTransaction(tx: C2BTransactionResponse?) {
        val lub = _uiState.value.selectedLubricant
        val nextQty = if (tx != null && lub != null) computeSuggestedQty(lub, tx) else _uiState.value.quantity
        _uiState.update {
            it.copy(
                selectedC2BTransaction = tx,
                quantity = nextQty,
                error = null
            )
        }
    }

    private fun computeSuggestedQty(lub: LubricantResponse, c2b: C2BTransactionResponse?): Int {
        if (c2b != null && lub.sellingPrice > 0.0 && lub.stockQuantity > 0) {
            val ratio = c2b.amount / lub.sellingPrice
            val rounded = ratio.roundToInt()
            if (rounded >= 1 && rounded <= lub.stockQuantity && kotlin.math.abs(ratio - rounded) < 0.01) {
                return rounded
            }
        }
        return 1
    }

    fun linkC2BPaymentToLubricant() {
        val c2b = _uiState.value.selectedC2BTransaction ?: run {
            _uiState.update { it.copy(error = "Select an M-Pesa C2B payment first") }
            return
        }
        submitLubricantSale(paymentMethod = "mpesa", c2b = c2b)
    }

    fun recordCashLubricantSale() {
        submitLubricantSale(paymentMethod = "cash", c2b = null)
    }

    private fun submitLubricantSale(paymentMethod: String, c2b: C2BTransactionResponse?) {
        val state = _uiState.value
        val lub = state.selectedLubricant ?: run {
            _uiState.update { it.copy(error = "Please select a lubricant product") }
            return
        }
        if (lub.stockQuantity <= 0) {
            _uiState.update { it.copy(error = "${lub.lubricantName} is out of stock") }
            return
        }
        if (state.quantity <= 0 || state.quantity > lub.stockQuantity) {
            _uiState.update { it.copy(error = "Quantity must be between 1 and ${lub.stockQuantity}") }
            return
        }

        val finalAmount = c2b?.amount ?: (lub.sellingPrice * state.quantity)
        val pMethodEnum = if (c2b != null) PaymentMethod.MPESA else PaymentMethod.CASH

        viewModelScope.launch {
            _uiState.update { it.copy(isProcessing = true, error = null) }
            val result = supabaseApiService.recordLubricantSale(
                lubricant = lub,
                quantity = state.quantity,
                totalAmount = finalAmount,
                paymentMethod = paymentMethod,
                stationId = state.assignedStationId,
                attendantId = state.loggedInUserId,
                c2bTransaction = c2b
            )
            if (result.isSuccess) {
                PosSoundPlayer.playPaymentLinkedSuccessChime()
                if (c2b != null) {
                    C2BNotificationTracker.markIdsRemoved(appContext, listOf(c2b.id))
                    knownUnlinkedC2BIds = knownUnlinkedC2BIds - c2b.id
                }
                val saleRef = "LUBE-${result.getOrNull()?.saleId ?: System.currentTimeMillis().toString().takeLast(4)}"
                val msg = if (c2b != null) {
                    "M-Pesa Linked to Lube Sale!\n${state.quantity}x ${lub.lubricantName}\nKES ${String.format("%,.0f", finalAmount)} • ${c2b.mpesaReceipt}"
                } else {
                    "Cash Lube Sale Recorded!\n${state.quantity}x ${lub.lubricantName}\nKES ${String.format("%,.0f", finalAmount)}"
                }
                _uiState.update { prev ->
                    prev.copy(
                        isProcessing = false,
                        selectedC2BTransaction = null,
                        quantity = 1,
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
                        error = result.exceptionOrNull()?.message ?: "Failed to save lubricant sale"
                    )
                }
            }
        }
    }

    fun clearMessages() {
        _uiState.update { it.copy(error = null, successMessage = null) }
    }
}
