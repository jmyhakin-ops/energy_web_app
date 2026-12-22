package com.energyapp.data.remote

import android.util.Log
import com.energyapp.BuildConfig
import com.energyapp.data.remote.models.*
import com.energyapp.util.PreferencesManager
import com.google.gson.GsonBuilder
import com.google.gson.annotations.SerializedName
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import org.mindrot.jbcrypt.BCrypt
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.*
import javax.inject.Inject
import javax.inject.Singleton
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

// ==================== Retrofit Interface ====================
interface SupabaseApi {
    @GET("users_new")
    suspend fun getUsers(
        @Query("select") select: String = "*,user_roles(role_name)"
    ): List<UserWithRole>

    @GET("users_new")
    suspend fun getUsersForSchema(
        @Header("Accept-Profile") profile: String,
        @Query("select") select: String = "*,user_roles(role_name)"
    ): List<UserWithRole>

    @GET("users_new")
    suspend fun getUserByUsername(
        @Query("username") username: String,
        @Query("select") select: String = "*,user_roles(role_name)"
    ): List<UserWithRole>

    @GET("users_new")
    suspend fun getUserByUsernameForSchema(
        @Header("Accept-Profile") profile: String,
        @Query("username") username: String,
        @Query("select") select: String = "*,user_roles(role_name)"
    ): List<UserWithRole>

    @GET("tenant_directory")
    suspend fun getTenantDirectoryByUsername(
        @Header("Accept-Profile") profile: String = "public",
        @Query("username") username: String,
        @Query("is_active") isActive: String = "eq.true",
        @Query("select") select: String = "schema_name"
    ): List<TenantDirectoryEntry>

    @GET("tenant_directory")
    suspend fun getActiveTenantSchemas(
        @Header("Accept-Profile") profile: String = "public",
        @Query("is_active") isActive: String = "eq.true",
        @Query("select") select: String = "schema_name"
    ): List<TenantDirectoryEntry>

    @POST("users_new")
    suspend fun createUser(@Body user: Map<String, @JvmSuppressWildcards Any>): List<UserWithRole>

    @PATCH("users_new")
    suspend fun updateUser(
        @Query("user_id") userId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any>
    ): List<UserWithRole>

    @DELETE("users_new")
    suspend fun deleteUser(
        @Query("user_id") userId: String
    )

    @GET("pumps")
    suspend fun getPumps(
        @Query("is_active") isActive: String = "eq.true"
    ): List<PumpResponse>

    @GET("pumps")
    suspend fun getPumpsByStation(
        @Query("station_id") stationId: String,
        @Query("is_active") isActive: String = "eq.true"
    ): List<PumpResponse>

    @GET("pumps")
    suspend fun getAllPumps(): List<PumpResponse>

    @POST("pumps")
    suspend fun createPump(@Body pump: Map<String, @JvmSuppressWildcards Any>): List<PumpResponse>

    @PATCH("pumps")
    suspend fun updatePump(
        @Query("pump_id") pumpId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any>
    ): List<PumpResponse>

    @DELETE("pumps")
    suspend fun deletePump(
        @Query("pump_id") pumpId: String
    )

    // ==================== Fuel Types ====================
    @GET("fuel_types")
    suspend fun getFuelTypes(
        @Query("is_active") isActive: String = "eq.true"
    ): List<FuelTypeResponse>

    @GET("fuel_types")
    suspend fun getFuelTypeById(
        @Query("fuel_type_id") fuelTypeId: String
    ): List<FuelTypeResponse>

    @POST("shifts")
    suspend fun createShift(@Body shift: Map<String, @JvmSuppressWildcards Any>): List<ShiftResponse>

    @PATCH("shifts")
    suspend fun updateShift(
        @Query("shift_id") shiftId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any>
    ): List<ShiftResponse>

    @DELETE("shifts")
    suspend fun deleteShift(
        @Query("shift_id") shiftId: String
    )

    @GET("shifts")
    suspend fun getShifts(): List<ShiftResponse>

    @GET("pump_shifts")
    suspend fun getOpenShifts(
        @Query("is_closed") isClosed: String = "eq.false"
    ): List<PumpShiftResponse>

    @GET("pump_shifts")
    suspend fun getActiveShiftForAttendant(
        @Query("attendant_id") attendantId: String,
        @Query("is_closed") isClosed: String = "eq.false",
        @Query("order") order: String = "opening_time.desc",
        @Query("limit") limit: Int = 1
    ): List<PumpShiftResponse>

    @GET("pump_shifts")
    suspend fun getAllActiveShiftsForAttendant(
        @Query("attendant_id") attendantId: String,
        @Query("is_closed") isClosed: String = "eq.false",
        @Query("order") order: String = "opening_time.desc"
    ): List<PumpShiftResponse>

    @GET("pump_shifts")
    suspend fun getRecentShiftsForAttendant(
        @Query("attendant_id") attendantId: String,
        @Query("order") order: String = "opening_time.desc",
        @Query("limit") limit: Int = 20
    ): List<PumpShiftResponse>

    @GET("pump_shifts")
    suspend fun getPumpShiftById(
        @Query("pump_shift_id") pumpShiftId: String
    ): List<PumpShiftResponse>

    @PATCH("pump_shifts")
    suspend fun updatePumpShiftFields(
        @Query("pump_shift_id") pumpShiftId: String,
        @Body body: Map<String, @JvmSuppressWildcards Any?>
    ): List<PumpShiftResponse>

    @POST("pump_shifts")
    suspend fun openShift(@Body request: OpenShiftRequest): List<PumpShiftResponse>

    @PATCH("pump_shifts")
    suspend fun closeShift(
        @Query("pump_shift_id") pumpShiftId: String,
        @Body request: CloseShiftRequest
    ): List<PumpShiftResponse>

    @GET("pump_shifts")
    suspend fun getPastClosedShiftsForStation(
        @Query("station_id") stationId: String,
        @Query("is_closed") isClosed: String = "eq.true",
        @Query("order") order: String = "closing_time.desc",
        @Query("limit") limit: Int = 30
    ): List<PumpShiftResponse>

    @PATCH("pump_shifts")
    suspend fun updatePumpShiftMpesaSales(
        @Query("pump_shift_id") pumpShiftId: String,
        @Body body: Map<String, @JvmSuppressWildcards Any>
    ): List<PumpShiftResponse>

    @GET("pump_shifts")
    suspend fun getPastClosedShiftsForPump(
        @Query("pump_id") pumpId: String,
        @Query("is_closed") isClosed: String = "eq.true",
        @Query("order") order: String = "closing_time.desc",
        @Query("limit") limit: Int = 5
    ): List<PumpShiftResponse>

    // ==================== Dip Readings & Refills ====================
    @POST("dip_readings")
    suspend fun createDipReading(@Body request: DipReadingRequest): List<Map<String, Any>>

    @GET("dip_readings")
    suspend fun getDipReadingsByStation(
        @Query("station_id") stationId: String,
        @Query("order") order: String = "created_at.desc",
        @Query("limit") limit: Int = 100
    ): List<DipReadingResponse>

    @GET("dip_readings")
    suspend fun getAllDipReadings(
        @Query("order") order: String = "created_at.desc",
        @Query("limit") limit: Int = 100
    ): List<DipReadingResponse>

    @GET("fuel_refills")
    suspend fun getFuelRefillsByStation(
        @Query("station_id") stationId: String,
        @Query("order") order: String = "delivery_date.desc",
        @Query("limit") limit: Int = 200
    ): List<FuelRefillResponse>

    @GET("fuel_refills")
    suspend fun getAllFuelRefills(
        @Query("order") order: String = "delivery_date.desc",
        @Query("limit") limit: Int = 200
    ): List<FuelRefillResponse>

    @GET("sales")
    suspend fun getSalesByStation(
        @Query("station_id") stationId: String,
        @Query("order") order: String = "created_at.desc",
        @Query("limit") limit: Int = 500
    ): List<SaleResponse>

    // ==================== Stations ====================
    @GET("stations")
    suspend fun getStations(
        @Query("order") order: String = "station_name.asc"
    ): List<StationResponse>

    @GET("stations")
    suspend fun getStationById(
        @Query("station_id") stationId: String
    ): List<StationResponse>

    @POST("stations")
    suspend fun createStation(@Body station: Map<String, @JvmSuppressWildcards Any?>): List<StationResponse>

