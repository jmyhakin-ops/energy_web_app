package com.energyapp.util

import android.content.Context
import com.energyapp.data.remote.C2BTransactionResponse
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

/**
 * Shared tracker that deduplicates incoming unlinked M-Pesa C2B transactions across
 * background monitor services, FCM messages, and SalesViewModel, and tracks whether a
 * user tap on the launcher icon or notification should route directly to the POS Sales screen.
 */
object C2BNotificationTracker {

    private const val PREFS_NAME = "c2b_alert_tracker_prefs"
    private const val KEY_SEEN_IDS = "seen_unlinked_c2b_ids"
    private const val KEY_EXPIRED_HIDDEN_IDS = "expired_hidden_c2b_ids"
    private const val KEY_HAS_BASELINE = "has_initialized_baseline"
    private const val KEY_PENDING_OPEN_POS = "pending_open_pos_unlinked"
    private const val KEY_PENDING_TIMESTAMP = "pending_open_pos_ts"
    private const val PENDING_OPEN_TTL_MS = 30 * 60 * 1000L // 30 minutes window after alert

    private val _c2bArrivedSignal = MutableSharedFlow<Int>(extraBufferCapacity = 8)
    val c2bArrivedSignal: SharedFlow<Int> = _c2bArrivedSignal.asSharedFlow()

    @Synchronized
    fun filterNewlyArrived(
        context: Context,
        transactions: List<C2BTransactionResponse>
    ): List<C2BTransactionResponse> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val currentIds = transactions.map { it.id.toString() }.toSet()
        val hasBaseline = prefs.getBoolean(KEY_HAS_BASELINE, false)

        if (!hasBaseline) {
            // Baseline current historical unlinked rows without alerting on old items
            prefs.edit()
                .putStringSet(KEY_SEEN_IDS, currentIds)
                .putBoolean(KEY_HAS_BASELINE, true)
                .apply()
            return emptyList()
        }

        val seenIds = prefs.getStringSet(KEY_SEEN_IDS, emptySet()) ?: emptySet()
        val newTransactions = transactions.filter { it.id.toString() !in seenIds }

        if (newTransactions.isNotEmpty() || seenIds.size > 300) {
            // Merge new + still-unlinked IDs and prune stale linked IDs beyond window
            val updatedSeen = (seenIds.filter { it in currentIds } + currentIds).toSet()
            prefs.edit()
                .putStringSet(KEY_SEEN_IDS, updatedSeen)
                .apply()
        }

        return newTransactions
    }

    @Synchronized
    fun markIdSeen(context: Context, id: Int) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val seenIds = prefs.getStringSet(KEY_SEEN_IDS, emptySet())?.toMutableSet() ?: mutableSetOf()
        seenIds.add(id.toString())
        prefs.edit()
            .putStringSet(KEY_SEEN_IDS, seenIds)
            .putBoolean(KEY_HAS_BASELINE, true)
            .apply()
    }

    @Synchronized
    fun markIdsRemoved(context: Context, ids: Collection<Int>) {
        if (ids.isEmpty()) return
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val seenIds = prefs.getStringSet(KEY_SEEN_IDS, emptySet())?.toMutableSet() ?: return
        ids.forEach { seenIds.remove(it.toString()) }
        prefs.edit().putStringSet(KEY_SEEN_IDS, seenIds).apply()
    }

    @Synchronized
    fun getExpiredHiddenIds(context: Context): Set<String> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getStringSet(KEY_EXPIRED_HIDDEN_IDS, emptySet())?.toSet() ?: emptySet()
    }

    @Synchronized
    fun markIdsExpired(context: Context, ids: Collection<Int>) {
        if (ids.isEmpty()) return
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val current = prefs.getStringSet(KEY_EXPIRED_HIDDEN_IDS, emptySet())?.toMutableSet() ?: mutableSetOf()
        var changed = false
        for (id in ids) {
            if (current.add(id.toString())) {
                changed = true
            }
        }
        if (changed) {
            val trimmed = if (current.size > 500) {
                current.mapNotNull { it.toLongOrNull() }.sortedDescending().take(400).map { it.toString() }.toSet()
            } else {
                current
            }
            prefs.edit().putStringSet(KEY_EXPIRED_HIDDEN_IDS, trimmed).apply()
        }
    }

    fun notifyUiRefresh(newCount: Int = 1) {
        _c2bArrivedSignal.tryEmit(newCount)
    }

    fun markPendingOpenPos(context: Context, pending: Boolean) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putBoolean(KEY_PENDING_OPEN_POS, pending)
            .putLong(KEY_PENDING_TIMESTAMP, if (pending) System.currentTimeMillis() else 0L)
            .apply()
    }

    fun consumePendingOpenPos(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val pending = prefs.getBoolean(KEY_PENDING_OPEN_POS, false)
        val ts = prefs.getLong(KEY_PENDING_TIMESTAMP, 0L)
        if (!pending) return false

        val isFresh = (System.currentTimeMillis() - ts) <= PENDING_OPEN_TTL_MS
        prefs.edit()
            .putBoolean(KEY_PENDING_OPEN_POS, false)
            .putLong(KEY_PENDING_TIMESTAMP, 0L)
            .apply()
        return isFresh
    }

    fun clearPendingOpenPos(context: Context) {
        markPendingOpenPos(context, false)
    }

    fun resetTracker(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .clear()
            .apply()
    }
}
