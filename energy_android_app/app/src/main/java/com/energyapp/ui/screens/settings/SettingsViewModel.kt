package com.energyapp.ui.screens.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.SupabaseApiService
import com.energyapp.ui.theme.ThemeMode
import com.energyapp.util.BluetoothPrinterDevice
import com.energyapp.util.PreferencesManager
import com.energyapp.util.PrinterUiState
import com.energyapp.util.ReceiptTaxCategory
import com.energyapp.util.ThermalPrinterManager
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

data class SettingsUiState(
    val themeMode: ThemeMode = ThemeMode.SYSTEM,
    val appVersion: String = "1.0.0",
    val isLoading: Boolean = false,
    val printer: PrinterUiState = PrinterUiState(),
    val vatRatePct: Double = 8.0,
    val vatFuelEnabled: Boolean = true,
    val vatLubesEnabled: Boolean = true,
    val vatGasesEnabled: Boolean = true,
    val kraPin: String = "",
    val companyHeader: String = ""
)

@HiltViewModel
class SettingsViewModel @Inject constructor(
    private val preferencesManager: PreferencesManager,
    private val thermalPrinterManager: ThermalPrinterManager,
    private val supabaseApiService: SupabaseApiService
) : ViewModel() {

    private val _uiState = MutableStateFlow(
        SettingsUiState(
            printer = PrinterUiState(savedPrinterName = thermalPrinterManager.getSavedPrinterName()),
            vatRatePct = thermalPrinterManager.getVatRatePct(),
            vatFuelEnabled = thermalPrinterManager.isVatEnabledFor(ReceiptTaxCategory.FUEL),
            vatLubesEnabled = thermalPrinterManager.isVatEnabledFor(ReceiptTaxCategory.LUBES),
            vatGasesEnabled = thermalPrinterManager.isVatEnabledFor(ReceiptTaxCategory.GASES),
            kraPin = thermalPrinterManager.getKraPin(),
            companyHeader = thermalPrinterManager.getCompanyHeader()
        )
    )
    val uiState: StateFlow<SettingsUiState> = _uiState.asStateFlow()

    init {
        loadThemePreference()
        syncRemoteTaxSettings()
    }

    private fun syncRemoteTaxSettings() {
        viewModelScope.launch {
            val remote = supabaseApiService.fetchStationTaxSettings(0) ?: return@launch
            thermalPrinterManager.syncFromRemoteTaxSettings(remote)
            _uiState.update {
                it.copy(
                    vatRatePct = thermalPrinterManager.getVatRatePct(),
                    vatFuelEnabled = thermalPrinterManager.isVatEnabledFor(ReceiptTaxCategory.FUEL),
                    vatLubesEnabled = thermalPrinterManager.isVatEnabledFor(ReceiptTaxCategory.LUBES),
                    vatGasesEnabled = thermalPrinterManager.isVatEnabledFor(ReceiptTaxCategory.GASES),
                    kraPin = thermalPrinterManager.getKraPin(),
                    companyHeader = thermalPrinterManager.getCompanyHeader()
                )
            }
        }
    }

    private fun loadThemePreference() {
        viewModelScope.launch {
            preferencesManager.themeMode.collect { savedMode ->
                val themeMode = when (savedMode?.lowercase()) {
                    "light" -> ThemeMode.LIGHT
                    "dark" -> ThemeMode.DARK
                    else -> ThemeMode.SYSTEM
                }
                _uiState.update { it.copy(themeMode = themeMode) }
            }
        }
    }

    fun setThemeMode(mode: ThemeMode) {
        viewModelScope.launch {
            // Save as lowercase to match MainActivity expectation
            val modeString = when (mode) {
                ThemeMode.LIGHT -> "light"
                ThemeMode.DARK -> "dark"
                ThemeMode.SYSTEM -> "system"
            }
            preferencesManager.setThemeMode(modeString)
            _uiState.update { it.copy(themeMode = mode) }
        }
    }

    fun updateTaxSettings(
        vatFuel: Boolean = _uiState.value.vatFuelEnabled,
        vatLubes: Boolean = _uiState.value.vatLubesEnabled,
        vatGases: Boolean = _uiState.value.vatGasesEnabled,
        kraPin: String = _uiState.value.kraPin,
        companyHeader: String = _uiState.value.companyHeader,
        vatRatePct: Double = _uiState.value.vatRatePct
    ) {
        val safeRate = vatRatePct.coerceIn(0.0, 50.0)
        val cleanPin = kraPin.trim().uppercase()
        val cleanHeader = companyHeader.trim()
        thermalPrinterManager.saveTaxPreferencesState(vatFuel, vatLubes, vatGases, cleanPin, cleanHeader, safeRate)
        _uiState.update {
            it.copy(
                vatRatePct = safeRate,
                vatFuelEnabled = vatFuel,
                vatLubesEnabled = vatLubes,
                vatGasesEnabled = vatGases,
                kraPin = cleanPin,
                companyHeader = cleanHeader
            )
        }
        viewModelScope.launch {
            supabaseApiService.pushStationTaxSettings(
                stationId = 0,
                vatRatePct = safeRate,
                vatEnabledFuel = vatFuel,
                vatEnabledLubes = vatLubes,
                vatEnabledGases = vatGases,
                kraPin = cleanPin,
                companyDisplayName = cleanHeader,
                fuelVatRatePct = thermalPrinterManager.getOptionalCategoryVatRate(ReceiptTaxCategory.FUEL),
                lubesVatRatePct = thermalPrinterManager.getOptionalCategoryVatRate(ReceiptTaxCategory.LUBES),
                gasesVatRatePct = thermalPrinterManager.getOptionalCategoryVatRate(ReceiptTaxCategory.GASES),
                showVatBreakdown = thermalPrinterManager.isShowVatBreakdown()
            )
        }
    }

    fun requiredBluetoothPermissions(): Array<String> = thermalPrinterManager.requiredBluetoothPermissions()

    fun openPrinterPicker() {
        _uiState.update { it.copy(printer = thermalPrinterManager.openPickerState(it.printer)) }
    }

    fun refreshPairedPrinters() {
        _uiState.update { it.copy(printer = thermalPrinterManager.refreshPickerState(it.printer)) }
    }

    fun closePrinterPicker() {
        _uiState.update { it.copy(printer = it.printer.copy(showPickerDialog = false)) }
    }

    fun selectPrinter(device: BluetoothPrinterDevice) {
        thermalPrinterManager.savePrinter(device.address, device.name)
        _uiState.update {
            it.copy(
                printer = it.printer.copy(
                    savedPrinterName = device.name,
                    pairedPrinters = thermalPrinterManager.getPairedPrinters().getOrElse { _uiState.value.printer.pairedPrinters },
                    statusMessage = "P58E default printer set: ${device.name}",
                    statusIsError = false,
                    showPickerDialog = false
                )
            )
        }
    }

    fun testPrintP58E() {
        viewModelScope.launch {
            _uiState.update { it.copy(printer = it.printer.copy(isPrintingReceipt = true)) }
            val nextPrinter = thermalPrinterManager.executeTestPrint(_uiState.value.printer, _uiState.value.companyHeader.ifBlank { "ALPHA ENERGY STATION" })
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
                    statusMessage = "Saved P58E printer cleared.",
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
            openPrinterPicker()
        } else {
            _uiState.update {
                it.copy(
                    printer = it.printer.copy(
                        statusMessage = "Bluetooth permission is required to connect to your P58E thermal printer.",
                        statusIsError = true
                    )
                )
            }
        }
    }
}
