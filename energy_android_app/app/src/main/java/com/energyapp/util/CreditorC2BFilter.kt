package com.energyapp.util

import android.content.Context
import com.energyapp.data.remote.C2BTransactionResponse
import com.energyapp.data.remote.CreditCustomerResponse
import com.energyapp.data.remote.models.StationResponse
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/**
 * Shared guard & filter utilities for Mobile APK C2B controls:
 * 1. Excludes M-Pesa C2B payments from saved active credit customers (kept Web-only).
 * 2. Resolves Web-configured APK visibility timeout (in custom minutes/seconds) from existing
 *    stations.last_sync_at, permanently hiding expired unlinked transactions from Mobile APK
 *    while Web App still displays them.
 * 3. Identifies Pump Attendant vs privileged Admin/Manager roles consistently.
 */
object CreditorC2BFilter {

    const val MIN_APK_VISIBILITY_MS = 10_000L
    const val DEFAULT_APK_VISIBILITY_MS = 180_000L // Default 3 mins if Web App hasn't synced custom minutes
    const val MAX_APK_VISIBILITY_MS = 86_400_000L // Up to 1440 mins (24h) configured by Web App

    fun isAttendantRole(roleName: String?, permissions: Set<String> = emptySet()): Boolean {
        val normalized = roleName?.lowercase(Locale.ROOT)?.trim() ?: ""
        return normalized.contains("attendant") || (
            !normalized.contains("admin") &&
                !normalized.contains("manager") &&
                !normalized.contains("director") &&
                !normalized.contains("supervisor") &&
                !permissions.contains("view_dashboard")
            )
    }

    fun resolveVisibilityWindowMillis(
        stations: List<StationResponse>,
        assignedStationId: Int = 0
    ): Long {
        if (stations.isEmpty()) return DEFAULT_APK_VISIBILITY_MS
        val ordered = if (assignedStationId > 0) {
            stations.sortedByDescending { it.stationId == assignedStationId }
        } else {
            stations
        }
        for (st in ordered) {
            val ms = parseIsoTimestampMillis(st.lastSyncAt) ?: continue
            if (ms in 1_000L..MAX_APK_VISIBILITY_MS) {
                return ms.coerceIn(MIN_APK_VISIBILITY_MS, MAX_APK_VISIBILITY_MS)
            }
        }
        return DEFAULT_APK_VISIBILITY_MS
    }

    fun filterVisibleForAttendantApk(
        context: Context,
        transactions: List<C2BTransactionResponse>,
        creditors: List<CreditCustomerResponse>,
        maxAgeMillis: Long = DEFAULT_APK_VISIBILITY_MS,
        nowMillis: Long = System.currentTimeMillis()
    ): List<C2BTransactionResponse> {
        val nonCreditors = filterOutCreditors(transactions, creditors)
        if (nonCreditors.isEmpty()) return emptyList()

        val clampedWindowMs = maxAgeMillis.coerceIn(MIN_APK_VISIBILITY_MS, MAX_APK_VISIBILITY_MS)
        val alreadyExpiredIds = C2BNotificationTracker.getExpiredHiddenIds(context)
        val newlyExpiredIds = mutableListOf<Int>()
        val visible = ArrayList<C2BTransactionResponse>(nonCreditors.size)

        for (tx in nonCreditors) {
            if (tx.id.toString() in alreadyExpiredIds) {
                continue
            }
            val txMs = parseTransactionTimestampMillis(tx.createdAt ?: tx.transactionTime)
            if (txMs != null && (nowMillis - txMs) > clampedWindowMs) {
                newlyExpiredIds.add(tx.id)
                continue
            }
            visible.add(tx)
        }

        if (newlyExpiredIds.isNotEmpty()) {
            C2BNotificationTracker.markIdsExpired(context, newlyExpiredIds)
        }
        return visible
    }

    fun filterOutCreditors(
        transactions: List<C2BTransactionResponse>,
        creditors: List<CreditCustomerResponse>
    ): List<C2BTransactionResponse> {
        val activeCreditors = creditors.filter { it.isActive }
        if (activeCreditors.isEmpty() || transactions.isEmpty()) return transactions

        val (phoneAndHashKeys, exactNames) = buildCreditorLookups(activeCreditors)
        return transactions.filterNot { tx ->
            isCreditorMatch(tx.phone, tx.accountReference, tx.customerName, phoneAndHashKeys, exactNames)
        }
    }

    fun isCreditorPayload(
        phone: String?,
        accountRef: String?,
        customerName: String?,
        creditors: List<CreditCustomerResponse>
    ): Boolean {
        val activeCreditors = creditors.filter { it.isActive }
        if (activeCreditors.isEmpty()) return false
        val (phoneAndHashKeys, exactNames) = buildCreditorLookups(activeCreditors)
        return isCreditorMatch(phone, accountRef, customerName, phoneAndHashKeys, exactNames)
    }

