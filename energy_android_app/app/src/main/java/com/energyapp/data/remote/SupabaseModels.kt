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
    @SerializedName("fuel_price_per_liter")
    val fuelPricePerLiter: Double = 0.0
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
    @SerializedName("fuel_price_per_liter")
    val fuelPricePerLiter: Double? = null,
    @SerializedName("closing_reading")
    val closingReading: Double?,
    @SerializedName("closing_time")
    val closingTime: String?,
    @SerializedName("total_cash_sales")
    val totalCashSales: Double? = null,
    @SerializedName("total_mpesa_sales")
    val totalMpesaSales: Double? = null,
    @SerializedName("total_sales")
    val totalSales: Double? = null,
    @SerializedName("is_closed")
    val isClosed: Boolean
)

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
    val isPrimaryStation: Boolean
)

// ==================== Dip Readings ====================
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