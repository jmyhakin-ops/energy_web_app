package com.energyapp.ui.screens.attendant

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.SupabaseApiService
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import javax.inject.Inject

data class ShiftTransactionData(
    val saleId: Int,
    val saleIdNo: String,
    val amount: Double,
    val customerName: String?,
    val pumpName: String,
    val time: String,
    val date: String,
    val mpesaReceipt: String?,
    val status: String,
    val paymentMethod: String
)

data class AttendantShiftDetailsUiState(
    val isLoading: Boolean = false,
    val error: String? = null,
    val transactions: List<ShiftTransactionData> = emptyList(),
    val searchQuery: String = "",
    val totalAmount: Double = 0.0,
    val cashTotal: Double = 0.0,
    val mpesaTotal: Double = 0.0
)

@HiltViewModel
class AttendantShiftDetailsViewModel @Inject constructor(
    private val apiService: SupabaseApiService
) : ViewModel() {

    private val _uiState = MutableStateFlow(AttendantShiftDetailsUiState())
    val uiState: StateFlow<AttendantShiftDetailsUiState> = _uiState.asStateFlow()

    private var currentUserId: Int? = null
    private var allTransactions: List<ShiftTransactionData> = emptyList()

    fun setUserId(userId: Int) {
        if (currentUserId != userId) {
            currentUserId = userId
            loadTransactions()
        }
    }

    fun refresh() {
        if (currentUserId != null) {
            loadTransactions()
        }
    }

    private fun loadTransactions() {
        val attendantId = currentUserId ?: return

        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }

            try {
                // Load pumps to map pump names
                val pumpsResult = apiService.getPumps()
                val pumps = pumpsResult.getOrNull()?.associateBy { it.pumpId } ?: emptyMap()

                // Load sales for specific attendant
                val salesResult = apiService.getSalesByAttendant(attendantId)
                val sales = salesResult.getOrNull() ?: emptyList()

                // Load C2B Transactions to cross-reference customer names
                val c2bResult = apiService.getAllC2BTransactions()
                val c2bMap = c2bResult.getOrNull()?.associateBy { it.mpesaReceipt } ?: emptyMap()

                val dateFormat = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())
                val timeFormat = SimpleDateFormat("HH:mm", Locale.getDefault())
                val today = dateFormat.format(Date())

                // Filter for today's data only
                val todaySales = sales.filter { sale ->
                    try {
                        sale.saleTime.take(10) == today
                    } catch (e: Exception) {
                        false
                    }
                }

                allTransactions = todaySales.map { sale ->
                    val saleDateTime = try {
                        SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.getDefault()).parse(sale.saleTime)
                    } catch (e: Exception) {
                        try {
                            SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault()).parse(sale.saleTime)
                        } catch (e2: Exception) {
                            null
                        }
                    }

                    // Determine payment method accurately
                    val isMpesa = sale.transactionStatus.equals("M-PESA", ignoreCase = true) || 
                                  !sale.mpesaReceiptNumber.isNullOrEmpty()
                    val pm = if (isMpesa) "M-Pesa" else "Cash"

                    val c2bTransaction = if (sale.mpesaReceiptNumber != null) c2bMap[sale.mpesaReceiptNumber] else null
                    val displayName = when {
                        c2bTransaction != null && !c2bTransaction.customerName.isNullOrBlank() -> c2bTransaction.customerName
                        pm == "M-Pesa" && !sale.customerMobileNo.isNullOrBlank() -> sale.customerMobileNo // Fallback for STK
                        else -> null
                    }

                    ShiftTransactionData(
                        saleId = sale.saleId,
                        saleIdNo = sale.saleIdNo,
                        amount = sale.amount,
                        customerName = displayName,
                        pumpName = pumps[sale.pumpId]?.pumpName ?: "Pump ${sale.pumpId}",
                        time = saleDateTime?.let { timeFormat.format(it) } ?: "Now",
                        date = saleDateTime?.let { dateFormat.format(it) } ?: today,
                        mpesaReceipt = sale.mpesaReceiptNumber,
                        status = sale.transactionStatus,
                        paymentMethod = pm
                    )
                }.sortedByDescending { it.saleId }

                updateFilteredState(_uiState.value.searchQuery)

            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        error = "Failed to load shift details: ${e.message}"
                    )
                }
            }
        }
    }

    fun onSearchChange(query: String) {
        updateFilteredState(query)
    }

    private fun updateFilteredState(query: String) {
        val filtered = if (query.isEmpty()) {
            allTransactions
        } else {
            allTransactions.filter { transaction ->
                val matchReceipt = transaction.mpesaReceipt?.contains(query, ignoreCase = true) == true
                val matchName = transaction.customerName?.contains(query, ignoreCase = true) == true
                val matchAmount = transaction.amount.toString().contains(query)
                val matchMethod = transaction.paymentMethod.contains(query, ignoreCase = true)
                
                matchReceipt || matchName || matchAmount || matchMethod
            }
        }
        
        val validSales = filtered.filter { 
            it.status.uppercase() !in listOf("FAILED", "PENDING", "CANCELLED") 
        }
        
        val total = validSales.sumOf { it.amount }
        val cashTotal = validSales.filter { it.paymentMethod == "Cash" }.sumOf { it.amount }
        val mpesaTotal = validSales.filter { it.paymentMethod == "M-Pesa" }.sumOf { it.amount }

        _uiState.update {
            it.copy(
                isLoading = false,
                searchQuery = query,
                transactions = filtered,
                totalAmount = total,
                cashTotal = cashTotal,
                mpesaTotal = mpesaTotal
            )
        }
    }
}