    fun isTimestampExpired(
        rawTimestamp: String?,
        maxAgeMillis: Long = DEFAULT_APK_VISIBILITY_MS,
        nowMillis: Long = System.currentTimeMillis()
    ): Boolean {
        val txMs = parseTransactionTimestampMillis(rawTimestamp) ?: return false
        val clampedWindowMs = maxAgeMillis.coerceIn(MIN_APK_VISIBILITY_MS, MAX_APK_VISIBILITY_MS)
        return (nowMillis - txMs) > clampedWindowMs
    }

    fun parseTransactionTimestampMillis(rawTimestamp: String?): Long? = parseIsoTimestampMillis(rawTimestamp)

    private fun parseIsoTimestampMillis(rawInput: String?): Long? {
        val raw = rawInput?.trim() ?: return null
        if (raw.isEmpty()) return null
        return try {
            val normalized = raw.replace(" ", "T")
            val tzRegex = Regex("([+-])(\\d{2}):(\\d{2})$")
            val tzMatch = tzRegex.find(normalized)
            val tzId = when {
                normalized.endsWith("Z", ignoreCase = true) -> "UTC"
                tzMatch != null -> "GMT${tzMatch.value}"
                else -> "UTC"
            }
            val cleanBase = normalized
                .replace(tzRegex, "")
                .removeSuffix("Z")
                .removeSuffix("z")
                .substringBefore(".")
                .take(19)
            if (cleanBase.length < 19) return null
            val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US)
            sdf.timeZone = TimeZone.getTimeZone(tzId)
            sdf.parse(cleanBase)?.time
        } catch (_: Exception) {
            null
        }
    }

    private fun buildCreditorLookups(
        activeCreditors: List<CreditCustomerResponse>
    ): Pair<Set<String>, Set<String>> {
        val phoneAndHashKeys = HashSet<String>(activeCreditors.size * 6)
        val exactNames = HashSet<String>(activeCreditors.size)

        for (creditor in activeCreditors) {
            val nameNorm = creditor.customerName.trim().lowercase(Locale.ROOT)
            if (nameNorm.length >= 3) {
                exactNames.add(nameNorm)
            }

            val rawPhone = (creditor.phone ?: "").trim().lowercase(Locale.ROOT)
            if (rawPhone.isNotEmpty()) {
                phoneAndHashKeys.add(rawPhone)
                phoneAndHashKeys.add(sha256Hex(rawPhone))
            }

            val digits = rawPhone.filter { it.isDigit() }
            if (digits.length >= 9) {
                val tail9 = digits.takeLast(9)
                val msisdn254 = "254$tail9"
                val msisdn0 = "0$tail9"
                phoneAndHashKeys.add(digits)
                phoneAndHashKeys.add(msisdn254)
                phoneAndHashKeys.add(msisdn0)
                phoneAndHashKeys.add(sha256Hex(msisdn254))
                phoneAndHashKeys.add(sha256Hex(msisdn0))
            }
        }
        return phoneAndHashKeys to exactNames
    }

    private fun isCreditorMatch(
        phone: String?,
        accountReference: String?,
        customerName: String?,
        phoneAndHashKeys: Set<String>,
        exactNames: Set<String>
    ): Boolean {
        val txPhone = (phone ?: "").trim().lowercase(Locale.ROOT)
        if (txPhone.isNotEmpty()) {
            if (txPhone in phoneAndHashKeys) return true
            val txDigits = txPhone.filter { it.isDigit() }
            if (txDigits.length >= 9) {
                val tail9 = txDigits.takeLast(9)
                if ("254$tail9" in phoneAndHashKeys || "0$tail9" in phoneAndHashKeys) {
                    return true
                }
            }
        }

        val acctRef = (accountReference ?: "").trim().lowercase(Locale.ROOT)
        if (acctRef.isNotEmpty()) {
            if (acctRef in phoneAndHashKeys || acctRef in exactNames) return true
            val refDigits = acctRef.filter { it.isDigit() }
            if (refDigits.length >= 9) {
                val tail9 = refDigits.takeLast(9)
                if ("254$tail9" in phoneAndHashKeys || "0$tail9" in phoneAndHashKeys) {
                    return true
                }
            }
        }

        val custName = (customerName ?: "").trim().lowercase(Locale.ROOT)
        if (custName.length >= 3 && custName in exactNames) {
            return true
        }

        return false
    }

    private fun sha256Hex(input: String): String {
        val bytes = MessageDigest.getInstance("SHA-256")
            .digest(input.toByteArray(Charsets.UTF_8))
        return buildString(bytes.size * 2) {
            for (b in bytes) {
                val hex = (b.toInt() and 0xFF).toString(16)
                if (hex.length == 1) append('0')
                append(hex)
            }
        }
    }
}
