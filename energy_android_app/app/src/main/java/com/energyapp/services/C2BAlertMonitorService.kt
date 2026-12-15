package com.energyapp.services

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import com.energyapp.data.remote.CreditCustomerResponse
import com.energyapp.data.remote.SupabaseApiService
import com.energyapp.data.remote.models.StationResponse
import com.energyapp.util.C2BNotificationTracker
import com.energyapp.util.CreditorC2BFilter
import com.energyapp.util.NotificationHelper
import com.energyapp.util.PreferencesManager
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.first
import javax.inject.Inject

/**
 * Foreground DataSync Service that monitors unlinked M-Pesa C2B transactions in real time
 * even when the app is minimized or the phone screen is locked, firing loud Android heads-up
 * pop-up notifications immediately as new Till payments arrive.
 */
@AndroidEntryPoint
class C2BAlertMonitorService : Service() {

    @Inject
    lateinit var supabaseApiService: SupabaseApiService

    @Inject
    lateinit var preferencesManager: PreferencesManager

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var monitorJob: Job? = null
    private var cachedCreditors: List<CreditCustomerResponse> = emptyList()
    private var lastCreditorRefreshMs: Long = 0L
    private var cachedStations: List<StationResponse> = emptyList()
    private var lastStationsRefreshMs: Long = 0L
    private var lastAccessCheckMs: Long = 0L
    private var wasOnShiftInMonitor: Boolean = false
    private var lastVerifiedOnShift: Boolean = true

    companion object {
        private const val TAG = "C2BAlertMonitor"
        private const val POLL_INTERVAL_MS = 4000L

        fun start(context: Context) {
            val intent = Intent(context, C2BAlertMonitorService::class.java)
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            } catch (t: Throwable) {
                Log.w(TAG, "Unable to start monitor service right now: ${t.message}")
            }
        }

