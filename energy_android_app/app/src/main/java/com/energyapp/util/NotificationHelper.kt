package com.energyapp.util

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.energyapp.MainActivity
import com.energyapp.R
import com.energyapp.data.remote.C2BTransactionResponse
import java.util.Locale

/**
 * Handles high-importance Android 13/14/15 heads-up pop-up notifications, loud forecourt
 * audio alerts, vibration patterns, and direct deep-link navigation into the POS screen.
 */
object NotificationHelper {

    const val CHANNEL_C2B_ALERTS = "energy_c2b_alerts_v2"
    const val CHANNEL_MONITOR_STATUS = "energy_monitor_foreground"

    const val EXTRA_NAVIGATE_TO = "navigate_to"
    const val ROUTE_POS_SALES = "sales"
    const val ACTION_OPEN_POS_UNLINKED = "com.energyapp.action.OPEN_POS_UNLINKED"

    const val NOTIFICATION_ID_C2B_SUMMARY = 4100
    const val NOTIFICATION_ID_MONITOR_SERVICE = 4099

    private val ALERT_VIBRATION_PATTERN = longArrayOf(0L, 350L, 160L, 350L, 160L, 450L)

    fun createNotificationChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

        val alertSoundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val audioAttrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        val c2bChannel = NotificationChannel(
            CHANNEL_C2B_ALERTS,
            "M-Pesa Till Instant Alerts",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Loud pop-up heads-up notifications when new unlinked M-Pesa payments arrive."
            enableLights(true)
            lightColor = 0xFF10B981.toInt()
            enableVibration(true)
            vibrationPattern = ALERT_VIBRATION_PATTERN
            setSound(alertSoundUri, audioAttrs)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setShowBadge(true)
            setBypassDnd(true)
        }

        val monitorChannel = NotificationChannel(
            CHANNEL_MONITOR_STATUS,
            "M-Pesa Live Feed Monitor",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Keeps live M-Pesa Till listening active while logged in."
            setSound(null, null)
            enableVibration(false)
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_SECRET
        }

