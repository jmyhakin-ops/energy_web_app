package com.energyapp.data.remote.models

import com.google.gson.annotations.SerializedName

// ==================== M-Pesa Models ====================

data class MpesaSTKPushRequest(
    @SerializedName("mobile_no")
    val mobileNo: String?,
    @SerializedName("amount")
    val amount: Double,
    @SerializedName("sale_id_no")
    val saleIdNo: String? = null,
    @SerializedName("pump_shift_id")
    val pumpShiftId: Int? = null,
    @SerializedName("attendant_id")
    val attendantId: Int? = null,
    @SerializedName("pump_id")
    val pumpId: Int? = null
)

data class MpesaSTKPushResponse(
    @SerializedName("success")
    val success: Boolean,
    @SerializedName("message")
    val message: String,
    @SerializedName("transaction_status")
    val transactionStatus: String,
    @SerializedName("result_description")
    val resultDescription: String,
    @SerializedName("sale_id")
    val saleId: Int,
    @SerializedName("mpesa_receipt_number")
    val mpesaReceiptNumber: String? = null,
    @SerializedName("checkout_request_id")
    val checkoutRequestID: String? = null
)

data class MpesaQueryRequest(
    @SerializedName("checkout_request_id")
    val checkoutRequestID: String
)

data class MpesaQueryResponse(
    @SerializedName("result_code")
    val resultCode: String?,
    @SerializedName("result_desc")
    val resultDesc: String?,
    @SerializedName("checkout_request_id")
    val checkoutRequestID: String?,
    @SerializedName("merchant_request_id")
    val merchantRequestID: String?,
    @SerializedName("customer_message")
    val customerMessage: String?
)

data class MpesaTransactionResponse(
    @SerializedName("checkout_request_id")
    val checkoutRequestID: String?,
    @SerializedName("merchant_request_id")
    val merchantRequestID: String?,
    @SerializedName("response_description")
    val responseDescription: String?,
    @SerializedName("customer_message")
    val customerMessage: String?
)

// ==================== User Models ====================

data class UserResponse(
    @SerializedName("user_id")
    val userId: Int,
    @SerializedName("full_name")
    val fullName: String,
    @SerializedName("username")
    val username: String,
    @SerializedName("mobile_no")
    val mobileNo: String?,
    @SerializedName("role_id")
    val roleId: Int,
    @SerializedName("is_active")
    val isActive: Boolean,
    @SerializedName("role_name")
    val roleName: String
)

// ==================== Pump Models ====================

data class PumpResponse(
    @SerializedName("pump_id")
    val pumpId: Int,
    @SerializedName("pump_name")
    val pumpName: String,
    @SerializedName("pump_type")
    val pumpType: String? = null,  // Nullable - may not exist in DB
    @SerializedName("is_active")
    val isActive: Boolean = true,
    @SerializedName("fuel_type_id")
    val fuelTypeId: Int? = null,
    @SerializedName("station_id")
    val stationId: Int? = null
)


// ==================== Shift Models ====================

data class ShiftResponse(
    @SerializedName("shift_id")
    val shiftId: Int,
    @SerializedName("shift_name")
    val shiftName: String,
    @SerializedName("start_time")
    val startTime: String,
    @SerializedName("end_time")
    val endTime: String
)

data class OpenShiftRequest(
    @SerializedName("pump_id")
    val pumpId: Int,
    @SerializedName("shift_id")
    val shiftId: Int,
    @SerializedName("attendant_id")
    val attendantId: Int,
    @SerializedName("station_id")
    val stationId: Int? = null,
    @SerializedName("opening_reading")
    val openingReading: Double,
    @SerializedName("opening_time")
    val openingTime: String,
    @SerializedName("opening_cash_float")
    val openingCashFloat: Double = 0.0,
    @SerializedName("opening_dipstick_reading")
    val openingDipstickReading: Double? = null,
    @SerializedName("opening_sales_amount")
    val openingSalesAmount: Double = 0.0,
    @SerializedName("fuel_price_per_liter")
    val fuelPricePerLiter: Double = 0.0,
    @SerializedName("handover_notes")
    val handoverNotes: String? = null
)

