package com.energyapp.ui.screens.admin

import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.ui.theme.*
import com.energyapp.ui.components.BottomNavBar

/**
 * Admin Dashboard Screen - Super Modern 2024 Design
 * Features: Glassmorphism, Vibrant Gradients, Bento Grid, Neon Accents
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminDashboardScreen(
    viewModel: AdminDashboardViewModel,
    fullName: String,
    onNavigateToUserManagement: () -> Unit,
    onNavigateToShiftManagement: () -> Unit,
    onNavigateToReports: () -> Unit,
    onNavigateToSales: () -> Unit,
    onNavigateToPumpAttendants: () -> Unit,
    onNavigateToSettings: () -> Unit,
    onNavigateToTransactions: () -> Unit = {},
    onNavigateToPumpManagement: () -> Unit = {},
    onNavigateToShiftDefinition: () -> Unit = {},
    onNavigateToAttendantManagement: () -> Unit = {},
    onNavigateToUserLoginManagement: () -> Unit = {},
    onNavigateToLicenseManagement: () -> Unit = {},  // Super Admin only - Generate
    onNavigateToLicenseList: () -> Unit = {},  // Super Admin only - View All
    onNavigateToMultiStationDashboard: () -> Unit = {},  // Super Admin only - Multi-Station
    onNavigateToStationManagement: () -> Unit = {},
    onNavigateToExpenses: () -> Unit = {},
    onNavigateToPayroll: () -> Unit = {},
    onNavigateToFuelTypes: () -> Unit = {},
    isSuperAdmin: Boolean = false,  // Controls visibility of License Management
    onLogout: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    
    LaunchedEffect(fullName) {
        viewModel.setFullName(fullName)
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(LightBackground)
    ) {
        Scaffold(
            topBar = {
                // =============== STUNNING MESH GRADIENT HEADER ===============
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            brush = Brush.horizontalGradient(
                                colors = listOf(
                                    Color(0xFF0EA5E9), // Sky Blue
                                    Color(0xFF22D3EE), // Cyan
                                    Color(0xFF38BDF8)  // Lighter Sky Blue
                                )
                            )
                        )
                        .statusBarsPadding()
                        .padding(horizontal = 20.dp, vertical = 16.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = "⛽ Alpha Energy",
                                fontSize = 22.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                            Text(
                                text = fullName,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Medium,
                                color = Color.White.copy(alpha = 0.85f)
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            // Glassmorphism Refresh Button
                            Box(
                                modifier = Modifier
                                    .size(44.dp)
                                    .clip(CircleShape)
                                    .background(Color.White.copy(alpha = 0.2f))
                                    .border(1.dp, Color.White.copy(alpha = 0.3f), CircleShape)
                                    .clickable { viewModel.refresh() },
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    Icons.Rounded.Refresh,
                                    contentDescription = "Refresh",
                                    tint = Color.White,
                                    modifier = Modifier.size(24.dp)
                                )
                            }
                            // Glassmorphism Logout Button
                            Box(
                                modifier = Modifier
                                    .size(44.dp)
                                    .clip(CircleShape)
                                    .background(Color.White.copy(alpha = 0.2f))
                                    .border(1.dp, Color.White.copy(alpha = 0.3f), CircleShape)
                                    .clickable { onLogout() },
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    Icons.Rounded.ExitToApp,
                                    contentDescription = "Logout",
                                    tint = Color.White,
                                    modifier = Modifier.size(24.dp)
                                )
                            }
                        }
                    }
                }
            },
            containerColor = LightBackground
        ) { paddingValues ->
            if (uiState.isLoading) {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator(
                        color = GradientPurple,
                        strokeWidth = 3.dp
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(paddingValues),
                    contentPadding = PaddingValues(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    // Today's Sales Cards
                    item {
                        ModernSalesCards(
                            totalSales = uiState.todayTotalSales,
                            transactionCount = uiState.todayTransactionCount,
                            mpesaSales = uiState.todayMpesaSales,
                            cashSales = uiState.todayCashSales,
                            creditSales = uiState.todayCreditSales,
                            onViewReports = onNavigateToReports,
                            onRecordSale = onNavigateToSales
                        )
                    }

                    // System Overview
                    item {
                        ModernSystemOverviewCards(
                            activePumps = uiState.activePumps,
                            activeUsers = uiState.activeUsers,
                            activeShifts = uiState.activeShifts
                        )
                    }

                    // Station-Grouped Pump Sales
                    if (uiState.stationPumpGroups.isNotEmpty()) {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
                                uiState.stationPumpGroups.forEach { group ->
                                    ModernPumpSalesGroup(group)
                                }
                            }
                        }
                    }

                    // Quick Actions
                    item {
                        ModernSectionHeader(title = "Quick Actions")
                    }
                    item {
                        ModernQuickActionsGrid(
                            onUserManagement = onNavigateToUserManagement,
                            onShiftManagement = onNavigateToShiftManagement,
                            onReports = onNavigateToReports,
                            onSales = onNavigateToSales,
                            onAttendants = onNavigateToPumpAttendants,
                            onSettings = onNavigateToSettings,
                            onPumpManagement = onNavigateToPumpManagement,
                            onShiftDefinition = onNavigateToShiftDefinition,
                            onAttendantManagement = onNavigateToAttendantManagement,
                            onUserLoginManagement = onNavigateToUserLoginManagement,
                            onLicenseManagement = onNavigateToLicenseManagement,
                            onLicenseList = onNavigateToLicenseList,
                            onMultiStationDashboard = onNavigateToMultiStationDashboard,
                            onStationManagement = onNavigateToStationManagement,
                            onExpenses = onNavigateToExpenses,
                            onPayroll = onNavigateToPayroll,
                            onFuelTypes = onNavigateToFuelTypes,
                            isSuperAdmin = isSuperAdmin
                        )
                    }

                    // System Status
                    item {
                        ModernSystemStatusCard(
                            mPesaStatus = uiState.mPesaStatus,
                            activePumps = uiState.activePumps,
                            activeUsers = uiState.activeUsers
                        )
                    }

                    item {
                        Spacer(modifier = Modifier.height(80.dp))
                    }
                }
            }
        }
    }
}

// ==================== MODERN SALES CARDS WITH GLASSMORPHISM ====================

@Composable
fun ModernSalesCards(
    totalSales: Double,
    transactionCount: Int,
    mpesaSales: Double,
    cashSales: Double,
    creditSales: Double,
    onViewReports: () -> Unit,
    onRecordSale: () -> Unit
) {
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        // Main Hero Card for Total Sales
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .shadow(
                    elevation = 16.dp,
                    shape = RoundedCornerShape(24.dp),
                    spotColor = GradientPurple.copy(alpha = 0.4f)
                ),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.Transparent)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        brush = Brush.linearGradient(
                            listOf(Color(0xFF0EA5E9), Color(0xFF22D3EE))
                        )
                    )
            ) {
                Row(
                   modifier = Modifier
                       .fillMaxWidth()
                       .padding(24.dp),
                   horizontalArrangement = Arrangement.SpaceBetween,
                   verticalAlignment = Alignment.CenterVertically
                ) {
                   Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                       Text("Total Collections", color = Color.White.copy(alpha = 0.8f), fontSize = 14.sp)
                       Text("KES ${String.format("%,.0f", totalSales)}", color = Color.White, fontSize = 28.sp, fontWeight = FontWeight.Bold)
                       Surface(color = Color.White.copy(alpha = 0.2f), shape = RoundedCornerShape(8.dp)) {
                           Text("${transactionCount} Transactions Today", color = Color.White, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp))
                       }
                   }
                   Box(
                       modifier = Modifier
                           .size(56.dp)
                           .background(Color.White.copy(alpha = 0.2f), CircleShape),
                       contentAlignment = Alignment.Center
                   ) {
                       Icon(Icons.Rounded.Savings, contentDescription = null, tint = Color.White, modifier = Modifier.size(32.dp))
                   }
                }
            }
        }

        // Collection Cards Row: M-Pesa, Cash, Credit
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // M-Pesa Collections (Green)
            ModernCollectionCard(
                title = "M-Pesa",
                amount = mpesaSales,
                icon = Icons.Rounded.PhoneAndroid,
                gradient = listOf(IconGradientGreen1, IconGradientGreen2),
                modifier = Modifier.weight(1f)
            )
            // Cash Collections (Orange)
            ModernCollectionCard(
                title = "Cash",
                amount = cashSales,
                icon = Icons.Rounded.Money,
                gradient = listOf(IconGradientOrange1, IconGradientOrange2),
                modifier = Modifier.weight(1f)
            )
            // Credit Collections (Purple)
            ModernCollectionCard(
                title = "Credit",
                amount = creditSales,
                icon = Icons.Rounded.CreditScore,
                gradient = listOf(IconGradientPurple1, IconGradientPurple2),
                modifier = Modifier.weight(1f)
            )
        }

        // Gradient Action Buttons
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            ModernGradientButton(
                label = "View Reports",
                icon = Icons.Rounded.Assessment,
                gradientColors = listOf(ButtonGradient1Start, ButtonGradient1End),
                modifier = Modifier.weight(1f),
                onClick = onViewReports
            )
            ModernGradientButton(
                label = "Record Sale",
                icon = Icons.Rounded.Add,
                gradientColors = listOf(Color(0xFF0EA5E9), Color(0xFF22D3EE)),
                modifier = Modifier.weight(1f),
                onClick = onRecordSale
            )
        }
    }
}

@Composable
fun ModernCollectionCard(
    title: String,
    amount: Double,
    icon: ImageVector,
    gradient: List<Color>,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier
            .shadow(
                elevation = 12.dp,
                shape = RoundedCornerShape(20.dp),
                spotColor = gradient[0].copy(alpha = 0.25f)
            ),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground),
        elevation = CardDefaults.cardElevation(0.dp)
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .background(brush = Brush.linearGradient(gradient), shape = CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                }
            }
            Column {
                Text(text = title, fontSize = 13.sp, color = TextSecondary, fontWeight = FontWeight.Medium)
                Text(
                    text = "KES ${String.format("%,.0f", amount)}",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = OnSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
fun ModernGradientButton(
    label: String,
    icon: ImageVector,
    gradientColors: List<Color>,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Button(
        onClick = onClick,
        modifier = modifier
            .height(52.dp)
            .shadow(
                elevation = 8.dp,
                shape = RoundedCornerShape(16.dp),
                spotColor = gradientColors[0].copy(alpha = 0.3f)
            ),
        shape = RoundedCornerShape(16.dp),
        colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
        contentPadding = PaddingValues(0.dp)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    brush = Brush.horizontalGradient(gradientColors),
                    shape = RoundedCornerShape(16.dp)
                ),
            contentAlignment = Alignment.Center
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = label,
                    tint = Color.White,
                    modifier = Modifier.size(20.dp)
                )
                Text(
                    text = label,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White
                )
            }
        }
    }
}

// ==================== MODERN SYSTEM OVERVIEW ====================

@Composable
fun ModernSystemOverviewCards(
    activePumps: Int,
    activeUsers: Int,
    activeShifts: Int
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        ModernSectionHeader(title = "System Overview")
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            BentoStatCard(
                label = "Pumps",
                value = activePumps.toString(),
                icon = Icons.Rounded.LocalGasStation,
                gradientColors = listOf(IconGradientCyan1, IconGradientCyan2),
                modifier = Modifier.weight(1f)
            )
            BentoStatCard(
                label = "Users",
                value = activeUsers.toString(),
                icon = Icons.Rounded.People,
                gradientColors = listOf(IconGradientPurple1, IconGradientPurple2),
                modifier = Modifier.weight(1f)
            )
            BentoStatCard(
                label = "Shifts",
                value = activeShifts.toString(),
                icon = Icons.Rounded.Schedule,
                gradientColors = listOf(IconGradientOrange1, IconGradientOrange2),
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
fun BentoStatCard(
    label: String,
    value: String,
    icon: ImageVector,
    gradientColors: List<Color>,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier
            .shadow(
                elevation = 8.dp,
                shape = RoundedCornerShape(20.dp),
                spotColor = gradientColors[0].copy(alpha = 0.2f)
            ),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Column(
            modifier = Modifier
                .padding(10.dp)
                .fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            // Gradient Icon with Glow Ring
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .background(
                        brush = Brush.linearGradient(gradientColors),
                        shape = CircleShape
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = label,
                    tint = Color.White,
                    modifier = Modifier.size(22.dp)
                )
            }
            Text(
                text = value,
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
                color = OnSurface
            )
            Text(
                text = label,
                fontSize = 11.sp,
                fontWeight = FontWeight.Medium,
                color = TextSecondary
            )
        }
    }
}

// ==================== MODERN PUMP SALES BY STATION ====================

@Composable
fun ModernPumpSalesGroup(group: StationPumpGroup) {
    Column(
        verticalArrangement = Arrangement.spacedBy(14.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        // Station Header
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(28.dp)
                    .background(Color(0xFF0EA5E9).copy(alpha = 0.15f), RoundedCornerShape(8.dp)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    Icons.Rounded.LocationOn,
                    contentDescription = null,
                    tint = Color(0xFF0EA5E9),
                    modifier = Modifier.size(16.dp)
                )
            }
            Text(
                text = "${group.stationName} Sales",
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                color = OnSurface
            )
        }

        // Pump Cards List
        group.pumps.forEach { pump ->
            ModernPumpCard(pump, modifier = Modifier.fillMaxWidth())
        }
    }
}

@Composable
fun ModernPumpCard(pump: PumpSalesData, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier
            .shadow(
                elevation = 4.dp, // Flat appearance
                shape = RoundedCornerShape(16.dp),
                spotColor = GradientCyan.copy(alpha = 0.1f)
            ),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground),
        elevation = CardDefaults.cardElevation(0.dp)
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .background(
                                brush = Brush.linearGradient(listOf(IconGradientTeal1, IconGradientTeal2)),
                                shape = CircleShape
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Rounded.LocalGasStation, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                    }
                    Text(
                        text = pump.pumpName,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = OnSurface
                    )
                }
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = GradientCyan.copy(alpha = 0.1f)
                ) {
                    Text(
                        text = pump.pumpNo,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = GradientCyan
                    )
                }
            }
            
            HorizontalDivider(color = CardBorder.copy(alpha = 0.5f), thickness = 1.dp)
            
            // Compressed horizontal stats row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Total", fontSize = 10.sp, color = TextSecondary)
                    Text(
                        "KES ${String.format("%,.0f", pump.totalSales)}",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = OnSurface
                    )
                }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("M-Pesa", fontSize = 10.sp, color = TextSecondary)
                    Text(
                        "KES ${String.format("%,.0f", pump.mpesaSales)}",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = Success
                    )
                }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Cash", fontSize = 10.sp, color = TextSecondary)
                    Text(
                        "KES ${String.format("%,.0f", pump.cashSales)}",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = Warning
                    )
                }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Credit", fontSize = 10.sp, color = TextSecondary)
                    Text(
                        "KES ${String.format("%,.0f", pump.creditSales)}",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF7C3AED)
                    )
                }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp), horizontalAlignment = Alignment.End) {
                    Text("Txns", fontSize = 10.sp, color = TextSecondary)
                    Text(
                        pump.transactionCount.toString(),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF0EA5E9)
                    )
                }
            }
        }
    }
}

// ==================== MODERN SECTION HEADER ====================

@Composable
fun ModernSectionHeader(title: String, showViewAll: Boolean = false, onViewAll: () -> Unit = {}) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = title,
            fontSize = 18.sp,
            fontWeight = FontWeight.Bold,
            color = OnSurface
        )
        if (showViewAll) {
            Text(
                text = "View All",
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                color = GradientPurple,
                modifier = Modifier.clickable { onViewAll() }
            )
        }
    }
}

// ==================== MODERN QUICK ACTIONS BENTO GRID ====================

@Composable
fun ModernQuickActionsGrid(
    onUserManagement: () -> Unit,
    onShiftManagement: () -> Unit,
    onReports: () -> Unit,
    onSales: () -> Unit,
    onAttendants: () -> Unit,
    onSettings: () -> Unit,
    onPumpManagement: () -> Unit = {},
    onShiftDefinition: () -> Unit = {},
    onAttendantManagement: () -> Unit = {},
    onUserLoginManagement: () -> Unit = {},
    onLicenseManagement: () -> Unit = {},  // Super Admin only - Generate
    onLicenseList: () -> Unit = {},  // Super Admin only - View All
    onMultiStationDashboard: () -> Unit = {},  // Super Admin only - Multi-Station
    onStationManagement: () -> Unit = {},
    onExpenses: () -> Unit = {},
    onPayroll: () -> Unit = {},
    onFuelTypes: () -> Unit = {},
    isSuperAdmin: Boolean = false  // Controls visibility of License Management
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // Row 1
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ModernQuickActionCard(
                label = "Users",
                icon = Icons.Rounded.People,
                gradientColors = listOf(IconGradientPurple1, IconGradientPurple2),
                modifier = Modifier.weight(1f),
                onClick = onUserManagement
            )
            ModernQuickActionCard(
                label = "Shifts",
                icon = Icons.Rounded.Schedule,
                gradientColors = listOf(IconGradientOrange1, IconGradientOrange2),
                modifier = Modifier.weight(1f),
                onClick = onShiftManagement
            )
            ModernQuickActionCard(
                label = "Reports",
                icon = Icons.Rounded.Assessment,
                gradientColors = listOf(IconGradientPink1, IconGradientPink2),
                modifier = Modifier.weight(1f),
                onClick = onReports
            )
            ModernQuickActionCard(
                label = "Sales",
                icon = Icons.Rounded.PointOfSale,
                gradientColors = listOf(IconGradientCyan1, IconGradientCyan2),
                modifier = Modifier.weight(1f),
                onClick = onSales
            )
        }

        // Row 2
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ModernQuickActionCard(
                label = "Pumps",
                icon = Icons.Rounded.LocalGasStation,
                gradientColors = listOf(IconGradientTeal1, IconGradientTeal2),
                modifier = Modifier.weight(1f),
                onClick = onPumpManagement
            )
            ModernQuickActionCard(
                label = "Shift Defs",
                icon = Icons.Rounded.AccessTime,
                gradientColors = listOf(IconGradientBlue1, IconGradientBlue2),
                modifier = Modifier.weight(1f),
                onClick = onShiftDefinition
            )
            ModernQuickActionCard(
                label = "Login",
                icon = Icons.Rounded.PhoneAndroid,
                gradientColors = listOf(IconGradientGreen1, IconGradientGreen2),
                modifier = Modifier.weight(1f),
                onClick = onUserLoginManagement
            )
            ModernQuickActionCard(
                label = "Settings",
                icon = Icons.Rounded.Settings,
                gradientColors = listOf(GradientPurple, NeonPink),
                modifier = Modifier.weight(1f),
                onClick = onSettings
            )
        }

        // Row 3
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ModernQuickActionCard(
                label = "Admin",
                icon = Icons.Rounded.AdminPanelSettings,
                gradientColors = listOf(QuickActionAdmin, NeonPurple),
                modifier = Modifier.weight(1f),
                onClick = onAttendants
            )
            ModernQuickActionCard(
                label = "Attendants",
                icon = Icons.Rounded.Badge,
                gradientColors = listOf(QuickActionAttendant, NeonCyan),
                modifier = Modifier.weight(1f),
                onClick = onAttendantManagement
            )
            // License Buttons - SUPER ADMIN ONLY
            if (isSuperAdmin) {
                ModernQuickActionCard(
                    label = "Generate",
                    icon = Icons.Rounded.Add,
                    gradientColors = listOf(Color(0xFFFFD700), Color(0xFFFFA500)), // Gold gradient
                    modifier = Modifier.weight(1f),
                    onClick = onLicenseManagement
                )
                ModernQuickActionCard(
                    label = "View All",
                    icon = Icons.Rounded.List,
                    gradientColors = listOf(Color(0xFFFF6B35), Color(0xFFFF8C42)), // Orange gradient
                    modifier = Modifier.weight(1f),
                    onClick = onLicenseList
                )
            } else {
                Spacer(modifier = Modifier.weight(1f))
                Spacer(modifier = Modifier.weight(1f))
            }
        }

        // Row 4 - SUPER ADMIN ONLY - Multi-Station Dashboard
        if (isSuperAdmin) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                // Multi-Station Dashboard - Prominent Button
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .shadow(
                            elevation = 12.dp,
                            shape = RoundedCornerShape(20.dp),
                            spotColor = Color(0xFF00D4FF).copy(alpha = 0.3f)
                        )
                        .clickable { onMultiStationDashboard() },
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.Transparent),
                    elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                brush = Brush.horizontalGradient(
                                    listOf(
                                        Color(0xFF667EEA),
                                        Color(0xFF764BA2),
                                        Color(0xFFFF6B9D)
                                    )
                                )
                            )
                            .padding(16.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(16.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(56.dp)
                                    .background(
                                        color = Color.White.copy(alpha = 0.2f),
                                        shape = CircleShape
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    Icons.Rounded.Business,
                                    contentDescription = null,
                                    tint = Color.White,
                                    modifier = Modifier.size(32.dp)
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "🏢 Multi-Station Dashboard",
                                    fontSize = 18.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                                Text(
                                    text = "View all 50+ stations • Aggregated sales • Real-time status",
                                    fontSize = 12.sp,
                                    color = Color.White.copy(alpha = 0.85f)
                                )
                            }
                            Icon(
                                Icons.Rounded.ArrowForward,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(24.dp)
                            )
                        }
                    }
                }
            }
        }

        // Row 5 - New Feature Screens
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ModernQuickActionCard(
                label = "Stations",
                icon = Icons.Rounded.Business,
                gradientColors = listOf(Color(0xFF3B82F6), Color(0xFF2563EB)),
                modifier = Modifier.weight(1f),
                onClick = onStationManagement
            )
            ModernQuickActionCard(
                label = "Expenses",
                icon = Icons.Rounded.Receipt,
                gradientColors = listOf(Color(0xFFDC2626), Color(0xFFE11D48)),
                modifier = Modifier.weight(1f),
                onClick = onExpenses
            )
            ModernQuickActionCard(
                label = "Payroll",
                icon = Icons.Rounded.AccountBalance,
                gradientColors = listOf(Color(0xFF059669), Color(0xFF047857)),
                modifier = Modifier.weight(1f),
                onClick = onPayroll
            )
            ModernQuickActionCard(
                label = "Fuel Types",
                icon = Icons.Rounded.WaterDrop,
                gradientColors = listOf(IconGradientPurple1, IconGradientPurple2),
                modifier = Modifier.weight(1f),
                onClick = onFuelTypes
            )
        }
    }
}

@Composable
fun ModernQuickActionCard(
    label: String,
    icon: ImageVector,
    gradientColors: List<Color>,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Card(
        modifier = modifier
            .shadow(
                elevation = 6.dp,
                shape = RoundedCornerShape(14.dp),
                spotColor = gradientColors[0].copy(alpha = 0.15f)
            )
            .clickable { onClick() },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Column(
            modifier = Modifier
                .padding(10.dp)
                .fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            // Gradient Icon Circle with Glow Effect
            Box(
                modifier = Modifier
                    .size(32.dp)
                    .background(
                        brush = Brush.linearGradient(gradientColors),
                        shape = CircleShape
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = label,
                    tint = Color.White,
                    modifier = Modifier.size(18.dp)
                )
            }
            Text(
                text = label,
                fontSize = 10.sp,
                fontWeight = FontWeight.SemiBold,
                color = OnSurface,
                textAlign = TextAlign.Center,
                maxLines = 1
            )
        }
    }
}

// ==================== MODERN SYSTEM STATUS ====================

@Composable
fun ModernSystemStatusCard(
    mPesaStatus: String,
    activePumps: Int,
    activeUsers: Int
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(
                elevation = 12.dp,
                shape = RoundedCornerShape(20.dp),
                spotColor = Success.copy(alpha = 0.15f)
            ),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(
            containerColor = SuccessLight
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(36.dp)
                        .background(
                            brush = Brush.linearGradient(
                                listOf(IconGradientGreen1, IconGradientGreen2)
                            ),
                            shape = CircleShape
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.CheckCircle,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(20.dp)
                    )
                }
                Text(
                    text = "System Status",
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    color = Success
                )
            }

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                StatusRow(icon = Icons.Rounded.Check, text = "All systems operational")
                StatusRow(icon = Icons.Rounded.LocalGasStation, text = "$activePumps active pumps online")
                StatusRow(icon = Icons.Rounded.People, text = "$activeUsers registered users")
                StatusRow(icon = Icons.Rounded.PhoneAndroid, text = "M-Pesa Integration: $mPesaStatus")
                StatusRow(icon = Icons.Rounded.Speed, text = "Real-time monitoring enabled")
            }
        }
    }
}

@Composable
fun StatusRow(icon: ImageVector, text: String) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = Success,
            modifier = Modifier.size(18.dp)
        )
        Text(
            text = text,
            fontSize = 13.sp,
            color = OnSurface.copy(alpha = 0.85f)
        )
    }
}

// Keep legacy function names for compatibility
@Composable
fun TodaySalesCards(
    totalSales: Double,
    transactionCount: Int,
    mpesaSales: Double,
    onViewReports: () -> Unit,
    onRecordSale: () -> Unit
) = ModernSalesCards(totalSales, transactionCount, mpesaSales, 0.0, 0.0, onViewReports, onRecordSale)

@Composable
fun SystemOverviewCards(
    activePumps: Int,
    activeUsers: Int,
    activeShifts: Int
) = ModernSystemOverviewCards(activePumps, activeUsers, activeShifts)

@Composable
fun SectionHeader(title: String, showViewAll: Boolean = false, onViewAll: () -> Unit = {}) = 
    ModernSectionHeader(title, showViewAll, onViewAll)

@Composable
fun QuickActionsGrid(
    onUserManagement: () -> Unit,
    onShiftManagement: () -> Unit,
    onReports: () -> Unit,
    onSales: () -> Unit,
    onAttendants: () -> Unit,
    onSettings: () -> Unit,
    onPumpManagement: () -> Unit = {},
    onShiftDefinition: () -> Unit = {},
    onAttendantManagement: () -> Unit = {},
    onUserLoginManagement: () -> Unit = {}
) = ModernQuickActionsGrid(
    onUserManagement, onShiftManagement, onReports, onSales,
    onAttendants, onSettings, onPumpManagement, onShiftDefinition,
    onAttendantManagement, onUserLoginManagement
)

@Composable
fun PumpSalesCards(pumps: List<PumpSalesData>) {
    // Legacy support disabled; use ModernPumpSalesGroup directly via AdminDashboardViewModel groups
}

@Composable
fun SystemStatusCard(
    mPesaStatus: String,
    activePumps: Int,
    activeUsers: Int
) = ModernSystemStatusCard(mPesaStatus, activePumps, activeUsers)

@Composable
fun ActionButton(
    label: String,
    icon: ImageVector,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) = ModernGradientButton(label, icon, listOf(ButtonGradient1Start, ButtonGradient1End), modifier, onClick)