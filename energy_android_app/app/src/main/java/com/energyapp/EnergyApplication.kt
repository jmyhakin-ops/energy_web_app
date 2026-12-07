package com.energyapp

import android.app.Application
import com.energyapp.services.FcmTokenManager
import com.energyapp.util.NotificationHelper
import dagger.hilt.android.HiltAndroidApp

@HiltAndroidApp
class EnergyApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        NotificationHelper.createNotificationChannels(this)
        FcmTokenManager.syncRealFcmTokenIfAvailable(this)
    }
}