data class CloseShiftRequest(
    @SerializedName("closing_reading")
    val closingReading: Double,
    @SerializedName("closing_time")
    val closingTime: String,
    @SerializedName("amount_received")
    val amountReceived: Double,
    @SerializedName("total_liters")
    val totalLiters: Double = 0.0,
    @SerializedName("total_sales")
    val totalSales: Double = 0.0,
    @SerializedName("cash_sales")
    val cashSales: Double = 0.0,
    @SerializedName("mpesa_sales")
    val mpesaSales: Double = 0.0,
    @SerializedName("credit_sales")
    val creditSales: Double = 0.0,
    @SerializedName("shift_expenses")
    val shiftExpenses: Double = 0.0,
    @SerializedName("closing_dipstick_reading")
    val closingDipstickReading: Double? = null,
    @SerializedName("closing_cash_float")
    val closingCashFloat: Double? = null,
    @SerializedName("actual_cash_collected")
    val actualCashCollected: Double? = null,
    @SerializedName("cash_variance")
    val cashVariance: Double? = null,
    @SerializedName("handover_notes")
    val handoverNotes: String? = null,
    @SerializedName("is_closed")
    val isClosed: Boolean = true
)

data class PumpShiftResponse(
    @SerializedName("pump_shift_id")
    val pumpShiftId: Int,
    @SerializedName("pump_id")
    val pumpId: Int,
    @SerializedName("shift_id")
    val shiftId: Int,
    @SerializedName("attendant_id")
    val attendantId: Int,
    @SerializedName("station_id")
    val stationId: Int? = null,
    @SerializedName("opening_reading")
    val openingReading: Double,
    @SerializedName("opening_sales_amount")
    val openingSalesAmount: Double = 0.0,
    @SerializedName("opening_time")
    val openingTime: String,
    @SerializedName("opening_cash_float")
    val openingCashFloat: Double? = null,
    @SerializedName("opening_dipstick_reading")
    val openingDipstickReading: Double? = null,
    @SerializedName("fuel_price_per_liter")
    val fuelPricePerLiter: Double? = null,
    @SerializedName("closing_reading")
    val closingReading: Double?,
    @SerializedName("closing_time")
    val closingTime: String?,
    @SerializedName("closing_dipstick_reading")
    val closingDipstickReading: Double? = null,
    @SerializedName("closing_cash_float")
    val closingCashFloat: Double? = null,
    @SerializedName("total_cash_sales")
    val totalCashSales: Double? = null,
    @SerializedName("total_mpesa_sales")
    val totalMpesaSales: Double? = null,
    @SerializedName("mpesa_sales")
    val mpesaSales: Double? = null,
    @SerializedName("total_sales")
    val totalSales: Double? = null,
    @SerializedName("handover_notes")
    val handoverNotes: String? = null,
    @SerializedName("is_closed")
    val isClosed: Boolean
) {
    fun isHandoverLocked(): Boolean =
        !isClosed && !handoverNotes.isNullOrBlank() && handoverNotes.contains("[HANDOVER_LOCKED]")

    fun isTempClosed(): Boolean =
        isClosed && !handoverNotes.isNullOrBlank() && handoverNotes.contains("[TEMP_CLOSED]")
}

// ==================== Sales Models ====================

