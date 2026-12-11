package com.energyapp.util

import com.energyapp.data.remote.C2BTransactionResponse
import com.energyapp.data.remote.CreditCustomerResponse
import java.security.MessageDigest
import java.util.Locale

/**
 * Filters out M-Pesa C2B payments sent by saved active credit customers so they stay
 * in the Web App reconciliation queue instead of appearing in Pump Attendants' APK feed.
 * Uses existing getCreditCustomers() and getUnlinkedC2BTransactions() data without new API methods.
 */
object CreditorC2BFilter {

    fun filterOutCreditors(
        transactions: List<C2BTransactionResponse>,
        creditors: List<CreditCustomerResponse>
    ): List<C2BTransactionResponse> {
        val activeCreditors = creditors.filter { it.isActive }
        if (activeCreditors.isEmpty() || transactions.isEmpty()) return transactions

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

        return transactions.filterNot { tx ->
            isCreditorMatch(tx, phoneAndHashKeys, exactNames)
        }
    }

    private fun isCreditorMatch(
        tx: C2BTransactionResponse,
        phoneAndHashKeys: Set<String>,
        exactNames: Set<String>
    ): Boolean {
        val txPhone = (tx.phone ?: "").trim().lowercase(Locale.ROOT)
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

        val acctRef = (tx.accountReference ?: "").trim().lowercase(Locale.ROOT)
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

        val custName = (tx.customerName ?: "").trim().lowercase(Locale.ROOT)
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
