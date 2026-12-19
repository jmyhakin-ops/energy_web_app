package com.energyapp.util

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.content.ContextCompat
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.nio.charset.Charset
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.round

enum class ReceiptTaxCategory {
    FUEL,
    LUBES,
    GASES
}

data class ThermalReceiptLine(
    val name: String,
    val quantityText: String,
    val unitPrice: Double,
    val lineTotal: Double,
    val taxCategory: ReceiptTaxCategory? = null,
    val vatRatePct: Double? = null
)

data class ThermalReceiptData(
    val receiptNumber: String,
    val stationName: String = "ALPHA ENERGY STATION",
    val stationCode: String = "",
    val stationAddress: String = "",
    val stationPhone: String = "",
    val mpesaTill: String = "",
    val kraPin: String = "",
    val attendantName: String = "",
    val pumpOrCounterLabel: String = "",
    val paymentMethodLabel: String = "CASH",
    val isCreditSale: Boolean = false,
    val isMpesaSale: Boolean = false,
    val mpesaReceiptCode: String? = null,
    val customerName: String = "Walk-in Customer",
    val items: List<ThermalReceiptLine> = emptyList(),
    val totalAmount: Double = 0.0,
    val cashSupplementAmount: Double = 0.0,
    val mpesaPaidAmount: Double = 0.0,
    val creditPaidAmount: Double = 0.0,
    val todayDebtAmount: Double = 0.0,
    val totalOutstandingDebt: Double? = null,
    val taxCategory: ReceiptTaxCategory = ReceiptTaxCategory.FUEL,
    val showVatBreakdown: Boolean? = null,
    val vehicleReg: String = "",
    val qrVerificationUrl: String = "",
    val dateTimeMillis: Long = System.currentTimeMillis()
)

data class ShiftXReportPumpLine(
    val pumpLabel: String,
    val openingLiters: Double
)

data class ShiftXReportData(
    val stationName: String = "ALPHA ENERGY STATION",
    val stationCode: String = "",
    val attendantName: String = "",
    val shiftLabel: String = "Day Shift",
    val activePumps: List<ShiftXReportPumpLine> = emptyList(),
    val fuelSales: Double = 0.0,
    val lubesSales: Double = 0.0,
    val gasesSales: Double = 0.0,
    val mpesaSales: Double = 0.0,
    val cashSales: Double = 0.0,
    val visaSales: Double = 0.0,
    val creditSales: Double = 0.0,
    val cashDropsTotal: Double = 0.0,
    val expensesTotal: Double = 0.0,
    val rttOffsetTotal: Double = 0.0,
    val remainingCashInHand: Double = 0.0,
    val generatedAtMillis: Long = System.currentTimeMillis()
)

data class BluetoothPrinterDevice(
    val name: String,
    val address: String,
    val isLikelyThermalPrinter: Boolean,
    val isSavedDefault: Boolean
)

data class ThermalPrintResult(
    val success: Boolean,
    val message: String,
    val printerName: String? = null,
    val printerAddress: String? = null,
    val needsPermission: Boolean = false,
    val needsPrinterSelection: Boolean = false,
    val bluetoothOff: Boolean = false
)

data class PrinterUiState(
    val isPrintingReceipt: Boolean = false,
    val lastPrintableReceipt: ThermalReceiptData? = null,
    val statusMessage: String? = null,
    val statusIsError: Boolean = false,
    val showPickerDialog: Boolean = false,
    val pairedPrinters: List<BluetoothPrinterDevice> = emptyList(),
    val savedPrinterName: String? = null,
    val pendingReceipt: ThermalReceiptData? = null,
    val pendingXReport: ShiftXReportData? = null,
    val needsBluetoothPermission: Boolean = false
)

/**
 * Native Android 58mm ESC/POS Bluetooth Thermal Printer Service (tuned for P58E).
 * Ported & adapted from AlphaRetailApp BluetoothPrinterModule for reliable forecourt printing.
 */