data class SaleResponse(
    @SerializedName("sale_id")
    val saleId: Int,
    @SerializedName("sale_id_no")
    val saleIdNo: String,
    @SerializedName("pump_shift_id")
    val pumpShiftId: Int,
    @SerializedName("pump_id")
    val pumpId: Int,
    @SerializedName("attendant_id")
    val attendantId: Int,
    @SerializedName("amount")
    val amount: Double,
    @SerializedName("customer_mobile_no")
    val customerMobileNo: String? = null,
    @SerializedName("transaction_status")
    val transactionStatus: String = "PENDING",
    @SerializedName("mpesa_receipt_number")
    val mpesaReceiptNumber: String? = null,
    @SerializedName("created_at")  // Changed from sale_time to match database
    val saleTime: String = "",
    @SerializedName("checkout_request_id")
    val checkoutRequestId: String? = null,
    @SerializedName("payment_method")
    val paymentMethod: String = "cash",
    @SerializedName("station_id")
    val stationId: Int? = null,
    @SerializedName("fuel_type_id")
    val fuelTypeId: Int? = null,
    @SerializedName("liters_sold")
    val litersSold: Double? = null,
    @SerializedName("price_per_liter")
    val pricePerLiter: Double? = null,
    @SerializedName("total_amount")
    val totalAmount: Double? = null
)

data class CreateSaleRequest(
    @SerializedName("sale_id_no")
    val saleIdNo: String,
    @SerializedName("pump_shift_id")
    val pumpShiftId: Int,
    @SerializedName("pump_id")
    val pumpId: Int,
    @SerializedName("attendant_id")
    val attendantId: Int,
    @SerializedName("amount")
    val amount: Double,
    @SerializedName("customer_mobile_no")
    val customerMobileNo: String,
    @SerializedName("transaction_status")
    val transactionStatus: String = "PENDING",
    @SerializedName("checkout_request_id")
    val checkoutRequestId: String? = null,
    // Additional detailed fields (matching web app)
    @SerializedName("station_id")
    val stationId: Int = 1,
    @SerializedName("fuel_type_id")
    val fuelTypeId: Int? = null,
    @SerializedName("liters_sold")
    val litersSold: Double = 0.0,
    @SerializedName("price_per_liter")
    val pricePerLiter: Double = 0.0,
    @SerializedName("total_amount")
    val totalAmount: Double = 0.0,
    @SerializedName("payment_method")
    val paymentMethod: String = "cash",
    @SerializedName("sale_time")
    val saleTime: String? = null,
    @SerializedName("mpesa_transaction_id")
    val mpesaTransactionId: String? = null,
    @SerializedName("mpesa_receipt_number")
    val mpesaReceiptNumber: String? = null
)

// ==================== Attendant Models ====================

data class AttendantSummary(
    @SerializedName("user_id")
    val userId: Int,
    @SerializedName("full_name")
    val fullName: String,
    @SerializedName("mobile_no")
    val mobileNo: String?,
    @SerializedName("is_active")
    val isActive: Boolean,
    @SerializedName("today_sales")
    val todaySales: Double,
    @SerializedName("transaction_count")
    val transactionCount: Int
)

// ==================== Attendant Station Assignment Models ====================

/**
 * Response model for attendant_stations table
 * Used to fetch user's assigned station, pump, and permissions
 */
data class AttendantStationResponse(
    @SerializedName("id")
    val id: Int,
    @SerializedName("attendant_id")
    val attendantId: Int,
    @SerializedName("station_id")
    val stationId: Int,
    @SerializedName("station_role")
    val stationRole: String? = "attendant",
    @SerializedName("can_view_own_sales")
    val canViewOwnSales: Boolean = true,
    @SerializedName("can_process_sales")
    val canProcessSales: Boolean = true,
    @SerializedName("can_manage_shift")
    val canManageShift: Boolean = false,
    @SerializedName("is_primary_station")
    val isPrimaryStation: Boolean = false,
    @SerializedName("assigned_at")
    val assignedAt: String? = null,
    @SerializedName("is_active")
    val isActive: Boolean = true
)

/**
 * Station response model
 */
