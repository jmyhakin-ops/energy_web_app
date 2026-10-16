package com.energyapp.ui.screens.admin

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.models.StationResponse
import com.energyapp.data.remote.SupabaseApiService
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class StationManagementViewModel @Inject constructor(
    private val apiService: SupabaseApiService
) : ViewModel() {

    private val _stations = MutableStateFlow<List<StationResponse>>(emptyList())
    val stations: StateFlow<List<StationResponse>> = _stations

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage

    private val _successMessage = MutableStateFlow<String?>(null)
    val successMessage: StateFlow<String?> = _successMessage

    init {
        loadStations()
    }

    fun loadStations() {
        viewModelScope.launch {
            _isLoading.value = true
            _errorMessage.value = null
            apiService.getStations().fold(
                onSuccess = { _stations.value = it },
                onFailure = { _errorMessage.value = it.message }
            )
            _isLoading.value = false
        }
    }

    fun createStation(data: Map<String, Any?>) {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.createStation(data).fold(
                onSuccess = {
                    _successMessage.value = "Station created!"
                    loadStations()
                },
                onFailure = { _errorMessage.value = it.message }
            )
            _isLoading.value = false
        }
    }

    fun updateStation(stationId: Int, data: Map<String, Any?>) {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.updateStation(stationId, data).fold(
                onSuccess = {
                    _successMessage.value = "Station updated!"
                    loadStations()
                },
                onFailure = { _errorMessage.value = it.message }
            )
            _isLoading.value = false
        }
    }

    fun deleteStation(stationId: Int) {
        viewModelScope.launch {
            _isLoading.value = true
            apiService.deleteStation(stationId).fold(
                onSuccess = {
                    _successMessage.value = "Station deleted!"
                    loadStations()
                },
                onFailure = { _errorMessage.value = it.message }
            )
            _isLoading.value = false
        }
    }

    fun toggleOnline(station: StationResponse) {
        viewModelScope.launch {
            apiService.updateStation(station.stationId, mapOf("is_online" to !station.isOnline)).fold(
                onSuccess = {
                    _successMessage.value = if (!station.isOnline) "Station Online!" else "Station Offline!"
                    loadStations()
                },
                onFailure = { _errorMessage.value = it.message }
            )
        }
    }

    fun clearMessages() {
        _errorMessage.value = null
        _successMessage.value = null
    }
}
