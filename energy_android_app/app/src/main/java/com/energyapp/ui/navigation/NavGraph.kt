package com.energyapp.ui.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import com.energyapp.ui.screens.admin.*
import com.energyapp.ui.screens.attendant.AttendantDashboardScreen
import com.energyapp.ui.screens.attendant.AttendantShiftDetailsScreen
import com.energyapp.ui.screens.attendant.GasSalesScreen
import com.energyapp.ui.screens.attendant.GasSalesViewModel
import com.energyapp.ui.screens.attendant.LubricantSalesScreen
import com.energyapp.ui.screens.attendant.LubricantSalesViewModel
import com.energyapp.ui.screens.attendant.SalesScreen
import com.energyapp.ui.screens.attendant.SalesViewModel
import com.energyapp.ui.screens.login.LoginScreen
import com.energyapp.ui.screens.login.LoginViewModel
import com.energyapp.ui.screens.login.RolePermissions
import com.energyapp.ui.screens.PumpAttendantsScreen
import com.energyapp.ui.screens.settings.SettingsScreen
import com.energyapp.ui.screens.settings.SettingsViewModel
import com.energyapp.ui.screens.settings.UserRolesScreen
import com.energyapp.ui.screens.settings.UserRolesViewModel
import com.energyapp.ui.screens.license.LicenseManagementScreen
import com.energyapp.ui.screens.license.LicenseViewModel
import com.energyapp.ui.viewmodels.PumpAttendantsViewModel
import com.energyapp.util.Constants
import com.energyapp.util.LicenseManager
import com.energyapp.util.PreferencesManager
import kotlinx.coroutines.launch

@Composable
private fun RequireAuthorizedRoute(
    isLoggedIn: Boolean?,
    roleName: String?,
    userPermissions: Set<String>,
    requireAdmin: Boolean = false,
    requireSuperAdmin: Boolean = false,
    navController: NavHostController,
    content: @Composable () -> Unit
) {
    // Wait until DataStore session state loads before redirecting
    if (isLoggedIn == null) return

    if (!isLoggedIn) {
        androidx.compose.runtime.LaunchedEffect(Unit) {
            navController.navigate(Screen.Login.route) {
                popUpTo(0) { inclusive = true }
            }
        }
        return
    }

    val normalizedRole = roleName?.trim()?.lowercase().orEmpty()
    val hasDashboardAccess = RolePermissions.canViewDashboard(roleName) ||
        userPermissions.contains("view_dashboard")
    val isSuperAdminRole = normalizedRole.contains("super") ||
        normalizedRole == "director" ||
        normalizedRole == "admin"

    val authorized = when {
        requireSuperAdmin -> isSuperAdminRole && (!com.energyapp.BuildConfig.IS_CLIENT_APP || normalizedRole.contains("super"))
        requireAdmin -> hasDashboardAccess
        else -> true
    }

    if (!authorized) {
        androidx.compose.runtime.LaunchedEffect(roleName, userPermissions) {
            val fallbackRoute = if (hasDashboardAccess) Screen.AdminDashboard.route else Screen.AttendantDashboard.route
            navController.navigate(fallbackRoute) {
                popUpTo(0) { inclusive = true }
                launchSingleTop = true
            }
        }
        return
    }

    content()
}