data class StationResponse(
    @SerializedName("station_id")
    val stationId: Int,
    @SerializedName("station_code")
    val stationCode: String,
    @SerializedName("station_name")
    val stationName: String,
    @SerializedName("station_type")
    val stationType: String? = "petrol_station",
    @SerializedName("physical_address")
    val physicalAddress: String? = null,
    @SerializedName("city")
    val city: String? = null,
    @SerializedName("county")
    val county: String? = null,
    @SerializedName("region")
    val region: String? = null,
    @SerializedName("station_phone")
    val stationPhone: String? = null,
    @SerializedName("station_email")
    val stationEmail: String? = null,
    @SerializedName("manager_name")
    val managerName: String? = null,
    @SerializedName("manager_phone")
    val managerPhone: String? = null,
    @SerializedName("is_active")
    val isActive: Boolean = true,
    @SerializedName("is_online")
    val isOnline: Boolean = true,
    @SerializedName("is_24_hours")
    val is24Hours: Boolean = false,
    @SerializedName("last_sync_at")
    val lastSyncAt: String? = null,
    @SerializedName("mpesa_till_number")
    val mpesaTillNumber: String? = null,
    @SerializedName("mpesa_shortcode")
    val mpesaShortcode: String? = null,
    @SerializedName("mpesa_passkey")
    val mpesaPasskey: String? = null,
    @SerializedName("mpesa_consumer_key")
    val mpesaConsumerKey: String? = null,
    @SerializedName("mpesa_consumer_secret")
    val mpesaConsumerSecret: String? = null,
    @SerializedName("created_at")
    val createdAt: String? = null
)

/**
 * Expense response model matching the expenses table
 */
data class ExpenseResponse(
    @SerializedName("expense_id")
    val expenseId: Int,
    @SerializedName("expense_code")
    val expenseCode: String,
    @SerializedName("category")
    val category: String,
    @SerializedName("description")
    val description: String,
    @SerializedName("amount")
    val amount: Double,
    @SerializedName("station_id")
    val stationId: Int? = null,
    @SerializedName("vendor_name")
    val vendorName: String? = null,
    @SerializedName("invoice_number")
    val invoiceNumber: String? = null,
    @SerializedName("expense_date")
    val expenseDate: String,
    @SerializedName("due_date")
    val dueDate: String? = null,
    @SerializedName("status")
    val status: String = "pending",
    @SerializedName("created_by")
    val createdBy: Int? = null,
    @SerializedName("created_at")
    val createdAt: String? = null,
    @SerializedName("notes")
    val notes: String? = null
)

/**
 * Payroll response model matching the payroll table
 */
data class PayrollResponse(
    @SerializedName("payroll_id")
    val payrollId: Int,
    @SerializedName("payroll_code")
    val payrollCode: String,
    @SerializedName("user_id")
    val userId: Int,
    @SerializedName("pay_period")
    val payPeriod: String,
    @SerializedName("basic_salary")
    val basicSalary: Double = 0.0,
    @SerializedName("overtime_hours")
    val overtimeHours: Double = 0.0,
    @SerializedName("overtime_pay")
    val overtimePay: Double = 0.0,
    @SerializedName("allowances")
    val allowances: Double = 0.0,
    @SerializedName("bonuses")
    val bonuses: Double = 0.0,
    @SerializedName("gross_salary")
    val grossSalary: Double = 0.0,
    @SerializedName("paye")
    val paye: Double = 0.0,
    @SerializedName("nhif")
    val nhif: Double = 0.0,
    @SerializedName("nssf")
    val nssf: Double = 0.0,
    @SerializedName("housing_levy")
    val housingLevy: Double = 0.0,
    @SerializedName("salary_advance_deduction")
    val salaryAdvanceDeduction: Double = 0.0,
    @SerializedName("other_deductions")
    val otherDeductions: Double = 0.0,
    @SerializedName("total_deductions")
    val totalDeductions: Double = 0.0,
    @SerializedName("net_salary")
    val netSalary: Double = 0.0,
    @SerializedName("payment_method")
    val paymentMethod: String? = "bank",
    @SerializedName("payment_status")
    val paymentStatus: String? = "pending",
    @SerializedName("created_at")
    val createdAt: String? = null
)