@Singleton
class ThermalPrinterManager @Inject constructor(
    @ApplicationContext private val context: Context
) {
    companion object {
        private const val TAG = "ThermalPrinterManager"
        private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
        private const val LINE_WIDTH = 32 // 58mm thermal standard (Font A = 32 cols)

        private const val PREFS_NAME = "alpha_p58e_printer_prefs"
        private const val KEY_SAVED_ADDRESS = "saved_printer_address"
        private const val KEY_SAVED_NAME = "saved_printer_name"
        private const val KEY_VAT_RATE = "vat_rate_pct_v2"
        private const val DEFAULT_VAT_RATE_PCT = 8.0f
        private const val KEY_VAT_FUEL_RATE = "vat_rate_fuel_opt"
        private const val KEY_VAT_LUBES_RATE = "vat_rate_lubes_opt"
        private const val KEY_VAT_GASES_RATE = "vat_rate_gases_opt"
        private const val KEY_VAT_FUEL = "vat_enabled_fuel"
        private const val KEY_VAT_LUBES = "vat_enabled_lubes"
        private const val KEY_VAT_GASES = "vat_enabled_gases"
        private const val KEY_KRA_PIN = "station_kra_pin"
        private const val KEY_COMPANY_HEADER = "receipt_company_header"
        private const val KEY_SHOW_VAT_BREAKDOWN = "show_vat_breakdown"
    }

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun requiredBluetoothPermissions(): Array<String> {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            arrayOf(
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_SCAN
            )
        } else {
            arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
        }
    }

    fun hasBluetoothPermissions(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.BLUETOOTH_CONNECT
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    fun isBluetoothEnabled(): Boolean {
        val adapter = getBluetoothAdapter() ?: return false
        return try {
            adapter.isEnabled
        } catch (_: SecurityException) {
            false
        }
    }

    fun getSavedPrinterAddress(): String? = prefs.getString(KEY_SAVED_ADDRESS, null)?.takeIf { it.isNotBlank() }

    fun getSavedPrinterName(): String? = prefs.getString(KEY_SAVED_NAME, null)?.takeIf { it.isNotBlank() }

    fun savePrinter(address: String, name: String) {
        prefs.edit()
            .putString(KEY_SAVED_ADDRESS, address.trim())
            .putString(KEY_SAVED_NAME, name.trim().ifBlank { "P58E Thermal Printer" })
            .apply()
    }

    fun clearSavedPrinter() {
        prefs.edit()
            .remove(KEY_SAVED_ADDRESS)
            .remove(KEY_SAVED_NAME)
            .apply()
    }

    // ==================== VAT INCLUSIVE PREFERENCES (DB-SYNCED + PER-CATEGORY) ====================

    fun getVatRatePct(): Double =
        prefs.getFloat(KEY_VAT_RATE, DEFAULT_VAT_RATE_PCT).toDouble().coerceIn(0.0, 50.0)

    fun getOptionalCategoryVatRate(category: ReceiptTaxCategory): Double? {
        val key = when (category) {
            ReceiptTaxCategory.FUEL -> KEY_VAT_FUEL_RATE
            ReceiptTaxCategory.LUBES -> KEY_VAT_LUBES_RATE
            ReceiptTaxCategory.GASES -> KEY_VAT_GASES_RATE
        }
        val stored = prefs.getFloat(key, -1f)
        return if (stored in 0.0f..50.0f) stored.toDouble() else null
    }

    fun getVatRateFor(category: ReceiptTaxCategory): Double {
        if (!isVatEnabledFor(category)) return 0.0
        return (getOptionalCategoryVatRate(category) ?: getVatRatePct()).coerceIn(0.0, 50.0)
    }

    fun isVatEnabledFor(category: ReceiptTaxCategory): Boolean {
        return when (category) {
            ReceiptTaxCategory.FUEL -> prefs.getBoolean(KEY_VAT_FUEL, true)
            ReceiptTaxCategory.LUBES -> prefs.getBoolean(KEY_VAT_LUBES, true)
            ReceiptTaxCategory.GASES -> prefs.getBoolean(KEY_VAT_GASES, true)
        }
    }

    fun isShowVatBreakdown(): Boolean = prefs.getBoolean(KEY_SHOW_VAT_BREAKDOWN, true)

    fun getKraPin(): String = prefs.getString(KEY_KRA_PIN, "")?.trim()?.uppercase(Locale.US).orEmpty()

    fun getCompanyHeader(): String = prefs.getString(KEY_COMPANY_HEADER, "")?.trim().orEmpty()

    fun saveTaxPreferences(
        vatEnabledFuel: Boolean,
        vatEnabledLubes: Boolean,
        vatEnabledGases: Boolean,
        kraPin: String,
        companyHeader: String,
        vatRatePct: Double = getVatRatePct(),
        fuelVatRatePct: Double? = getOptionalCategoryVatRate(ReceiptTaxCategory.FUEL),
        lubesVatRatePct: Double? = getOptionalCategoryVatRate(ReceiptTaxCategory.LUBES),
        gasesVatRatePct: Double? = getOptionalCategoryVatRate(ReceiptTaxCategory.GASES),
        showVatBreakdown: Boolean = isShowVatBreakdown()
    ) {
        val safeRate = vatRatePct.coerceIn(0.0, 50.0).toFloat()
        prefs.edit().apply {
            putFloat(KEY_VAT_RATE, safeRate)
            putFloat(KEY_VAT_FUEL_RATE, fuelVatRatePct?.coerceIn(0.0, 50.0)?.toFloat() ?: -1f)
            putFloat(KEY_VAT_LUBES_RATE, lubesVatRatePct?.coerceIn(0.0, 50.0)?.toFloat() ?: -1f)
            putFloat(KEY_VAT_GASES_RATE, gasesVatRatePct?.coerceIn(0.0, 50.0)?.toFloat() ?: -1f)
            putBoolean(KEY_VAT_FUEL, vatEnabledFuel)
            putBoolean(KEY_VAT_LUBES, vatEnabledLubes)
            putBoolean(KEY_VAT_GASES, vatEnabledGases)
            putBoolean(KEY_SHOW_VAT_BREAKDOWN, showVatBreakdown)
            putString(KEY_KRA_PIN, kraPin.trim().uppercase(Locale.US))
            putString(KEY_COMPANY_HEADER, companyHeader.trim())
            apply()
        }
    }

    fun syncFromRemoteTaxSettings(remote: com.energyapp.data.remote.models.TaxSettingsResponse) {
        saveTaxPreferences(
            vatEnabledFuel = remote.vatEnabledFuel,
            vatEnabledLubes = remote.vatEnabledLubes,
            vatEnabledGases = remote.vatEnabledGases,
            kraPin = remote.kraPin,
            companyHeader = remote.companyDisplayName,
            vatRatePct = remote.vatRatePct,
            fuelVatRatePct = remote.fuelVatRatePct,
            lubesVatRatePct = remote.lubesVatRatePct,
            gasesVatRatePct = remote.gasesVatRatePct,
            showVatBreakdown = remote.showVatBreakdownOnReceipts
        )
    }

    private fun getBluetoothAdapter(): BluetoothAdapter? {
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        @Suppress("DEPRECATION")
        return manager?.adapter ?: BluetoothAdapter.getDefaultAdapter()
    }

    /**
     * Lists bonded Bluetooth devices, prioritizing P58E / thermal printers first.
     */
    @SuppressLint("MissingPermission")
    fun getPairedPrinters(): Result<List<BluetoothPrinterDevice>> {
        if (!hasBluetoothPermissions()) {
            return Result.failure(SecurityException("Bluetooth permission is required to list paired printers."))
        }
        val adapter = getBluetoothAdapter()
            ?: return Result.failure(IllegalStateException("Bluetooth hardware is not available on this device."))
        if (!adapter.isEnabled) {
            return Result.failure(IllegalStateException("Bluetooth is turned off. Please enable Bluetooth to print."))
        }

        val savedAddr = getSavedPrinterAddress()
        val bonded = try {
            adapter.bondedDevices?.toList().orEmpty()
        } catch (e: SecurityException) {
            return Result.failure(e)
        }

        val mapped = bonded.map { dev ->
            val devName = try { dev.name?.trim().orEmpty() } catch (_: SecurityException) { "" }
                .ifBlank { "Bluetooth Device" }
            val lower = devName.lowercase(Locale.US)
            val majorClass = try { dev.bluetoothClass?.majorDeviceClass ?: 0 } catch (_: Exception) { 0 }
            val deviceClass = try { dev.bluetoothClass?.deviceClass ?: 0 } catch (_: Exception) { 0 }

            val isThermal =
                lower.contains("p58") ||
                    lower.contains("58e") ||
                    lower.contains("58mm") ||
                    lower.contains("print") ||
                    lower.contains("pos") ||
                    lower.contains("mpt") ||
                    lower.contains("mtp") ||
                    lower.contains("rpp") ||
                    lower.contains("thermal") ||
                    lower.contains("inner") ||
                    lower.contains("xprinter") ||
                    lower.contains("goojprt") ||
                    lower.contains("zjiang") ||
                    majorClass == BluetoothClass.Device.Major.IMAGING ||
                    deviceClass == 0x0680

            BluetoothPrinterDevice(
                name = devName,
                address = dev.address,
                isLikelyThermalPrinter = isThermal,
                isSavedDefault = dev.address.equals(savedAddr, ignoreCase = true)
            )
        }.sortedWith(
            compareByDescending<BluetoothPrinterDevice> { it.isSavedDefault }
                .thenByDescending { it.name.lowercase(Locale.US).contains("p58") }
                .thenByDescending { it.isLikelyThermalPrinter }
                .thenBy { it.name.lowercase(Locale.US) }
        )

        return Result.success(mapped)
    }

    /**
     * Resolves which bonded Bluetooth printer to use automatically:
     * 1. Explicit override address
     * 2. Previously saved printer address (if still paired)
     * 3. Paired device whose name matches P58E / P58 / Thermal Printer
     * 4. If only one printer-like device exists (or only 1 paired device total), pick it
     */
    fun resolveTargetPrinter(overrideAddress: String? = null): Pair<BluetoothPrinterDevice?, List<BluetoothPrinterDevice>> {
        val paired = getPairedPrinters().getOrElse { emptyList() }
        if (paired.isEmpty()) return Pair(null, emptyList())

        if (!overrideAddress.isNullOrBlank()) {
            paired.firstOrNull { it.address.equals(overrideAddress, ignoreCase = true) }?.let {
                return Pair(it, paired)
            }
        }

        val savedAddr = getSavedPrinterAddress()
        if (!savedAddr.isNullOrBlank()) {
            paired.firstOrNull { it.address.equals(savedAddr, ignoreCase = true) }?.let {
                return Pair(it, paired)
            }
        }

        // Exact P58E match gets immediate auto-pick
        paired.firstOrNull {
            val l = it.name.lowercase(Locale.US)
            l.contains("p58") || l.contains("58e")
        }?.let { return Pair(it, paired) }

        val thermalMatches = paired.filter { it.isLikelyThermalPrinter }
        if (thermalMatches.size == 1) return Pair(thermalMatches.first(), paired)
        if (paired.size == 1) return Pair(paired.first(), paired)

        return Pair(null, paired)
    }

    /**
     * Formats and prints a 58mm thermal receipt onto the paired P58E ESC/POS Bluetooth printer.
     */
    suspend fun printReceipt58mm(
        receipt: ThermalReceiptData,
        overrideAddress: String? = null
    ): ThermalPrintResult {
        val escPosPayload = buildEscPos58mmBytes(receipt)
        return sendPayloadToPairedPrinter(
            escPosPayload = escPosPayload,
            successLabel = "58mm receipt",
            overrideAddress = overrideAddress
        )
    }

    suspend fun printShiftXReport58mm(
        report: ShiftXReportData,
        overrideAddress: String? = null
    ): ThermalPrintResult {
        val escPosPayload = buildShiftXReport58mmBytes(report)
        return sendPayloadToPairedPrinter(
            escPosPayload = escPosPayload,
            successLabel = "58mm Shift X-Report",
            overrideAddress = overrideAddress
        )
    }

    private suspend fun sendPayloadToPairedPrinter(
        escPosPayload: ByteArray,
        successLabel: String,
        overrideAddress: String? = null
    ): ThermalPrintResult = withContext(Dispatchers.IO) {
        if (!hasBluetoothPermissions()) {
            return@withContext ThermalPrintResult(
                success = false,
                message = "Bluetooth permission required to connect to P58E printer.",
                needsPermission = true
            )
        }

        val adapter = getBluetoothAdapter()
        if (adapter == null) {
            return@withContext ThermalPrintResult(
                success = false,
                message = "This device does not support Bluetooth printing."
            )
        }
        if (!adapter.isEnabled) {
            return@withContext ThermalPrintResult(
                success = false,
                message = "Bluetooth is OFF. Turn on Bluetooth and try again.",
                bluetoothOff = true
            )
        }

        val (target, allPaired) = resolveTargetPrinter(overrideAddress)
        if (target == null) {
            val msg = if (allPaired.isEmpty()) {
                "No paired Bluetooth printer found. Pair your P58E printer in Android Bluetooth settings (PIN usually 0000 or 1234)."
            } else {
                "Please select your P58E 58mm thermal printer."
            }
            return@withContext ThermalPrintResult(
                success = false,
                message = msg,
                needsPrinterSelection = true
            )
        }

        val printErr = sendBytesToBluetoothPrinter(adapter, target.address, escPosPayload)
        if (printErr == null) {
            savePrinter(target.address, target.name)
            return@withContext ThermalPrintResult(
                success = true,
                message = "$successLabel printed on ${target.name}",
                printerName = target.name,
                printerAddress = target.address
            )
        } else {
            return@withContext ThermalPrintResult(
                success = false,
                message = printErr,
                printerName = target.name,
                printerAddress = target.address,
                needsPrinterSelection = allPaired.size > 1
            )
        }
    }

    suspend fun printTest58mm(
        stationName: String = "ALPHA ENERGY STATION",
        overrideAddress: String? = null
    ): ThermalPrintResult {
        val sample = ThermalReceiptData(
            receiptNumber = "TEST-P58E",
            stationName = stationName.ifBlank { "ALPHA ENERGY STATION" },
            kraPin = getKraPin(),
            attendantName = "Forecourt Test",
            pumpOrCounterLabel = "Pump 1 - Super Petrol",
            paymentMethodLabel = "CASH",
            customerName = "P58E Printer Test",
            items = listOf(
                ThermalReceiptLine(
                    name = "Super Petrol (PMS)",
                    quantityText = "5.71 L",
                    unitPrice = 175.0,
                    lineTotal = 1000.0
                )
            ),
            totalAmount = 1000.0,
            taxCategory = ReceiptTaxCategory.FUEL
        )
        return printReceipt58mm(sample, overrideAddress)
    }

    @SuppressLint("MissingPermission")
    private fun sendBytesToBluetoothPrinter(
        adapter: BluetoothAdapter,
        macAddress: String,
        data: ByteArray
    ): String? {
        var socket: BluetoothSocket? = null
        return try {
            val device = adapter.getRemoteDevice(macAddress)
            if (adapter.isDiscovering) {
                adapter.cancelDiscovery()
            }

            socket = try {
                device.createRfcommSocketToServiceRecord(SPP_UUID)
            } catch (e: Exception) {
                Log.w(TAG, "Standard SPP socket creation failed, trying channel 1 fallback: ${e.message}")
                null
            }

            var connected = false
            if (socket != null) {
                try {
                    socket.connect()
                    connected = true
                } catch (e: IOException) {
                    Log.w(TAG, "Standard SPP connect failed (${e.message}), trying RFCOMM channel 1 fallback...")
                    try { socket.close() } catch (_: Exception) {}
                    socket = null
                }
            }

            if (!connected) {
                @Suppress("DiscouragedPrivateApi")
                val m = device.javaClass.getMethod("createRfcommSocket", Int::class.javaPrimitiveType)
                val fallbackSocket = m.invoke(device, 1) as BluetoothSocket
                socket = fallbackSocket
                fallbackSocket.connect()
            }

            val activeSocket = socket ?: throw IOException("Unable to open Bluetooth socket")
            val outputStream = activeSocket.outputStream
            // Stream in safe 512-byte chunks so P58E buffer never drops characters on multi-line receipts
            var offset = 0
            while (offset < data.size) {
                val end = (offset + 512).coerceAtMost(data.size)
                outputStream.write(data, offset, end - offset)
                outputStream.flush()
                offset = end
                if (offset < data.size) Thread.sleep(25)
            }
            outputStream.flush()
            // Wait for thermal print head to finish buffering before tearing down RFCOMM
            Thread.sleep(650)
            Log.d(TAG, "✅ Printed ${data.size} bytes to P58E ($macAddress)")
            null
        } catch (e: SecurityException) {
            Log.e(TAG, "Bluetooth permission denied: ${e.message}")
            "Bluetooth permission denied. Allow Nearby Devices permission to print."
        } catch (e: Exception) {
            Log.e(TAG, "P58E print error: ${e.message}", e)
            val reason = e.message ?: "Connection failed"
            "Could not print to P58E ($reason). Make sure the printer is powered ON, has 58mm paper loaded, and is in range."
        } finally {
            try { socket?.close() } catch (_: Exception) {}
        }
    }

    /**
     * Generates raw ESC/POS byte stream formatted strictly for 58mm (32-col) P58E thermal paper.
     */
    fun buildEscPos58mmBytes(receipt: ThermalReceiptData): ByteArray {
        val out = ByteArrayOutputStream()
        val cp437 = runCatching { Charset.forName("CP437") }.getOrDefault(Charsets.US_ASCII)

        fun cmd(vararg bytes: Int) {
            for (b in bytes) out.write(b)
        }

        fun text(str: String) {
            val clean = str
                .replace("KES ", "KES ")
                .replace("•", "-")
                .replace("→", "->")
                .replace("—", "-")
                .replace("–", "-")
            out.write(clean.toByteArray(cp437))
        }

        fun line(str: String = "") {
            text(str + "\n")
        }

        fun center() = cmd(0x1B, 0x61, 0x01)
        fun left() = cmd(0x1B, 0x61, 0x00)
        fun bold(on: Boolean) = cmd(0x1B, 0x45, if (on) 1 else 0)
        fun bigTitle(on: Boolean) = cmd(0x1D, 0x21, if (on) 0x11 else 0x00) // 2x width & height
        fun doubleHeight(on: Boolean) = cmd(0x1D, 0x21, if (on) 0x01 else 0x00)

        val dashLine = "-".repeat(LINE_WIDTH)
        val eqLine = "=".repeat(LINE_WIDTH)

        // Initialize printer & set US-ASCII / CP437
        cmd(0x1B, 0x40)
        cmd(0x1B, 0x74, 0x00)

        // 1. TOP COMPANY / STATION HEADER
        center()
        val customCompany = getCompanyHeader()
        if (customCompany.isNotBlank() && !customCompany.equals(receipt.stationName, ignoreCase = true)) {
            bold(true)
            wrapText(customCompany.uppercase(Locale.US), LINE_WIDTH).forEach { line(it) }
            bold(false)
        }

        bold(true)
        doubleHeight(true)
        wrapText(receipt.stationName.ifBlank { "ALPHA ENERGY STATION" }.uppercase(Locale.US), LINE_WIDTH).forEach {
            line(it)
        }
        doubleHeight(false)
        bold(false)

        if (receipt.stationAddress.isNotBlank()) {
            wrapText(receipt.stationAddress, LINE_WIDTH).forEach { line(it) }
        }
        val metaParts = listOfNotNull(
            receipt.stationCode.takeIf { it.isNotBlank() }?.let { "STN:$it" },
            receipt.stationPhone.takeIf { it.isNotBlank() }?.let { "Tel:$it" }
        )
        if (metaParts.isNotEmpty()) {
            wrapText(metaParts.joinToString(" | "), LINE_WIDTH).forEach { line(it) }
        }

        val effectiveKra = receipt.kraPin.ifBlank { getKraPin() }
        if (effectiveKra.isNotBlank()) {
            line("PIN: $effectiveKra")
        }
        if (receipt.mpesaTill.isNotBlank()) {
            line("M-PESA TILL: ${receipt.mpesaTill}")
        }

        line(eqLine)

        // 2. RECEIPT TYPE TITLE (Credit vs Cash / M-Pesa / Visa Sales Receipt)
        bold(true)
        if (receipt.isCreditSale) {
            line("** CREDIT SALE RECEIPT **")
        } else {
            line("***** SALES RECEIPT *****")
        }
        bold(false)
        line(dashLine)

        // 3. METADATA ROWS
        left()
        val dateStr = formatNairobiDateTime(receipt.dateTimeMillis)
        line(twoCol("Receipt:", receipt.receiptNumber.take(22)))
        line(twoCol("Date:", dateStr))
        if (receipt.pumpOrCounterLabel.isNotBlank()) {
            wrapText("Unit: ${receipt.pumpOrCounterLabel}", LINE_WIDTH).forEach { line(it) }
        }
        wrapText("Sold To: ${receipt.customerName.ifBlank { "Walk-in Customer" }}", LINE_WIDTH).forEach {
            line(it)
        }
        if (receipt.vehicleReg.isNotBlank()) {
            line(twoCol("Vehicle:", receipt.vehicleReg.trim().uppercase(Locale.US).take(18)))
        }

        bold(true)
        line(twoCol("Pay Mode:", receipt.paymentMethodLabel.uppercase(Locale.US)))
        bold(false)

        if (!receipt.mpesaReceiptCode.isNullOrBlank()) {
            bold(true)
            line(twoCol("M-Pesa Code:", receipt.mpesaReceiptCode.uppercase(Locale.US)))
            bold(false)
        }
        if (receipt.attendantName.isNotBlank()) {
            line(twoCol("Attendant:", receipt.attendantName.take(20)))
        }

        // 4. ITEMIZED LINES
        line(dashLine)
        bold(true)
        line(twoCol("ITEM / QTY", "TOTAL(KES)"))
        bold(false)
        line(dashLine)

        val effectiveItems = receipt.items.ifEmpty {
            listOf(
                ThermalReceiptLine(
                    name = receipt.pumpOrCounterLabel.ifBlank { "Energy Sale" },
                    quantityText = "1",
                    unitPrice = receipt.totalAmount,
                    lineTotal = receipt.totalAmount
                )
            )
        }

        effectiveItems.forEach { item ->
            wrapText(item.name, LINE_WIDTH).forEach { line(it) }
            val qtyDetail = "  ${item.quantityText} @ ${fmtMoney(item.unitPrice)}"
            val lineAmt = fmtMoney(item.lineTotal)
            line(twoCol(qtyDetail, lineAmt))
        }

        line(dashLine)

        // 5. GRAND TOTAL + SPLIT TENDER (IF ANY)
        bold(true)
        doubleHeight(true)
        line(twoCol("TOTAL:", "KES ${fmtMoney(receipt.totalAmount)}"))
        doubleHeight(false)
        bold(false)

        if (receipt.cashSupplementAmount > 0.01 && receipt.mpesaPaidAmount > 0.01) {
            line(twoCol("  M-Pesa Paid:", fmtMoney(receipt.mpesaPaidAmount)))
            line(twoCol("  Cash Balance:", fmtMoney(receipt.cashSupplementAmount)))
        }

        // 6. CREDIT SETTLEMENT DETAILS (when Credit Sale)
        if (receipt.isCreditSale) {
            line(dashLine)
            bold(true)
            line("CREDIT ACCOUNT SUMMARY")
            bold(false)
            line(twoCol("Paid Amount:", "KES ${fmtMoney(receipt.creditPaidAmount)}"))
            line(twoCol("Today's Debt:", "KES ${fmtMoney(receipt.todayDebtAmount)}"))
            if (receipt.totalOutstandingDebt != null) {
                bold(true)
                line(twoCol("Total Debt:", "KES ${fmtMoney(receipt.totalOutstandingDebt)}"))
                bold(false)
            }
        }

        // 7. VAT INCLUSIVE BREAKDOWN (Supports Uniform & Mixed Combined-Sale Category Rates)
        val shouldPrintVat = receipt.showVatBreakdown ?: isShowVatBreakdown()
        if (shouldPrintVat && receipt.totalAmount > 0.0) {
            val groupedRates = linkedMapOf<Double, Double>()
            var exemptGross = 0.0
            effectiveItems.forEach { item ->
                if (item.lineTotal > 0.0) {
                    val lineCat = item.taxCategory ?: receipt.taxCategory
                    val resolvedRate = if (isVatEnabledFor(lineCat)) {
                        (item.vatRatePct ?: getVatRateFor(lineCat)).coerceIn(0.0, 50.0)
                    } else {
                        0.0
                    }
                    if (resolvedRate > 0.0) {
                        val key = round(resolvedRate * 100.0) / 100.0
                        groupedRates[key] = (groupedRates[key] ?: 0.0) + item.lineTotal
                    } else {
                        exemptGross += item.lineTotal
                    }
                }
            }

            if (groupedRates.isNotEmpty()) {
                line(dashLine)
                if (groupedRates.size == 1 && exemptGross <= 0.01) {
                    val onlyRate = groupedRates.keys.first()
                    val rateGross = groupedRates.values.first()
                    val divisor = 1.0 + (onlyRate / 100.0)
                    val netAmt = round((rateGross / divisor) * 100.0) / 100.0
                    val vatAmt = round((rateGross - netAmt) * 100.0) / 100.0
                    val rateLabel = if (onlyRate % 1.0 == 0.0) onlyRate.toInt().toString() else String.format(Locale.US, "%.1f", onlyRate)
                    line("Prices Inclusive of $rateLabel% VAT")
                    line(twoCol("Vatable Net:", "KES ${fmtMoney(netAmt)}"))
                    line(twoCol("VAT ($rateLabel%):", "KES ${fmtMoney(vatAmt)}"))
                } else {
                    line("VAT Summary (Tax Inclusive)")
                    var totalVatSum = 0.0
                    groupedRates.entries.sortedBy { it.key }.forEach { (rate, rateGross) ->
                        val divisor = 1.0 + (rate / 100.0)
                        val netAmt = round((rateGross / divisor) * 100.0) / 100.0
                        val vatAmt = round((rateGross - netAmt) * 100.0) / 100.0
                        totalVatSum += vatAmt
                        val rateLabel = if (rate % 1.0 == 0.0) rate.toInt().toString() else String.format(Locale.US, "%.1f", rate)
                        line(twoCol("Net ($rateLabel%):", "KES ${fmtMoney(netAmt)}"))
                        line(twoCol("VAT ($rateLabel%):", "KES ${fmtMoney(vatAmt)}"))
                    }
                    if (exemptGross > 0.01) {
                        line(twoCol("Zero/Exempt:", "KES ${fmtMoney(exemptGross)}"))
                    }
                    bold(true)
                    line(twoCol("Total VAT:", "KES ${fmtMoney(totalVatSum)}"))
                    bold(false)
                }
            } else if (exemptGross > 0.01) {
                line(dashLine)
                line(twoCol("VAT Exempt:", "KES ${fmtMoney(exemptGross)}"))
            }
        }

        // 8. ESC/POS QR CODE VERIFICATION BLOCK (eTIMS / Digital Verification)
        if (receipt.qrVerificationUrl.isNotBlank()) {
            line(dashLine)
            center()
            line("SCAN TO VERIFY RECEIPT")
            appendEscPosQrCode(out, receipt.qrVerificationUrl.trim(), moduleSize = 5)
            line("")
        }

        // 9. FOOTER
        line(eqLine)
        center()
        bold(true)
        line("Thank you for your business!")
        bold(false)
        line("Goods once sold are not")
        line("returnable. Safe journey!")
        line("Powered by AlphaPlus POS")
        line("")
        line("")
        line("")
        line("")

        // Partial paper feed & cut command (safely ignored on non-cutter P58E)
        cmd(0x1D, 0x56, 0x42, 0x03)

        return out.toByteArray()
    }

    /**
     * Generates raw ESC/POS bytes for an Attendant Mid-Shift / Pre-Close 58mm X-Report.
     */
    fun buildShiftXReport58mmBytes(report: ShiftXReportData): ByteArray {
        val out = ByteArrayOutputStream()
        val cp437 = runCatching { Charset.forName("CP437") }.getOrDefault(Charsets.US_ASCII)
        val dashLine = "-".repeat(LINE_WIDTH)
        val eqLine = "=".repeat(LINE_WIDTH)

        fun cmd(vararg bytes: Int) {
            for (b in bytes) out.write(b)
        }
        fun text(str: String) {
            out.write(
                str.replace("•", "-").replace("→", "->").replace("—", "-").replace("–", "-")
                    .toByteArray(cp437)
            )
        }
        fun line(str: String = "") = text(str + "\n")
        fun center() = cmd(0x1B, 0x61, 0x01)
        fun left() = cmd(0x1B, 0x61, 0x00)
        fun bold(on: Boolean) = cmd(0x1B, 0x45, if (on) 1 else 0)
        fun doubleHeight(on: Boolean) = cmd(0x1D, 0x21, if (on) 0x01 else 0x00)

        cmd(0x1B, 0x40)
        cmd(0x1B, 0x74, 0x00)

        center()
        bold(true)
        doubleHeight(true)
        wrapText(report.stationName.ifBlank { "ALPHA ENERGY STATION" }.uppercase(Locale.US), LINE_WIDTH).forEach {
            line(it)
        }
        doubleHeight(false)
        val effectiveKra = getKraPin()
        if (effectiveKra.isNotBlank()) line("PIN: $effectiveKra")
        line(eqLine)
        line("*** SHIFT X-REPORT (AUDIT) ***")
        bold(false)
        line(dashLine)

        left()
        line(twoCol("Attendant:", report.attendantName.ifBlank { "Staff" }.take(20)))
        line(twoCol("Shift:", report.shiftLabel))
        line(twoCol("Printed:", formatNairobiDateTime(report.generatedAtMillis)))

        if (report.activePumps.isNotEmpty()) {
            line(dashLine)
            bold(true)
            line(twoCol("OPEN PUMPS", "START METER"))
            bold(false)
            report.activePumps.forEach { p ->
                line(twoCol(p.pumpLabel.take(18), "${fmtMoney(p.openingLiters)} L"))
            }
        }

        val grossAllSales = report.mpesaSales + report.cashSales + report.visaSales +
            report.creditSales + report.lubesSales + report.gasesSales
        line(dashLine)
        bold(true)
        line("SHIFT COLLECTIONS BREAKDOWN")
        bold(false)
        line(twoCol("M-Pesa Sales:", "KES ${fmtMoney(report.mpesaSales)}"))
        line(twoCol("Cash Sales:", "KES ${fmtMoney(report.cashSales)}"))
        line(twoCol("Visa / Card:", "KES ${fmtMoney(report.visaSales)}"))
        line(twoCol("Credit Dispatches:", "KES ${fmtMoney(report.creditSales)}"))
        line(twoCol("Lubricants:", "KES ${fmtMoney(report.lubesSales)}"))
        line(twoCol("LPG Gases:", "KES ${fmtMoney(report.gasesSales)}"))
        bold(true)
        line(twoCol("GROSS TOTAL:", "KES ${fmtMoney(grossAllSales)}"))
        bold(false)

        line(dashLine)
        bold(true)
        line("CASH CUSTODY & RECONCILE")
        bold(false)
        line(twoCol("Gross Cash:", "KES ${fmtMoney(report.cashSales)}"))
        line(twoCol("- Office Drops:", "KES ${fmtMoney(report.cashDropsTotal)}"))
        line(twoCol("- Shift OPEX:", "KES ${fmtMoney(report.expensesTotal)}"))
        if (report.rttOffsetTotal > 0.01) {
            line(twoCol("- RTT Offsets:", "KES ${fmtMoney(report.rttOffsetTotal)}"))
        }
        line(dashLine)
        bold(true)
        doubleHeight(true)
        line(twoCol("CASH IN HAND:", "KES ${fmtMoney(report.remainingCashInHand)}"))
        doubleHeight(false)
        bold(false)

        line(dashLine)
        line("Attendant Sign: ________________")
        line("Supervisor Sign: _______________")
        line("")
        line("AlphaPlus Forecourt Audit")
        line("")
        line("")
        line("")
        cmd(0x1D, 0x56, 0x42, 0x03)
        return out.toByteArray()
    }

    /**
     * Emits standard ESC/POS QR Code Model 2 commands (`GS ( k` functions 165/167/169/180/181).
     * Supported natively on P58E / XPrinter / ZJiang 58mm thermal heads without bitmap memory overhead.
     */
    private fun appendEscPosQrCode(
        out: ByteArrayOutputStream,
        qrContent: String,
        moduleSize: Int = 5
    ) {
        val dataBytes = qrContent.toByteArray(Charsets.UTF_8)
        if (dataBytes.isEmpty() || dataBytes.size > 700) return
        val clampedSize = moduleSize.coerceIn(3, 8)

        // Select Model 2: GS ( k pL=4 pH=0 cn=49 fn=65 n1=50 n2=0
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00))
        // Set module size: GS ( k pL=3 pH=0 cn=49 fn=67 n
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, clampedSize.toByte()))
        // Set error correction level M (49): GS ( k pL=3 pH=0 cn=49 fn=69 n
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x31))
        // Store data: GS ( k pL pH cn=49 fn=80 m=48 data...
        val len = dataBytes.size + 3
        val pL = (len and 0xFF).toByte()
        val pH = ((len shr 8) and 0xFF).toByte()
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, pL, pH, 0x31, 0x50, 0x30))
        out.write(dataBytes)
        // Print QR symbol: GS ( k pL=3 pH=0 cn=49 fn=81 m=48
        out.write(byteArrayOf(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30))
    }

    private fun twoCol(left: String, right: String): String {
        val cleanRight = right.trim()
        val maxLeft = (LINE_WIDTH - cleanRight.length - 1).coerceAtLeast(1)
        val cleanLeft = if (left.length > maxLeft) left.take(maxLeft) else left
        val spaces = (LINE_WIDTH - cleanLeft.length - cleanRight.length).coerceAtLeast(1)
        return cleanLeft + " ".repeat(spaces) + cleanRight
    }

    private fun wrapText(text: String, width: Int): List<String> {
        val clean = text.trim()
        if (clean.isEmpty()) return emptyList()
        if (clean.length <= width) return listOf(clean)

        val result = mutableListOf<String>()
        var current = StringBuilder()
        for (word in clean.split(Regex("\\s+"))) {
            if (current.isEmpty()) {
                if (word.length <= width) {
                    current.append(word)
                } else {
                    word.chunked(width).forEach { result.add(it) }
                }
            } else if (current.length + 1 + word.length <= width) {
                current.append(' ').append(word)
            } else {
                result.add(current.toString())
                current = StringBuilder()
                if (word.length <= width) {
                    current.append(word)
                } else {
                    word.chunked(width).forEach { result.add(it) }
                }
            }
        }
        if (current.isNotEmpty()) result.add(current.toString())
        return result
    }

    private fun fmtMoney(amount: Double): String {
        return String.format(Locale.US, "%,.2f", amount)
    }

    private fun formatNairobiDateTime(millis: Long): String {
        val sdf = SimpleDateFormat("dd/MM/yyyy hh:mm a", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("Africa/Nairobi")
        return sdf.format(Date(millis))
    }

    // ==================== SHARED STATE TRANSITION HELPERS ====================

    suspend fun executePrint(
        current: PrinterUiState,
        receipt: ThermalReceiptData,
        overrideAddress: String? = null
    ): PrinterUiState = mapPrintResultToState(
        current = current,
        result = printReceipt58mm(receipt, overrideAddress),
        lastReceipt = receipt,
        pendingReceiptOnWait = receipt,
        pendingXReportOnWait = null
    )

    suspend fun executePrintXReport(
        current: PrinterUiState,
        report: ShiftXReportData,
        overrideAddress: String? = null
    ): PrinterUiState = mapPrintResultToState(
        current = current,
        result = printShiftXReport58mm(report, overrideAddress),
        lastReceipt = current.lastPrintableReceipt,
        pendingReceiptOnWait = null,
        pendingXReportOnWait = report
    )

    private fun mapPrintResultToState(
        current: PrinterUiState,
        result: ThermalPrintResult,
        lastReceipt: ThermalReceiptData?,
        pendingReceiptOnWait: ThermalReceiptData?,
        pendingXReportOnWait: ShiftXReportData?
    ): PrinterUiState = when {
        result.success -> current.copy(
            isPrintingReceipt = false,
            lastPrintableReceipt = lastReceipt,
            statusMessage = result.message,
            statusIsError = false,
            savedPrinterName = result.printerName ?: getSavedPrinterName(),
            pendingReceipt = null,
            pendingXReport = null,
            showPickerDialog = false
        )
        result.needsPermission -> current.copy(
            isPrintingReceipt = false,
            lastPrintableReceipt = lastReceipt,
            needsBluetoothPermission = true,
            pendingReceipt = pendingReceiptOnWait,
            pendingXReport = pendingXReportOnWait,
            statusMessage = result.message,
            statusIsError = true
        )
        result.needsPrinterSelection -> current.copy(
            isPrintingReceipt = false,
            lastPrintableReceipt = lastReceipt,
            showPickerDialog = true,
            pairedPrinters = getPairedPrinters().getOrElse { emptyList() },
            savedPrinterName = getSavedPrinterName(),
            pendingReceipt = pendingReceiptOnWait,
            pendingXReport = pendingXReportOnWait,
            statusMessage = result.message,
            statusIsError = true
        )
        else -> current.copy(
            isPrintingReceipt = false,
            lastPrintableReceipt = lastReceipt,
            statusMessage = result.message,
            statusIsError = true,
            savedPrinterName = getSavedPrinterName()
        )
    }

    fun openPickerState(current: PrinterUiState): PrinterUiState {
        if (!hasBluetoothPermissions()) {
            return current.copy(needsBluetoothPermission = true)
        }
        val printersResult = getPairedPrinters()
        return printersResult.fold(
            onSuccess = { list ->
                current.copy(
                    showPickerDialog = true,
                    pairedPrinters = list,
                    savedPrinterName = getSavedPrinterName()
                )
            },
            onFailure = { err ->
                current.copy(
                    showPickerDialog = true,
                    pairedPrinters = emptyList(),
                    savedPrinterName = getSavedPrinterName(),
                    statusMessage = err.message ?: "Unable to read paired printers",
                    statusIsError = true
                )
            }
        )
    }

    fun refreshPickerState(current: PrinterUiState): PrinterUiState {
        if (!hasBluetoothPermissions()) {
            return current.copy(needsBluetoothPermission = true)
        }
        return current.copy(
            pairedPrinters = getPairedPrinters().getOrElse { emptyList() },
            savedPrinterName = getSavedPrinterName()
        )
    }

    suspend fun executeTestPrint(current: PrinterUiState, stationName: String): PrinterUiState {
        if (!hasBluetoothPermissions()) {
            return current.copy(needsBluetoothPermission = true)
        }
        val result = printTest58mm(stationName)
        return current.copy(
            isPrintingReceipt = false,
            statusMessage = result.message,
            statusIsError = !result.success,
            savedPrinterName = result.printerName ?: getSavedPrinterName()
        )
    }

    fun saveTaxPreferencesState(
        vatFuel: Boolean,
        vatLubes: Boolean,
        vatGases: Boolean,
        kraPin: String,
        companyHeader: String,
        vatRatePct: Double = getVatRatePct()
    ) = saveTaxPreferences(vatFuel, vatLubes, vatGases, kraPin, companyHeader, vatRatePct)
}
