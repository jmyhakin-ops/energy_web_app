package com.energyapp

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.navigation.compose.rememberNavController
import com.energyapp.services.C2BAlertMonitorService
import com.energyapp.services.FcmTokenManager
import com.energyapp.ui.navigation.NavGraph
import com.energyapp.ui.navigation.Screen
import com.energyapp.ui.screens.license.LicenseActivationScreen
import com.energyapp.ui.screens.license.LicenseManagementScreen
import com.energyapp.ui.theme.EnergyAppTheme
import com.energyapp.ui.theme.ThemeMode
import com.energyapp.util.C2BNotificationTracker
import com.energyapp.util.CreditorC2BFilter
import com.energyapp.util.LicenseManager
import com.energyapp.util.NotificationHelper
import com.energyapp.util.PreferencesManager
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.launch
import javax.inject.Inject

// Hardcoded backdoor SuperUser credentials removed for APK binary security.
// License administrator sign-in now authenticates against live Supabase Super Admin accounts.

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    @Inject
    lateinit var preferencesManager: PreferencesManager

    @Inject
    lateinit var licenseManager: LicenseManager

    @Inject
    lateinit var supabaseApiService: com.energyapp.data.remote.SupabaseApiService

    private val pendingRouteState = mutableStateOf<String?>(null)

    private val requestNotificationPermission =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ ->
            // Re-ensure alert channels exist after permission grant
            NotificationHelper.createNotificationChannels(this)
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        NotificationHelper.createNotificationChannels(this)
        FcmTokenManager.syncRealFcmTokenIfAvailable(this)
        requestAndroidNotificationPermissionIfNeeded()
        handleIncomingLaunchIntent(intent)

        setContent {
            // Collect theme mode from preferences
            val themeModeString by preferencesManager.themeMode.collectAsState(initial = "light")
            val themeMode = when (themeModeString) {
                "light" -> ThemeMode.LIGHT
                "dark" -> ThemeMode.DARK
                else -> ThemeMode.LIGHT
            }

            // License check state
            var isLicenseValid by remember { mutableStateOf<Boolean?>(null) }
            var isSuperUserLoggedIn by remember { mutableStateOf(false) }
            val scope = rememberCoroutineScope()

            // Check license on startup
            LaunchedEffect(Unit) {
                if (!BuildConfig.IS_CLIENT_APP) {
                    // Admin app completely bypasses the licensing requirement
                    isLicenseValid = true
                } else {
                    // Client app must be validated
                    isLicenseValid = licenseManager.isLicenseValid()
                }
            }

            EnergyAppTheme(themeMode = themeMode) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    when {
                        // SuperUser logged in - show license management directly
                        isSuperUserLoggedIn -> {
                            LicenseManagementScreen(
                                licenseManager = licenseManager,
                                onNavigateBack = {
                                    isSuperUserLoggedIn = false
                                }
                            )
                        }

                        // Still checking license
                        isLicenseValid == null -> {
                            // Loading state - show nothing
                        }

                        // License NOT valid - show activation screen
                        isLicenseValid == false -> {
                            LicenseActivationScreen(
                                licenseManager = licenseManager,
                                onLicenseActivated = {
                                    scope.launch {
                                        isLicenseValid = licenseManager.isLicenseValid()
                                    }
                                },
                                // License administrator login verified against live DB — strictly disabled on Client APK
                                onSuperUserLogin = if (!BuildConfig.IS_CLIENT_APP) {
                                    { username, password ->
                                        val authRes = supabaseApiService.authenticateLicenseAdmin(username, password)
                                        if (authRes.isSuccess) {
                                            isSuperUserLoggedIn = true
                                            null
                                        } else {
                                            authRes.exceptionOrNull()?.message ?: "Invalid Super Admin credentials."
                                        }
                                    }
                                } else {
                                    null
                                }
                            )
                        }

                        // License valid - show normal app flow
                        isLicenseValid == true -> {
                            val navController = rememberNavController()
                            val isLoggedIn by preferencesManager.isLoggedIn.collectAsState(initial = false)
                            val userId by preferencesManager.userId.collectAsState(initial = null)
                            val roleName by preferencesManager.roleName.collectAsState(initial = null)
                            val userPermissions by preferencesManager.userPermissions.collectAsState(initial = emptySet())
                            val pendingNavRoute by pendingRouteState

                            // Keep live M-Pesa C2B Alert Foreground Service active whenever logged in
                            LaunchedEffect(isLoggedIn) {
                                if (isLoggedIn) {
                                    C2BAlertMonitorService.start(this@MainActivity)
                                } else {
                                    C2BAlertMonitorService.stop(this@MainActivity)
                                }
                            }

                            // Enforce Manager Access Lock & Shift-Close Lockout for logged-in Pump Attendants:
                            // When shift closes or Manager locks account, stop popup alerts and clear session until next shift starts.
                            LaunchedEffect(isLoggedIn, userId, roleName) {
                                val isAttendantRole = isLoggedIn &&
                                    userId != null &&
                                    CreditorC2BFilter.isAttendantRole(roleName, userPermissions)
                                if (isAttendantRole && userId != null) {
                                    var hadOpenShift = false
                                    while (true) {
                                        val allowed = supabaseApiService.isUserLoginAllowed(userId!!)
                                        val activeShifts = supabaseApiService.getActiveShiftsForAttendant(userId!!).getOrNull()
                                        if (activeShifts != null && activeShifts.isNotEmpty()) {
                                            hadOpenShift = true
                                        }
                                        val shiftJustClosed = hadOpenShift && activeShifts != null && activeShifts.isEmpty()
                                        if (allowed == false || shiftJustClosed) {
                                            C2BAlertMonitorService.stop(this@MainActivity)
                                            NotificationManagerCompat.from(this@MainActivity).cancelAll()
                                            C2BNotificationTracker.resetTracker(this@MainActivity)
                                            preferencesManager.clearUserSessionWithLockout(
                                                "🔒 Shift Access Ended: Your shift closed — POS & Android pop-ups are locked until your next shift starts."
                                            )
                                            break
                                        }
                                        kotlinx.coroutines.delay(10_000L)
                                    }
                                }
                            }

                            val startDestination = when {
                                !isLoggedIn -> Screen.Login.route
                                userPermissions.contains("view_dashboard") -> Screen.AdminDashboard.route
                                roleName == "Admin" || roleName == "Super Admin" ||
                                roleName == "Manager" || roleName == "Director" ||
                                roleName == "Supervisor" -> Screen.AdminDashboard.route
                                roleName == "Pump Attendant" -> Screen.AttendantDashboard.route
                                else -> Screen.AttendantDashboard.route
                            }

                            NavGraph(
                                navController = navController,
                                preferencesManager = preferencesManager,
                                startDestination = startDestination,
                                pendingNavigationRoute = pendingNavRoute,
                                onPendingNavigationConsumed = {
                                    pendingRouteState.value = null
                                }
                            )
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingLaunchIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        // If a loud M-Pesa unlinked alert popped up and user opened via launcher icon, jump straight to POS
        if (pendingRouteState.value == null && C2BNotificationTracker.consumePendingOpenPos(this)) {
            pendingRouteState.value = Screen.Sales.route
        }
    }

    private fun handleIncomingLaunchIntent(intent: Intent?) {
        val target = extractNotificationTargetRoute(intent)
        if (target != null) {
            C2BNotificationTracker.clearPendingOpenPos(this)
            pendingRouteState.value = target
        } else if (C2BNotificationTracker.consumePendingOpenPos(this)) {
            pendingRouteState.value = Screen.Sales.route
        }
    }

    private fun extractNotificationTargetRoute(intent: Intent?): String? {
        if (intent == null) return null
        val extras = intent.extras
        val navTo = intent.getStringExtra(NotificationHelper.EXTRA_NAVIGATE_TO)
            ?: extras?.getString("screen")
            ?: extras?.getString("route")
        return when {
            intent.action == NotificationHelper.ACTION_OPEN_POS_UNLINKED -> Screen.Sales.route
            navTo.equals(NotificationHelper.ROUTE_POS_SALES, ignoreCase = true) -> Screen.Sales.route
            navTo.equals("pos", ignoreCase = true) -> Screen.Sales.route
            navTo.equals("c2b", ignoreCase = true) -> Screen.Sales.route
            extras?.containsKey("mpesa_receipt") == true -> Screen.Sales.route
            extras?.containsKey("c2b_id") == true -> Screen.Sales.route
            else -> null
        }
    }

    private fun requestAndroidNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                requestNotificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }
}