/**
 * Fuel type response model
 */
data class FuelTypeResponse(
    @SerializedName("fuel_type_id")
    val fuelTypeId: Int,
    @SerializedName("fuel_name")
    val fuelName: String,
    @SerializedName("fuel_code")
    val fuelCode: String? = null,
    @SerializedName("description")
    val description: String? = null,
    @SerializedName("price_per_liter")
    val pricePerLiter: Double = 0.0,
    @SerializedName("color_code")
    val colorCode: String? = "#3B82F6",
    @SerializedName("is_active")
    val isActive: Boolean = true,
    @SerializedName("created_at")
    val createdAt: String? = null
)

/**
 * Combined user assignment with station details
 * Used after login to provide user with their assigned station info
 */
data class UserStationAssignment(
    val userId: Int,
    val stationId: Int,
    val stationName: String,
    val stationCode: String,
    val stationRole: String,
    val canProcessSales: Boolean,
    val canManageShift: Boolean,
    val isPrimaryStation: Boolean,
    val mpesaTillNumber: String? = null,
    val mpesaShortcode: String? = null
)

// ==================== Dip Readings & Refill Tank Stock ====================
data class DipReadingRequest(
    @SerializedName("station_id")
    val stationId: Int,
    @SerializedName("fuel_type_id")
    val fuelTypeId: Int,
    @SerializedName("reading_liters")
    val readingLiters: Double,
    @SerializedName("reading_type")
    val readingType: String = "manual",
    @SerializedName("recorded_by")
    val recordedBy: Int,
    @SerializedName("notes")
    val notes: String? = null
)

data class DipReadingResponse(
    @SerializedName("dip_reading_id")
    val dipReadingId: Int = 0,
    @SerializedName("station_id")
    val stationId: Int = 0,
    @SerializedName("fuel_type_id")
    val fuelTypeId: Int = 0,
    @SerializedName("reading_liters")
    val readingLiters: Double = 0.0,
    @SerializedName("reading_type")
    val readingType: String? = null,
    @SerializedName("notes")
    val notes: String? = null,
    @SerializedName("created_at")
    val createdAt: String? = null
)

data class FuelRefillResponse(
    @SerializedName("refill_id")
    val refillId: Int = 0,
    @SerializedName("refill_code")
    val refillCode: String? = null,
    @SerializedName("station_id")
    val stationId: Int? = null,
    @SerializedName("fuel_type_id")
    val fuelTypeId: Int? = null,
    @SerializedName("pump_id")
    val pumpId: Int? = null,
    @SerializedName("supplier_name")
    val supplierName: String? = null,
    @SerializedName("quantity_liters")
    val quantityLiters: Double = 0.0,
    @SerializedName("cost_per_liter")
    val costPerLiter: Double? = null,
    @SerializedName("delivery_date")
    val deliveryDate: String? = null,
    @SerializedName("created_at")
    val createdAt: String? = null
)

data class StartShiftBaseline(
    val autoOpeningMeter: Double = 0.0,
    val autoOpeningNozzle1: Double = 0.0,
    val autoOpeningNozzle2: Double = 0.0,
    val meterSourceLabel: String = "Initial meter",
    val autoOpeningDipLiters: Double = 0.0,
    val dipAnchorLiters: Double = 0.0,
    val dipAnchorLabel: String = "Book Stock (Refills − Sales)",
    val refillsSinceAnchor: Double = 0.0,
    val salesSinceAnchor: Double = 0.0,
    val latestRefillCode: String? = null,
    val latestRefillLiters: Double = 0.0,
    val autoCashFloat: Double = 0.0,
    val autoSalesDisplay: Double = 0.0,
    val exactFuelPrice: Double = 0.0
)