@Composable
fun NavGraph(
    navController: NavHostController,
    preferencesManager: PreferencesManager,
    startDestination: String = Screen.Login.route,
    pendingNavigationRoute: String? = null,
    onPendingNavigationConsumed: () -> Unit = {}
) {
    val isLoggedIn by preferencesManager.isLoggedIn.collectAsState(initial = null)
    val currentRoleName by preferencesManager.roleName.collectAsState(initial = null)
    val currentUserPermissions by preferencesManager.userPermissions.collectAsState(initial = emptySet())
    val context = androidx.compose.ui.platform.LocalContext.current

    androidx.compose.runtime.LaunchedEffect(pendingNavigationRoute, isLoggedIn) {
        if (!pendingNavigationRoute.isNullOrBlank() && isLoggedIn == true) {
            val currentRoute = navController.currentBackStackEntry?.destination?.route
            if (currentRoute != pendingNavigationRoute) {
                navController.navigate(pendingNavigationRoute) {
                    launchSingleTop = true
                }
            }
            onPendingNavigationConsumed()
        }
    }

    NavHost(
        navController = navController,
        startDestination = startDestination
    ) {
        composable(Screen.Login.route) {
            val viewModel: LoginViewModel = hiltViewModel()
            LoginScreen(
                viewModel = viewModel,
                onLoginSuccess = { roleName ->
                    // Navigate based on role - use permissions for access control
                    when (roleName?.lowercase()) {
                        "pump attendant", "attendant" -> {
                            navController.navigate(Screen.AttendantDashboard.route) {
                                popUpTo(Screen.Login.route) { inclusive = true }
                            }
                        }
                        else -> {
                            // Admin, Manager, Supervisor, Director, Super Admin
                            navController.navigate(Screen.AdminDashboard.route) {
                                popUpTo(Screen.Login.route) { inclusive = true }
                            }
                        }
                    }
                }
            )
        }

        composable(Screen.AdminDashboard.route) {
            RequireAuthorizedRoute(
                isLoggedIn = isLoggedIn,
                roleName = currentRoleName,
                userPermissions = currentUserPermissions,
                requireAdmin = true,
                navController = navController
            ) {
                val fullName by preferencesManager.fullName.collectAsState(initial = "Admin")
                val roleName by preferencesManager.roleName.collectAsState(initial = null)
                val viewModel: AdminDashboardViewModel = hiltViewModel()

                // Check if user is Super Admin or Admin flavor with dashboard rights
                val isSuperAdmin = roleName?.lowercase()?.contains("super") == true || !com.energyapp.BuildConfig.IS_CLIENT_APP

                AdminDashboardScreen(
                    viewModel = viewModel,
                    fullName = fullName ?: "Admin",
                    onNavigateToUserManagement = {
                        navController.navigate(Screen.UserManagement.route)
                    },
                    onNavigateToShiftManagement = {
                        navController.navigate(Screen.ShiftManagement.route)
                    },
                    onNavigateToReports = {
                        navController.navigate(Screen.Reports.route)
                    },
                    onNavigateToSales = {
                        navController.navigate(Screen.Sales.route)
                    },
                    onNavigateToPumpAttendants = {
                        navController.navigate(Screen.PumpAttendants.route)
                    },
                    onNavigateToSettings = {
                        navController.navigate(Screen.Settings.route)
                    },
                    onNavigateToTransactions = {
                        navController.navigate(Screen.Transactions.route)
                    },
                    onNavigateToPumpManagement = {
                        navController.navigate(Screen.PumpManagement.route)
                    },
                    onNavigateToShiftDefinition = {
                        navController.navigate(Screen.ShiftDefinition.route)
                    },
                    onNavigateToAttendantManagement = {
                        navController.navigate(Screen.AttendantManagement.route)
                    },
                    onNavigateToUserLoginManagement = {
                        navController.navigate(Screen.UserLoginManagement.route)
                    },
                    onNavigateToLicenseManagement = {
                        navController.navigate(Screen.LicenseManagement.route)
                    },
                    onNavigateToLicenseList = {
                        navController.navigate(Screen.LicenseList.route)
                    },
                    onNavigateToMultiStationDashboard = {
                        navController.navigate(Screen.MultiStationDashboard.route)
                    },
                    onNavigateToStationManagement = {
                        navController.navigate(Screen.StationManagement.route)
                    },
                    onNavigateToExpenses = {
                        navController.navigate(Screen.Expenses.route)
                    },
                    onNavigateToPayroll = {
                        navController.navigate(Screen.Payroll.route)
                    },
                    onNavigateToFuelTypes = {
                        navController.navigate(Screen.FuelTypes.route)
                    },
                    isSuperAdmin = isSuperAdmin,
                    onLogout = {
                        kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Main).launch {
                            preferencesManager.clearUserSession()
                            navController.navigate(Screen.Login.route) {
                                popUpTo(0) { inclusive = true }
                            }
                        }
                    }
                )
            }
        }

        composable(Screen.AttendantDashboard.route) {
            val fullName by preferencesManager.fullName.collectAsState(initial = "Attendant")
            val userId by preferencesManager.userId.collectAsState(initial = null)
            
            val viewModel: com.energyapp.ui.screens.attendant.AttendantDashboardViewModel = hiltViewModel()
            
            // Set user ID once when session userId changes to fetch attendant's sales
            androidx.compose.runtime.LaunchedEffect(userId) {
                if (userId != null) {
                    viewModel.setUserId(userId!!)
                }
            }

            AttendantDashboardScreen(
                fullName = fullName ?: "Attendant",
                viewModel = viewModel,
                onNavigateToSales = {
                    navController.navigate(Screen.Sales.route)
                },
                onNavigateToLubes = {
                    navController.navigate(Screen.LubricantSales.route)
                },
                onNavigateToGases = {
                    navController.navigate(Screen.GasSales.route)
                },
                onNavigateToShiftDetails = {
                    navController.navigate(Screen.AttendantShiftDetails.route)
                },
                onNavigateToCashDrops = {
                    navController.navigate(Screen.CashDrops.route)
                },
                onNavigateToReturnFuel = {
                    navController.navigate(Screen.ReturnFuel.route)
                },
                onNavigateToExpenses = {
                    navController.navigate(Screen.AttendantExpenses.route)
                },
                onLogout = {
                    kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Main).launch {
                        preferencesManager.clearUserSession()
                        navController.navigate(Screen.Login.route) {
                            popUpTo(0) { inclusive = true }
                        }
                    }
                }
            )
        }

        composable(Screen.AttendantShiftDetails.route) {
            val userId by preferencesManager.userId.collectAsState(initial = null)
            val viewModel: com.energyapp.ui.screens.attendant.AttendantShiftDetailsViewModel = hiltViewModel()

            if (userId != null) {
                viewModel.setUserId(userId!!)
            }

            AttendantShiftDetailsScreen(
                viewModel = viewModel,
                onNavigateBack = { navController.popBackStack() }
            )
        }

        composable(Screen.CashDrops.route) {
            val fullName by preferencesManager.fullName.collectAsState(initial = "Attendant")
            val userId by preferencesManager.userId.collectAsState(initial = null)
            val viewModel: com.energyapp.ui.screens.attendant.AttendantDashboardViewModel = hiltViewModel()

            androidx.compose.runtime.LaunchedEffect(userId) {
                if (userId != null) {
                    viewModel.setUserId(userId!!)
                }
            }

            com.energyapp.ui.screens.attendant.CashDropsScreen(
                fullName = fullName ?: "Attendant",
                viewModel = viewModel,
                onNavigateBack = { navController.popBackStack() },
                onNavigateToReturnFuel = { navController.navigate(Screen.ReturnFuel.route) },
                onNavigateToExpenses = { navController.navigate(Screen.AttendantExpenses.route) }
            )
        }

        composable(Screen.ReturnFuel.route) {
            val fullName by preferencesManager.fullName.collectAsState(initial = "Attendant")
            val userId by preferencesManager.userId.collectAsState(initial = null)
            val viewModel: com.energyapp.ui.screens.attendant.AttendantDashboardViewModel = hiltViewModel()

            androidx.compose.runtime.LaunchedEffect(userId) {
                if (userId != null) {
                    viewModel.setUserId(userId!!)
                }
            }

            com.energyapp.ui.screens.attendant.ReturnFuelScreen(
                fullName = fullName ?: "Attendant",
                viewModel = viewModel,
                onNavigateBack = { navController.popBackStack() }
            )
        }

        composable(Screen.AttendantExpenses.route) {
            val fullName by preferencesManager.fullName.collectAsState(initial = "Attendant")
            val userId by preferencesManager.userId.collectAsState(initial = null)
            val viewModel: com.energyapp.ui.screens.attendant.AttendantDashboardViewModel = hiltViewModel()

            androidx.compose.runtime.LaunchedEffect(userId) {
                if (userId != null) {
                    viewModel.setUserId(userId!!)
                }
            }

            com.energyapp.ui.screens.attendant.AttendantExpensesScreen(
                fullName = fullName ?: "Attendant",
                viewModel = viewModel,
                onNavigateBack = { navController.popBackStack() }
            )
        }

        composable(Screen.UserManagement.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: UserManagementViewModel = hiltViewModel()
                UserManagementScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }

        composable(Screen.ShiftManagement.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val userId by preferencesManager.userId.collectAsState(initial = null)
                if (userId != null) {
                    val viewModel: ShiftManagementViewModel = hiltViewModel()
                    viewModel.setUserId(userId!!)
                    ShiftManagementScreen(
                        viewModel = viewModel,
                        onNavigateBack = { navController.popBackStack() }
                    )
                }
            }
        }

        composable(Screen.Sales.route) {
            val userId by preferencesManager.userId.collectAsState(initial = null)
            val fullName by preferencesManager.fullName.collectAsState(initial = "")
            androidx.compose.runtime.LaunchedEffect(Unit) {
                com.energyapp.util.C2BNotificationTracker.clearPendingOpenPos(context)
            }
            if (userId != null) {
                val viewModel: SalesViewModel = hiltViewModel()
                androidx.compose.runtime.LaunchedEffect(userId, fullName) {
                    viewModel.setUserInfo(userId!!, fullName ?: "Attendant")
                }
                SalesScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() },
                    onNavigateToLubes = { navController.navigate(Screen.LubricantSales.route) },
                    onNavigateToGases = { navController.navigate(Screen.GasSales.route) }
                )
            }
        }

        composable(Screen.LubricantSales.route) {
            val userId by preferencesManager.userId.collectAsState(initial = null)
            val fullName by preferencesManager.fullName.collectAsState(initial = "")
            if (userId != null) {
                val viewModel: LubricantSalesViewModel = hiltViewModel()
                androidx.compose.runtime.LaunchedEffect(userId, fullName) {
                    viewModel.setUserInfo(userId!!, fullName ?: "Attendant")
                }
                LubricantSalesScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }

        composable(Screen.GasSales.route) {
            val userId by preferencesManager.userId.collectAsState(initial = null)
            val fullName by preferencesManager.fullName.collectAsState(initial = "")
            if (userId != null) {
                val viewModel: GasSalesViewModel = hiltViewModel()
                androidx.compose.runtime.LaunchedEffect(userId, fullName) {
                    viewModel.setUserInfo(userId!!, fullName ?: "Attendant")
                }
                GasSalesScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }

        composable(Screen.Reports.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: ReportsViewModel = hiltViewModel()
                ReportsScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }

        composable(Screen.PumpAttendants.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: PumpAttendantsViewModel = hiltViewModel()
                PumpAttendantsScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }

        composable(Screen.Settings.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: SettingsViewModel = hiltViewModel()
                SettingsScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() },
                    onNavigateToUserRoles = {
                        navController.navigate(Screen.UserRoles.route)
                    }
                )
            }
        }

        composable(Screen.UserRoles.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: UserRolesViewModel = hiltViewModel()
                UserRolesScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }

        composable(Screen.Transactions.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: TransactionsViewModel = hiltViewModel()
                TransactionsScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }

        composable(Screen.PumpManagement.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: PumpManagementViewModel = hiltViewModel()
                PumpManagementScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() },
                    onNavigate = { route -> navController.navigate(route) }
                )
            }
        }

        composable(Screen.ShiftDefinition.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: ShiftDefinitionViewModel = hiltViewModel()
                ShiftDefinitionScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }

        composable(Screen.AttendantManagement.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: AttendantManagementViewModel = hiltViewModel()
                AttendantManagementScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() },
                    onNavigate = { route -> navController.navigate(route) }
                )
            }
        }

        composable(Screen.UserLoginManagement.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: LoginManagementViewModel = hiltViewModel()
                LoginManagementScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() },
                    onNavigate = { route -> navController.navigate(route) }
                )
            }
        }

        // Super Admin only - License Management (Generate)
        composable(Screen.LicenseManagement.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireSuperAdmin = true, navController = navController) {
                val viewModel: LicenseViewModel = hiltViewModel()
                LicenseManagementScreen(
                    licenseManager = viewModel.licenseManager,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }

        // Super Admin only - License List (View All)
        composable(Screen.LicenseList.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireSuperAdmin = true, navController = navController) {
                val viewModel: LicenseViewModel = hiltViewModel()
                com.energyapp.ui.screens.license.LicenseListScreen(
                    licenseManager = viewModel.licenseManager,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }

        // Super Admin only - Multi-Station Dashboard (View All Stations)
        composable(Screen.MultiStationDashboard.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireSuperAdmin = true, navController = navController) {
                MultiStationDashboardScreen(
                    onNavigateToStation = { _ -> },
                    onNavigateToSettings = {
                        navController.navigate(Screen.Settings.route)
                    },
                    onLogout = {
                        kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Main).launch {
                            preferencesManager.clearUserSession()
                            navController.navigate(Screen.Login.route) {
                                popUpTo(0) { inclusive = true }
                            }
                        }
                    }
                )
            }
        }

        // Station Management
        composable(Screen.StationManagement.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: StationManagementViewModel = hiltViewModel()
                StationManagementScreen(
                    viewModel = viewModel,
                    onBack = { navController.popBackStack() }
                )
            }
        }

        // Expenses
        composable(Screen.Expenses.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: ExpensesViewModel = hiltViewModel()
                ExpensesScreen(
                    viewModel = viewModel,
                    onBack = { navController.popBackStack() }
                )
            }
        }

        // Payroll
        composable(Screen.Payroll.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: PayrollViewModel = hiltViewModel()
                PayrollScreen(
                    viewModel = viewModel,
                    onBack = { navController.popBackStack() }
                )
            }
        }

        // Fuel Types
        composable(Screen.FuelTypes.route) {
            RequireAuthorizedRoute(isLoggedIn, currentRoleName, currentUserPermissions, requireAdmin = true, navController = navController) {
                val viewModel: FuelTypesViewModel = hiltViewModel()
                FuelTypesScreen(
                    viewModel = viewModel,
                    onBack = { navController.popBackStack() }
                )
            }
        }
    }
}