        manager.createNotificationChannel(c2bChannel)
        manager.createNotificationChannel(monitorChannel)
    }

    fun buildMonitorForegroundNotification(context: Context): Notification {
        createNotificationChannels(context)
        val openPosIntent = createOpenPosPendingIntent(context, requestCode = 4099, markPending = false)

        return NotificationCompat.Builder(context, CHANNEL_MONITOR_STATUS)
            .setSmallIcon(R.drawable.ic_mpesa_notify)
            .setColor(0xFF0A2463.toInt())
            .setContentTitle("Alpha M-Pesa Live Feed Active")
            .setContentText("Monitoring incoming unlinked Till payments • Tap to open POS")
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openPosIntent)
            .build()
    }

    fun showNewUnlinkedTransactionNotification(
        context: Context,
        newTransactions: List<C2BTransactionResponse>
    ) {
        if (newTransactions.isEmpty()) return
        createNotificationChannels(context)

        // Ensure APK launcher icon tap also opens directly into the unlinked POS feed
        C2BNotificationTracker.markPendingOpenPos(context, true)

        // Play loud crisp synthesized chime in addition to OS channel sound
        PosSoundPlayer.playLoudC2BAlertNotification()

        if (!hasPostPermission(context)) return

        val latest = newTransactions.first()
        val totalAmount = newTransactions.sumOf { it.amount }
        val amountText = "KES ${String.format(Locale.US, "%,.0f", totalAmount)}"
        val count = newTransactions.size

        val title = if (count == 1) {
            "💰 M-Pesa Received • $amountText"
        } else {
            "💰 $count New M-Pesa Payments • $amountText"
        }

        val customerName = latest.customerName?.takeIf { it.isNotBlank() } ?: "M-Pesa Customer"
        val phoneText = latest.maskedPhone.takeIf { it.isNotEmpty() }?.let { " • $it" } ?: ""
        val realDateTime = latest.displayDateTime.ifBlank { latest.displayRealDate }

        val shortBody = "$customerName$phoneText • Ref ${latest.mpesaReceipt} • Tap to Link"
        val expandedBody = buildString {
            append("$customerName$phoneText paid KES ${String.format(Locale.US, "%,.0f", latest.amount)}\n")
            append("Receipt: ${latest.mpesaReceipt}")
            if (realDateTime.isNotBlank()) {
                append(" • $realDateTime")
            }
            if (count > 1) {
                append("\n+${count - 1} more unlinked payment(s) waiting on Till")
            }
            append("\nTap notification or app icon to open POS & Link.")
        }

        dispatchHighPriorityPopup(
            context = context,
            notificationId = NOTIFICATION_ID_C2B_SUMMARY + (latest.id % 500),
            title = title,
            shortBody = shortBody,
            expandedBody = expandedBody,
            badgeNumber = count
        )
    }

    fun showNotificationFromFcm(
        context: Context,
        title: String?,
        body: String?,
        amount: String? = null,
        receipt: String? = null,
        customerName: String? = null,
        phone: String? = null,
        timestamp: String? = null
    ) {
        createNotificationChannels(context)
        C2BNotificationTracker.markPendingOpenPos(context, true)
        PosSoundPlayer.playLoudC2BAlertNotification()

        if (!hasPostPermission(context)) return

        val resolvedTitle = title?.takeIf { it.isNotBlank() } ?: buildString {
            append("💰 New M-Pesa Payment")
            if (!amount.isNullOrBlank()) append(" • KES $amount")
        }

        val resolvedShort = body?.takeIf { it.isNotBlank() } ?: buildString {
            append(customerName?.takeIf { it.isNotBlank() } ?: "Customer")
            if (!phone.isNullOrBlank()) append(" • $phone")
            if (!receipt.isNullOrBlank()) append(" • Ref $receipt")
            append(" • Tap to open POS")
        }

        val resolvedExpanded = buildString {
            append(resolvedShort)
            if (!timestamp.isNullOrBlank()) append("\nTime: $timestamp")
            append("\nTap to open POS & Link Transaction.")
        }

        dispatchHighPriorityPopup(
            context = context,
            notificationId = NOTIFICATION_ID_C2B_SUMMARY + (System.currentTimeMillis() % 1000).toInt(),
            title = resolvedTitle,
            shortBody = resolvedShort,
            expandedBody = resolvedExpanded,
            badgeNumber = 1
        )
    }

    private fun dispatchHighPriorityPopup(
        context: Context,
        notificationId: Int,
        title: String,
        shortBody: String,
        expandedBody: String,
        badgeNumber: Int
    ) {
        val openPosPendingIntent = createOpenPosPendingIntent(
            context = context,
            requestCode = notificationId,
            markPending = false
        )

        val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val largeIcon = runCatching {
            BitmapFactory.decodeResource(context.resources, R.mipmap.ic_launcher)
        }.getOrNull()

        val builder = NotificationCompat.Builder(context, CHANNEL_C2B_ALERTS)
            .setSmallIcon(R.drawable.ic_mpesa_notify)
            .setColor(0xFF0A2463.toInt())
            .setContentTitle(title)
            .setContentText(shortBody)
            .setStyle(NotificationCompat.BigTextStyle().bigText(expandedBody).setBigContentTitle(title))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setSound(soundUri)
            .setVibrate(ALERT_VIBRATION_PATTERN)
            .setNumber(badgeNumber)
            .setAutoCancel(true)
            .setOnlyAlertOnce(false)
            .setContentIntent(openPosPendingIntent)
            .addAction(
                R.drawable.ic_mpesa_notify,
                "Link Sale in POS",
                openPosPendingIntent
            )

        if (largeIcon != null) {
            builder.setLargeIcon(largeIcon)
        }

        try {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build())
        } catch (_: SecurityException) {
            // Permission revoked mid-flight; ignore safely
        }
    }

    fun createOpenPosPendingIntent(
        context: Context,
        requestCode: Int = 5001,
        markPending: Boolean = true
    ): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            action = ACTION_OPEN_POS_UNLINKED
            putExtra(EXTRA_NAVIGATE_TO, ROUTE_POS_SALES)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun hasPostPermission(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }
}
