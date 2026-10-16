package com.energyapp.ui.screens.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.models.ExpenseResponse
import com.energyapp.data.remote.models.StationResponse
import com.energyapp.data.remote.SupabaseApiService
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class ExpensesViewModel @Inject constructor(
    private val apiService: SupabaseApiService
) : ViewModel() {

    private val _expenses = MutableStateFlow<List<ExpenseResponse>>(emptyList())
    val expenses: StateFlow<List<ExpenseResponse>> = _expenses

    private val _stations = MutableStateFlow<List<StationResponse>>(emptyList())
    val stations: StateFlow<List<StationResponse>> = _stations

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading

    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message

    init { loadData() }

    fun loadData() {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.getExpenses().fold(
                onSuccess = { _expenses.value = it },
                onFailure = { _message.value = "Error: ${it.message}" }
            )
            apiService.getStations().fold(
                onSuccess = { _stations.value = it },
                onFailure = {}
            )
            _isLoading.value = false
        }
    }

    fun createExpense(data: Map<String, Any?>) {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.createExpense(data).fold(
                onSuccess = { _message.value = "Expense added!"; loadData() },
                onFailure = { _message.value = "Error: ${it.message}" }
            )
            _isLoading.value = false
        }
    }

    fun approveExpense(expenseId: Int) {
        viewModelScope.launch {
            apiService.updateExpense(expenseId, mapOf(
                "status" to "approved",
                "approved_date" to java.time.Instant.now().toString()
            )).fold(
                onSuccess = { _message.value = "Expense approved!"; loadData() },
                onFailure = { _message.value = "Error: ${it.message}" }
            )
        }
    }

    fun markPaid(expenseId: Int) {
        viewModelScope.launch {
            apiService.updateExpense(expenseId, mapOf("status" to "paid")).fold(
                onSuccess = { _message.value = "Expense marked paid!"; loadData() },
                onFailure = { _message.value = "Error: ${it.message}" }
            )
        }
    }

    fun clearMessage() { _message.value = null }
}
