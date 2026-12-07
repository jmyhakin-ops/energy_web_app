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
import com.energyapp.ui.components.*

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

    AuroraScreenCanvas {
        Scaffold(
            topBar = {
                // EXACT AlphaChurch Floating Pearl-White Navbar Card crowned with Emerald/Navy Aurora Ribbon Wave
                AuroraTopBanner(
                    title = "Alpha Energy",
                    subtitle = "$fullName • Enterprise Forecourt Control",
                    badgeText = "LIVE",
                    badgeColor = AuroraEmerald,
                    actions = {
                        AuroraHeaderIconButton(
                            icon = Icons.Rounded.Refresh,
                            contentDescription = "Refresh",
                            onClick = { viewModel.refresh() },
                            tint = AuroraBlue,
                            containerColor = AuroraSoftBlue,
                            borderColor = AuroraBorderBlue
                        )
                        AuroraHeaderIconButton(
                            icon = Icons.Rounded.ExitToApp,
                            contentDescription = "Logout",
                            onClick = onLogout,
                            tint = AuroraRose,
                            containerColor = AuroraSoftRose,
                            borderColor = Color(0xFFFECDD3)
                        )
                    }
                )
            },
            containerColor = Color.Transparent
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

                    // System Overview + AlphaChurch Middle Donut & Ring Intelligence
                    item {
                        val safeTotal = if (uiState.todayTotalSales > 0.0) uiState.todayTotalSales else 1.0
                        val mpesaPct = ((uiState.todayMpesaSales / safeTotal) * 100.0).toInt().coerceIn(0, 100)
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            ChurchDonutRevenueCard(
                                title = "Forecourt Revenue & Payment Mix",
                                centerPercent = mpesaPct,
                                centerLabel = "M-Pesa",
                                mpesaSales = uiState.todayMpesaSales,
                                cashSales = uiState.todayCashSales,
                                creditSales = uiState.todayCreditSales,
                                totalSales = uiState.todayTotalSales
                            )
                            ModernSystemOverviewCards(
                                activePumps = uiState.activePumps,
                                activeUsers = uiState.activeUsers,
                                activeShifts = uiState.activeShifts
                            )
                        }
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
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // EXACT AlphaChurch 2x2 Grid of 3D Glossy Specular Orb + Sparkline Hero Cards
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            ChurchOrbHeroCard(
                label = "Total Collections",
                value = "KES ${String.format("%,.0f", totalSales)}",
                icon = Icons.Rounded.Savings,
                variant = ChurchOrbVariant.BLUE,
                badgeText = "▲ $transactionCount Txns",
                modifier = Modifier.weight(1f),
                onClick = onViewReports
            )
            ChurchOrbHeroCard(
                label = "M-Pesa STK/Till",
                value = "KES ${String.format("%,.0f", mpesaSales)}",
                icon = Icons.Rounded.PhoneAndroid,
                variant = ChurchOrbVariant.EMERALD,
                badgeText = "LIVE SYNC",
                modifier = Modifier.weight(1f)
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            ChurchOrbHeroCard(
                label = "Cash Tender",
                value = "KES ${String.format("%,.0f", cashSales)}",
                icon = Icons.Rounded.Money,
                variant = ChurchOrbVariant.AMBER,
                badgeText = "CASH",
                modifier = Modifier.weight(1f)
            )
            ChurchOrbHeroCard(
                label = "Fleet / Credit",
                value = "KES ${String.format("%,.0f", creditSales)}",
                icon = Icons.Rounded.CreditScore,
                variant = ChurchOrbVariant.PURPLE,
                badgeText = "CREDIT",
                modifier = Modifier.weight(1f)
            )
        }

        // Glossy Gradient Action Pills
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            AuroraPillButton(
                text = "View Reports",
                icon = Icons.Rounded.Assessment,
                gradientColors = listOf(AuroraNavy, AuroraBlue),
                modifier = Modifier.weight(1f),
                onClick = onViewReports
            )
            AuroraPillButton(
                text = "Record Sale",
                icon = Icons.Rounded.PointOfSale,
                gradientColors = listOf(AuroraEmerald, AuroraMint),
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
    val meters = listOf(
        RingMeterData(
            label = "Pumps",
            displayValue = activePumps.toString(),
            progress = (activePumps.coerceAtLeast(1).toFloat() / (activePumps + 1).toFloat()).coerceIn(0.65f, 1f),
            colorStart = Color(0xFF60A5FA),
            colorEnd = AuroraBlue
        ),
        RingMeterData(
            label = "Users",
            displayValue = activeUsers.toString(),
            progress = 0.88f,
            colorStart = Color(0xFF34D399),
            colorEnd = AuroraEmerald
        ),
        RingMeterData(
            label = "Shifts",
            displayValue = activeShifts.toString(),
            progress = if (activePumps > 0) (activeShifts.toFloat() / activePumps.toFloat()).coerceIn(0.2f, 1f) else 0.7f,
            colorStart = Color(0xFFA78BFA),
            colorEnd = AuroraViolet
        ),
        RingMeterData(
            label = "eTIMS",
            displayValue = "100%",
            progress = 1f,
            colorStart = Color(0xFFFBBF24),
            colorEnd = AuroraAmber
        )
    )
    ChurchCircularMetersCard(
        title = "Forecourt Operations Overview",
        badgeLabel = "Live Status",
        meters = meters
    )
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
    AuroraGlassCard(
        modifier = modifier,
        cornerRadius = 20.dp
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(11.dp))
                            .background(Brush.linearGradient(listOf(AuroraNavy, AuroraBlue))),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Rounded.LocalGasStation, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                    }
                    Column {
                        Text(
                            text = pump.pumpName,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            color = OnSurface
                        )
                        Text(
                            text = "KES ${String.format("%,.0f", pump.totalSales)} • ${pump.transactionCount} txns",
                            fontSize = 11.sp,
                            color = TextSecondary,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
                AuroraStatusBadge(text = pump.pumpNo, color = AuroraBlue)
            }

            // Pastel Tender Mini-Pills (Church Dashboard Style)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                PumpTenderChip("M-Pesa", "KES ${String.format("%,.0f", pump.mpesaSales)}", AuroraEmerald, AuroraSoftEmerald, Modifier.weight(1f))
                PumpTenderChip("Cash", "KES ${String.format("%,.0f", pump.cashSales)}", AuroraAmber, AuroraSoftAmber, Modifier.weight(1f))
                PumpTenderChip("Credit", "KES ${String.format("%,.0f", pump.creditSales)}", AuroraIndigo, AuroraSoftViolet, Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun PumpTenderChip(
    label: String,
    value: String,
    tint: Color,
    bgColor: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = bgColor,
        border = androidx.compose.foundation.BorderStroke(1.dp, tint.copy(alpha = 0.22f))
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(text = label, fontSize = 9.5.sp, color = tint, fontWeight = FontWeight.Bold)
            Text(text = value, fontSize = 11.sp, color = OnSurface, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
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
                label = "Access Lock",
                icon = Icons.Rounded.LockPerson,
                gradientColors = listOf(AuroraRose, Color(0xFFBE123C)),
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

        // Prominent Executive Card: Attendant Shift Access & Account Lock Control
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .shadow(
                    elevation = 10.dp,
                    shape = RoundedCornerShape(20.dp),
                    spotColor = AuroraRose.copy(alpha = 0.28f)
                )
                .clickable { onUserLoginManagement() },
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = Color.Transparent),
            elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        brush = Brush.horizontalGradient(
                            listOf(AuroraNavyDark, AuroraNavy, AuroraRose)
                        )
                    )
                    .padding(16.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(50.dp)
                            .clip(RoundedCornerShape(15.dp))
                            .background(Color.White.copy(alpha = 0.18f))
                            .border(1.dp, Color.White.copy(alpha = 0.3f), RoundedCornerShape(15.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Rounded.LockPerson,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(26.dp)
                        )
                    }
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            text = "Attendant Access Lock",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Text(
                            text = "Lock ended-shift attendants • Control login permissions",
                            fontSize = 11.5.sp,
                            color = Color.White.copy(alpha = 0.88f)
                        )
                    }
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = Color.White.copy(alpha = 0.22f)
                    ) {
                        Icon(
                            Icons.Rounded.ArrowForward,
                            contentDescription = "Manage Access Lock",
                            tint = Color.White,
                            modifier = Modifier.padding(8.dp).size(18.dp)
                        )
                    }
                }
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
                                        AuroraNavyDark,
                                        AuroraNavy,
                                        AuroraEmerald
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
    val accent = gradientColors.firstOrNull() ?: AuroraBlue
    ChurchPastelActionTile(
        label = label,
        icon = icon,
        tintColor = accent,
        bgTop = Color(0xFFFFFFFF),
        bgBottom = accent.copy(alpha = 0.13f),
        borderColor = accent.copy(alpha = 0.28f),
        modifier = modifier,
        onClick = onClick
    )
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