    @PATCH("stations")
    suspend fun updateStation(
        @Query("station_id") stationId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<StationResponse>

    @DELETE("stations")
    suspend fun deleteStation(
        @Query("station_id") stationId: String
    )

    // ==================== Fuel Types (Full CRUD) ====================
    @GET("fuel_types")
    suspend fun getAllFuelTypes(
        @Query("order") order: String = "fuel_name.asc"
    ): List<FuelTypeResponse>

    @POST("fuel_types")
    suspend fun createFuelType(@Body fuelType: Map<String, @JvmSuppressWildcards Any?>): List<FuelTypeResponse>

    @PATCH("fuel_types")
    suspend fun updateFuelType(
        @Query("fuel_type_id") fuelTypeId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<FuelTypeResponse>

    @DELETE("fuel_types")
    suspend fun deleteFuelType(
        @Query("fuel_type_id") fuelTypeId: String
    )

    // ==================== Expenses ====================
    @GET("expenses")
    suspend fun getExpenses(
        @Query("order") order: String = "created_at.desc"
    ): List<ExpenseResponse>

    @GET("expenses")
    suspend fun getExpensesByCreator(
        @Query("created_by") createdBy: String,
        @Query("order") order: String = "created_at.desc",
        @Query("limit") limit: Int = 200
    ): List<ExpenseResponse>

    @POST("expenses")
    suspend fun createExpense(@Body expense: Map<String, @JvmSuppressWildcards Any?>): List<ExpenseResponse>

    @PATCH("expenses")
    suspend fun updateExpense(
        @Query("expense_id") expenseId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<ExpenseResponse>

    @DELETE("expenses")
    suspend fun deleteExpense(
        @Query("expense_id") expenseId: String
    )

    // ==================== Payroll ====================
    @GET("payroll")
    suspend fun getPayroll(
        @Query("order") order: String = "created_at.desc"
    ): List<PayrollResponse>

    @POST("payroll")
    suspend fun createPayroll(@Body payroll: Map<String, @JvmSuppressWildcards Any?>): List<PayrollResponse>

    @PATCH("payroll")
    suspend fun updatePayroll(
        @Query("payroll_id") payrollId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<PayrollResponse>

    // ==================== Attendant Station Assignments ====================
    @GET("attendant_stations")
    suspend fun getAttendantStations(
        @Query("attendant_id") attendantId: String,
        @Query("is_active") isActive: String = "eq.true"
    ): List<AttendantStationResponse>

    @GET("attendant_stations")
    suspend fun getAttendantPrimaryStation(
        @Query("attendant_id") attendantId: String,
        @Query("is_primary_station") isPrimary: String = "eq.true",
        @Query("is_active") isActive: String = "eq.true"
    ): List<AttendantStationResponse>

    // FIXED: Changed from sales_records to sales
    @GET("sales")
    suspend fun getAllSales(
        @Query("order") order: String = "created_at.desc"
    ): List<SaleResponse>

    // Fast query — scan recent sales to compute collision-safe next sequential receipt number
    @GET("sales")
    suspend fun getLatestSale(
        @Query("select") select: String = "sale_id,sale_id_no",
        @Query("order") order: String = "sale_id.desc",
        @Query("limit") limit: Int = 30
    ): List<SaleResponse>

    @GET("sales")
    suspend fun getSalesByAttendant(
        @Query("attendant_id") attendantId: String,
        @Query("order") order: String = "created_at.desc"
    ): List<SaleResponse>

    @GET("sales")
    suspend fun getSalesByPumpShift(
        @Query("pump_shift_id") pumpShiftId: String,
        @Query("order") order: String = "created_at.desc"
    ): List<SaleResponse>

    @POST("sales")
    suspend fun createSale(@Body saleRecord: Map<String, @JvmSuppressWildcards Any>): List<SaleResponse>

    // FIXED: Changed from sales_records to sales
    @PATCH("sales")
    suspend fun updateSaleStatus(
        @Query("sale_id") saleId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any>
    ): List<SaleResponse>

    // ==================== License Management ====================
    @GET("app_licenses")
    suspend fun getAllLicenses(
        @Query("order") order: String = "created_at.desc"
    ): List<LicenseDbResponse>

    @GET("app_licenses")
    suspend fun getLicenseByKey(
        @Query("license_key") licenseKey: String
    ): List<LicenseDbResponse>

    @GET("app_licenses")
    suspend fun getLicenseByDeviceId(
        @Query("activation_device_id") deviceId: String
    ): List<LicenseDbResponse>

    @GET("app_licenses")
    suspend fun getLicenseByPhone(
        @Query("client_phone") clientPhone: String
    ): List<LicenseDbResponse>

    @POST("app_licenses")
    suspend fun createLicense(@Body license: Map<String, @JvmSuppressWildcards Any?>): List<LicenseDbResponse>

    @PATCH("app_licenses")
    suspend fun updateLicense(
        @Query("license_key") licenseKey: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<LicenseDbResponse>

    @PATCH("app_licenses")
    suspend fun revokeLicense(
        @Query("license_id") licenseId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<LicenseDbResponse>

    // ==================== C2B Transactions (Payment Linking) ====================
    @GET("c2b_transactions")
    suspend fun getUnlinkedC2BTransactions(
        @Query("is_linked") isLinked: String = "eq.false",
        @Query("order") order: String = "created_at.desc",
        @Query("limit") limit: Int = 50,
        @Query("created_at") createdAtFilter: String? = null
    ): List<C2BTransactionResponse>

    @GET("c2b_transactions")
    suspend fun getUnlinkedC2BTransactionsByStation(
        @Query("station_id") stationId: String,
        @Query("is_linked") isLinked: String = "eq.false",
        @Query("order") order: String = "created_at.desc",
        @Query("limit") limit: Int = 50,
        @Query("created_at") createdAtFilter: String? = null
    ): List<C2BTransactionResponse>

    @GET("c2b_transactions")
    suspend fun searchUnlinkedC2BTransactions(
        @Query("is_linked") isLinked: String = "eq.false",
        @Query("mpesa_receipt") mpesaReceiptFilter: String,
        @Query("order") order: String = "created_at.desc",
        @Query("limit") limit: Int = 30
    ): List<C2BTransactionResponse>

    @GET("c2b_transactions")
    suspend fun searchUnlinkedC2BTransactionsByStation(
        @Query("station_id") stationId: String,
        @Query("is_linked") isLinked: String = "eq.false",
        @Query("mpesa_receipt") mpesaReceiptFilter: String,
        @Query("order") order: String = "created_at.desc",
        @Query("limit") limit: Int = 30
    ): List<C2BTransactionResponse>

    @GET("c2b_transactions")
    suspend fun getAllC2BTransactions(
        @Query("order") order: String = "created_at.desc"
    ): List<C2BTransactionResponse>

    @PATCH("c2b_transactions")
    suspend fun linkC2BTransaction(
        @Query("id") transactionId: String,
        @Query("is_linked") isLinkedFilter: String = "eq.false",
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<C2BTransactionResponse>

    @PATCH("c2b_transactions")
    suspend fun patchC2BTransactionUnconditional(
        @Query("id") transactionId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<C2BTransactionResponse>

    // ==================== Credit Customers ====================
    @GET("credit_customers")
    suspend fun getCreditCustomers(
        @Query("is_active") isActive: String = "eq.true",
        @Query("order") order: String = "customer_name.asc"
    ): List<CreditCustomerResponse>

    @PATCH("credit_customers")
    suspend fun updateCreditCustomer(
        @Query("credit_customer_id") creditCustomerId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<CreditCustomerResponse>

    @POST("credit_payments")
    suspend fun createCreditPayment(
        @Body payment: Map<String, @JvmSuppressWildcards Any?>
    ): List<Map<String, @JvmSuppressWildcards Any?>>

    // ==================== Lubricants & Lubricant Sales ====================
    @GET("lubricants")
    suspend fun getLubricants(
        @Query("is_active") isActive: String = "eq.true",
        @Query("order") order: String = "lubricant_name.asc"
    ): List<LubricantResponse>

    @GET("lubricants")
    suspend fun getLubricantById(
        @Query("lubricant_id") lubricantId: String
    ): List<LubricantResponse>

    @PATCH("lubricants")
    suspend fun updateLubricant(
        @Query("lubricant_id") lubricantId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<LubricantResponse>

    @GET("lubricant_sales")
    suspend fun getLubricantSales(
        @Query("order") order: String = "created_at.desc",
        @Query("limit") limit: Int = 50
    ): List<LubricantSaleResponse>

    @POST("lubricant_sales")
    suspend fun createLubricantSale(
        @Body sale: Map<String, @JvmSuppressWildcards Any>
    ): List<LubricantSaleResponse>

    // ==================== Gases & Gas Sales (LPG) ====================
    @GET("gases")
    suspend fun getGases(
        @Query("is_active") isActive: String = "eq.true",
        @Query("order") order: String = "gas_name.asc"
    ): List<GasResponse>

    @GET("gases")
    suspend fun getGasById(
        @Query("gas_id") gasId: String
    ): List<GasResponse>

    @PATCH("gases")
    suspend fun updateGas(
        @Query("gas_id") gasId: String,
        @Body updateData: Map<String, @JvmSuppressWildcards Any?>
    ): List<GasResponse>

    @GET("gas_sales")
    suspend fun getGasSales(
        @Query("order") order: String = "created_at.desc",
        @Query("limit") limit: Int = 50
    ): List<GasSaleResponse>

    @POST("gas_sales")
    suspend fun createGasSale(
        @Body sale: Map<String, @JvmSuppressWildcards Any>
    ): List<GasSaleResponse>

    // ==================== Individual Cash Drops ====================
    @POST("cash_drops")
    suspend fun createCashDrop(@Body request: CashDropRequest): List<CashDropResponse>

    @GET("cash_drops")
    suspend fun getCashDropsByAttendant(
        @Query("attendant_id") attendantId: String,
        @Query("order") order: String = "drop_time.desc",
        @Query("limit") limit: Int = 100
    ): List<CashDropResponse>

    @GET("cash_drops")
    suspend fun getCashDropsByStation(
        @Query("station_id") stationId: String,
        @Query("order") order: String = "drop_time.desc",
        @Query("limit") limit: Int = 200
    ): List<CashDropResponse>

    // ==================== Return Fuel to Tank (RTT) ====================
    @POST("fuel_returns")
    suspend fun createFuelReturn(@Body request: FuelReturnRequest): List<FuelReturnResponse>

    @GET("fuel_returns")
    suspend fun getFuelReturnsByAttendant(
        @Query("attendant_id") attendantId: String,
        @Query("order") order: String = "return_time.desc",
        @Query("limit") limit: Int = 200
    ): List<FuelReturnResponse>

    @GET("fuel_returns")
    suspend fun getFuelReturnsByShift(
        @Query("pump_shift_id") pumpShiftId: String,
        @Query("order") order: String = "return_time.desc",
        @Query("limit") limit: Int = 100
    ): List<FuelReturnResponse>

    // ==================== Station Tax & VAT Config Sync ====================
    @GET("tax_settings")
    suspend fun getTaxSettings(
        @Query("station_id") stationIdFilter: String = "in.(0)",
        @Query("order") order: String = "station_id.desc",
        @Query("limit") limit: Int = 1
    ): List<TaxSettingsResponse>

    @Headers("Prefer: resolution=merge-duplicates,return=representation")
    @POST("tax_settings")
    suspend fun upsertTaxSettings(
        @Query("on_conflict") onConflict: String = "station_id",
        @Body payload: Map<String, @JvmSuppressWildcards Any?>
    ): List<TaxSettingsResponse>

    // ==================== Underground Tanks & App Settings Sync ====================
    @GET("underground_tanks")
    suspend fun getUndergroundTanks(
        @Query("order") order: String = "tank_id.asc"
    ): List<UndergroundTankResponse>

    @GET("app_settings")
    suspend fun getAppSettings(
        @Query("station_id") stationIdFilter: String = "in.(0)",
        @Query("order") order: String = "station_id.desc",
        @Query("limit") limit: Int = 1
    ): List<AppSettingsResponse>
}

// ==================== Data Models ====================
data class UserWithRole(
    @SerializedName("user_id") val userId: Int,
    @SerializedName("full_name") val fullName: String,
    val username: String,
    @SerializedName("mobile_no") val mobileNo: String?,
    @SerializedName("role_id") val roleId: Int,
    @SerializedName("is_active") val isActive: Boolean,
    @SerializedName("password_hash") val passwordHash: String? = null,
    @SerializedName("user_roles") val userRoles: RoleData? = null
)

data class CreateUserRequest(
    @SerializedName("full_name") val fullName: String,
    val username: String,
    @SerializedName("mobile_no") val mobileNo: String? = null,
    @SerializedName("role_id") val roleId: Int,
    @SerializedName("is_active") val isActive: Boolean = true,
    @SerializedName("password_hash") val passwordHash: String
)

fun CreateUserRequest.toInsertMap(): Map<String, Any> {
    val map = mutableMapOf<String, Any>(
        "full_name" to fullName,
        "username" to username,
        "role_id" to roleId,
        "is_active" to isActive,
        "password_hash" to passwordHash
    )
    mobileNo?.takeIf { it.isNotBlank() }?.let { map["mobile_no"] = it }
    return map
}

data class RoleData(
    @SerializedName("role_name") val roleName: String
)

// License Database Response Model
data class LicenseDbResponse(
    @SerializedName("license_id") val licenseId: Int,
    @SerializedName("license_key") val licenseKey: String,
    @SerializedName("license_type") val licenseType: String,
    @SerializedName("client_name") val clientName: String?,
    @SerializedName("client_phone") val clientPhone: String?,
    @SerializedName("duration_days") val durationDays: Int,
    @SerializedName("max_devices") val maxDevices: Int,
    @SerializedName("is_activated") val isActivated: Boolean,
    @SerializedName("activation_device_id") val activationDeviceId: String?,
    @SerializedName("activation_date") val activationDate: String?,
    @SerializedName("expiration_date") val expirationDate: String?,
    @SerializedName("created_at") val createdAt: String?,
    @SerializedName("created_by") val createdBy: String?,
    @SerializedName("activation_count") val activationCount: Int,
    @SerializedName("is_revoked") val isRevoked: Boolean,
    @SerializedName("revoked_reason") val revokedReason: String?,
    @SerializedName("device_manufacturer") val deviceManufacturer: String?,
    @SerializedName("device_model") val deviceModel: String?
)

// C2B Transaction Response Model (for payment linking)
data class C2BTransactionResponse(
    val id: Int,
    @SerializedName("mpesa_receipt") val mpesaReceipt: String,
    val phone: String?,
    val amount: Double,
    @SerializedName("transaction_time") val transactionTime: String?,
    @SerializedName("account_reference") val accountReference: String?,
    @SerializedName("customer_name") val customerName: String?,
    @SerializedName("is_linked") val isLinked: Boolean,
    @SerializedName("linked_sale_id") val linkedSaleId: Int?,
    @SerializedName("linked_at") val linkedAt: String?,
    @SerializedName("linked_by") val linkedBy: Int?,
    @SerializedName("station_id") val stationId: Int?,
    @SerializedName("created_at") val createdAt: String?
) {
    // Masked phone number (e.g. 0720xxxx89 or 0119xxxx58)
    // Format: first 4 digits + xxxx + last 2 digits (masks only the middle 4 digits)
    val maskedPhone: String
        get() {
            var raw = phone?.trim() ?: ""

            // Check known SHA-256 hashes from Safaricom Daraja (resolved manually)
            val resolvedFromHash = when (raw.lowercase()) {
                "e0d16462f46491256b28737a02bb9751cb07bc4a2897fb5bd52e9b07d45cf32a" -> "0119087458"
                "db220574273dacc8c83fd7722fb4ac342bddf5aec1f4c072260f9ef3f5ba9c4a" -> "0720316175"
                else -> null
            }
            if (resolvedFromHash != null) {
                raw = resolvedFromHash
            }

            // Real Kenyan phone number (e.g. 0119087458, 254119087458, 0720316175)
            // Only mask the middle 4 digits: 0720xxxx89
            if (raw.length in 10..13 && (raw.startsWith("254") || raw.startsWith("07") || raw.startsWith("01"))) {
                val local = if (raw.startsWith("254")) "0" + raw.drop(3) else raw
                if (local.length == 10) {
                    // Keep first 4 + mask 4 middle + keep last 2 → e.g. 0720xxxx89
                    return "${local.take(4)}xxxx${local.takeLast(2)}"
                }
            }

            // If the phone is a SHA-256 hash (64 hex chars) or empty — Safaricom hides the real number.
            // Don't show a fake masked number. Return empty so the UI shows nothing.
            return ""
        }

    val displayPhone: String
        get() = maskedPhone
    
    // Formatted amount
    val displayAmount: String
        get() = "KES ${String.format("%,.0f", amount)}"

    private fun parseTransactionDate(): java.util.Date? {
        val raw = (transactionTime ?: createdAt)?.trim() ?: return null
        if (raw.isEmpty()) return null
        return try {
            val normalized = raw.replace(" ", "T")
            val hasEatOffset = normalized.endsWith("+03:00") || normalized.contains("+03:00")
            val cleanTs = normalized
                .substringBefore("+")
                .substringBefore("Z")
                .substringBefore(".")
                .take(19)
            val sdf = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", java.util.Locale.US)
            sdf.timeZone = if (hasEatOffset) {
                java.util.TimeZone.getTimeZone("GMT+03:00")
            } else {
                java.util.TimeZone.getTimeZone("UTC")
            }
            sdf.parse(cleanTs)
        } catch (_: Exception) {
            null
        }
    }

    // Real calendar date in Kenya EAT e.g. "07 Dec 2026" (never relative "Today"/"Yesterday")
    val displayRealDate: String
        get() {
            val raw = transactionTime ?: createdAt ?: return ""
            val date = parseTransactionDate() ?: return raw.take(10)
            val out = java.text.SimpleDateFormat("dd MMM yyyy", java.util.Locale.US)
            out.timeZone = java.util.TimeZone.getTimeZone("Africa/Nairobi")
            return out.format(date)
        }

    // Real clock time in Kenya EAT e.g. "06:15:32 AM"
    val displayRealTime: String
        get() {
            val raw = transactionTime ?: createdAt ?: return ""
            val date = parseTransactionDate() ?: return raw.substringAfter("T", "").take(8)
            val out = java.text.SimpleDateFormat("hh:mm:ss a", java.util.Locale.US)
            out.timeZone = java.util.TimeZone.getTimeZone("Africa/Nairobi")
            return out.format(date)
        }

    // Full real date + time in Kenya EAT e.g. "07 Dec 2026 • 06:15:32 AM"
    val displayDateTime: String
        get() {
            val realDate = displayRealDate
            val realTime = displayRealTime
            return when {
                realDate.isNotEmpty() && realTime.isNotEmpty() -> "$realDate • $realTime"
                realDate.isNotEmpty() -> realDate
                else -> (transactionTime ?: createdAt ?: "").take(19).replace("T", " ")
            }
        }

    // Always real date label (e.g. "07 Dec 2026") — replaces relative "Today" / "Yesterday"
    val displayDateLabel: String
        get() = displayRealDate
}
// Credit Customer Response Model
data class CreditCustomerResponse(
    @SerializedName("credit_customer_id") val creditCustomerId: Int,
    @SerializedName("customer_name") val customerName: String,
    val phone: String?,
    val email: String?,
    @SerializedName("credit_limit") val creditLimit: Double?,
    @SerializedName("outstanding_balance") val outstandingBalance: Double?,
    @SerializedName("is_active") val isActive: Boolean
)

// Lubricant Product Model (mirrors Supabase lubricants table)
data class LubricantResponse(
    @SerializedName("lubricant_id") val lubricantId: Int,
    @SerializedName("lubricant_code") val lubricantCode: String = "",
    @SerializedName("lubricant_name") val lubricantName: String,
    val brand: String? = null,
    val category: String = "engine_oil",
    @SerializedName("size_ml") val sizeMl: Int = 1000,
    val unit: String? = null,
    @SerializedName("selling_price") val sellingPrice: Double = 0.0,
    @SerializedName("buying_price") val buyingPrice: Double = 0.0,
    @SerializedName("stock_quantity") val stockQuantity: Int = 0,
    @SerializedName("reorder_level") val reorderLevel: Int = 5,
    @SerializedName("color_code") val colorCode: String? = null,
    @SerializedName("is_active") val isActive: Boolean = true
)

// Lubricant Sale Model (mirrors Supabase lubricant_sales table)
data class LubricantSaleResponse(
    @SerializedName("sale_id") val saleId: Int? = null,
    val id: Int? = null,
    @SerializedName("lubricant_id") val lubricantId: Int,
    @SerializedName("station_id") val stationId: Int? = null,
    @SerializedName("attendant_id") val attendantId: Int? = null,
    val quantity: Int,
    @SerializedName("unit_price") val unitPrice: Double,
    @SerializedName("total_amount") val totalAmount: Double,
    @SerializedName("payment_method") val paymentMethod: String,
    @SerializedName("mpesa_receipt") val mpesaReceipt: String? = null,
    @SerializedName("created_at") val createdAt: String? = null
)

data class LubricantCartSaleLine(
    val lubricant: LubricantResponse,
    val quantity: Int,
    val lineTotalAmount: Double,
    val paymentMethod: String? = null,
    val mpesaReceipt: String? = null,
    val deductStockUnits: Int = quantity
)

data class LubricantBatchSaleOutcome(
    val firstSaleId: Int?,
    val updatedStockByLubricantId: Map<Int, Int>
)

// Gas Cylinder Product Model (mirrors Supabase gases table)
data class GasResponse(
    @SerializedName("gas_id") val gasId: Int,
    @SerializedName("gas_code") val gasCode: String = "",
    @SerializedName("gas_name") val gasName: String,
    val brand: String? = null,
    val category: String = "refill_13kg",
    @SerializedName("weight_kg") val weightKg: Double = 13.0,
    @SerializedName("sale_type") val saleType: String = "refill",
    @SerializedName("selling_price") val sellingPrice: Double = 0.0,
    @SerializedName("buying_price") val buyingPrice: Double = 0.0,
    @SerializedName("stock_quantity") val stockQuantity: Int = 0,
    @SerializedName("empty_cylinders") val emptyCylinders: Int = 0,
    @SerializedName("reorder_level") val reorderLevel: Int = 5,
    @SerializedName("color_code") val colorCode: String? = null,
    @SerializedName("is_active") val isActive: Boolean = true
)

// Gas Sale Model (mirrors Supabase gas_sales table)
data class GasSaleResponse(
    @SerializedName("sale_id") val saleId: Int? = null,
    val id: Int? = null,
    @SerializedName("gas_id") val gasId: Int,
    @SerializedName("station_id") val stationId: Int? = null,
    @SerializedName("attendant_id") val attendantId: Int? = null,
    val quantity: Int,
    @SerializedName("unit_price") val unitPrice: Double,
    @SerializedName("total_amount") val totalAmount: Double,
    @SerializedName("payment_method") val paymentMethod: String,
    @SerializedName("mpesa_receipt") val mpesaReceipt: String? = null,
    @SerializedName("created_at") val createdAt: String? = null
)

data class GasCartSaleLine(
    val gas: GasResponse,
    val quantity: Int,
    val lineTotalAmount: Double,
    val paymentMethod: String? = null,
    val mpesaReceipt: String? = null,
    val deductStockUnits: Int = quantity
)

data class GasBatchSaleOutcome(
    val firstSaleId: Int?,
    val updatedStockByGasId: Map<Int, Int>
)

data class TenantDirectoryEntry(
    @SerializedName("schema_name") val schemaName: String
)

@Singleton
class SupabaseApiService @Inject constructor(
    private val mpesaBackendService: MpesaBackendService,
    private val preferencesManager: PreferencesManager
) {
    private val TAG = "SupabaseApiService"
    private val api: SupabaseApi
    private val c2bApi: SupabaseApi

    companion object {
        private val SUPABASE_URL: String get() = "${BuildConfig.SUPABASE_URL.trimEnd('/')}/rest/v1/"
        private val SUPABASE_ANON_KEY: String get() = BuildConfig.SUPABASE_ANON_KEY

        // Live Safaricom Daraja Till Webhook Host (centralized in Gradle BuildConfig)
        private val C2B_SUPABASE_URL: String get() = BuildConfig.C2B_SUPABASE_URL
        private val C2B_SUPABASE_ANON_KEY: String get() = BuildConfig.C2B_SUPABASE_ANON_KEY
    }

    init {
        val loggingInterceptor = HttpLoggingInterceptor { message ->
            Log.d(TAG, "HTTP: $message")
        }.apply {
            redactHeader("apikey")
            redactHeader("Authorization")
            level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BASIC else HttpLoggingInterceptor.Level.NONE
        }

        val authInterceptor = Interceptor { chain ->
            val originalRequest = chain.request()
            val activeSchema = preferencesManager.getDbSchemaSync()
            val builder = originalRequest.newBuilder()
                .header("apikey", SUPABASE_ANON_KEY)
                .header("Authorization", "Bearer $SUPABASE_ANON_KEY")
                .header("Content-Type", "application/json")
                .header("Prefer", "return=representation")
            if (originalRequest.header("Accept-Profile") == null && activeSchema != "public") {
                builder.header("Accept-Profile", activeSchema)
            }
            if (originalRequest.header("Content-Profile") == null && activeSchema != "public") {
                builder.header("Content-Profile", activeSchema)
            }
            chain.proceed(builder.build())
        }

        val httpClient = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(25, TimeUnit.SECONDS)
            .writeTimeout(25, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .addInterceptor(authInterceptor)
            .addInterceptor(loggingInterceptor)
            .build()

        val gson = GsonBuilder()
            .setLenient()
            .create()

        val retrofit = Retrofit.Builder()
            .baseUrl(SUPABASE_URL)
            .client(httpClient)
            .addConverterFactory(GsonConverterFactory.create(gson))
            .build()

        api = retrofit.create(SupabaseApi::class.java)

        // C2B Live API Client pointing to Safaricom Daraja Webhook host
        val c2bAuthInterceptor = Interceptor { chain ->
            val originalRequest = chain.request()
            val newRequest = originalRequest.newBuilder()
                .header("apikey", C2B_SUPABASE_ANON_KEY)
                .header("Authorization", "Bearer $C2B_SUPABASE_ANON_KEY")
                .header("Content-Type", "application/json")
                .header("Prefer", "return=representation")
                .build()
            chain.proceed(newRequest)
        }

        val c2bHttpClient = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(25, TimeUnit.SECONDS)
            .writeTimeout(25, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .addInterceptor(c2bAuthInterceptor)
            .addInterceptor(loggingInterceptor)
            .build()

        val c2bRetrofit = Retrofit.Builder()
            .baseUrl(C2B_SUPABASE_URL)
            .client(c2bHttpClient)
            .addConverterFactory(GsonConverterFactory.create(gson))
            .build()

        c2bApi = c2bRetrofit.create(SupabaseApi::class.java)
    }

    // ==================== Authentication (Zero-Click Tenant Routing) ====================
    private suspend fun collectCandidateSchemasForUser(
        activeSchema: String,
        trimmedUsername: String?
    ): List<String> {
        val candidates = linkedSetOf(activeSchema)
        if (!trimmedUsername.isNullOrBlank()) {
            try {
                api.getTenantDirectoryByUsername(username = "ilike.$trimmedUsername")
                    .mapNotNull { entry -> PreferencesManager.sanitizeSchema(entry.schemaName) }
                    .forEach { candidates.add(it) }
            } catch (e: Exception) {
                Log.d(TAG, "Tenant username directory check skipped: ${e.message}")
            }
        }
        try {
            api.getActiveTenantSchemas()
                .mapNotNull { entry -> PreferencesManager.sanitizeSchema(entry.schemaName) }
                .forEach { candidates.add(it) }
        } catch (e: Exception) {
            Log.d(TAG, "Tenant schemas list skipped: ${e.message}")
        }
        candidates.add("public")
        return candidates.toList()
    }

    suspend fun login(username: String, password: String): Result<UserResponse> = withContext(Dispatchers.IO) {
        try {
            val trimmedUsername = username.trim()
            if (trimmedUsername.isEmpty() || trimmedUsername.contains('%') || trimmedUsername.contains('*')) {
                return@withContext Result.failure(Exception("Invalid username or password"))
            }
            val activeSchema = preferencesManager.getDbSchemaSync()
            val schemas = collectCandidateSchemasForUser(activeSchema, trimmedUsername)

            var matchedSchema = activeSchema
            var matchedUser: UserWithRole? = null
            var disabledHit = false

            for (schemaCandidate in schemas) {
                val users = try {
                    api.getUserByUsernameForSchema(
                        profile = schemaCandidate,
                        username = "ilike.$trimmedUsername"
                    )
                } catch (e: Exception) {
                    Log.w(TAG, "Schema probe '$schemaCandidate' skipped: ${e.message}")
                    emptyList()
                }
                val exact = users.firstOrNull {
                    it.username.trim().equals(trimmedUsername, ignoreCase = true)
                } ?: continue

                if (validatePassword(password, exact.passwordHash)) {
                    if (!exact.isActive) {
                        disabledHit = true
                        continue
                    }
                    matchedUser = exact
                    matchedSchema = schemaCandidate
                    break
                }
            }

            if (matchedUser == null) {
                if (disabledHit) {
                    return@withContext Result.failure(
                        Exception("🔒 Access Locked: Manager/Admin has locked your account because your shift access is disabled. Ask Manager to allow access.")
                    )
                }
                Log.w(TAG, "❌ Invalid credentials or unmatched schema for login")
                return@withContext Result.failure(Exception("Invalid username or password"))
            }

            // Persist matched customer schema cleanly so all subsequent API calls target this customer
            if (matchedSchema != activeSchema) {
                preferencesManager.setDbSchema(matchedSchema)
            }

            Log.d(TAG, "✅ Login successful on schema=$matchedSchema")
            val roleName = matchedUser.userRoles?.roleName ?: "Unknown"
            val userResponse = UserResponse(
                userId = matchedUser.userId,
                fullName = matchedUser.fullName,
                username = matchedUser.username,
                mobileNo = matchedUser.mobileNo,
                roleId = matchedUser.roleId,
                isActive = matchedUser.isActive,
                roleName = roleName
            )
            Result.success(userResponse)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Login failed")
            Result.failure(Exception("Login failed: ${e.message}"))
        }
    }

    /**
     * Authenticates a License Administrator strictly against live Supabase users_new
     * (eliminates hardcoded plaintext backdoor credentials from compiled APKs).
     */
    suspend fun authenticateLicenseAdmin(username: String, password: String): Result<UserResponse> = withContext(Dispatchers.IO) {
        val loginRes = login(username, password)
        if (loginRes.isFailure) return@withContext loginRes
        val user = loginRes.getOrThrow()
        val normalizedRole = user.roleName?.trim()?.lowercase(Locale.US).orEmpty()
        val isSuperAdmin = normalizedRole.contains("super") ||
            normalizedRole == "admin" ||
            normalizedRole == "director" ||
            user.roleId == 1 ||
            user.roleId == 5
        if (!isSuperAdmin) {
            return@withContext Result.failure(
                Exception("Access denied: Super Admin or Admin credentials required.")
            )
        }
        Result.success(user)
    }

    private fun validatePassword(plainPassword: String, hashedPassword: String?): Boolean {
        if (hashedPassword.isNullOrEmpty()) {
            Log.e(TAG, "❌ No password hash found in database")
            return false
        }
        return try {
            when {
                hashedPassword.startsWith("$2") -> BCrypt.checkpw(plainPassword, hashedPassword)
                hashedPassword.length == 64 -> {
                    val digest = MessageDigest.getInstance("SHA-256").digest(plainPassword.toByteArray(Charsets.UTF_8))
                    val hexBytes = digest.joinToString("") { "%02x".format(it) }.lowercase().toByteArray(Charsets.UTF_8)
                    val targetBytes = hashedPassword.lowercase().toByteArray(Charsets.UTF_8)
                    MessageDigest.isEqual(hexBytes, targetBytes)
                }
                else -> {
                    Log.w(TAG, "⚠️ Rejected unhashed password format")
                    false
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Password validation error")
            false
        }
    }

    // PIN-based login for pump attendants (auto-resolves isolated customer schemas too)
    suspend fun loginWithPin(pin: String): Result<UserResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔐 Attempting PIN login")
            val activeSchema = preferencesManager.getDbSchemaSync()
            val schemas = collectCandidateSchemasForUser(activeSchema, null)

            var matchedSchema = activeSchema
            var matchedUser: UserWithRole? = null
            var disabledUser: UserWithRole? = null

            for (schemaCandidate in schemas) {
                val users = try {
                    api.getUsersForSchema(profile = schemaCandidate)
                } catch (e: Exception) {
                    Log.w(TAG, "PIN schema probe '$schemaCandidate' skipped: ${e.message}")
                    emptyList()
                }
                val attendants = users.filter {
                    it.roleId == 2 || (it.userRoles?.roleName?.contains("attendant", ignoreCase = true) == true)
                }
                val hit = attendants.find { user ->
                    val digits = user.mobileNo?.filter { it.isDigit() }
                    digits != null && digits.length >= 9 && digits.takeLast(4) == pin
                } ?: attendants.find { user ->
                    validatePassword(pin, user.passwordHash)
                } ?: continue

                if (!hit.isActive) {
                    disabledUser = hit
                    continue
                }
                matchedUser = hit
                matchedSchema = schemaCandidate
                break
            }

            if (matchedUser == null) {
                if (disabledUser != null) {
                    Log.w(TAG, "🔒 PIN login denied — Manager locked attendant")
                    return@withContext Result.failure(
                        Exception("🔒 Account Locked by Manager: Shift access is disabled. Please ask your Manager/Admin to unlock your account before logging in.")
                    )
                }
                Log.w(TAG, "❌ Attendant PIN verification failed")
                return@withContext Result.failure(Exception("Invalid PIN. Please try again."))
            }

            if (matchedSchema != activeSchema) {
                preferencesManager.setDbSchema(matchedSchema)
            }

            Log.d(TAG, "✅ PIN Login successful on schema=$matchedSchema")
            val roleName = matchedUser.userRoles?.roleName ?: "Pump Attendant"
            val userResponse = UserResponse(
                userId = matchedUser.userId,
                fullName = matchedUser.fullName,
                username = matchedUser.username,
                mobileNo = matchedUser.mobileNo,
                roleId = matchedUser.roleId,
                isActive = matchedUser.isActive,
                roleName = roleName
            )
            Result.success(userResponse)
        } catch (e: Exception) {
            Log.e(TAG, "❌ PIN Login failed")
            Result.failure(Exception("PIN Login failed: ${e.message}"))
        }
    }

    // ==================== Pumps ====================
    suspend fun getPumps(): Result<List<PumpResponse>> = withContext(Dispatchers.IO) {
        try {
            val pumps = api.getPumps()
            Result.success(pumps)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching pumps: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getPumpsByStation(stationId: Int): Result<List<PumpResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔍 Fetching pumps for station_id=$stationId")
            val pumps = api.getPumpsByStation(stationId = "eq.$stationId")
            Log.d(TAG, "✅ Found ${pumps.size} pumps for station $stationId")
            Result.success(pumps)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching pumps by station: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getAllPumps(): Result<List<PumpResponse>> = withContext(Dispatchers.IO) {
        try {
            val pumps = api.getAllPumps()
            Result.success(pumps)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching all pumps: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun createPump(name: String, type: String): Result<PumpResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🚀 Creating pump: $name")
            val pumpData = mapOf<String, Any>(
                "pump_name" to name,
                "pump_type" to type,
                "is_active" to true
            )
            val result = api.createPump(pumpData)
            if (result.isNotEmpty()) {
                Log.d(TAG, "✅ Pump created successfully")
                Result.success(result.first())
            } else {
                Result.failure(Exception("Failed to create pump"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error creating pump: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun updatePump(pumpId: Int, name: String, type: String, isActive: Boolean): Result<PumpResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔄 Updating pump: $pumpId")
            val updateData = mapOf<String, Any>(
                "pump_name" to name,
                "pump_type" to type,
                "is_active" to isActive
            )
            val result = api.updatePump("eq.$pumpId", updateData)
            if (result.isNotEmpty()) {
                Log.d(TAG, "✅ Pump updated successfully")
                Result.success(result.first())
            } else {
                Result.failure(Exception("Failed to update pump"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error updating pump: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun deletePump(pumpId: Int): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🗑️ Deleting pump: $pumpId")
            api.deletePump("eq.$pumpId")
            Log.d(TAG, "✅ Pump deleted successfully")
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error deleting pump: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== Fuel Types ====================
    suspend fun getFuelTypes(): Result<List<FuelTypeResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "⛽ Fetching fuel types...")
            val fuelTypes = api.getFuelTypes()
            Log.d(TAG, "✅ Retrieved ${fuelTypes.size} fuel types")
            Result.success(fuelTypes)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching fuel types: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getFuelTypeById(fuelTypeId: Int): Result<FuelTypeResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "⛽ Fetching fuel type: $fuelTypeId")
            val fuelTypes = api.getFuelTypeById("eq.$fuelTypeId")
            if (fuelTypes.isNotEmpty()) {
                Result.success(fuelTypes.first())
            } else {
                Result.failure(Exception("Fuel type not found"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching fuel type: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== Shifts ====================
    suspend fun getShifts(): Result<List<ShiftResponse>> = withContext(Dispatchers.IO) {
        try {
            val shifts = api.getShifts()
            Result.success(shifts)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching shifts: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun createShiftDefinition(name: String, startTime: String, endTime: String): Result<ShiftResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🚀 Creating shift: $name")
            val shiftData = mapOf<String, Any>(
                "shift_name" to name,
                "start_time" to startTime,
                "end_time" to endTime
            )
            val result = api.createShift(shiftData)
            if (result.isNotEmpty()) {
                Log.d(TAG, "✅ Shift created successfully")
                Result.success(result.first())
            } else {
                Result.failure(Exception("Failed to create shift"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error creating shift: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun updateShiftDefinition(shiftId: Int, name: String, startTime: String, endTime: String): Result<ShiftResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔄 Updating shift: $shiftId")
            val updateData = mapOf<String, Any>(
                "shift_name" to name,
                "start_time" to startTime,
                "end_time" to endTime
            )
            val result = api.updateShift("eq.$shiftId", updateData)
            if (result.isNotEmpty()) {
                Log.d(TAG, "✅ Shift updated successfully")
                Result.success(result.first())
            } else {
                Result.failure(Exception("Failed to update shift"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error updating shift: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun deleteShiftDefinition(shiftId: Int): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🗑️ Deleting shift: $shiftId")
            api.deleteShift("eq.$shiftId")
            Log.d(TAG, "✅ Shift deleted successfully")
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error deleting shift: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getOpenShifts(): Result<List<PumpShiftResponse>> = withContext(Dispatchers.IO) {
        try {
            val openShifts = api.getOpenShifts()
            Result.success(openShifts)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching open shifts: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getActiveShiftForAttendant(attendantId: Int): Result<PumpShiftResponse?> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔍 Fetching active shift for attendant $attendantId...")
            val shifts = api.getActiveShiftForAttendant("eq.$attendantId")
            if (shifts.isNotEmpty()) {
                Log.d(TAG, "✅ Found active shift: ${shifts.first().pumpShiftId}")
                Result.success(shifts.first())
            } else {
                Log.d(TAG, "ℹ️ No active shift found for attendant $attendantId")
                Result.success(null)
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching active shift: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Get ALL active (unclosed) pump shifts for an attendant.
     * Returns a list of all pump shifts where is_closed = false.
     */
    suspend fun getActiveShiftsForAttendant(attendantId: Int): Result<List<PumpShiftResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔍 Fetching ALL active shifts for attendant $attendantId...")
            val shifts = api.getAllActiveShiftsForAttendant("eq.$attendantId")
            Log.d(TAG, "✅ Found ${shifts.size} active shift(s)")
            Result.success(shifts)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching active shifts: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getRecentShiftsForAttendant(attendantId: Int): Result<List<PumpShiftResponse>> = withContext(Dispatchers.IO) {
        try {
            val shifts = api.getRecentShiftsForAttendant("eq.$attendantId")
            Result.success(shifts)
        } catch (e: Exception) {
            Log.e(TAG, "Error fetching recent shifts for attendant $attendantId: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun openShift(request: OpenShiftRequest): Result<PumpShiftResponse> = withContext(Dispatchers.IO) {
        try {
            val shifts = api.openShift(request)
            if (shifts.isNotEmpty()) {
                Result.success(shifts.first())
            } else {
                Result.failure(Exception("Failed to open shift"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error opening shift: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun closeShift(pumpShiftId: Int, request: CloseShiftRequest): Result<PumpShiftResponse> = withContext(Dispatchers.IO) {
        try {
            val result = api.closeShift("eq.$pumpShiftId", request)
            if (result.isNotEmpty()) {
                Result.success(result.first())
            } else {
                Result.failure(Exception("Failed to close shift"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error closing shift: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Get past closed shifts for a station (for reconciliation).
     * Returns the last 30 closed shifts ordered by closing_time desc.
     */
    suspend fun getPastClosedShiftsForStation(stationId: Int): Result<List<PumpShiftResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "📋 Fetching past closed shifts for station $stationId...")
            val shifts = api.getPastClosedShiftsForStation("eq.$stationId")
            Log.d(TAG, "✅ Found ${shifts.size} past closed shifts")
            Result.success(shifts)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching past shifts: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Update a closed shift's mpesa_sales after reconciling a C2B payment to it.
     */
    suspend fun addMpesaSalesToShift(pumpShiftId: Int, amountToAdd: Double): Result<PumpShiftResponse> = withContext(Dispatchers.IO) {
        try {
            // First get current shift to read existing mpesa_sales
            val currentShift = api.getPastClosedShiftsForStation(
                stationId = "is.not.null", // get all
                isClosed = "eq.true",
                order = "closing_time.desc",
                limit = 100
            ).find { it.pumpShiftId == pumpShiftId }

            val currentMpesa = currentShift?.let {
                // We don't have mpesaSales in the response model, so we'll just add
                0.0
            } ?: 0.0

            val body = mapOf<String, Any>(
                "mpesa_sales" to (currentMpesa + amountToAdd)
            )
            val result = api.updatePumpShiftMpesaSales("eq.$pumpShiftId", body)
            if (result.isNotEmpty()) {
                Result.success(result.first())
            } else {
                Result.failure(Exception("Failed to update shift mpesa sales"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error updating shift mpesa_sales: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Save a dip reading (tank level) to the dip_readings table.
     */
    suspend fun saveDipReading(request: DipReadingRequest): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "📏 Saving dip reading: ${request.readingLiters}L for fuel ${request.fuelTypeId}")
            api.createDipReading(request)
            Log.d(TAG, "✅ Dip reading saved")
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error saving dip reading: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== Individual Cash Drops (Attendant -> Office Safe Custody) ====================
    private fun parseCashDropsFromNotes(
        notes: String?,
        shiftMeta: PumpShiftResponse? = null
    ): List<CashDropResponse> {
        if (notes.isNullOrBlank()) return emptyList()
        val sIdx = notes.indexOf("[CASH_DROPS]")
        val eIdx = notes.indexOf("[/CASH_DROPS]")
        if (sIdx < 0 || eIdx <= sIdx) return emptyList()
        return try {
            val raw = notes.substring(sIdx + "[CASH_DROPS]".length, eIdx).trim()
            val arr = org.json.JSONArray(raw)
            val list = mutableListOf<CashDropResponse>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                list.add(
                    CashDropResponse(
                        dropId = obj.optInt("drop_id", obj.optInt("dropId", -(i + 1))),
                        dropCode = obj.optString("drop_code", obj.optString("dropCode", "")).ifBlank { null },
                        stationId = if (obj.has("station_id") && !obj.isNull("station_id")) obj.optInt("station_id") else shiftMeta?.stationId,
                        pumpShiftId = if (obj.has("pump_shift_id") && !obj.isNull("pump_shift_id")) obj.optInt("pump_shift_id") else shiftMeta?.pumpShiftId,
                        attendantId = obj.optInt("attendant_id", obj.optInt("attendantId", shiftMeta?.attendantId ?: 0)),
                        receivedByName = obj.optString("received_by_name", obj.optString("receivedByName", "Station Office")).ifBlank { "Station Office" },
                        dropAmount = obj.optDouble("drop_amount", obj.optDouble("dropAmount", 0.0)),
                        cashSalesAtDrop = obj.optDouble("cash_sales_at_drop", obj.optDouble("cashSalesAtDrop", 0.0)),
                        remainingCashInHand = obj.optDouble("remaining_cash_in_hand", obj.optDouble("remainingCashInHand", 0.0)),
                        notesBreakdown = obj.optString("notes_breakdown", obj.optString("notesBreakdown", "")).ifBlank { null },
                        status = obj.optString("status", "confirmed").ifBlank { "confirmed" },
                        dropTime = obj.optString("drop_time", obj.optString("dropTime", "")).ifBlank { null },
                        createdAt = obj.optString("created_at", obj.optString("createdAt", "")).ifBlank { null }
                    )
                )
            }
            list
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun cashDropListToJsonArray(items: List<CashDropResponse>): org.json.JSONArray = org.json.JSONArray().apply {
        items.forEach { d ->
            put(org.json.JSONObject().apply {
                put("drop_id", d.dropId)
                put("drop_code", d.dropCode ?: org.json.JSONObject.NULL)
                put("station_id", d.stationId ?: org.json.JSONObject.NULL)
                put("pump_shift_id", d.pumpShiftId ?: org.json.JSONObject.NULL)
                put("attendant_id", d.attendantId)
                put("received_by_name", d.receivedByName ?: "Station Office")
                put("drop_amount", d.dropAmount)
                put("cash_sales_at_drop", d.cashSalesAtDrop)
                put("remaining_cash_in_hand", d.remainingCashInHand)
                put("notes_breakdown", d.notesBreakdown ?: org.json.JSONObject.NULL)
                put("status", d.status ?: "confirmed")
                put("drop_time", d.dropTime ?: org.json.JSONObject.NULL)
                put("created_at", d.createdAt ?: d.dropTime ?: org.json.JSONObject.NULL)
            })
        }
    }

    private fun upsertCashDropsInNotes(existingNotes: String?, items: List<CashDropResponse>): String {
        val cleaned = (existingNotes ?: "").replace(Regex("\\[CASH_DROPS][\\s\\S]*?\\[/CASH_DROPS]\\s*"), "").trim()
        if (items.isEmpty()) return cleaned
        val tag = "[CASH_DROPS]${cashDropListToJsonArray(items)}[/CASH_DROPS]"
        return if (cleaned.isNotEmpty()) "$tag\n$cleaned" else tag
    }

    private suspend fun resolveTargetShiftForAttendant(attendantId: Int, preferredShiftId: Int?, preferredPumpId: Int? = null): PumpShiftResponse? {
        if (preferredShiftId != null && preferredShiftId > 0) {
            val found = try { api.getPumpShiftById("eq.$preferredShiftId").firstOrNull() } catch (_: Exception) { null }
            if (found != null) return found
        }
        val openShifts = try { api.getAllActiveShiftsForAttendant("eq.$attendantId") } catch (_: Exception) { emptyList() }
        if (preferredPumpId != null && preferredPumpId > 0) {
            openShifts.firstOrNull { it.pumpId == preferredPumpId }?.let { return it }
        }
        openShifts.firstOrNull()?.let { return it }
        val recentShifts = try { api.getRecentShiftsForAttendant("eq.$attendantId", limit = 15) } catch (_: Exception) { emptyList() }
        if (preferredPumpId != null && preferredPumpId > 0) {
            recentShifts.firstOrNull { it.pumpId == preferredPumpId }?.let { return it }
        }
        return recentShifts.firstOrNull()
    }

    suspend fun recordCashDrop(request: CashDropRequest): Result<CashDropResponse> = withContext(Dispatchers.IO) {
        val fallbackItem = CashDropResponse(
            dropId = -(System.currentTimeMillis() and 0x7FFFFFFF).toInt(),
            dropCode = request.dropCode,
            stationId = request.stationId,
            pumpShiftId = request.pumpShiftId,
            attendantId = request.attendantId,
            receivedByName = request.receivedByName,
            dropAmount = request.dropAmount,
            cashSalesAtDrop = request.cashSalesAtDrop,
            remainingCashInHand = request.remainingCashInHand,
            notesBreakdown = request.notesBreakdown,
            status = request.status,
            dropTime = request.dropTime,
            createdAt = request.dropTime
        )
        try {
            val res = api.createCashDrop(request)
            val created = res.firstOrNull() ?: fallbackItem
            Result.success(created)
        } catch (e: Exception) {
            val msg = e.message.orEmpty()
            Log.w(TAG, "⚠️ cash_drops primary insert fallback triggered: $msg")
            if (msg.contains("404") || msg.contains("PGRST205") || msg.contains("cash_drops", ignoreCase = true)) {
                try {
                    val targetShift = resolveTargetShiftForAttendant(request.attendantId, request.pumpShiftId)
                    if (targetShift != null) {
                        val existing = parseCashDropsFromNotes(targetShift.handoverNotes, targetShift)
                        val savedItem = fallbackItem.copy(pumpShiftId = targetShift.pumpShiftId, stationId = targetShift.stationId ?: request.stationId)
                        val merged = listOf(savedItem) + existing.filter { it.dropCode != savedItem.dropCode }
                        val updatedNotes = upsertCashDropsInNotes(targetShift.handoverNotes, merged)
                        api.updatePumpShiftFields("eq.${targetShift.pumpShiftId}", mapOf("handover_notes" to updatedNotes))
                        return@withContext Result.success(savedItem)
                    }
                    // Final offline-safe fallback if attendant has no shifts yet
                    val existingLocal = parseCashDropsFromNotes("[CASH_DROPS]${preferencesManager.getLocalCashDropsJsonSync() ?: "[]"}[/CASH_DROPS]")
                    val mergedLocal = listOf(fallbackItem) + existingLocal.filter { it.dropCode != fallbackItem.dropCode }
                    preferencesManager.saveLocalCashDropsJsonSync(cashDropListToJsonArray(mergedLocal).toString())
                    Result.success(fallbackItem)
                } catch (inner: Exception) {
                    Log.e(TAG, "❌ Cash drop fallback save failed: ${inner.message}")
                    Result.failure(inner)
                }
            } else {
                Result.failure(e)
            }
        }
    }

    suspend fun getCashDropsForAttendant(attendantId: Int): Result<List<CashDropResponse>> = withContext(Dispatchers.IO) {
        val dedup = linkedMapOf<String, CashDropResponse>()
        try {
            val list = api.getCashDropsByAttendant("eq.$attendantId")
            list.forEach { d ->
                val key = d.dropCode ?: "id-${d.dropId}"
                dedup[key] = d
            }
        } catch (e: Exception) {
            Log.w(TAG, "⚠️ cash_drops table read skipped (${e.message}); loading from shift handover logs")
        }

        // Always merge any drops recorded via pump_shifts.handover_notes so zero drops are missed
        try {
            val recentShifts = api.getRecentShiftsForAttendant("eq.$attendantId", limit = 30)
            recentShifts.forEach { sh ->
                parseCashDropsFromNotes(sh.handoverNotes, sh).forEach { d ->
                    val key = d.dropCode ?: "sh-${sh.pumpShiftId}-${d.dropTime}"
                    if (!dedup.containsKey(key)) dedup[key] = d
                }
            }
        } catch (_: Exception) {
        }

        // Merge any local backup drops for this attendant
        preferencesManager.getLocalCashDropsJsonSync()?.let { raw ->
            parseCashDropsFromNotes("[CASH_DROPS]$raw[/CASH_DROPS]")
                .filter { it.attendantId == attendantId }
                .forEach { d ->
                    val key = d.dropCode ?: "loc-${d.dropTime}"
                    if (!dedup.containsKey(key)) dedup[key] = d
                }
        }

        Result.success(
            dedup.values.sortedByDescending { parseIsoTimestampMs(it.dropTime ?: it.createdAt) }
        )
    }

    // ==================== Return Fuel to Tank (RTT / Pump Testing / Excess Fueling) ====================
    private fun parseFuelReturnsFromNotes(
        notes: String?,
        shiftMeta: PumpShiftResponse? = null
    ): List<FuelReturnResponse> {
        if (notes.isNullOrBlank()) return emptyList()
        val sIdx = notes.indexOf("[RTT_EVENTS]")
        val eIdx = notes.indexOf("[/RTT_EVENTS]")
        if (sIdx < 0 || eIdx <= sIdx) return emptyList()
        return try {
            val raw = notes.substring(sIdx + "[RTT_EVENTS]".length, eIdx).trim()
            val arr = org.json.JSONArray(raw)
            val list = mutableListOf<FuelReturnResponse>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val liters = obj.optDouble("liters_returned", obj.optDouble("litersReturned", 0.0))
                val price = obj.optDouble("price_per_liter", obj.optDouble("pricePerLiter", 0.0))
                val amt = obj.optDouble("amount_value", obj.optDouble("amountValue", liters * price))
                list.add(
                    FuelReturnResponse(
                        returnId = obj.optInt("return_id", obj.optInt("returnId", -(i + 1))),
                        returnCode = obj.optString("return_code", obj.optString("returnCode", "")).ifBlank { null },
                        stationId = if (obj.has("station_id") && !obj.isNull("station_id")) obj.optInt("station_id") else shiftMeta?.stationId,
                        pumpId = if (obj.has("pump_id") && !obj.isNull("pump_id")) obj.optInt("pump_id") else shiftMeta?.pumpId,
                        nozzleCode = obj.optString("nozzle_code", obj.optString("nozzleCode", "A")).ifBlank { "A" },
                        fuelTypeId = if (obj.has("fuel_type_id") && !obj.isNull("fuel_type_id")) obj.optInt("fuel_type_id") else null,
                        pumpShiftId = if (obj.has("pump_shift_id") && !obj.isNull("pump_shift_id")) obj.optInt("pump_shift_id") else shiftMeta?.pumpShiftId,
                        attendantId = obj.optInt("attendant_id", obj.optInt("attendantId", shiftMeta?.attendantId ?: 0)),
                        litersReturned = liters,
                        pricePerLiter = price,
                        amountValue = amt,
                        reason = obj.optString("reason", "pump_testing").ifBlank { "pump_testing" },
                        returnedToTank = if (obj.has("returned_to_tank")) obj.optBoolean("returned_to_tank", true) else obj.optBoolean("returnedToTank", true),
                        deductFromPosCash = if (obj.has("deduct_from_pos_cash")) obj.optBoolean("deduct_from_pos_cash", false) else obj.optBoolean("deductFromPosCash", false),
                        notes = obj.optString("notes", "").ifBlank { null },
                        returnTime = obj.optString("return_time", obj.optString("returnTime", "")).ifBlank { null },
                        createdAt = obj.optString("created_at", obj.optString("createdAt", "")).ifBlank { null }
                    )
                )
            }
            list
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun fuelReturnListToJsonArray(items: List<FuelReturnResponse>): org.json.JSONArray = org.json.JSONArray().apply {
        items.forEach { r ->
            put(org.json.JSONObject().apply {
                put("return_id", r.returnId)
                put("return_code", r.returnCode ?: org.json.JSONObject.NULL)
                put("station_id", r.stationId ?: org.json.JSONObject.NULL)
                put("pump_id", r.pumpId ?: org.json.JSONObject.NULL)
                put("nozzle_code", r.nozzleCode ?: "A")
                put("fuel_type_id", r.fuelTypeId ?: org.json.JSONObject.NULL)
                put("pump_shift_id", r.pumpShiftId ?: org.json.JSONObject.NULL)
                put("attendant_id", r.attendantId)
                put("liters_returned", r.litersReturned)
                put("price_per_liter", r.pricePerLiter)
                put("amount_value", r.amountValue)
                put("reason", r.reason ?: "pump_testing")
                put("returned_to_tank", r.returnedToTank)
                put("deduct_from_pos_cash", r.deductFromPosCash)
                put("notes", r.notes ?: org.json.JSONObject.NULL)
                put("return_time", r.returnTime ?: org.json.JSONObject.NULL)
                put("created_at", r.createdAt ?: r.returnTime ?: org.json.JSONObject.NULL)
            })
        }
    }

    private fun upsertFuelReturnsInNotes(existingNotes: String?, items: List<FuelReturnResponse>): String {
        val cleaned = (existingNotes ?: "").replace(Regex("\\[RTT_EVENTS][\\s\\S]*?\\[/RTT_EVENTS]\\s*"), "").trim()
        if (items.isEmpty()) return cleaned
        val tag = "[RTT_EVENTS]${fuelReturnListToJsonArray(items)}[/RTT_EVENTS]"
        return if (cleaned.isNotEmpty()) "$tag\n$cleaned" else tag
    }

    suspend fun recordFuelReturn(request: FuelReturnRequest): Result<FuelReturnResponse> = withContext(Dispatchers.IO) {
        val fallbackItem = FuelReturnResponse(
            returnId = -(System.currentTimeMillis() and 0x7FFFFFFF).toInt(),
            returnCode = request.returnCode,
            stationId = request.stationId,
            pumpId = request.pumpId,
            nozzleCode = request.nozzleCode,
            fuelTypeId = request.fuelTypeId,
            pumpShiftId = request.pumpShiftId,
            attendantId = request.attendantId,
            litersReturned = request.litersReturned,
            pricePerLiter = request.pricePerLiter,
            amountValue = request.amountValue,
            reason = request.reason,
            returnedToTank = request.returnedToTank,
            deductFromPosCash = request.deductFromPosCash,
            notes = request.notes,
            returnTime = request.returnTime,
            createdAt = request.returnTime
        )
        try {
            val res = api.createFuelReturn(request)
            Result.success(res.firstOrNull() ?: fallbackItem)
        } catch (e: Exception) {
            val msg = e.message.orEmpty()
            Log.w(TAG, "⚠️ fuel_returns primary insert fallback triggered: $msg")
            if (msg.contains("404") || msg.contains("PGRST205") || msg.contains("fuel_returns", ignoreCase = true)) {
                try {
                    val targetShift = resolveTargetShiftForAttendant(
                        attendantId = request.attendantId,
                        preferredShiftId = request.pumpShiftId,
                        preferredPumpId = request.pumpId
                    )
                    if (targetShift != null) {
                        val existing = parseFuelReturnsFromNotes(targetShift.handoverNotes, targetShift)
                        val savedItem = fallbackItem.copy(
                            pumpShiftId = targetShift.pumpShiftId,
                            stationId = targetShift.stationId ?: request.stationId
                        )
                        val merged = listOf(savedItem) + existing.filter { it.returnCode != savedItem.returnCode }
                        val updatedNotes = upsertFuelReturnsInNotes(targetShift.handoverNotes, merged)
                        api.updatePumpShiftFields("eq.${targetShift.pumpShiftId}", mapOf("handover_notes" to updatedNotes))
                        return@withContext Result.success(savedItem)
                    }
                    val existingLocal = parseFuelReturnsFromNotes("[RTT_EVENTS]${preferencesManager.getLocalFuelReturnsJsonSync() ?: "[]"}[/RTT_EVENTS]")
                    val mergedLocal = listOf(fallbackItem) + existingLocal.filter { it.returnCode != fallbackItem.returnCode }
                    preferencesManager.saveLocalFuelReturnsJsonSync(fuelReturnListToJsonArray(mergedLocal).toString())
                    Result.success(fallbackItem)
                } catch (inner: Exception) {
                    Log.e(TAG, "❌ Fuel return fallback save failed: ${inner.message}")
                    Result.failure(inner)
                }
            } else {
                Result.failure(e)
            }
        }
    }

    suspend fun getFuelReturnsForAttendant(attendantId: Int): Result<List<FuelReturnResponse>> = withContext(Dispatchers.IO) {
        val dedup = linkedMapOf<String, FuelReturnResponse>()
        try {
            api.getFuelReturnsByAttendant("eq.$attendantId").forEach { r ->
                val key = r.returnCode ?: "id-${r.returnId}"
                dedup[key] = r
            }
        } catch (_: Exception) {
        }

        try {
            val recentShifts = api.getRecentShiftsForAttendant("eq.$attendantId", limit = 30)
            recentShifts.forEach { sh ->
                parseFuelReturnsFromNotes(sh.handoverNotes, sh).forEach { r ->
                    val key = r.returnCode ?: "sh-${sh.pumpShiftId}-${r.returnTime}"
                    if (!dedup.containsKey(key)) dedup[key] = r
                }
            }
        } catch (_: Exception) {
        }

        preferencesManager.getLocalFuelReturnsJsonSync()?.let { raw ->
            parseFuelReturnsFromNotes("[RTT_EVENTS]$raw[/RTT_EVENTS]")
                .filter { it.attendantId == attendantId }
                .forEach { r ->
                    val key = r.returnCode ?: "loc-${r.returnTime}"
                    if (!dedup.containsKey(key)) dedup[key] = r
                }
        }

        Result.success(
            dedup.values.sortedByDescending { parseIsoTimestampMs(it.returnTime ?: it.createdAt) }
        )
    }

    private fun parseIsoTimestampMs(raw: String?): Long {
        if (raw.isNullOrBlank()) return 0L
        val clean = raw.trim().replace(" ", "T")
        val truncated = clean.substringBefore("+").substringBefore("Z").substringBefore(".")
        val formats = listOf("yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd")
        for (pattern in formats) {
            try {
                val sdf = SimpleDateFormat(pattern, Locale.US).apply {
                    if (raw.contains("Z") || raw.contains("+00")) timeZone = TimeZone.getTimeZone("UTC")
                }
                val parsed = sdf.parse(if (pattern == "yyyy-MM-dd") truncated.take(10) else truncated.take(19))
                if (parsed != null) return parsed.time
            } catch (_: Exception) {
            }
        }
        return 0L
    }

    private fun extractNozzlePairFromNotes(
        notes: String?,
        tag: String,
        preferredKeys: List<String>,
        fallbackTotal: Double
    ): Pair<Double, Double> {
        if (notes.isNullOrBlank()) return Pair(fallbackTotal, 0.0)
        return try {
            val startTag = "[$tag]"
            val endTag = "[/$tag]"
            val sIdx = notes.indexOf(startTag)
            val eIdx = notes.indexOf(endTag)
            if (sIdx < 0 || eIdx <= sIdx) return Pair(fallbackTotal, 0.0)
            val rawJson = notes.substring(sIdx + startTag.length, eIdx).trim()
            val root = org.json.JSONObject(rawJson)
            val arr = root.optJSONArray("nozzles") ?: return Pair(fallbackTotal, 0.0)
            var n1: Double? = null
            var n2: Double? = null
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val num = obj.optInt("nozzleNumber", i + 1)
                var valFound: Double? = null
                for (k in preferredKeys) {
                    if (obj.has(k) && !obj.isNull(k)) {
                        val d = obj.optDouble(k, Double.NaN)
                        if (!d.isNaN()) {
                            valFound = d
                            break
                        }
                    }
                }
                if (valFound != null) {
                    if (num == 1 && n1 == null) n1 = valFound
                    else if (num == 2 && n2 == null) n2 = valFound
                }
            }
            if (n1 != null || n2 != null) Pair(n1 ?: 0.0, n2 ?: 0.0)
            else Pair(fallbackTotal, 0.0)
        } catch (_: Exception) {
            Pair(fallbackTotal, 0.0)
        }
    }

    /**
     * Resolve strictly which nozzle code(s) ("A" and/or "B") are linked to an open/closed shift.
     */
    fun extractAssignedNozzlesFromShift(shift: PumpShiftResponse): List<String> {
        val notes = shift.handoverNotes
        if (!notes.isNullOrBlank()) {
            try {
                val startTag = "[OPEN_AUDIT]"
                val endTag = "[/OPEN_AUDIT]"
                val sIdx = notes.indexOf(startTag)
                val eIdx = notes.indexOf(endTag)
                if (sIdx >= 0 && eIdx > sIdx) {
                    val rawJson = notes.substring(sIdx + startTag.length, eIdx).trim()
                    val root = org.json.JSONObject(rawJson)

                    // 1. Explicit top-level assignedNozzles array
                    val assignedArr = root.optJSONArray("assignedNozzles")
                    if (assignedArr != null && assignedArr.length() > 0) {
                        val parsed = linkedSetOf<String>()
                        for (i in 0 until assignedArr.length()) {
                            val token = assignedArr.optString(i, "").trim().uppercase(Locale.US)
                            when {
                                token == "B" || token == "2" || token.endsWith(" B") || token.endsWith(" 2") -> parsed.add("B")
                                token == "A" || token == "1" || token.endsWith(" A") || token.endsWith(" 1") -> parsed.add("A")
                            }
                        }
                        if (parsed.isNotEmpty()) return parsed.toList()
                    }

                    // 2. Per-nozzle isAssigned flag or legacy single-nozzle start meters (> 0 vs 0)
                    val arr = root.optJSONArray("nozzles")
                    if (arr != null && arr.length() > 0) {
                        var hasFlag = false
                        val flagged = linkedSetOf<String>()
                        var valA = 0.0
                        var valB = 0.0
                        for (i in 0 until arr.length()) {
                            val obj = arr.optJSONObject(i) ?: continue
                            val num = obj.optInt("nozzleNumber", i + 1)
                            val code = if (num == 2) "B" else "A"
                            if (obj.has("isAssigned") && !obj.isNull("isAssigned")) {
                                hasFlag = true
                                if (obj.optBoolean("isAssigned", true)) flagged.add(code)
                            }
                            val meter = obj.optDouble(
                                "physicalMeter",
                                obj.optDouble("autoMeter", 0.0)
                            ).takeIf { !it.isNaN() } ?: 0.0
                            if (code == "A") valA = meter else valB = meter
                        }
                        if (hasFlag && flagged.isNotEmpty()) return flagged.toList()
                        if (valA > 0.0 && valB <= 0.0) return listOf("A")
                        if (valB > 0.0 && valA <= 0.0) return listOf("B")
                    }
                }
            } catch (_: Exception) {
                // Fallback safely below
            }
        }
        return listOf("A", "B")
    }

    private fun parseNozzleLivePair(notes: String?): Pair<Double, Double> {
        if (notes.isNullOrBlank()) return Pair(0.0, 0.0)
        return try {
            val sIdx = notes.indexOf("[NOZZLE_LIVE]")
            val eIdx = notes.indexOf("[/NOZZLE_LIVE]")
            val raw = if (sIdx >= 0 && eIdx > sIdx) {
                notes.substring(sIdx + "[NOZZLE_LIVE]".length, eIdx).trim()
            } else if (notes.trim().startsWith("{")) {
                notes.trim()
            } else return Pair(0.0, 0.0)
            val obj = org.json.JSONObject(raw)
            val a = obj.optDouble("a", obj.optDouble("A", 0.0)).takeIf { !it.isNaN() && it >= 0.0 } ?: 0.0
            val b = obj.optDouble("b", obj.optDouble("B", 0.0)).takeIf { !it.isNaN() && it >= 0.0 } ?: 0.0
            Pair(a, b)
        } catch (_: Exception) {
            Pair(0.0, 0.0)
        }
    }

    private fun upsertNozzleLiveInNotes(existingNotes: String?, soldA: Double, soldB: Double): String {
        val cleaned = (existingNotes ?: "").replace(Regex("\\[NOZZLE_LIVE][\\s\\S]*?\\[/NOZZLE_LIVE]\\s*"), "").trim()
        val payload = org.json.JSONObject().apply {
            put("a", kotlin.math.round(soldA * 1000.0) / 1000.0)
            put("b", kotlin.math.round(soldB * 1000.0) / 1000.0)
        }.toString()
        val tag = "[NOZZLE_LIVE]$payload[/NOZZLE_LIVE]"
        return if (cleaned.isBlank()) tag else "$cleaned\n$tag"
    }

    /**
     * Resolve live Start & Running meter readings for Nozzle A & Nozzle B on an active shift:
     * Running = Opening Start + POS Sales on that nozzle (+ untagged sales on A) + RTT on that nozzle.
     */
    suspend fun getLiveNozzleMeterSnapshot(
        pumpShiftId: Int?,
        pumpId: Int,
        attendantId: Int,
        fallbackStartA: Double = 0.0,
        fallbackStartB: Double = 0.0
    ): Result<NozzleMeterSnapshot> = withContext(Dispatchers.IO) {
        try {
            if (pumpShiftId == null || pumpShiftId <= 0) {
                return@withContext Result.success(
                    NozzleMeterSnapshot(
                        pumpShiftId = 0,
                        startNozzleA = fallbackStartA,
                        startNozzleB = fallbackStartB
                    )
                )
            }
            val shift = try {
                api.getPumpShiftById("eq.$pumpShiftId").firstOrNull()
            } catch (_: Exception) {
                null
            }
            if (shift == null) {
                return@withContext Result.success(
                    NozzleMeterSnapshot(
                        pumpShiftId = pumpShiftId,
                        startNozzleA = fallbackStartA,
                        startNozzleB = fallbackStartB
                    )
                )
            }
            val (openA, openB) = extractNozzlePairFromNotes(
                notes = shift.handoverNotes,
                tag = "OPEN_AUDIT",
                preferredKeys = listOf("physicalMeter", "startMeter", "openingMeter", "openingReading", "autoMeter"),
                fallbackTotal = shift.openingReading
            )
            val resolvedPrice = shift.fuelPricePerLiter?.takeIf { it > 0.0 } ?: 0.0
            val shiftSales = try {
                api.getSalesByPumpShift("eq.$pumpShiftId")
            } catch (_: Exception) {
                emptyList()
            }.filter { s ->
                val st = s.transactionStatus.uppercase(Locale.US)
                st != "FAILED" && st != "CANCELLED" && st != "PENDING"
            }
            val dbPosLiters = shiftSales.sumOf { s ->
                val ltrs = s.litersSold ?: 0.0
                if (ltrs > 0.0) ltrs
                else if (s.amount > 0.0 && resolvedPrice > 0.0) s.amount / resolvedPrice
                else 0.0
            }

            val assignedNozzles = extractAssignedNozzlesFromShift(shift)
            val remoteLive = parseNozzleLivePair(shift.handoverNotes)
            val localLive = parseNozzleLivePair(preferencesManager.getLocalNozzleLiveJsonSync(pumpShiftId))
            var soldA = maxOf(remoteLive.first, localLive.first)
            var soldB = maxOf(remoteLive.second, localLive.second)
            val untrackedPosLiters = maxOf(0.0, dbPosLiters - (soldA + soldB))
            if (untrackedPosLiters > 0.01) {
                if (assignedNozzles.size == 1 && assignedNozzles.first() == "B") {
                    soldB += untrackedPosLiters
                } else {
                    soldA += untrackedPosLiters
                }
            }

            val effAttendant = if (attendantId > 0) attendantId else shift.attendantId
            val openMs = parseIsoTimestampMs(shift.openingTime)
            val shiftReturns = if (effAttendant > 0) {
                (getFuelReturnsForAttendant(effAttendant).getOrNull() ?: emptyList()).filter { r ->
                    val matchesShift = r.pumpShiftId == pumpShiftId
                    val matchesPump = r.pumpShiftId == null &&
                        (r.pumpId == null || r.pumpId == pumpId) &&
                        (openMs <= 0L || parseIsoTimestampMs(r.returnTime ?: r.createdAt) >= openMs)
                    matchesShift || matchesPump
                }
            } else {
                emptyList()
            }
            val rttA = shiftReturns.filter { !it.nozzleCode.equals("B", ignoreCase = true) }.sumOf { it.litersReturned }
            val rttB = shiftReturns.filter { it.nozzleCode.equals("B", ignoreCase = true) }.sumOf { it.litersReturned }

            Result.success(
                NozzleMeterSnapshot(
                    pumpShiftId = pumpShiftId,
                    startNozzleA = kotlin.math.round(openA * 1000.0) / 1000.0,
                    startNozzleB = kotlin.math.round(openB * 1000.0) / 1000.0,
                    soldNozzleA = kotlin.math.round(soldA * 1000.0) / 1000.0,
                    soldNozzleB = kotlin.math.round(soldB * 1000.0) / 1000.0,
                    rttNozzleA = kotlin.math.round(rttA * 1000.0) / 1000.0,
                    rttNozzleB = kotlin.math.round(rttB * 1000.0) / 1000.0,
                    assignedNozzles = assignedNozzles
                )
            )
        } catch (e: Exception) {
            Log.e(TAG, "Error computing live nozzle snapshot: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Persist per-nozzle running sold liters immediately in local prefs and best-effort in DB pump_shifts.handover_notes.
     */
    suspend fun recordNozzleSaleIncrement(
        pumpShiftId: Int,
        nozzleCode: String,
        litersSold: Double
    ) = withContext(Dispatchers.IO) {
        if (pumpShiftId <= 0 || litersSold <= 0.0) return@withContext
        val isB = nozzleCode.trim().equals("B", ignoreCase = true)
        val localPair = parseNozzleLivePair(preferencesManager.getLocalNozzleLiveJsonSync(pumpShiftId))
        var nextA = localPair.first + (if (!isB) litersSold else 0.0)
        var nextB = localPair.second + (if (isB) litersSold else 0.0)

        val localJson = org.json.JSONObject().apply {
            put("a", kotlin.math.round(nextA * 1000.0) / 1000.0)
            put("b", kotlin.math.round(nextB * 1000.0) / 1000.0)
        }.toString()
        preferencesManager.saveLocalNozzleLiveJsonSync(pumpShiftId, localJson)

        try {
            val existingShift = api.getPumpShiftById("eq.$pumpShiftId").firstOrNull() ?: return@withContext
            val remotePair = parseNozzleLivePair(existingShift.handoverNotes)
            nextA = maxOf(nextA, remotePair.first + (if (!isB) litersSold else 0.0))
            nextB = maxOf(nextB, remotePair.second + (if (isB) litersSold else 0.0))
            val updatedJson = org.json.JSONObject().apply {
                put("a", kotlin.math.round(nextA * 1000.0) / 1000.0)
                put("b", kotlin.math.round(nextB * 1000.0) / 1000.0)
            }.toString()
            preferencesManager.saveLocalNozzleLiveJsonSync(pumpShiftId, updatedJson)
            val updatedNotes = upsertNozzleLiveInNotes(existingShift.handoverNotes, nextA, nextB)
            api.updatePumpShiftFields("eq.$pumpShiftId", mapOf("handover_notes" to updatedNotes))
        } catch (_: Exception) {
            // Local cache already saved safely
        }
    }

    /**
     * Auto-compute Start Shift opening meter, underground tank stock (last dip/shift close + refills - sales),
     * cash float, cumulative sales display, and unrounded retail rate for a selected pump.
     */
    suspend fun getStartShiftBaseline(
        stationId: Int,
        pumpId: Int,
        fuelTypeId: Int?
    ): Result<StartShiftBaseline> = withContext(Dispatchers.IO) {
        try {
            val pumpClosed: List<PumpShiftResponse> = if (pumpId > 0) {
                try { api.getPastClosedShiftsForPump("eq.$pumpId") } catch (_: Exception) { emptyList() }
            } else emptyList()

            val stationClosed = if (stationId > 0) {
                try { api.getPastClosedShiftsForStation("eq.$stationId") } catch (_: Exception) { emptyList() }
            } else emptyList()

            val dipReadings = try {
                if (stationId > 0) api.getDipReadingsByStation("eq.$stationId") else api.getAllDipReadings()
            } catch (_: Exception) { emptyList() }

            val refills = try {
                if (stationId > 0) api.getFuelRefillsByStation("eq.$stationId") else api.getAllFuelRefills()
            } catch (_: Exception) { emptyList() }

            val sales = try {
                if (stationId > 0) api.getSalesByStation("eq.$stationId") else api.getAllSales().take(500)
            } catch (_: Exception) { emptyList() }

            val fuelTypes = try { api.getAllFuelTypes() } catch (_: Exception) { emptyList() }
            val matchedFuel = fuelTypes.find { it.fuelTypeId == fuelTypeId }
            val exactFuelPrice = matchedFuel?.pricePerLiter ?: 0.0

            val lastPumpShift = pumpClosed.firstOrNull()
            val rawOpeningMeter = lastPumpShift?.closingReading?.takeIf { it > 0.0 } ?: 0.0
            val (autoOpeningNozzle1, autoOpeningNozzle2) = extractNozzlePairFromNotes(
                notes = lastPumpShift?.handoverNotes,
                tag = "CLOSE_AUDIT",
                preferredKeys = listOf("stopMeter", "physicalMeter", "closingMeter", "closingReading", "autoMeter"),
                fallbackTotal = rawOpeningMeter
            )
            val autoOpeningMeter = if (rawOpeningMeter > 0.0) rawOpeningMeter else (autoOpeningNozzle1 + autoOpeningNozzle2)
            val meterSourceLabel = if (lastPumpShift != null) {
                "Prev Shift #${lastPumpShift.pumpShiftId} Close"
            } else {
                "Initial meter (no closed shifts)"
            }

            val autoCashFloat = lastPumpShift?.closingCashFloat?.takeIf { it > 0.0 }
                ?: stationClosed.firstOrNull { (it.closingCashFloat ?: 0.0) > 0.0 }?.closingCashFloat
                ?: 0.0

            val autoSalesDisplay = if (lastPumpShift != null) {
                (lastPumpShift.openingSalesAmount) + (lastPumpShift.totalSales ?: 0.0)
            } else 0.0

            // Find newest underground tank anchor: latest dip_readings vs latest closed shift with dipstick > 0
            var anchorMs = 0L
            var anchorLiters = 0.0
            var anchorLabel = "Book Stock (Refills − Sales)"

            val latestDip = dipReadings
                .filter { (stationId <= 0 || it.stationId == stationId) && (fuelTypeId == null || it.fuelTypeId == fuelTypeId) }
                .maxByOrNull { parseIsoTimestampMs(it.createdAt) }

            if (latestDip != null) {
                anchorMs = parseIsoTimestampMs(latestDip.createdAt)
                anchorLiters = latestDip.readingLiters
                anchorLabel = "Last Dip (${latestDip.readingType ?: "dip"})"
            }

            val allStationPumps = if (stationId > 0) {
                try { api.getPumpsByStation("eq.$stationId", "eq.true") } catch (_: Exception) { emptyList() }
            } else {
                try { api.getAllPumps() } catch (_: Exception) { emptyList() }
            }
            val matchingPumpIds = if (fuelTypeId != null) {
                allStationPumps.filter { it.fuelTypeId == fuelTypeId }.map { it.pumpId }.toSet()
            } else emptySet()

            val latestShiftDip = stationClosed
                .filter {
                    (it.closingDipstickReading ?: 0.0) > 0.0 &&
                        (fuelTypeId == null || it.pumpId in matchingPumpIds)
                }
                .maxByOrNull { parseIsoTimestampMs(it.closingTime ?: it.openingTime) }

            if (latestShiftDip != null) {
                val shiftCloseMs = parseIsoTimestampMs(latestShiftDip.closingTime ?: latestShiftDip.openingTime)
                if (shiftCloseMs > anchorMs) {
                    anchorMs = shiftCloseMs
                    anchorLiters = latestShiftDip.closingDipstickReading ?: 0.0
                    anchorLabel = "Shift #${latestShiftDip.pumpShiftId} Close Dip"
                }
            }

            val scopedRefills = refills
                .filter { (stationId <= 0 || it.stationId == stationId) && (fuelTypeId == null || it.fuelTypeId == fuelTypeId) }
                .sortedByDescending { parseIsoTimestampMs(it.deliveryDate ?: it.createdAt) }

            val latestRefill = scopedRefills.firstOrNull()
            val refillsSinceAnchor = scopedRefills
                .filter { r -> anchorMs <= 0L || parseIsoTimestampMs(r.deliveryDate ?: r.createdAt) > anchorMs }
                .sumOf { it.quantityLiters }

            val salesSinceAnchor = sales
                .filter { s ->
                    val status = s.transactionStatus.uppercase(Locale.US)
                    status != "FAILED" && status != "CANCELLED" && status != "PENDING" &&
                        (stationId <= 0 || s.stationId == null || s.stationId == stationId) &&
                        (fuelTypeId == null || s.fuelTypeId == null || s.fuelTypeId == fuelTypeId) &&
                        (anchorMs <= 0L || parseIsoTimestampMs(s.saleTime) > anchorMs)
                }
                .sumOf { s ->
                    if ((s.litersSold ?: 0.0) > 0.0) s.litersSold ?: 0.0
                    else {
                        val rate = s.pricePerLiter?.takeIf { it > 0.0 } ?: exactFuelPrice
                        if (rate > 0.0) s.amount / rate else 0.0
                    }
                }

            val expectedTank = maxOf(0.0, anchorLiters + refillsSinceAnchor - salesSinceAnchor)
            val roundedExpected = kotlin.math.round(expectedTank * 100.0) / 100.0

            Result.success(
                StartShiftBaseline(
                    autoOpeningMeter = autoOpeningMeter,
                    autoOpeningNozzle1 = kotlin.math.round(autoOpeningNozzle1 * 100.0) / 100.0,
                    autoOpeningNozzle2 = kotlin.math.round(autoOpeningNozzle2 * 100.0) / 100.0,
                    meterSourceLabel = meterSourceLabel,
                    autoOpeningDipLiters = roundedExpected,
                    dipAnchorLiters = anchorLiters,
                    dipAnchorLabel = anchorLabel,
                    refillsSinceAnchor = kotlin.math.round(refillsSinceAnchor * 100.0) / 100.0,
                    salesSinceAnchor = kotlin.math.round(salesSinceAnchor * 100.0) / 100.0,
                    latestRefillCode = latestRefill?.refillCode,
                    latestRefillLiters = latestRefill?.quantityLiters ?: 0.0,
                    autoCashFloat = autoCashFloat,
                    autoSalesDisplay = autoSalesDisplay,
                    exactFuelPrice = exactFuelPrice
                )
            )
        } catch (e: Exception) {
            Log.e(TAG, "❌ Failed computing start shift baseline: ${e.message}", e)
            Result.failure(e)
        }
    }

    /**
     * Auto-compute Close Shift telemetry scoped to THIS shift: POS sales/liters breakdown,
     * mid-shift tanker refills, unrounded fuel rate, auto closing meter, and expected closing dipstick.
     */
    suspend fun getCloseShiftBaseline(
        shift: PumpShiftResponse,
        fuelTypeId: Int?,
        fallbackStationId: Int = 0
    ): Result<CloseShiftBaseline> = withContext(Dispatchers.IO) {
        try {
            val stationId = shift.stationId ?: fallbackStationId
            val openMs = parseIsoTimestampMs(shift.openingTime)

            val fuelTypes = try { api.getAllFuelTypes() } catch (_: Exception) { emptyList() }
            val resolvedFuelPrice = shift.fuelPricePerLiter?.takeIf { it > 0.0 }
                ?: fuelTypes.find { it.fuelTypeId == fuelTypeId }?.pricePerLiter
                ?: 0.0

            val shiftSales = try {
                api.getSalesByPumpShift("eq.${shift.pumpShiftId}")
            } catch (_: Exception) {
                emptyList()
            }.filter { s ->
                val st = s.transactionStatus.uppercase(Locale.US)
                st != "FAILED" && st != "CANCELLED" && st != "PENDING"
            }

            var mpesa = 0.0
            var credit = 0.0
            var cash = 0.0
            var posTotal = 0.0
            var posLiters = 0.0

            shiftSales.forEach { s ->
                val amt = s.amount
                val rate = s.pricePerLiter?.takeIf { it > 0.0 } ?: resolvedFuelPrice
                val ltrs = if ((s.litersSold ?: 0.0) > 0.0) s.litersSold ?: 0.0
                else if (amt > 0.0 && rate > 0.0) amt / rate
                else 0.0
                posTotal += amt
                posLiters += ltrs
                when {
                    s.paymentMethod.equals("mpesa", ignoreCase = true) -> mpesa += amt
                    s.paymentMethod.equals("credit", ignoreCase = true) -> credit += amt
                    else -> cash += amt
                }
            }

            val refills = try {
                if (stationId > 0) api.getFuelRefillsByStation("eq.$stationId") else api.getAllFuelRefills()
            } catch (_: Exception) {
                emptyList()
            }.filter { r ->
                (fuelTypeId == null || r.fuelTypeId == null || r.fuelTypeId == fuelTypeId) &&
                    (openMs <= 0L || parseIsoTimestampMs(r.deliveryDate ?: r.createdAt) >= openMs)
            }

            val midShiftRefillSum = refills.sumOf { it.quantityLiters }
            val latestRefillCode = refills.firstOrNull()?.refillCode

            val cleanPosLiters = kotlin.math.round(posLiters * 100.0) / 100.0
            val (openNozzle1, openNozzle2) = extractNozzlePairFromNotes(
                notes = shift.handoverNotes,
                tag = "OPEN_AUDIT",
                preferredKeys = listOf("physicalMeter", "startMeter", "openingMeter", "openingReading", "autoMeter"),
                fallbackTotal = shift.openingReading
            )

            // Auto-pull Return Fuel (RTT / Pump Testing / Excess Fueling) logged during this shift
            val allReturnsForAttendant = getFuelReturnsForAttendant(shift.attendantId).getOrNull() ?: emptyList()
            val shiftReturns = allReturnsForAttendant.filter { r ->
                val matchesShift = r.pumpShiftId == shift.pumpShiftId
                val matchesPumpAfterOpen = r.pumpShiftId == null &&
                    (r.pumpId == null || r.pumpId == shift.pumpId) &&
                    (openMs <= 0L || parseIsoTimestampMs(r.returnTime ?: r.createdAt) >= openMs)
                matchesShift || matchesPumpAfterOpen
            }
            val rttLitersSum = shiftReturns.sumOf { it.litersReturned }
            val rttReturnTankSum = shiftReturns.filter { it.returnedToTank }.sumOf { it.litersReturned }
            val rttAmountSum = shiftReturns.sumOf {
                if (it.amountValue > 0.0) it.amountValue
                else it.litersReturned * (it.pricePerLiter.takeIf { p -> p > 0.0 } ?: resolvedFuelPrice)
            }

            // Auto-pull Petty Cash Expenses logged by this attendant during this shift
            val attendantExpensesList = try {
                api.getExpensesByCreator("eq.${shift.attendantId}")
            } catch (_: Exception) {
                emptyList()
            }.filter { ex ->
                !ex.status.equals("rejected", ignoreCase = true) &&
                    (stationId <= 0 || ex.stationId == null || ex.stationId == stationId) &&
                    (openMs <= 0L || parseIsoTimestampMs(ex.createdAt ?: ex.expenseDate) >= openMs)
            }
            val attExpensesSum = attendantExpensesList.sumOf { it.amount }
            val attExpensesDetail = attendantExpensesList
                .filter { it.amount > 0.0 }
                .joinToString(" + ") {
                    "${it.description.take(18)} (${String.format(Locale.US, "%,.0f", it.amount)})"
                }

            val livePair = parseNozzleLivePair(shift.handoverNotes)
            val localLivePair = parseNozzleLivePair(preferencesManager.getLocalNozzleLiveJsonSync(shift.pumpShiftId))
            val liveB = maxOf(livePair.second, localLivePair.second)
            val liveA = maxOf(livePair.first, localLivePair.first)
            val splitNozzleBSales = if (liveB > 0.0 && liveB <= cleanPosLiters) liveB else 0.0
            val splitNozzleASales = maxOf(0.0, cleanPosLiters - splitNozzleBSales)
            val rttA = shiftReturns.filter { !it.nozzleCode.equals("B", ignoreCase = true) }.sumOf { it.litersReturned }
            val rttB = shiftReturns.filter { it.nozzleCode.equals("B", ignoreCase = true) }.sumOf { it.litersReturned }

            val autoCloseMeter = kotlin.math.round((shift.openingReading + cleanPosLiters + rttLitersSum) * 100.0) / 100.0
            val autoCloseNozzle1 = kotlin.math.round((openNozzle1 + splitNozzleASales + rttA) * 100.0) / 100.0
            val autoCloseNozzle2 = kotlin.math.round((openNozzle2 + splitNozzleBSales + rttB) * 100.0) / 100.0
            val openDip = shift.openingDipstickReading ?: 0.0
            val expectedCloseDip = if (openDip > 0.0 || midShiftRefillSum > 0.0) {
                maxOf(0.0, kotlin.math.round((openDip + midShiftRefillSum - cleanPosLiters) * 100.0) / 100.0)
            } else 0.0

            Result.success(
                CloseShiftBaseline(
                    posSalesCount = shiftSales.size,
                    posRecordedLiters = cleanPosLiters,
                    posTotalAmount = kotlin.math.round(posTotal * 100.0) / 100.0,
                    mpesaSales = kotlin.math.round(mpesa * 100.0) / 100.0,
                    creditSales = kotlin.math.round(credit * 100.0) / 100.0,
                    cashSales = kotlin.math.round(cash * 100.0) / 100.0,
                    openingNozzle1 = kotlin.math.round(openNozzle1 * 100.0) / 100.0,
                    openingNozzle2 = kotlin.math.round(openNozzle2 * 100.0) / 100.0,
                    autoClosingMeter = autoCloseMeter,
                    autoClosingNozzle1 = autoCloseNozzle1,
                    autoClosingNozzle2 = autoCloseNozzle2,
                    expectedClosingDipLiters = expectedCloseDip,
                    midShiftRefillsLiters = kotlin.math.round(midShiftRefillSum * 100.0) / 100.0,
                    latestMidShiftRefillCode = latestRefillCode,
                    exactFuelPrice = resolvedFuelPrice,
                    rttLiters = kotlin.math.round(rttLitersSum * 1000.0) / 1000.0,
                    rttReturnToTankLiters = kotlin.math.round(rttReturnTankSum * 1000.0) / 1000.0,
                    rttAmount = kotlin.math.round(rttAmountSum * 100.0) / 100.0,
                    attendantExpensesTotal = kotlin.math.round(attExpensesSum * 100.0) / 100.0,
                    attendantExpensesDetail = attExpensesDetail
                )
            )
        } catch (e: Exception) {
            Log.e(TAG, "❌ Failed computing close shift baseline: ${e.message}", e)
            Result.failure(e)
        }
    }

    // ==================== Stations ====================
    suspend fun getStations(): Result<List<StationResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🏪 Fetching stations...")
            val stations = api.getStations()
            Log.d(TAG, "✅ Retrieved ${stations.size} stations")
            Result.success(stations)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching stations: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getStationById(stationId: Int): Result<StationResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🏪 Fetching station: $stationId")
            val stations = api.getStationById("eq.$stationId")
            if (stations.isNotEmpty()) {
                Result.success(stations.first())
            } else {
                Result.failure(Exception("Station not found"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching station: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun createStation(data: Map<String, Any?>): Result<StationResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🏪 Creating station...")
            val result = api.createStation(data)
            Result.success(result.first())
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error creating station: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun updateStation(stationId: Int, data: Map<String, Any?>): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🏪 Updating station: $stationId")
            api.updateStation("eq.$stationId", data)
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error updating station: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun deleteStation(stationId: Int): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🗑️ Deleting station: $stationId")
            api.deleteStation("eq.$stationId")
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error deleting station: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== Fuel Types ====================
    suspend fun getAllFuelTypes(): Result<List<FuelTypeResponse>> = withContext(Dispatchers.IO) {
        try {
            val types = api.getAllFuelTypes()
            Result.success(types)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching fuel types: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun createFuelType(data: Map<String, Any?>): Result<FuelTypeResponse> = withContext(Dispatchers.IO) {
        try {
            val result = api.createFuelType(data)
            Result.success(result.first())
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error creating fuel type: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun updateFuelType(fuelTypeId: Int, data: Map<String, Any?>): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            api.updateFuelType("eq.$fuelTypeId", data)
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error updating fuel type: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun deleteFuelType(fuelTypeId: Int): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            api.deleteFuelType("eq.$fuelTypeId")
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error deleting fuel type: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== Expenses ====================
    suspend fun getExpenses(): Result<List<ExpenseResponse>> = withContext(Dispatchers.IO) {
        try {
            val expenses = api.getExpenses()
            Result.success(expenses)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching expenses: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getExpensesForAttendant(attendantId: Int): Result<List<ExpenseResponse>> = withContext(Dispatchers.IO) {
        try {
            val expenses = api.getExpensesByCreator("eq.$attendantId")
            Result.success(expenses)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching attendant expenses: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun createExpense(data: Map<String, Any?>): Result<ExpenseResponse> = withContext(Dispatchers.IO) {
        try {
            val result = api.createExpense(data)
            Result.success(result.first())
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error creating expense: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun updateExpense(expenseId: Int, data: Map<String, Any?>): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            api.updateExpense("eq.$expenseId", data)
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error updating expense: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== Payroll ====================
    suspend fun getPayrollRecords(): Result<List<PayrollResponse>> = withContext(Dispatchers.IO) {
        try {
            val payroll = api.getPayroll()
            Result.success(payroll)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching payroll: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun createPayrollRecord(data: Map<String, Any?>): Result<PayrollResponse> = withContext(Dispatchers.IO) {
        try {
            val result = api.createPayroll(data)
            Result.success(result.first())
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error creating payroll: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun updatePayrollRecord(payrollId: Int, data: Map<String, Any?>): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            api.updatePayroll("eq.$payrollId", data)
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error updating payroll: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== Attendant Station Assignments ====================
    /**
     * Get all stations assigned to an attendant
     */
    suspend fun getAttendantStations(attendantId: Int): Result<List<AttendantStationResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔗 Fetching station assignments for attendant: $attendantId")
            val assignments = api.getAttendantStations("eq.$attendantId")
            Log.d(TAG, "✅ Retrieved ${assignments.size} station assignments")
            Result.success(assignments)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching attendant stations: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Get the primary station assignment for an attendant
     */
    suspend fun getAttendantPrimaryStation(attendantId: Int): Result<AttendantStationResponse?> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔗 Fetching primary station for attendant: $attendantId")
            val assignments = api.getAttendantPrimaryStation("eq.$attendantId")
            if (assignments.isNotEmpty()) {
                Log.d(TAG, "✅ Found primary station: ${assignments.first().stationId}")
                Result.success(assignments.first())
            } else {
                // Try to get any active assignment if no primary
                val allAssignments = api.getAttendantStations("eq.$attendantId")
                if (allAssignments.isNotEmpty()) {
                    Log.d(TAG, "✅ Found station assignment (not primary): ${allAssignments.first().stationId}")
                    Result.success(allAssignments.first())
                } else {
                    Log.d(TAG, "⚠️ No station assignment found for attendant")
                    Result.success(null)
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching primary station: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Get full user station assignment details (with station info)
     */
    suspend fun getUserStationAssignment(userId: Int): Result<UserStationAssignment?> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔗 Fetching full station assignment for user: $userId")
            
            // Get the user's station assignment
            val assignmentResult = getAttendantPrimaryStation(userId)
            val assignment = assignmentResult.getOrNull() ?: return@withContext Result.success(null)
            
            // Get the station details
            val stationResult = getStationById(assignment.stationId)
            val station = stationResult.getOrNull() ?: return@withContext Result.success(null)
            
            // Build the full assignment object including saved station M-Pesa config
            val userAssignment = UserStationAssignment(
                userId = userId,
                stationId = station.stationId,
                stationName = station.stationName,
                stationCode = station.stationCode,
                stationRole = assignment.stationRole ?: "attendant",
                canProcessSales = assignment.canProcessSales,
                canManageShift = assignment.canManageShift,
                isPrimaryStation = assignment.isPrimaryStation,
                mpesaTillNumber = station.mpesaTillNumber,
                mpesaShortcode = station.mpesaShortcode
            )
            
            Log.d(TAG, "✅ User assignment: ${station.stationName} (${station.stationCode})")
            Result.success(userAssignment)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching user station assignment: ${e.message}")
            Result.failure(e)
        }
    }

    fun friendlyNetworkError(e: Throwable?): String {
        val msg = e?.message?.trim().orEmpty()
        return when {
            e is java.net.UnknownHostException || e is java.net.ConnectException ->
                "No internet connection — verify station Wi-Fi or mobile data before linking M-Pesa C2B"
            e is java.net.SocketTimeoutException ->
                "Network timed out on forecourt — verify internet signal and tap Retry"
            msg.contains("Unable to resolve host", ignoreCase = true) ->
                "No internet connection — verify station Wi-Fi or mobile data before saving"
            msg.contains("timeout", ignoreCase = true) ->
                "Connection timed out — please retry"
            else -> msg.ifBlank { "Network operation failed" }
        }
    }

    /**
     * Fetch synced Tax & VAT Configuration from Supabase `tax_settings` (graceful when table not migrated yet).
     */
    suspend fun fetchStationTaxSettings(stationId: Int = 0): TaxSettingsResponse? = withContext(Dispatchers.IO) {
        try {
            val filter = if (stationId > 0) "in.($stationId,0)" else "in.(0)"
            api.getTaxSettings(stationIdFilter = filter).firstOrNull()
        } catch (_: Exception) {
            null
        }
    }

    suspend fun pushStationTaxSettings(
        stationId: Int = 0,
        vatRatePct: Double,
        vatEnabledFuel: Boolean,
        vatEnabledLubes: Boolean,
        vatEnabledGases: Boolean,
        kraPin: String,
        companyDisplayName: String,
        fuelVatRatePct: Double? = null,
        lubesVatRatePct: Double? = null,
        gasesVatRatePct: Double? = null,
        showVatBreakdown: Boolean = true
    ): Result<TaxSettingsResponse?> = withContext(Dispatchers.IO) {
        try {
            val nowIso = java.time.Instant.now().toString()
            val payload = mutableMapOf<String, Any?>(
                "station_id" to maxOf(0, stationId),
                "vat_rate_pct" to vatRatePct.coerceIn(0.0, 50.0),
                "fuel_vat_rate_pct" to fuelVatRatePct?.coerceIn(0.0, 50.0),
                "lubes_vat_rate_pct" to lubesVatRatePct?.coerceIn(0.0, 50.0),
                "gases_vat_rate_pct" to gasesVatRatePct?.coerceIn(0.0, 50.0),
                "vat_enabled_fuel" to vatEnabledFuel,
                "vat_enabled_lubes" to vatEnabledLubes,
                "vat_enabled_gases" to vatEnabledGases,
                "kra_pin" to kraPin.trim().uppercase(Locale.US),
                "company_display_name" to companyDisplayName.trim().ifBlank { "ALPHA ENERGY PETROLEUM GROUP" },
                "show_vat_breakdown_on_receipts" to showVatBreakdown,
                "updated_at" to nowIso
            )
            val saved = api.upsertTaxSettings(payload = payload).firstOrNull()
            Result.success(saved)
        } catch (e: Exception) {
            Log.w(TAG, "Tax settings DB sync skipped: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Fetch normalized Underground Tanks + Calibration Charts when `underground_tanks` table exists.
     */
    suspend fun fetchUndergroundTanks(): List<UndergroundTankResponse> = withContext(Dispatchers.IO) {
        try {
            api.getUndergroundTanks()
        } catch (_: Exception) {
            emptyList()
        }
    }

    /**
     * Fetch centralized App Settings & EPRA wet-stock tolerances when `app_settings` table exists.
     */
    suspend fun fetchAppSettings(stationId: Int = 0): AppSettingsResponse? = withContext(Dispatchers.IO) {
        try {
            val filter = if (stationId > 0) "in.($stationId,0)" else "in.(0)"
            api.getAppSettings(stationIdFilter = filter).firstOrNull()
        } catch (_: Exception) {
            null
        }
    }

    // ==================== Sales Methods ====================
    suspend fun createSale(request: CreateSaleRequest): Result<SaleResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "📝 Creating sale record: ${request.saleIdNo}")
            
            // Truncate all string fields to safe lengths to avoid varchar constraints
            val safeSaleIdNo = request.saleIdNo.take(50)
            val safeCustomerMobile = request.customerMobileNo.take(20)
            val safeTransactionStatus = request.transactionStatus.take(20)
            val safePaymentMethod = request.paymentMethod.take(20)
            
            // Build sale record with ALL fields matching web app exactly
            val saleRecord = mutableMapOf<String, Any>(
                "sale_id_no" to safeSaleIdNo,
                "pump_shift_id" to request.pumpShiftId,
                "pump_id" to request.pumpId,
                "attendant_id" to request.attendantId,
                "amount" to request.amount,
                "customer_mobile_no" to safeCustomerMobile,
                "transaction_status" to safeTransactionStatus,
                // Station and fuel details
                "station_id" to request.stationId,
                // Detailed sale fields (matching web app)
                "liters_sold" to request.litersSold,
                "price_per_liter" to request.pricePerLiter,
                "total_amount" to request.totalAmount,
                "payment_method" to safePaymentMethod
            )
            
            // Add optional fields if not null/blank - also truncate
            request.checkoutRequestId?.takeIf { it.isNotBlank() }?.let { 
                saleRecord["checkout_request_id"] = it.take(100) 
            }
            request.fuelTypeId?.let { 
                saleRecord["fuel_type_id"] = it 
            }
            request.saleTime?.takeIf { it.isNotBlank() }?.let { 
                saleRecord["sale_time"] = it.take(30) 
            }
            request.mpesaTransactionId?.takeIf { it.isNotBlank() }?.let { 
                saleRecord["mpesa_transaction_id"] = it.take(50) 
            }
            request.mpesaReceiptNumber?.takeIf { it.isNotBlank() }?.let { 
                saleRecord["mpesa_receipt_number"] = it.take(20) 
            }
            
            // Log ALL values for debugging
            Log.d(TAG, "📤 Sale record being sent:")
            saleRecord.forEach { (key, value) -> Log.d(TAG, "   $key = $value") }
            
            val sales = api.createSale(saleRecord)
            if (sales.isNotEmpty()) {
                Log.d(TAG, "✅ Sale record created with ID: ${sales.first().saleId}")
                Result.success(sales.first())
            } else {
                Log.e(TAG, "❌ Failed to create sale record")
                Result.failure(Exception("Failed to create sale record"))
            }
        } catch (e: retrofit2.HttpException) {
            // Extract detailed error from Supabase
            val errorBody = e.response()?.errorBody()?.string() ?: "No error body"
            val statusCode = e.code()
            Log.e(TAG, "❌ HTTP $statusCode Error creating sale: $errorBody")
            Log.e(TAG, "❌ Full exception: ${e.message}")
            Result.failure(Exception("HTTP $statusCode: $errorBody"))
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error creating sale: ${e.message}")
            Log.e(TAG, "❌ Exception type: ${e.javaClass.simpleName}")
            Result.failure(e)
        }
    }

    suspend fun updateSaleTransactionStatus(
        saleId: Int,
        status: String,
        mpesaReceipt: String? = null
    ): Result<SaleResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔄 Updating sale $saleId status to: $status")
            val updateMap = mutableMapOf<String, Any>(
                "transaction_status" to status
            )
            mpesaReceipt?.let { updateMap["mpesa_receipt_number"] = it }
            val result = api.updateSaleStatus("eq.$saleId", updateMap)
            if (result.isNotEmpty()) {
                Log.d(TAG, "✅ Sale status updated successfully")
                Result.success(result.first())
            } else {
                Log.e(TAG, "❌ Failed to update sale status")
                Result.failure(Exception("Failed to update sale status"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error updating sale status: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getAllSalesRecords(): Result<List<SaleResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "📊 Fetching all sales records")
            val sales = api.getAllSales()
            Log.d(TAG, "✅ Retrieved ${sales.size} sales records")
            Result.success(sales)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching all sales: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getSalesRecordsByAttendant(attendantId: Int): Result<List<SaleResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "👤 Fetching sales for attendant: $attendantId")
            val sales = api.getSalesByAttendant("eq.$attendantId")
            Log.d(TAG, "✅ Retrieved ${sales.size} sales for attendant")
            Result.success(sales)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching attendant sales: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getDailySalesTotal(attendantId: Int? = null): Result<Double> = withContext(Dispatchers.IO) {
        try {
            val sales = if (attendantId != null) {
                api.getSalesByAttendant("eq.$attendantId")
            } else {
                api.getAllSales()
            }
            val total = sales
                .filter { it.transactionStatus == "SUCCESS" }
                .sumOf { it.amount }
            Log.d(TAG, "💰 Daily total: KES $total")
            Result.success(total)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error calculating daily total: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getSalesByAttendant(attendantId: Int): Result<List<SaleResponse>> = withContext(Dispatchers.IO) {
        try {
            val sales = api.getSalesByAttendant("eq.$attendantId")
            Result.success(sales)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching sales: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Get all sales for a specific pump shift directly from DB (server-side filter).
     * Used in close-shift dialog to show exact sales breakdown for the shift.
     */
    suspend fun getSalesByPumpShift(pumpShiftId: Int): Result<List<SaleResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "📊 Fetching sales for pump_shift_id=$pumpShiftId directly from DB...")
            val sales = api.getSalesByPumpShift("eq.$pumpShiftId")
            Log.d(TAG, "✅ Found ${sales.size} sale(s) for shift $pumpShiftId")
            Result.success(sales)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching shift sales: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getAllSales(): Result<List<SaleResponse>> = withContext(Dispatchers.IO) {
        try {
            val sales = api.getAllSales()
            Result.success(sales)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching all sales: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Scan latest sales rows cleanly to determine highest sequential receipt number.
     * Ignores fallback timestamp receipts (e.g. RCP-SC849201) and combo suffixes (e.g. RCP-00023FM)
     * from dragging down the sequence below `max(sale_id)`.
     */
    suspend fun getLatestSalesCount(): Result<Int> = withContext(Dispatchers.IO) {
        try {
            val latestSales = api.getLatestSale(limit = 30)
            if (latestSales.isEmpty()) {
                Log.d(TAG, "📝 No sales found—starting from 0")
                Result.success(0)
            } else {
                val strictSeqRegex = Regex("^RCP-(\\d{1,6})(?:[A-Z]{1,3})?$", RegexOption.IGNORE_CASE)
                var maxRcpNum = 0
                var maxSaleId = 0
                latestSales.forEach { row ->
                    if (row.saleId > maxSaleId) maxSaleId = row.saleId
                    val m = strictSeqRegex.matchEntire(row.saleIdNo.trim())
                    val n = m?.groupValues?.getOrNull(1)?.toIntOrNull()
                    if (n != null && n < 500_000 && n > maxRcpNum) {
                        maxRcpNum = n
                    }
                }
                val resolved = maxOf(maxRcpNum, maxSaleId)
                Log.d(TAG, "📝 Receipt baseline computed: maxRcp=$maxRcpNum, maxSaleId=$maxSaleId → $resolved")
                Result.success(resolved)
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching latest sales count: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== Credit Customers ====================
    suspend fun getCreditCustomers(): Result<List<CreditCustomerResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🏢 Fetching credit customers...")
            val customers = api.getCreditCustomers()
            Log.d(TAG, "✅ Retrieved ${customers.size} credit customers")
            Result.success(customers)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching credit customers: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Increment a credit customer's outstanding_balance in Supabase when a credit sale is recorded,
     * optionally logging a partial upfront Cash/M-Pesa deposit to credit_payments.
     * Re-reads the live customer record first so concurrent payments/sales aren't overwritten.
     */
    suspend fun addCreditSaleDebt(
        customerId: Int?,
        customerIdentifier: String,
        amountAdded: Double,
        paidUpfront: Double = 0.0,
        upfrontMethod: String = "cash",
        upfrontReference: String? = null,
        receiptNo: String = "",
        vehicleReg: String? = null,
        driverOrLpo: String? = null,
        receivedByName: String = "Pump Attendant"
    ): Result<Double> = withContext(Dispatchers.IO) {
        try {
            val safeNetDebt = maxOf(0.0, kotlin.math.round(amountAdded * 100.0) / 100.0)
            val safeUpfront = maxOf(0.0, kotlin.math.round(paidUpfront * 100.0) / 100.0)

            val normalizedInput = customerIdentifier.trim()
            val normalizedDigits = normalizedInput.replace(Regex("[^0-9]"), "")
            val customers = api.getCreditCustomers(isActive = "eq.true")

            val matched = customers.firstOrNull { customer ->
                if (customerId != null && customer.creditCustomerId == customerId) return@firstOrNull true
                val custName = customer.customerName.trim()
                val custPhone = (customer.phone ?: "").replace(Regex("[^0-9]"), "")
                custName.equals(normalizedInput, ignoreCase = true) ||
                    (normalizedInput.length >= 10 && custName.take(20).equals(normalizedInput.take(20), ignoreCase = true)) ||
                    (normalizedDigits.length >= 9 && custPhone.endsWith(normalizedDigits.takeLast(9)))
            } ?: return@withContext Result.failure(
                Exception("Customer '$normalizedInput' is not registered in credit_customers")
            )

            // Record partial upfront payment if collected at the pump
            if (safeUpfront > 0.0) {
                val noteParts = buildList {
                    add("UPFRONT")
                    if (receiptNo.isNotBlank()) add(receiptNo)
                    if (!vehicleReg.isNullOrBlank()) add("REG:${vehicleReg.trim().uppercase(Locale.US)}")
                    if (!driverOrLpo.isNullOrBlank()) add("LPO:${driverOrLpo.trim()}")
                }
                val paymentRow = mapOf(
                    "credit_customer_id" to matched.creditCustomerId,
                    "amount" to safeUpfront,
                    "payment_method" to upfrontMethod.trim().lowercase(Locale.US).ifBlank { "cash" },
                    "reference_number" to upfrontReference?.trim()?.takeIf { it.isNotBlank() }?.uppercase(Locale.US),
                    "notes" to noteParts.joinToString("|"),
                    "received_by" to receivedByName.trim().ifBlank { "Pump Attendant" }
                )
                try {
                    api.createCreditPayment(paymentRow)
                } catch (e: Exception) {
                    Log.w(TAG, "⚠️ Upfront credit_payments log skipped: ${e.message}")
                }
            }

            val previousBalance = matched.outstandingBalance ?: 0.0
            if (safeNetDebt <= 0.0) {
                return@withContext Result.success(previousBalance)
            }

            val newBalance = kotlin.math.round((previousBalance + safeNetDebt) * 100.0) / 100.0
            val nowIso = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).apply {
                timeZone = java.util.TimeZone.getTimeZone("UTC")
            }.format(java.util.Date())

            val updated = api.updateCreditCustomer(
                creditCustomerId = "eq.${matched.creditCustomerId}",
                updateData = mapOf(
                    "outstanding_balance" to newBalance,
                    "updated_at" to nowIso
                )
            )
            val savedBalance = updated.firstOrNull()?.outstandingBalance ?: newBalance
            Log.d(
                TAG,
                "✅ Updated credit debt for ${matched.customerName.trim()} (#${matched.creditCustomerId}): $previousBalance -> $savedBalance (upfront=$safeUpfront)"
            )
            Result.success(savedBalance)
        } catch (e: retrofit2.HttpException) {
            val errorBody = e.response()?.errorBody()?.string() ?: e.message()
            Log.e(TAG, "❌ HTTP ${e.code()} updating credit_customers debt: $errorBody")
            Result.failure(Exception("HTTP ${e.code()}: $errorBody"))
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error updating credit customer debt: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== M-Pesa Integration ====================
    suspend fun initiateMpesaSTKPush(request: MpesaSTKPushRequest): Result<MpesaSTKPushResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🚀 Initiating M-Pesa STK Push...")

            // FIXED: Clean and format phone number properly
            val rawPhone = request.mobileNo ?: return@withContext Result.failure(Exception("Mobile number is required"))
            val cleanPhone = rawPhone.replace(Regex("[^0-9]"), "")

            val formattedPhone = when {
                cleanPhone.startsWith("254") && cleanPhone.length == 12 -> cleanPhone
                cleanPhone.startsWith("0") && cleanPhone.length == 10 -> "254${cleanPhone.substring(1)}"
                cleanPhone.startsWith("+254") -> cleanPhone.substring(1)
                cleanPhone.length == 9 -> "254$cleanPhone"
                else -> {
                    Log.e(TAG, "❌ Invalid phone number format: $rawPhone")
                    return@withContext Result.failure(Exception("Invalid phone number format. Use 254XXXXXXXXX or 07XXXXXXXX"))
                }
            }

            if (formattedPhone.length != 12) {
                Log.e(TAG, "❌ Phone number must be 12 digits: $formattedPhone")
                return@withContext Result.failure(Exception("Phone number must be 12 digits (254XXXXXXXXX)"))
            }

            Log.d(TAG, "📱 Formatted phone: $formattedPhone, Amount: ${request.amount}")

            // Generate unique sale ID
            val saleIdNo = "SALE_${System.currentTimeMillis()}"

            // Create pending sale record
            val saleRecord = mapOf<String, Any>(
                "sale_id_no" to saleIdNo,
                "pump_shift_id" to (request.pumpShiftId ?: 0),
                "pump_id" to (request.pumpId ?: 0),
                "attendant_id" to (request.attendantId ?: 0),
                "amount" to request.amount,
                "customer_mobile_no" to formattedPhone,
                "transaction_status" to "PENDING"
            )

            val sales = api.createSale(saleRecord)
            if (sales.isEmpty()) {
                return@withContext Result.failure(Exception("Failed to create sale record"))
            }

            val sale = sales.first()
            Log.d(TAG, "✅ Pending sale record created with ID: ${sale.saleId}")

            // FIXED: Use proper amount (must be integer for M-Pesa)
            val stkPushRequest = MpesaStkRequest(
                amount = request.amount.toInt().toDouble(), // Ensure no decimals
                phone = formattedPhone,
                account = saleIdNo,
                description = "Fuel Payment - ${request.pumpId?.let { "Pump $it" } ?: "Energy App"}",
                pumpId = request.pumpId?.toString() ?: "0",
                shiftId = request.pumpShiftId?.toString() ?: "0",
                userId = request.attendantId?.toString() ?: "0"
            )

            Log.d(TAG, "📤 Sending STK Push request to backend...")
            val stkResponse = mpesaBackendService.initiateStkPush(stkPushRequest)

            if (!stkResponse.success) {
                Log.e(TAG, "❌ STK Push failed: ${stkResponse.message}")
                updateSaleStatusInternal(sale.saleId, "FAILED")
                return@withContext Result.failure(Exception(stkResponse.message))
            }

            Log.d(TAG, "✅ STK Push sent to customer's phone")
            Log.d(TAG, "🎫 Checkout Request ID: ${stkResponse.checkoutRequestID}")

            // Update sale with checkout request ID
            val checkoutRequestID = stkResponse.checkoutRequestID
            if (!checkoutRequestID.isNullOrEmpty()) {
                try {
                    val updateMap = mapOf<String, Any>("checkout_request_id" to checkoutRequestID)
                    api.updateSaleStatus("eq.${sale.saleId}", updateMap)
                    Log.d(TAG, "✅ Sale updated with checkout request ID")
                } catch (e: Exception) {
                    Log.e(TAG, "⚠️ Failed to update checkout request ID: ${e.message}")
                }

                // Start polling for transaction status
                pollTransactionStatus(checkoutRequestID, sale.saleId, 24)
            }

            Result.success(
                MpesaSTKPushResponse(
                    success = true,
                    message = "Payment request sent. Please check your phone for M-Pesa prompt.",
                    transactionStatus = "PENDING",
                    resultDescription = "Payment request sent to ${formattedPhone}",
                    saleId = sale.saleId,
                    mpesaReceiptNumber = null,
                    checkoutRequestID = checkoutRequestID
                )
            )
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error initiating M-Pesa payment: ${e.message}")
            e.printStackTrace()
            Result.failure(Exception("Payment failed: ${e.message}"))
        }
    }

    private suspend fun pollTransactionStatus(
        checkoutRequestID: String,
        saleId: Int,
        maxAttempts: Int
    ) = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔄 Starting transaction polling for sale $saleId")
            var attempts = 0

            while (attempts < maxAttempts) {
                delay(5000) // Wait 5 seconds between polls
                attempts++

                Log.d(TAG, "🔍 Polling transaction status (attempt $attempts/$maxAttempts)...")

                try {
                    val statusResponse = mpesaBackendService.checkTransactionStatus(checkoutRequestID)

                    Log.d(TAG, "📊 Status: ResultCode=${statusResponse.resultCode}, Desc=${statusResponse.resultDesc}")

                    when (statusResponse.resultCode) {
                        0 -> {
                            Log.d(TAG, "✅ Transaction successful!")
                            val receipt = statusResponse.mpesaReceiptNumber ?: "MP${System.currentTimeMillis()}"
                            updateSaleStatusInternal(
                                saleId = saleId,
                                status = "SUCCESS",
                                mpesaCode = receipt
                            )
                            return@withContext
                        }
                        1032 -> {
                            Log.d(TAG, "❌ Transaction cancelled by user")
                            updateSaleStatusInternal(saleId, "CANCELLED")
                            return@withContext
                        }
                        1 -> {
                            Log.d(TAG, "❌ Insufficient funds")
                            updateSaleStatusInternal(saleId, "FAILED")
                            return@withContext
                        }
                        1037 -> {
                            Log.d(TAG, "⏰ Transaction timeout")
                            updateSaleStatusInternal(saleId, "TIMEOUT")
                            return@withContext
                        }
                        null -> {
                            // Still pending, continue polling
                            Log.d(TAG, "⏳ Transaction still pending...")
                        }
                        else -> {
                            // Some other error occurred
                            Log.d(TAG, "❌ Transaction failed with code ${statusResponse.resultCode}: ${statusResponse.resultDesc}")
                            updateSaleStatusInternal(saleId, "FAILED")
                            return@withContext
                        }
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "⚠️ Error in poll attempt $attempts: ${e.message}")
                    // Continue polling even if one attempt fails
                }
            }

            // Max attempts reached, still pending
            Log.d(TAG, "⏰ Polling timeout after $maxAttempts attempts - transaction still pending")
            updateSaleStatusInternal(saleId, "TIMEOUT")

        } catch (e: Exception) {
            Log.e(TAG, "❌ Error in polling loop: ${e.message}")
            updateSaleStatusInternal(saleId, "TIMEOUT")
        }
    }

    private suspend fun updateSaleStatusInternal(
        saleId: Int,
        status: String,
        mpesaCode: String? = null
    ) = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔄 Updating sale $saleId to status: $status")
            val updateMap = mutableMapOf<String, Any>("transaction_status" to status)
            mpesaCode?.let {
                updateMap["mpesa_receipt_number"] = it
                Log.d(TAG, "💳 M-Pesa Receipt: $it")
            }

            api.updateSaleStatus("eq.$saleId", updateMap)
            Log.d(TAG, "✅ Sale $saleId updated to $status")
        } catch (e: Exception) {
            Log.e(TAG, "❌ Failed to update sale status: ${e.message}")
            e.printStackTrace()
        }
    }

    suspend fun checkTransactionStatus(checkoutRequestID: String): Result<String> = withContext(Dispatchers.IO) {
        try {
            val response = mpesaBackendService.checkTransactionStatus(checkoutRequestID)
            val status = when (response.resultCode) {
                0 -> "SUCCESS"
                1032 -> "CANCELLED"
                1 -> "INSUFFICIENT_FUNDS"
                1037 -> "TIMEOUT"
                null -> "PENDING"
                else -> "FAILED"
            }
            Result.success(status)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error checking transaction status: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== Attendants ====================
    suspend fun getAttendants(): Result<List<AttendantSummary>> = withContext(Dispatchers.IO) {
        try {
            val users = api.getUsers()
            val attendants = users.filter { it.userRoles?.roleName == "Pump Attendant" }
            val attendantSummaries = attendants.map { attendant ->
                val salesResult = getSalesByAttendant(attendant.userId)
                val sales = if (salesResult.isSuccess) salesResult.getOrNull() ?: emptyList() else emptyList()
                AttendantSummary(
                    userId = attendant.userId,
                    fullName = attendant.fullName,
                    mobileNo = attendant.mobileNo,
                    isActive = attendant.isActive,
                    todaySales = sales.filter { it.transactionStatus == "SUCCESS" }.sumOf { it.amount },
                    transactionCount = sales.size
                )
            }
            Result.success(attendantSummaries)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching attendants: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== Users Management ====================
    suspend fun getAllUsers(): Result<List<UserResponse>> = withContext(Dispatchers.IO) {
        try {
            val users = api.getUsers()
            val userResponses = users.map { user ->
                val roleName = user.userRoles?.roleName ?: "Unknown"
                UserResponse(
                    userId = user.userId,
                    fullName = user.fullName,
                    username = user.username,
                    mobileNo = user.mobileNo,
                    roleId = user.roleId,
                    isActive = user.isActive,
                    roleName = roleName
                )
            }
            Result.success(userResponses)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching all users: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun createUser(
        fullName: String,
        username: String,
        password: String,
        mobileNo: String?,
        roleId: Int
    ): Result<UserResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🚀 Creating user - $username")
            if (fullName.isBlank()) {
                return@withContext Result.failure(Exception("Full name cannot be empty"))
            }
            if (username.isBlank()) {
                return@withContext Result.failure(Exception("Username cannot be empty"))
            }
            if (password.length < 6) {
                return@withContext Result.failure(Exception("Password must be at least 6 characters"))
            }
            val passwordHash = BCrypt.hashpw(password, BCrypt.gensalt(12))
            Log.d(TAG, "🔐 Password hashed successfully")
            val createUserRequest = CreateUserRequest(
                fullName = fullName.trim(),
                username = username.trim(),
                mobileNo = mobileNo?.trim()?.takeIf { it.isNotBlank() },
                roleId = roleId,
                isActive = true,
                passwordHash = passwordHash
            )
            val createdUsers = api.createUser(createUserRequest.toInsertMap())
            if (createdUsers.isEmpty()) {
                return@withContext Result.failure(Exception("Failed to create user"))
            }
            val createdUser = createdUsers.first()
            Log.d(TAG, "✅ User created successfully - ${createdUser.username}")
            val roleName = createdUser.userRoles?.roleName ?: "Unknown"
            val userResponse = UserResponse(
                userId = createdUser.userId,
                fullName = createdUser.fullName,
                username = createdUser.username,
                mobileNo = createdUser.mobileNo,
                roleId = createdUser.roleId,
                isActive = createdUser.isActive,
                roleName = roleName
            )
            Result.success(userResponse)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Failed to create user - ${e.message}")
            Log.e(TAG, "❌ Full error: ${e.stackTraceToString()}")
            e.printStackTrace()
            
            // Get the actual error message for debugging
            val rawMessage = e.message ?: "Unknown error"
            Log.e(TAG, "❌ Raw error message: $rawMessage")
            
            // Try to get the response body for more details
            val errorMessage = when {
                rawMessage.contains("23503", ignoreCase = true) -> "Invalid role selected - role does not exist"
                rawMessage.contains("role_id", ignoreCase = true) -> "Invalid role selected - role does not exist"
                rawMessage.contains("foreign key", ignoreCase = true) -> "Invalid role selected - role does not exist"
                rawMessage.contains("duplicate", ignoreCase = true) -> "Username already exists"
                rawMessage.contains("unique", ignoreCase = true) -> "Username already exists"
                rawMessage.contains("23505", ignoreCase = true) -> "Username already exists"  // Unique violation code
                rawMessage.contains("400") -> "Invalid user data: $rawMessage"
                rawMessage.contains("401") -> "Unauthorized - check API key"
                rawMessage.contains("403") -> "Forbidden - RLS policy may be blocking insert"
                rawMessage.contains("409") -> "Conflict error - check role selection or username"
                rawMessage.contains("500") -> "Server error"
                else -> "Failed to create user: $rawMessage"
            }
            Result.failure(Exception(errorMessage))
        }
    }

    suspend fun updateUser(
        userId: Int,
        fullName: String? = null,
        mobileNo: String? = null,
        isActive: Boolean? = null
    ): Result<UserResponse> = withContext(Dispatchers.IO) {
        try {
            val updateMap = mutableMapOf<String, Any>()
            fullName?.let { updateMap["full_name"] = it }
            mobileNo?.let { updateMap["mobile_no"] = it }
            isActive?.let { updateMap["is_active"] = it }
            if (updateMap.isEmpty()) {
                return@withContext Result.failure(Exception("No fields to update"))
            }
            val result = api.updateUser("eq.$userId", updateMap)
            if (result.isNotEmpty()) {
                val updatedUser = result.first()
                val roleName = updatedUser.userRoles?.roleName ?: "Unknown"
                val userResponse = UserResponse(
                    userId = updatedUser.userId,
                    fullName = updatedUser.fullName,
                    username = updatedUser.username,
                    mobileNo = updatedUser.mobileNo,
                    roleId = updatedUser.roleId,
                    isActive = updatedUser.isActive,
                    roleName = roleName
                )
                Result.success(userResponse)
            } else {
                Result.failure(Exception("Failed to update user"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error updating user: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun deleteUser(userId: Int): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            api.deleteUser("eq.$userId")
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error deleting user: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Checks live from Supabase whether Manager/Admin allows login access for this user.
     * Returns null when offline/unreachable so transient network glitches do not drop shifts.
     */
    suspend fun isUserLoginAllowed(userId: Int): Boolean? = withContext(Dispatchers.IO) {
        try {
            val users = api.getUsers()
            users.find { it.userId == userId }?.isActive
        } catch (_: Exception) {
            null
        }
    }

    /**
     * Locks or unlocks a batch of user IDs (e.g., all off-shift pump attendants).
     */
    suspend fun updateUsersActiveBatch(userIds: List<Int>, isActive: Boolean): Result<Int> = withContext(Dispatchers.IO) {
        if (userIds.isEmpty()) return@withContext Result.success(0)
        var updatedCount = 0
        var lastError: Exception? = null
        for (uid in userIds) {
            val res = updateUser(userId = uid, isActive = isActive)
            if (res.isSuccess) updatedCount++ else lastError = res.exceptionOrNull() as? Exception
        }
        if (updatedCount > 0 || lastError == null) {
            Result.success(updatedCount)
        } else {
            Result.failure(lastError)
        }
    }

    // ==================== License Management ====================
    
    /**
     * Create a new license in the database
     */
    suspend fun createLicenseInDb(
        licenseKey: String,
        licenseType: String,
        clientName: String?,
        clientPhone: String?,
        durationDays: Int,
        maxDevices: Int,
        deviceId: String? = null
    ): Result<LicenseDbResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔑 Creating license in database: $licenseKey")
            val licenseData = mutableMapOf<String, Any?>(
                "license_key" to licenseKey,
                "license_type" to licenseType,
                "client_name" to clientName,
                "client_phone" to clientPhone,
                "duration_days" to durationDays,
                "max_devices" to maxDevices,
                "is_activated" to false,
                "activation_count" to 0,
                "is_revoked" to false
            )
            // Pre-bind to device if device ID provided
            if (!deviceId.isNullOrBlank()) {
                licenseData["activation_device_id"] = deviceId
                Log.d(TAG, "📱 Pre-binding license to device: $deviceId")
            }
            val result = api.createLicense(licenseData)
            if (result.isNotEmpty()) {
                Log.d(TAG, "✅ License created in database")
                Result.success(result.first())
            } else {
                Result.failure(Exception("Failed to create license in database"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error creating license: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Check if license exists and get its details from database
     */
    suspend fun checkLicenseInDb(licenseKey: String): Result<LicenseDbResponse?> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔍 Checking license in database: $licenseKey")
            val results = api.getLicenseByKey("eq.$licenseKey")
            if (results.isNotEmpty()) {
                Log.d(TAG, "✅ License found in database")
                Result.success(results.first())
            } else {
                Log.d(TAG, "⚠️ License not found in database")
                Result.success(null)
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error checking license: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Activate license on a device
     */
    suspend fun activateLicenseInDb(
        licenseKey: String,
        deviceId: String,
        deviceManufacturer: String,
        deviceModel: String
    ): Result<LicenseDbResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔓 Activating license: $licenseKey for device: $deviceId")
            
            // Calculate expiration date
            val checkResult = checkLicenseInDb(licenseKey)
            if (checkResult.isFailure || checkResult.getOrNull() == null) {
                return@withContext Result.failure(Exception("License not found in database"))
            }
            
            val license = checkResult.getOrNull()!!
            
            // Check if already activated on different device
            if (license.isActivated && license.activationDeviceId != deviceId) {
                return@withContext Result.failure(Exception(
                    "License already activated on another device.\nContact: +254720316175"
                ))
            }
            
            // Check if revoked
            if (license.isRevoked) {
                return@withContext Result.failure(Exception(
                    "This license has been revoked.\nContact: +254720316175"
                ))
            }
            
            // Calculate expiration
            val now = java.time.Instant.now()
            val expirationInstant = now.plusSeconds(license.durationDays.toLong() * 24 * 60 * 60)
            val activationDate = now.toString()
            val expirationDate = expirationInstant.toString()
            
            val updateData = mapOf<String, Any?>(
                "is_activated" to true,
                "activation_device_id" to deviceId,
                "activation_date" to activationDate,
                "expiration_date" to expirationDate,
                "activation_count" to (license.activationCount + 1),
                "device_manufacturer" to deviceManufacturer,
                "device_model" to deviceModel,
                "last_check_date" to activationDate
            )
            
            val result = api.updateLicense("eq.$licenseKey", updateData)
            if (result.isNotEmpty()) {
                Log.d(TAG, "✅ License activated successfully")
                Result.success(result.first())
            } else {
                Result.failure(Exception("Failed to activate license"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error activating license: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Get all licenses from database
     */
    suspend fun getAllLicenses(): Result<List<LicenseDbResponse>> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "📋 Fetching all licenses from database")
            val licenses = api.getAllLicenses()
            Log.d(TAG, "✅ Retrieved ${licenses.size} licenses")
            Result.success(licenses)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching licenses: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Check if device has valid license
     */
    suspend fun checkDeviceLicense(deviceId: String): Result<LicenseDbResponse?> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🔍 Checking device license: $deviceId")
            val results = api.getLicenseByDeviceId("eq.$deviceId")
            val validLicense = results.firstOrNull { license ->
                license.isActivated && !license.isRevoked && 
                license.expirationDate?.let { expDate ->
                    try {
                        val expInstant = java.time.Instant.parse(expDate)
                        expInstant.isAfter(java.time.Instant.now())
                    } catch (e: Exception) { false }
                } ?: false
            }
            Result.success(validLicense)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error checking device license: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Check if phone number already has a license (for duplicate prevention)
     */
    suspend fun checkPhoneDuplicate(phoneNumber: String): Result<LicenseDbResponse?> = withContext(Dispatchers.IO) {
        try {
            if (phoneNumber.isBlank()) {
                return@withContext Result.success(null) // No phone = no duplicate
            }
            
            // Normalize phone number - remove spaces, handle both formats
            val cleanPhone = phoneNumber.trim().replace(" ", "")
            
            Log.d(TAG, "🔍 Checking for duplicate phone: $cleanPhone")
            
            // Try to find exact match first
            var results = api.getLicenseByPhone("eq.$cleanPhone")
            
            // If not found and starts with 0, try with 254 prefix
            if (results.isEmpty() && cleanPhone.startsWith("0")) {
                val with254 = "254${cleanPhone.substring(1)}"
                results = api.getLicenseByPhone("eq.$with254")
            }
            
            // If not found and starts with 254, try with 0 prefix
            if (results.isEmpty() && cleanPhone.startsWith("254")) {
                val with0 = "0${cleanPhone.substring(3)}"
                results = api.getLicenseByPhone("eq.$with0")
            }
            
            // If not found and starts with +254, try without +
            if (results.isEmpty() && cleanPhone.startsWith("+254")) {
                val without = cleanPhone.substring(1)
                results = api.getLicenseByPhone("eq.$without")
            }
            
            val existingLicense = results.firstOrNull()
            if (existingLicense != null) {
                Log.d(TAG, "⚠️ Duplicate phone found - License: ${existingLicense.licenseKey}")
            } else {
                Log.d(TAG, "✅ No duplicate phone found")
            }
            
            Result.success(existingLicense)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error checking phone duplicate: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Revoke a license
     */
    suspend fun revokeLicenseInDb(licenseId: Int, reason: String): Result<LicenseDbResponse> = withContext(Dispatchers.IO) {
        try {
            Log.d(TAG, "🚫 Revoking license: $licenseId")
            val updateData = mapOf<String, Any?>(
                "is_revoked" to true,
                "revoked_at" to java.time.Instant.now().toString(),
                "revoked_reason" to reason
            )
            val result = api.revokeLicense("eq.$licenseId", updateData)
            if (result.isNotEmpty()) {
                Log.d(TAG, "✅ License revoked successfully")
                Result.success(result.first())
            } else {
                Result.failure(Exception("Failed to revoke license"))
            }
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error revoking license: ${e.message}")
            Result.failure(e)
        }
    }

    // ==================== C2B Transaction Methods (Payment Linking) ====================
    
    /**
     * Get all unlinked C2B transactions (most current on top)
     * Queries unlinked transactions without date restrictions so night shifts, midnight transitions,
     * and timezone differences never hide incoming customer payments.
     */
    suspend fun getUnlinkedC2BTransactions(stationId: Int? = null, shiftStartTime: String? = null, fromTodayOnly: Boolean = false): Result<List<C2BTransactionResponse>> = withContext(Dispatchers.IO) {
        try {
            val activeSchema = preferencesManager.getDbSchemaSync()
            val isIsolatedTenant = activeSchema != "public"
            Log.d(TAG, "Fetching latest unlinked C2B transactions (schema=$activeSchema, stationId=$stationId)...")

            // For default public schema: check whether the station owns a dedicated separate Till,
            // or shares the legacy single-till pxcda feed (station_id = 3 / null) with sibling stations.
            val sharesLegacyPublicFeed = if (!isIsolatedTenant && stationId != null && stationId > 0) {
                try {
                    val st = getStationById(stationId).getOrNull()
                    val ownTill = st?.mpesaTillNumber?.trim().orEmpty()
                    val ownSc = st?.mpesaShortcode?.trim().orEmpty()
                    stationId == 3 || (ownTill.isEmpty() && ownSc.isEmpty())
                } catch (_: Exception) {
                    true
                }
            } else {
                !isIsolatedTenant
            }

            // 1. Fetch live C2B transactions from legacy pxcda host ONLY on default public schema
            val liveTx = if (isIsolatedTenant) {
                emptyList()
            } else {
                try {
                    if (stationId != null && stationId > 0 && !sharesLegacyPublicFeed) {
                        c2bApi.getUnlinkedC2BTransactionsByStation(stationId = "eq.$stationId")
                    } else {
                        c2bApi.getUnlinkedC2BTransactions()
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Failed to query c2bApi: ${e.message}")
                    emptyList()
                }
            }

            // 2. Fetch from active schema on main Supabase project (Accept-Profile routed)
            val modpTx = try {
                if (stationId != null && stationId > 0 && (isIsolatedTenant || !sharesLegacyPublicFeed)) {
                    val stationTx = try {
                        api.getUnlinkedC2BTransactionsByStation(stationId = "eq.$stationId")
                    } catch (_: Exception) {
                        emptyList()
                    }
                    if (stationTx.isNotEmpty()) {
                        stationTx
                    } else {
                        try {
                            api.getUnlinkedC2BTransactions()
                        } catch (_: Exception) {
                            emptyList()
                        }
                    }
                } else {
                    api.getUnlinkedC2BTransactions()
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to query api ($activeSchema): ${e.message}")
                emptyList()
            }

            // Combine sources cleanly, deduplicate by mpesaReceipt, and respect tenant/station isolation
            val combined = (liveTx + modpTx)
                .filter { !it.isLinked }
                .distinctBy { it.mpesaReceipt }
                .filter { tx ->
                    when {
                        stationId == null || stationId <= 0 -> true
                        isIsolatedTenant -> tx.stationId == null || tx.stationId == stationId
                        sharesLegacyPublicFeed -> {
                            tx.stationId == null || tx.stationId == 3 || tx.stationId == stationId
                        }
                        tx.stationId != null -> tx.stationId == stationId
                        else -> {
                            val ref = (tx.accountReference ?: "").uppercase(Locale.ROOT)
                            ref.contains("STN$stationId") ||
                                ref.contains("TP${stationId.toString().padStart(2, '0')}")
                        }
                    }
                }
                .sortedByDescending { it.createdAt ?: it.transactionTime ?: "" }

            Log.d(TAG, "Retrieved ${combined.size} unlinked C2B transactions (schema=$activeSchema)")
            Result.success(combined)
        } catch (e: Exception) {
            Log.e(TAG, "Error fetching C2B transactions: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Search unlinked C2B transactions STRICTLY by M-Pesa transaction code (mpesa_receipt) only —
     * never by customer name (since different customers can share the same name).
     * Bypasses the 3-minute age limit so attendants can locate payments made from home before arrival,
     * while strictly respecting tenant/station isolation and is_linked=false.
     */
    suspend fun searchUnlinkedC2BTransactions(
        query: String,
        stationId: Int? = null,
        limit: Int = 30
    ): Result<List<C2BTransactionResponse>> = withContext(Dispatchers.IO) {
        try {
            val cleanCode = query.trim()
                .replace(Regex("[^A-Za-z0-9_-]"), "")
                .uppercase(Locale.ROOT)
            if (cleanCode.length < 4) {
                return@withContext Result.success(emptyList())
            }
            val receiptFilter = "ilike.*$cleanCode*"
            val activeSchema = preferencesManager.getDbSchemaSync()
            val isIsolatedTenant = activeSchema != "public"

            val sharesLegacyPublicFeed = if (!isIsolatedTenant && stationId != null && stationId > 0) {
                try {
                    val st = getStationById(stationId).getOrNull()
                    val ownTill = st?.mpesaTillNumber?.trim().orEmpty()
                    val ownSc = st?.mpesaShortcode?.trim().orEmpty()
                    stationId == 3 || (ownTill.isEmpty() && ownSc.isEmpty())
                } catch (_: Exception) {
                    true
                }
            } else {
                !isIsolatedTenant
            }

            val liveTx = if (isIsolatedTenant) {
                emptyList()
            } else {
                try {
                    if (stationId != null && stationId > 0 && !sharesLegacyPublicFeed) {
                        c2bApi.searchUnlinkedC2BTransactionsByStation(stationId = "eq.$stationId", mpesaReceiptFilter = receiptFilter, limit = limit)
                    } else {
                        c2bApi.searchUnlinkedC2BTransactions(mpesaReceiptFilter = receiptFilter, limit = limit)
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Failed C2B code search on c2bApi: ${e.message}")
                    emptyList()
                }
            }

            val modpTx = try {
                if (stationId != null && stationId > 0 && (isIsolatedTenant || !sharesLegacyPublicFeed)) {
                    val stTx = try {
                        api.searchUnlinkedC2BTransactionsByStation(stationId = "eq.$stationId", mpesaReceiptFilter = receiptFilter, limit = limit)
                    } catch (_: Exception) {
                        emptyList()
                    }
                    if (stTx.isNotEmpty()) stTx else api.searchUnlinkedC2BTransactions(mpesaReceiptFilter = receiptFilter, limit = limit)
                } else {
                    api.searchUnlinkedC2BTransactions(mpesaReceiptFilter = receiptFilter, limit = limit)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed C2B code search on api ($activeSchema): ${e.message}")
                emptyList()
            }

            val combined = (liveTx + modpTx)
                .filter { !it.isLinked && it.mpesaReceipt.uppercase(Locale.ROOT).contains(cleanCode) }
                .distinctBy { it.mpesaReceipt }
                .filter { tx ->
                    when {
                        stationId == null || stationId <= 0 -> true
                        isIsolatedTenant -> tx.stationId == null || tx.stationId == stationId
                        sharesLegacyPublicFeed -> tx.stationId == null || tx.stationId == 3 || tx.stationId == stationId
                        tx.stationId != null -> tx.stationId == stationId
                        else -> {
                            val ref = (tx.accountReference ?: "").uppercase(Locale.ROOT)
                            ref.contains("STN$stationId") || ref.contains("TP${stationId.toString().padStart(2, '0')}")
                        }
                    }
                }
                .sortedWith(
                    compareByDescending<C2BTransactionResponse> {
                        it.mpesaReceipt.trim().equals(cleanCode, ignoreCase = true)
                    }.thenByDescending { it.createdAt ?: it.transactionTime ?: "" }
                )

            Log.d(TAG, "Receipt code search '$cleanCode' returned ${combined.size} unlinked C2B rows (schema=$activeSchema)")
            Result.success(combined)
        } catch (e: Exception) {
            Log.e(TAG, "Error searching C2B transactions by code: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Get all C2B transactions (linked and unlinked) to extract customer names
     */
    suspend fun getAllC2BTransactions(): Result<List<C2BTransactionResponse>> = withContext(Dispatchers.IO) {
        try {
            val isIsolatedTenant = preferencesManager.getDbSchemaSync() != "public"
            val transactions = if (isIsolatedTenant) {
                api.getAllC2BTransactions()
            } else {
                try {
                    c2bApi.getAllC2BTransactions()
                } catch (e: Exception) {
                    api.getAllC2BTransactions()
                }
            }
            Result.success(transactions)
        } catch (e: Exception) {
            Log.e(TAG, "❌ Error fetching all C2B transactions: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Atomically claim an unlinked M-Pesa C2B transaction BEFORE creating any sales/stock writes.
     * Uses PostgREST conditional filter `id=eq.<id>&is_linked=eq.false` + `Prefer: return=representation`,
     * so concurrent taps from two phones guarantee at most ONE phone claims the transaction.
     */
    suspend fun atomicClaimC2BTransaction(
        transactionId: Int,
        linkedBy: Int
    ): Result<C2BTransactionResponse> = withContext(Dispatchers.IO) {
        try {
            val nowIso = java.time.Instant.now().toString()
            val isIsolatedTenant = preferencesManager.getDbSchemaSync() != "public"
            Log.d(TAG, "🔒 Atomic claim attempt C2B#$transactionId (schema=${preferencesManager.getDbSchemaSync()})...")

            var claimedRow: C2BTransactionResponse? = null
            var claimedOnC2bApi = false

            if (!isIsolatedTenant) {
                val c2bUpdate = mapOf<String, Any?>(
                    "is_linked" to true,
                    "linked_at" to nowIso
                )
                val c2bRows = c2bApi.linkC2BTransaction(
                    transactionId = "eq.$transactionId",
                    isLinkedFilter = "eq.false",
                    updateData = c2bUpdate
                )
                if (c2bRows.isEmpty()) {
                    return@withContext Result.failure(
                        IllegalStateException("⛔ This M-Pesa payment was already linked by another attendant! Refreshing queue.")
                    )
                }
                claimedRow = c2bRows.first()
                claimedOnC2bApi = true
            }

            val modpUpdate = buildMap<String, Any?> {
                put("is_linked", true)
                put("linked_at", nowIso)
                put("linked_by", linkedBy)
            }
            val apiRows = try {
                api.linkC2BTransaction(
                    transactionId = "eq.$transactionId",
                    isLinkedFilter = "eq.false",
                    updateData = modpUpdate
                )
            } catch (e: Exception) {
                if (claimedOnC2bApi) {
                    try {
                        c2bApi.patchC2BTransactionUnconditional(
                            transactionId = "eq.$transactionId",
                            updateData = mapOf("is_linked" to false, "linked_at" to null)
                        )
                    } catch (_: Exception) {}
                }
                throw e
            }

            if (isIsolatedTenant && apiRows.isEmpty()) {
                return@withContext Result.failure(
                    IllegalStateException("⛔ This M-Pesa payment was already linked by another attendant! Refreshing queue.")
                )
            }

            Result.success(apiRows.firstOrNull() ?: claimedRow ?: C2BTransactionResponse(
                id = transactionId,
                mpesaReceipt = "",
                phone = null,
                amount = 0.0,
                transactionTime = null,
                accountReference = null,
                customerName = null,
                isLinked = true,
                linkedSaleId = null,
                linkedAt = nowIso,
                linkedBy = linkedBy,
                stationId = null,
                createdAt = null
            ))
        } catch (e: Exception) {
            Log.e(TAG, "❌ Atomic C2B claim failed: ${e.message}")
            Result.failure(Exception(friendlyNetworkError(e), e))
        }
    }

    /**
     * Compensating release when a downstream sale write fails after claiming a C2B payment.
     */
    suspend fun releaseC2BClaim(transactionId: Int) = withContext(Dispatchers.IO) {
        val isIsolatedTenant = preferencesManager.getDbSchemaSync() != "public"
        val releasePayload = mapOf<String, Any?>(
            "is_linked" to false,
            "linked_at" to null,
            "linked_by" to null,
            "linked_sale_id" to null
        )
        if (!isIsolatedTenant) {
            runCatching {
                c2bApi.patchC2BTransactionUnconditional(
                    transactionId = "eq.$transactionId",
                    updateData = mapOf("is_linked" to false, "linked_at" to null)
                )
            }
        }
        runCatching {
            api.patchC2BTransactionUnconditional(
                transactionId = "eq.$transactionId",
                updateData = releasePayload
            )
        }
        Log.w(TAG, "↩️ Released C2B claim #$transactionId after downstream save failure")
    }

    /**
     * Attach newly inserted fuel sale_id onto an already-claimed C2B row.
     */
    suspend fun attachSaleIdToClaimedC2B(transactionId: Int, saleId: Int?) = withContext(Dispatchers.IO) {
        if (saleId == null) return@withContext
        runCatching {
            api.patchC2BTransactionUnconditional(
                transactionId = "eq.$transactionId",
                updateData = mapOf("linked_sale_id" to saleId)
            )
        }
    }

    /**
     * Legacy-compatible helper: attempts atomic conditional claim and attaches optional saleId.
     */
    private suspend fun markC2BTransactionLinked(
        transactionId: Int,
        saleId: Int?,
        linkedBy: Int
    ): Result<C2BTransactionResponse> = withContext(Dispatchers.IO) {
        val claimed = atomicClaimC2BTransaction(transactionId, linkedBy)
        if (claimed.isSuccess && saleId != null) {
            attachSaleIdToClaimedC2B(transactionId, saleId)
        }
        claimed
    }

    /**
     * Link a C2B transaction to a fuel sale
     */
    suspend fun linkC2BTransactionToSale(
        transactionId: Int,
        saleId: Int,
        linkedBy: Int
    ): Result<C2BTransactionResponse> = markC2BTransactionLinked(transactionId, saleId, linkedBy)

    suspend fun markC2BTransactionAsLinked(
        transactionId: Int,
        saleId: Int?,
        linkedBy: Int
    ): Result<C2BTransactionResponse> = markC2BTransactionLinked(transactionId, saleId, linkedBy)

    /**
     * Fetch active lubricant catalog
     */
    suspend fun getLubricants(): Result<List<LubricantResponse>> = withContext(Dispatchers.IO) {
        try {
            Result.success(api.getLubricants())
        } catch (e: Exception) {
            Log.e(TAG, "Error fetching lubricants: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Fetch recent lubricant sales
     */
    suspend fun getRecentLubricantSales(limit: Int = 40): Result<List<LubricantSaleResponse>> = withContext(Dispatchers.IO) {
        try {
            Result.success(api.getLubricantSales(limit = limit))
        } catch (e: Exception) {
            Log.e(TAG, "Error fetching lubricant sales: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Record a multi-item lubricant cart (Cash, M-Pesa C2B linked, or Split M-Pesa + Cash),
     * verify & decrement live stock once per SKU, and mark the C2B receipt linked after DB writes succeed.
     */
    suspend fun recordLubricantCartSale(
        lines: List<LubricantCartSaleLine>,
        paymentMethod: String,
        stationId: Int,
        attendantId: Int,
        c2bTransaction: C2BTransactionResponse? = null,
        markC2BLinked: Boolean = true
    ): Result<LubricantBatchSaleOutcome> = withContext(Dispatchers.IO) {
        try {
            if (lines.isEmpty()) {
                return@withContext Result.failure(Exception("Cart is empty"))
            }

            // Aggregate total physical units to deduct per SKU (so M-Pesa + Cash split legs never double-deduct stock)
            val totalDeductByLubId = mutableMapOf<Int, Int>()
            val repLubById = mutableMapOf<Int, LubricantResponse>()
            for (line in lines) {
                val id = line.lubricant.lubricantId
                totalDeductByLubId[id] = (totalDeductByLubId[id] ?: 0) + maxOf(0, line.deductStockUnits)
                repLubById.putIfAbsent(id, line.lubricant)
            }

            // 1. Verify fresh live stock from DB for every SKU in cart first
            val liveById = mutableMapOf<Int, LubricantResponse>()
            for ((lubId, neededUnits) in totalDeductByLubId) {
                val fallback = repLubById[lubId] ?: continue
                val live = try {
                    api.getLubricantById("eq.$lubId").firstOrNull()
                } catch (_: Exception) {
                    null
                } ?: fallback
                if (live.stockQuantity < neededUnits) {
                    return@withContext Result.failure(
                        Exception("Insufficient stock for ${live.lubricantName}: ${live.stockQuantity} left (need $neededUnits)")
                    )
                }
                liveById[lubId] = live
            }

            var claimedC2b = false
            if (c2bTransaction != null && markC2BLinked) {
                val claimRes = atomicClaimC2BTransaction(c2bTransaction.id, attendantId)
                if (claimRes.isFailure) {
                    return@withContext Result.failure(
                        claimRes.exceptionOrNull() ?: Exception("M-Pesa payment already linked by another attendant")
                    )
                }
                claimedC2b = true
            }

            var firstSaleId: Int? = null
            val nowIso = java.time.Instant.now().toString()

            try {
                // 2. Insert each lubricant_sales row (M-Pesa and/or Cash split balance)
                for (line in lines) {
                    val live = liveById[line.lubricant.lubricantId] ?: line.lubricant
                    val rowMethod = (line.paymentMethod ?: paymentMethod).lowercase()
                    val rowReceipt = if (line.paymentMethod != null) {
                        line.mpesaReceipt
                    } else {
                        c2bTransaction?.mpesaReceipt
                    }
                    val saleMap = mutableMapOf<String, Any>(
                        "lubricant_id" to live.lubricantId,
                        "quantity" to line.quantity,
                        "unit_price" to live.sellingPrice,
                        "total_amount" to line.lineTotalAmount,
                        "payment_method" to rowMethod
                    )
                    if (stationId > 0) saleMap["station_id"] = stationId
                    if (attendantId > 0) saleMap["attendant_id"] = attendantId
                    if (!rowReceipt.isNullOrBlank() && (rowMethod == "mpesa" || rowMethod == "credit")) {
                        saleMap["mpesa_receipt"] = rowReceipt
                    }

                    val createdList = api.createLubricantSale(saleMap)
                    val createdSale = createdList.firstOrNull()
                        ?: throw Exception("Database returned empty response on ${live.lubricantName}")
                    if (firstSaleId == null) {
                        firstSaleId = createdSale.saleId ?: createdSale.id
                    }
                }

                // 3. Decrement lubricants.stock_quantity once per unique SKU
                val updatedStocks = mutableMapOf<Int, Int>()
                for ((lubId, deductUnits) in totalDeductByLubId) {
                    val live = liveById[lubId] ?: continue
                    if (deductUnits <= 0) {
                        updatedStocks[lubId] = live.stockQuantity
                        continue
                    }
                    val newStock = maxOf(0, live.stockQuantity - deductUnits)
                    api.updateLubricant(
                        lubricantId = "eq.$lubId",
                        updateData = mapOf(
                            "stock_quantity" to newStock,
                            "updated_at" to nowIso
                        )
                    )
                    updatedStocks[lubId] = newStock
                }

                Result.success(LubricantBatchSaleOutcome(firstSaleId = firstSaleId, updatedStockByLubricantId = updatedStocks))
            } catch (e: Exception) {
                if (claimedC2b && firstSaleId == null && c2bTransaction != null) {
                    releaseC2BClaim(c2bTransaction.id)
                }
                throw e
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error recording lubricant cart sale: ${e.message}")
            Result.failure(Exception(friendlyNetworkError(e), e))
        }
    }

    /**
     * Single-SKU convenience wrapper over recordLubricantCartSale.
     */
    suspend fun recordLubricantSale(
        lubricant: LubricantResponse,
        quantity: Int,
        totalAmount: Double,
        paymentMethod: String,
        stationId: Int,
        attendantId: Int,
        c2bTransaction: C2BTransactionResponse? = null
    ): Result<LubricantSaleResponse> {
        val batchRes = recordLubricantCartSale(
            lines = listOf(LubricantCartSaleLine(lubricant, quantity, totalAmount)),
            paymentMethod = paymentMethod,
            stationId = stationId,
            attendantId = attendantId,
            c2bTransaction = c2bTransaction
        )
        return batchRes.map { out ->
            LubricantSaleResponse(
                saleId = out.firstSaleId,
                lubricantId = lubricant.lubricantId,
                stationId = stationId,
                attendantId = attendantId,
                quantity = quantity,
                unitPrice = lubricant.sellingPrice,
                totalAmount = totalAmount,
                paymentMethod = paymentMethod,
                mpesaReceipt = c2bTransaction?.mpesaReceipt
            )
        }
    }

    /**
     * Create a sale and atomically claim/link the C2B transaction BEFORE writing to `sales`.
     * Prevents concurrent duplicate linking across two phones and releases the claim on failure.
     */
    suspend fun createSaleWithC2BPayment(
        request: CreateSaleRequest,
        c2bTransaction: C2BTransactionResponse,
        linkedBy: Int
    ): Result<SaleResponse> = withContext(Dispatchers.IO) {
        var claimed = false
        try {
            Log.d(TAG, "💳 Atomic C2B sale claim+insert: ${c2bTransaction.mpesaReceipt}")

            // 1. Atomic conditional claim BEFORE inserting sale row
            val claimRes = atomicClaimC2BTransaction(c2bTransaction.id, linkedBy)
            if (claimRes.isFailure) {
                return@withContext Result.failure(
                    claimRes.exceptionOrNull() ?: Exception("M-Pesa payment already linked by another attendant")
                )
            }
            claimed = true

            // 2. Insert sale row with M-Pesa receipt
            val saleRequest = request.copy(
                transactionStatus = "M-PESA",
                mpesaReceiptNumber = c2bTransaction.mpesaReceipt,
                totalAmount = c2bTransaction.amount,
                amount = c2bTransaction.amount,
                customerMobileNo = c2bTransaction.phone ?: "C2B",
                paymentMethod = "mpesa"
            )

            val saleResult = createSale(saleRequest)
            if (saleResult.isFailure) {
                releaseC2BClaim(c2bTransaction.id)
                claimed = false
                return@withContext Result.failure(
                    saleResult.exceptionOrNull() ?: Exception("Failed to create sale")
                )
            }

            val sale = saleResult.getOrThrow()

            // 3. Attach sale_id back onto claimed C2B record
            attachSaleIdToClaimedC2B(c2bTransaction.id, sale.saleId)

            Log.d(TAG, "✅ Atomic C2B sale committed & linked: ${sale.saleIdNo} (C2B#${c2bTransaction.id})")
            Result.success(sale)
        } catch (e: Exception) {
            if (claimed) {
                releaseC2BClaim(c2bTransaction.id)
            }
            Log.e(TAG, "❌ Error creating sale with C2B payment: ${e.message}")
            Result.failure(Exception(friendlyNetworkError(e), e))
        }
    }

    // ==================== LPG Gases & Gas Sales ====================

    suspend fun getGases(): Result<List<GasResponse>> = withContext(Dispatchers.IO) {
        try {
            Result.success(api.getGases())
        } catch (e: Exception) {
            Log.e(TAG, "Error fetching gases: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun getRecentGasSales(limit: Int = 40): Result<List<GasSaleResponse>> = withContext(Dispatchers.IO) {
        try {
            Result.success(api.getGasSales(limit = limit))
        } catch (e: Exception) {
            Log.e(TAG, "Error fetching gas sales: ${e.message}")
            Result.failure(e)
        }
    }

    suspend fun recordGasCartSale(
        lines: List<GasCartSaleLine>,
        paymentMethod: String,
        stationId: Int,
        attendantId: Int,
        c2bTransaction: C2BTransactionResponse? = null,
        markC2BLinked: Boolean = true
    ): Result<GasBatchSaleOutcome> = withContext(Dispatchers.IO) {
        try {
            if (lines.isEmpty()) {
                return@withContext Result.failure(Exception("Gas cart is empty"))
            }

            val totalDeductByGasId = mutableMapOf<Int, Int>()
            val repGasById = mutableMapOf<Int, GasResponse>()
            for (line in lines) {
                val id = line.gas.gasId
                totalDeductByGasId[id] = (totalDeductByGasId[id] ?: 0) + maxOf(0, line.deductStockUnits)
                repGasById.putIfAbsent(id, line.gas)
            }

            val liveById = mutableMapOf<Int, GasResponse>()
            for ((gasId, neededUnits) in totalDeductByGasId) {
                val fallback = repGasById[gasId] ?: continue
                val live = try {
                    api.getGasById("eq.$gasId").firstOrNull()
                } catch (_: Exception) {
                    null
                } ?: fallback
                if (live.stockQuantity < neededUnits) {
                    return@withContext Result.failure(
                        Exception("Insufficient stock for ${live.gasName}: ${live.stockQuantity} left (need $neededUnits)")
                    )
                }
                liveById[gasId] = live
            }

            var claimedC2b = false
            if (c2bTransaction != null && markC2BLinked) {
                val claimRes = atomicClaimC2BTransaction(c2bTransaction.id, attendantId)
                if (claimRes.isFailure) {
                    return@withContext Result.failure(
                        claimRes.exceptionOrNull() ?: Exception("M-Pesa payment already linked by another attendant")
                    )
                }
                claimedC2b = true
            }

            var firstSaleId: Int? = null
            val nowIso = java.time.Instant.now().toString()

            try {
                for (line in lines) {
                    val live = liveById[line.gas.gasId] ?: line.gas
                    val rowMethod = (line.paymentMethod ?: paymentMethod).lowercase()
                    val rowReceipt = if (line.paymentMethod != null) {
                        line.mpesaReceipt
                    } else {
                        c2bTransaction?.mpesaReceipt
                    }
                    val saleMap = mutableMapOf<String, Any>(
                        "gas_id" to live.gasId,
                        "quantity" to line.quantity,
                        "unit_price" to live.sellingPrice,
                        "total_amount" to line.lineTotalAmount,
                        "payment_method" to rowMethod
                    )
                    if (stationId > 0) saleMap["station_id"] = stationId
                    if (attendantId > 0) saleMap["attendant_id"] = attendantId
                    if (!rowReceipt.isNullOrBlank() && (rowMethod == "mpesa" || rowMethod == "credit")) {
                        saleMap["mpesa_receipt"] = rowReceipt
                    }

                    val createdList = api.createGasSale(saleMap)
                    val createdSale = createdList.firstOrNull()
                        ?: throw Exception("Database returned empty response on ${live.gasName}")
                    if (firstSaleId == null) {
                        firstSaleId = createdSale.saleId ?: createdSale.id
                    }
                }

                val updatedStocks = mutableMapOf<Int, Int>()
                for ((gasId, deductUnits) in totalDeductByGasId) {
                    val live = liveById[gasId] ?: continue
                    if (deductUnits <= 0) {
                        updatedStocks[gasId] = live.stockQuantity
                        continue
                    }
                    val newStock = maxOf(0, live.stockQuantity - deductUnits)
                    val newEmpties = if (live.saleType.equals("refill", ignoreCase = true)) {
                        live.emptyCylinders + deductUnits
                    } else {
                        live.emptyCylinders
                    }
                    api.updateGas(
                        gasId = "eq.$gasId",
                        updateData = mapOf(
                            "stock_quantity" to newStock,
                            "empty_cylinders" to newEmpties,
                            "updated_at" to nowIso
                        )
                    )
                    updatedStocks[gasId] = newStock
                }

                Result.success(GasBatchSaleOutcome(firstSaleId = firstSaleId, updatedStockByGasId = updatedStocks))
            } catch (e: Exception) {
                if (claimedC2b && firstSaleId == null && c2bTransaction != null) {
                    releaseC2BClaim(c2bTransaction.id)
                }
                throw e
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error recording gas cart sale: ${e.message}")
            Result.failure(Exception(friendlyNetworkError(e), e))
        }
    }

}