        fun stop(context: Context) {
            runCatching {
                context.stopService(Intent(context, C2BAlertMonitorService::class.java))
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        NotificationHelper.createNotificationChannels(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val fgNotification = NotificationHelper.buildMonitorForegroundNotification(this)
        val serviceType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        } else {
            0
        }
        try {
            ServiceCompat.startForeground(
                this,
                NotificationHelper.NOTIFICATION_ID_MONITOR_SERVICE,
                fgNotification,
                serviceType
            )
        } catch (t: Throwable) {
            Log.w(TAG, "startForeground fallback: ${t.message}")
        }

        if (monitorJob?.isActive != true) {
            startPollingLoop()
        }

        return START_STICKY
    }

    private fun startPollingLoop() {
        monitorJob = serviceScope.launch {
            Log.d(TAG, "Live M-Pesa C2B monitor loop started")
            while (isActive) {
                try {
                    val loggedIn = preferencesManager.isLoggedIn.first()
                    if (!loggedIn) {
                        Log.d(TAG, "User logged out — stopping live M-Pesa monitor service")
                        stopSelf()
                        break
                    }

                    val nowMs = System.currentTimeMillis()
                    val uid = preferencesManager.userId.first()
                    val roleName = preferencesManager.roleName.first()
                    val permissions = preferencesManager.userPermissions.first()
                    val isAttendant = CreditorC2BFilter.isAttendantRole(roleName, permissions)
                    val assignedStationId = if (uid != null && uid > 0) {
                        supabaseApiService.getUserStationAssignment(uid).getOrNull()?.stationId ?: 0
                    } else 0

                    // 1. Enforce Manager lock & shift-close lockout in background so off-shift attendants stop receiving popups
                    if (isAttendant && uid != null && uid > 0 && (nowMs - lastAccessCheckMs > 10_000L)) {
                        lastAccessCheckMs = nowMs
                        val allowed = supabaseApiService.isUserLoginAllowed(uid)
                        if (allowed == false) {
                            Log.w(TAG, "🔒 Attendant $uid locked — stopping notifications and clearing session")
                            NotificationManagerCompat.from(applicationContext).cancelAll()
                            C2BNotificationTracker.resetTracker(applicationContext)
                            preferencesManager.clearUserSessionWithLockout(
                                "🔒 Shift Closed: Pop-up notifications & POS access are blocked until your next shift starts."
                            )
                            stopSelf()
                            break
                        }

                        val shiftRes = supabaseApiService.getActiveShiftsForAttendant(uid)
                        if (shiftRes.isSuccess) {
                            val activeShifts = shiftRes.getOrNull() ?: emptyList()
                            if (activeShifts.isNotEmpty()) {
                                wasOnShiftInMonitor = true
                                lastVerifiedOnShift = true
                            } else {
                                lastVerifiedOnShift = false
                                if (wasOnShiftInMonitor) {
                                    Log.w(TAG, "🔒 Shift closed for attendant $uid — blocking notifications until next shift")
                                    NotificationManagerCompat.from(applicationContext).cancelAll()
                                    C2BNotificationTracker.resetTracker(applicationContext)
                                    preferencesManager.clearUserSessionWithLockout(
                                        "🔒 Shift Closed: Pop-up notifications & POS access are locked until your next shift starts."
                                    )
                                    stopSelf()
                                    break
                                }
                            }
                        }
                    }

                    // Do not dispatch C2B popup alerts while pump attendant has no open shift
                    if (isAttendant && !lastVerifiedOnShift) {
                        delay(POLL_INTERVAL_MS)
                        continue
                    }

                    if (cachedCreditors.isEmpty() || nowMs - lastCreditorRefreshMs > 60_000L) {
                        supabaseApiService.getCreditCustomers().getOrNull()?.let {
                            cachedCreditors = it
                            lastCreditorRefreshMs = nowMs
                        }
                    }

                    if (cachedStations.isEmpty() || nowMs - lastStationsRefreshMs > 30_000L) {
                        supabaseApiService.getStations().getOrNull()?.let {
                            cachedStations = it
                            lastStationsRefreshMs = nowMs
                        }
                    }

                    val maxAgeMillis = CreditorC2BFilter.resolveVisibilityWindowMillis(cachedStations, assignedStationId)
                    val result = supabaseApiService.getUnlinkedC2BTransactions(
                        stationId = assignedStationId.takeIf { it > 0 }
                    )
                    if (result.isSuccess) {
                        val rawTxs = result.getOrThrow()
                        val txs = CreditorC2BFilter.filterVisibleForAttendantApk(
                            context = applicationContext,
                            transactions = rawTxs,
                            creditors = cachedCreditors,
                            maxAgeMillis = maxAgeMillis,
                            enforceExpiryWindow = isAttendant
                        )
                        val newlyArrived = C2BNotificationTracker.filterNewlyArrived(
                            applicationContext,
                            txs
                        )
                        if (newlyArrived.isNotEmpty()) {
                            // Double-check shift is still active for attendant before sounding popup alert
                            if (isAttendant && uid != null && uid > 0) {
                                val allowedNow = supabaseApiService.isUserLoginAllowed(uid)
                                val activeNow = supabaseApiService.getActiveShiftsForAttendant(uid).getOrNull()
                                if (allowedNow == false || (activeNow != null && activeNow.isEmpty())) {
                                    Log.w(TAG, "🔇 Suppressed alert for off-shift/locked attendant $uid")
                                    NotificationManagerCompat.from(applicationContext).cancelAll()
                                    delay(POLL_INTERVAL_MS)
                                    continue
                                }
                            }
                            Log.d(TAG, "Detected ${newlyArrived.size} NEW unlinked M-Pesa C2B payment(s)")
                            NotificationHelper.showNewUnlinkedTransactionNotification(
                                applicationContext,
                                newlyArrived
                            )
                            C2BNotificationTracker.notifyUiRefresh(newlyArrived.size)
                        }
                    }
                } catch (ce: CancellationException) {
                    throw ce
                } catch (t: Throwable) {
                    Log.w(TAG, "Monitor poll error: ${t.message}")
                }
                delay(POLL_INTERVAL_MS)
            }
        }
    }

    override fun onDestroy() {
        monitorJob?.cancel()
        serviceScope.cancel()
        super.onDestroy()
    }
}
