package com.energyapp.services

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.ServiceCompat
import com.energyapp.data.remote.CreditCustomerResponse
import com.energyapp.data.remote.SupabaseApiService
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
                    if (cachedCreditors.isEmpty() || nowMs - lastCreditorRefreshMs > 60_000L) {
                        supabaseApiService.getCreditCustomers().getOrNull()?.let {
                            cachedCreditors = it
                            lastCreditorRefreshMs = nowMs
                        }
                    }

                    val result = supabaseApiService.getUnlinkedC2BTransactions()
                    if (result.isSuccess) {
                        val rawTxs = result.getOrThrow()
                        val txs = CreditorC2BFilter.filterOutCreditors(rawTxs, cachedCreditors)
                        val newlyArrived = C2BNotificationTracker.filterNewlyArrived(
                            applicationContext,
                            txs
                        )
                        if (newlyArrived.isNotEmpty()) {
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