data class CloseShiftBaseline(
    val posSalesCount: Int = 0,
    val posRecordedLiters: Double = 0.0,
    val posTotalAmount: Double = 0.0,
    val mpesaSales: Double = 0.0,
    val creditSales: Double = 0.0,
    val cashSales: Double = 0.0,
    val openingNozzle1: Double = 0.0,
    val openingNozzle2: Double = 0.0,
    val autoClosingMeter: Double = 0.0,
    val autoClosingNozzle1: Double = 0.0,
    val autoClosingNozzle2: Double = 0.0,
    val expectedClosingDipLiters: Double = 0.0,
    val midShiftRefillsLiters: Double = 0.0,
    val latestMidShiftRefillCode: String? = null,
    val exactFuelPrice: Double = 0.0,
    val rttLiters: Double = 0.0,
    val rttReturnToTankLiters: Double = 0.0,
    val rttAmount: Double = 0.0,
    val attendantExpensesTotal: Double = 0.0,
    val attendantExpensesDetail: String = ""
)

data class NozzleMeterSnapshot(
    val pumpShiftId: Int = 0,
    val startNozzleA: Double = 0.0,
    val startNozzleB: Double = 0.0,
    val soldNozzleA: Double = 0.0,
    val soldNozzleB: Double = 0.0,
    val rttNozzleA: Double = 0.0,
    val rttNozzleB: Double = 0.0,
    val assignedNozzles: List<String> = listOf("A", "B")
) {
    val runningNozzleA: Double get() = startNozzleA + soldNozzleA + rttNozzleA
    val runningNozzleB: Double get() = startNozzleB + soldNozzleB + rttNozzleB

    fun startFor(nozzle: String): Double =
        if (nozzle.trim().equals("B", ignoreCase = true)) startNozzleB else startNozzleA

    fun runningFor(nozzle: String): Double =
        if (nozzle.trim().equals("B", ignoreCase = true)) runningNozzleB else runningNozzleA

    fun deltaFor(nozzle: String): Double =
        if (nozzle.trim().equals("B", ignoreCase = true)) (soldNozzleB + rttNozzleB) else (soldNozzleA + rttNozzleA)
}

// ==================== Return Fuel to Tank (RTT / Pump Test / Excess) ====================
data class FuelReturnRequest(
    @SerializedName("return_code")
    val returnCode: String,
    @SerializedName("station_id")
    val stationId: Int? = null,
    @SerializedName("pump_id")
    val pumpId: Int? = null,
    @SerializedName("nozzle_code")
    val nozzleCode: String = "A",
    @SerializedName("fuel_type_id")
    val fuelTypeId: Int? = null,
    @SerializedName("pump_shift_id")
    val pumpShiftId: Int? = null,
    @SerializedName("attendant_id")
    val attendantId: Int,
    @SerializedName("liters_returned")
    val litersReturned: Double,
    @SerializedName("price_per_liter")
    val pricePerLiter: Double,
    @SerializedName("amount_value")
    val amountValue: Double,
    @SerializedName("reason")
    val reason: String = "pump_testing",
    @SerializedName("returned_to_tank")
    val returnedToTank: Boolean = true,
    @SerializedName("deduct_from_pos_cash")
    val deductFromPosCash: Boolean = false,
    @SerializedName("notes")
    val notes: String? = null,
    @SerializedName("return_time")
    val returnTime: String? = null
)

