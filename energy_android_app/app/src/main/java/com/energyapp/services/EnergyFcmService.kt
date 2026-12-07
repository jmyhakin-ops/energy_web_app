package com.energyapp.services

import android.content.Context
import android.util.Log
import com.energyapp.util.C2BNotificationTracker
import com.energyapp.util.NotificationHelper
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/**
 * Firebase Cloud Messaging Service mirroring ARMS high-priority notification delivery.
 * Receives background & foreground push alerts (when google-services.json is configured)
 * and renders loud Android heads-up popups that deep-link straight to POS SalesScreen.
 */
class EnergyFcmService : FirebaseMessagingService() {

    companion object {
        private const val TAG = "EnergyFcmService"
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        Log.d(TAG, "FCM Push received from=${remoteMessage.from}, data=${remoteMessage.data}")

        val data = remoteMessage.data
        val title = remoteMessage.notification?.title ?: data["title"]
        val body = remoteMessage.notification?.body ?: data["body"] ?: data["message"]

        NotificationHelper.showNotificationFromFcm(
            context = applicationContext,
            title = title,
            body = body,
            amount = data["amount"],
            receipt = data["mpesa_receipt"] ?: data["receipt"],
            customerName = data["customer_name"],
            phone = data["phone"],
            timestamp = data["transaction_time"] ?: data["timestamp"]
        )

        C2BNotificationTracker.notifyUiRefresh(1)
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        Log.d(TAG, "New FCM token received: ${token.take(20)}...")
        FcmTokenManager.saveToken(applicationContext, token)
    }
}

/**
 * Manages Firebase FCM device tokens safely.
 * Automatically binds real FirebaseMessaging tokens when google-services.json is present
 * and gracefully falls back without crashing when Firebase Console config isn't attached yet.
 */
object FcmTokenManager {
    private const val TAG = "FcmTokenManager"
    private const val PREF_NAME = "energy_app_prefs"
    private const val PREF_FCM_TOKEN = "fcm_token"

    private var tokenRefreshListener: ((String) -> Unit)? = null

    fun saveToken(context: Context, token: String) {
        context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(PREF_FCM_TOKEN, token)
            .apply()
        tokenRefreshListener?.invoke(token)
    }

    fun getToken(context: Context): String? {
        val prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
        val savedToken = prefs.getString(PREF_FCM_TOKEN, null)

        // Trigger async Firebase token sync if FirebaseApp is initialized
        syncRealFcmTokenIfAvailable(context)

        if (!savedToken.isNullOrBlank()) {
            return savedToken
        }

        val fallbackToken = "pending_fcm_token_${System.currentTimeMillis()}"
        prefs.edit().putString(PREF_FCM_TOKEN, fallbackToken).apply()
        return fallbackToken
    }

    fun syncRealFcmTokenIfAvailable(context: Context, onTokenReady: ((String) -> Unit)? = null) {
        try {
            if (FirebaseApp.getApps(context).isEmpty()) {
                Log.d(TAG, "Firebase not configured yet (add app/google-services.json for closed-app FCM).")
                return
            }
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { realToken ->
                    if (!realToken.isNullOrBlank()) {
                        saveToken(context, realToken)
                        onTokenReady?.invoke(realToken)
                        Log.d(TAG, "Real FCM token ready: ${realToken.take(20)}...")
                    }
                }
                .addOnFailureListener { e ->
                    Log.w(TAG, "Unable to fetch FCM token: ${e.message}")
                }
        } catch (t: Throwable) {
            Log.w(TAG, "Firebase token check skipped: ${t.message}")
        }
    }

    fun setOnTokenRefreshListener(listener: (String) -> Unit) {
        tokenRefreshListener = listener
    }

    fun refreshToken(onSuccess: (String) -> Unit, onFailure: (Exception) -> Unit) {
        try {
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { token -> onSuccess(token) }
                .addOnFailureListener { exc -> onFailure(exc) }
        } catch (e: Exception) {
            onFailure(e)
        }
    }
}
