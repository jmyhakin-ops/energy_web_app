package com.energyapp.ui.screens.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.models.PayrollResponse
import com.energyapp.data.remote.SupabaseApiService
import com.energyapp.data.remote.models.UserResponse
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class PayrollViewModel @Inject constructor(
    private val apiService: SupabaseApiService
) : ViewModel() {

    private val _payrollRecords = MutableStateFlow<List<PayrollResponse>>(emptyList())
    val payrollRecords: StateFlow<List<PayrollResponse>> = _payrollRecords

    private val _users = MutableStateFlow<List<UserResponse>>(emptyList())
    val users: StateFlow<List<UserResponse>> = _users

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading

    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message

    init { loadData() }

    fun loadData() {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.getPayrollRecords().fold(
                onSuccess = { _payrollRecords.value = it },
                onFailure = { _message.value = "Error: ${it.message}" }
            )
            apiService.getAllUsers().fold(
                onSuccess = { _users.value = it },
                onFailure = {}
            )
            _isLoading.value = false
        }
    }

    fun createPayroll(data: Map<String, Any?>) {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.createPayrollRecord(data).fold(
                onSuccess = { _message.value = "Payroll created!"; loadData() },
                onFailure = { _message.value = "Error: ${it.message}" }
            )
            _isLoading.value = false
        }
    }

    fun markPaid(payrollId: Int) {
        viewModelScope.launch {
            apiService.updatePayrollRecord(payrollId, mapOf(
                "payment_status" to "paid",
                "payment_date" to java.time.Instant.now().toString()
            )).fold(
                onSuccess = { _message.value = "Payroll paid!"; loadData() },
                onFailure = { _message.value = "Error: ${it.message}" }
            )
        }
    }

    fun clearMessage() { _message.value = null }
}