data class FuelReturnResponse(
    @SerializedName("return_id")
    val returnId: Int = 0,
    @SerializedName("return_code")
    val returnCode: String? = null,
    @SerializedName("station_id")
    val stationId: Int? = null,
    @SerializedName("pump_id")
    val pumpId: Int? = null,
    @SerializedName("nozzle_code")
    val nozzleCode: String? = "A",
    @SerializedName("fuel_type_id")
    val fuelTypeId: Int? = null,
    @SerializedName("pump_shift_id")
    val pumpShiftId: Int? = null,
    @SerializedName("attendant_id")
    val attendantId: Int = 0,
    @SerializedName("liters_returned")
    val litersReturned: Double = 0.0,
    @SerializedName("price_per_liter")
    val pricePerLiter: Double = 0.0,
    @SerializedName("amount_value")
    val amountValue: Double = 0.0,
    @SerializedName("reason")
    val reason: String? = "pump_testing",
    @SerializedName("returned_to_tank")
    val returnedToTank: Boolean = true,
    @SerializedName("deduct_from_pos_cash")
    val deductFromPosCash: Boolean = false,
    @SerializedName("notes")
    val notes: String? = null,
    @SerializedName("return_time")
    val returnTime: String? = null,
    @SerializedName("created_at")
    val createdAt: String? = null
)

// ==================== Individual Cash Drops (Attendant -> Office) ====================
data class CashDropRequest(
    @SerializedName("drop_code")
    val dropCode: String,
    @SerializedName("station_id")
    val stationId: Int? = null,
    @SerializedName("pump_shift_id")
    val pumpShiftId: Int? = null,
    @SerializedName("attendant_id")
    val attendantId: Int,
    @SerializedName("received_by_name")
    val receivedByName: String? = "Station Office",
    @SerializedName("drop_amount")
    val dropAmount: Double,
    @SerializedName("cash_sales_at_drop")
    val cashSalesAtDrop: Double = 0.0,
    @SerializedName("remaining_cash_in_hand")
    val remainingCashInHand: Double = 0.0,
    @SerializedName("notes_breakdown")
    val notesBreakdown: String? = null,
    @SerializedName("status")
    val status: String = "confirmed",
    @SerializedName("drop_time")
    val dropTime: String? = null
)

data class CashDropResponse(
    @SerializedName("drop_id")
    val dropId: Int = 0,
    @SerializedName("drop_code")
    val dropCode: String? = null,
    @SerializedName("station_id")
    val stationId: Int? = null,
    @SerializedName("pump_shift_id")
    val pumpShiftId: Int? = null,
    @SerializedName("attendant_id")
    val attendantId: Int = 0,
    @SerializedName("received_by_name")
    val receivedByName: String? = null,
    @SerializedName("drop_amount")
    val dropAmount: Double = 0.0,
    @SerializedName("cash_sales_at_drop")
    val cashSalesAtDrop: Double = 0.0,
    @SerializedName("remaining_cash_in_hand")
    val remainingCashInHand: Double = 0.0,
    @SerializedName("notes_breakdown")
    val notesBreakdown: String? = null,
    @SerializedName("status")
    val status: String? = "confirmed",
    @SerializedName("bank_deposit_id")
    val bankDepositId: Int? = null,
    @SerializedName("drop_time")
    val dropTime: String? = null,
    @SerializedName("created_at")
    val createdAt: String? = null
)

data class TaxSettingsResponse(
    @SerializedName("setting_id")
    val settingId: Int = 0,
    @SerializedName("station_id")
    val stationId: Int = 0,
    @SerializedName("vat_rate_pct")
    val vatRatePct: Double = 8.0,
    @SerializedName("fuel_vat_rate_pct")
    val fuelVatRatePct: Double? = null,
    @SerializedName("lubes_vat_rate_pct")
    val lubesVatRatePct: Double? = null,
    @SerializedName("gases_vat_rate_pct")
    val gasesVatRatePct: Double? = null,
    @SerializedName("vat_enabled_fuel")
    val vatEnabledFuel: Boolean = true,
    @SerializedName("vat_enabled_lubes")
    val vatEnabledLubes: Boolean = true,
    @SerializedName("vat_enabled_gases")
    val vatEnabledGases: Boolean = true,
    @SerializedName("kra_pin")
    val kraPin: String = "",
    @SerializedName("company_display_name")
    val companyDisplayName: String = "",
    @SerializedName("show_vat_breakdown_on_receipts")
    val showVatBreakdownOnReceipts: Boolean = true,
    @SerializedName("updated_at")
    val updatedAt: String? = null
)

