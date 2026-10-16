package com.energyapp.ui.screens.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.models.FuelTypeResponse
import com.energyapp.data.remote.SupabaseApiService
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class FuelTypesViewModel @Inject constructor(
    private val apiService: SupabaseApiService
) : ViewModel() {

    private val _fuelTypes = MutableStateFlow<List<FuelTypeResponse>>(emptyList())
    val fuelTypes: StateFlow<List<FuelTypeResponse>> = _fuelTypes

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading

    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage

    init {
        loadData()
    }

    fun loadData() {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.getAllFuelTypes().fold(
                onSuccess = { _fuelTypes.value = it },
                onFailure = { _errorMessage.value = "Error: ${it.message}" }
            )
            _isLoading.value = false
        }
    }

    fun createFuelType(data: Map<String, Any?>) {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.createFuelType(data).fold(
                onSuccess = {
                    _message.value = "Fuel Type added!"
                    loadData()
                },
                onFailure = { _errorMessage.value = "Error: ${it.message}" }
            )
            _isLoading.value = false
        }
    }

    fun updateFuelType(fuelTypeId: Int, data: Map<String, Any?>) {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.updateFuelType(fuelTypeId, data).fold(
                onSuccess = {
                    _message.value = "Fuel Type updated!"
                    loadData()
                },
                onFailure = { _errorMessage.value = "Error: ${it.message}" }
            )
            _isLoading.value = false
        }
    }

    fun deleteFuelType(fuelTypeId: Int) {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.deleteFuelType(fuelTypeId).fold(
                onSuccess = {
                    _message.value = "Fuel Type deleted!"
                    loadData()
                },
                onFailure = { _errorMessage.value = "Error: ${it.message}" }
            )
            _isLoading.value = false
        }
    }

    fun clearMessages() {
        _message.value = null
        _errorMessage.value = null
    }
}