/** Format exact unrounded rate strings (e.g., 227.97 stays KES 227.97, 227.975 stays KES 227.975). */
fun formatExactPriceKes(price: Double, minDecimals: Int = 2): String {
    if (!price.isFinite() || price <= 0.0) return "KES 0.${"0".repeat(minDecimals)}"
    val cleaned = java.math.BigDecimal.valueOf(price).stripTrailingZeros()
    val plain = cleaned.toPlainString()
    val dotIdx = plain.indexOf('.')
    val intPart = if (dotIdx == -1) plain else plain.substring(0, dotIdx)
    val fracPart = if (dotIdx == -1) "" else plain.substring(dotIdx + 1)
    val paddedFrac = if (fracPart.length >= minDecimals) fracPart else fracPart.padEnd(minDecimals, '0')
    val intFormatted = intPart.toLongOrNull()?.let { String.format(java.util.Locale.US, "%,d", it) } ?: intPart
    return "KES $intFormatted.$paddedFrac"
}

data class TankCalibrationPointDto(
    @SerializedName("dip_mm")
    val dipMm: Double = 0.0,
    val liters: Double = 0.0
)

data class UndergroundTankResponse(
    @SerializedName("tank_id")
    val tankId: Int = 0,
    @SerializedName("station_id")
    val stationId: Int = 1,
    @SerializedName("tank_code")
    val tankCode: String = "",
    @SerializedName("tank_name")
    val tankName: String = "",
    @SerializedName("fuel_type_id")
    val fuelTypeId: Int? = null,
    @SerializedName("capacity_liters")
    val capacityLiters: Double = 20000.0,
    @SerializedName("dead_stock_liters")
    val deadStockLiters: Double = 0.0,
    @SerializedName("diameter_mm")
    val diameterMm: Double? = null,
    @SerializedName("length_mm")
    val lengthMm: Double? = null,
    @SerializedName("linked_pump_ids")
    val linkedPumpIds: List<Int> = emptyList(),
    @SerializedName("calibration_chart")
    val calibrationChart: List<TankCalibrationPointDto> = emptyList(),
    @SerializedName("is_active")
    val isActive: Boolean = true,
    val notes: String? = null
)

data class AppSettingsResponse(
    @SerializedName("station_id")
    val stationId: Int = 0,
    @SerializedName("company_name")
    val companyName: String = "ALPHA ENERGY PETROLEUM GROUP",
    @SerializedName("enable_fuel_pos")
    val enableFuelPos: Boolean = true,
    @SerializedName("enable_lubes_pos")
    val enableLubesPos: Boolean = true,
    @SerializedName("enable_gases_pos")
    val enableGasesPos: Boolean = true,
    @SerializedName("enable_credit_sales")
    val enableCreditSales: Boolean = true,
    @SerializedName("enable_cash_drops")
    val enableCashDrops: Boolean = true,
    @SerializedName("enable_rtt")
    val enableRtt: Boolean = true,
    @SerializedName("require_mpesa_link_for_mobile_sale")
    val requireMpesaLinkForMobileSale: Boolean = true,
    @SerializedName("epra_pms_loss_threshold_pct")
    val epraPmsLossThresholdPct: Double = 0.5,
    @SerializedName("epra_ago_loss_threshold_pct")
    val epraAgoLossThresholdPct: Double = 0.3,
    @SerializedName("water_ingress_alert_mm")
    val waterIngressAlertMm: Double = 20.0,
    @SerializedName("receipt_footer")
    val receiptFooter: String? = null,
    @SerializedName("updated_at")
    val updatedAt: String? = null
)