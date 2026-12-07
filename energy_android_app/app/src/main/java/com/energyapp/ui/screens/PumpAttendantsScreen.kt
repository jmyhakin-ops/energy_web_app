package com.energyapp.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import com.energyapp.ui.components.*
import com.energyapp.ui.theme.*
import com.energyapp.ui.viewmodels.PumpAttendantsViewModel

data class PumpAttendant(
    val id: String,
    val fullName: String,
    val phoneNumber: String,
    val isActive: Boolean,
    val todaySales: String,
    val transactionCount: Int
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PumpAttendantsScreen(
    onNavigateBack: () -> Unit,
    viewModel: PumpAttendantsViewModel = hiltViewModel()
) {
    val attendants = remember {
        listOf(
            PumpAttendant("1", "John Kamau", "+254712345678", true, "KES 15,000", 25),
            PumpAttendant("2", "Mary Wanjiku", "+254723456789", true, "KES 12,500", 18),
            PumpAttendant("3", "Peter Ochieng", "+254734567890", false, "KES 8,000", 12),
            PumpAttendant("4", "Grace Akinyi", "+254745678901", true, "KES 18,500", 30)
        )
    }

    AuroraScreenCanvas {
        Scaffold(
            topBar = {
                AuroraTopBanner(
                    title = "Pump Attendants",
                    subtitle = "${attendants.count { it.isActive }} on active duty",
                    onNavigateBack = onNavigateBack,
                    badgeText = "${attendants.size} STAFF",
                    badgeColor = AuroraMint,
                    actions = {
                        AuroraHeaderIconButton(
                            icon = Icons.Rounded.PersonAdd,
                            contentDescription = "Add Attendant",
                            onClick = { /* Add attendant hook */ }
                        )
                    }
                )
            },
            containerColor = Color.Transparent,
            floatingActionButton = {
                FloatingActionButton(
                    onClick = { /* Add attendant hook */ },
                    containerColor = AuroraNavy,
                    contentColor = Color.White,
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Add,
                        contentDescription = "Add Attendant",
                        modifier = Modifier.size(26.dp)
                    )
                }
            }
        ) { paddingValues ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                AnimatedVisibility(
                    visible = true,
                    enter = fadeIn()
                ) {
                    AttendantsSummaryCard(
                        totalAttendants = attendants.size,
                        activeAttendants = attendants.count { it.isActive },
                        totalSales = "KES 54,000",
                        totalTransactions = attendants.sumOf { it.transactionCount }
                    )
                }

                AuroraSectionTitle(
                    title = "Forecourt Crew",
                    subtitle = "Daily sales & live station status"
                )

                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    items(attendants) { attendant ->
                        AttendantCard(
                            attendant = attendant,
                            onClick = { /* Attendant detail hook */ }
                        )
                    }
                    item {
                        Spacer(modifier = Modifier.height(72.dp))
                    }
                }
            }
        }
    }
}

@Composable
fun AttendantsSummaryCard(
    totalAttendants: Int,
    activeAttendants: Int,
    totalSales: String,
    totalTransactions: Int
) {
    AuroraGlassCard(
        modifier = Modifier.fillMaxWidth(),
        borderColor = AuroraBorderBlue
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(18.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            SummaryItem(
                label = "Total",
                value = totalAttendants.toString(),
                icon = Icons.Rounded.People,
                color = AuroraBlue
            )
            SummaryItem(
                label = "Active",
                value = activeAttendants.toString(),
                icon = Icons.Rounded.CheckCircle,
                color = AuroraEmerald
            )
            SummaryItem(
                label = "Sales",
                value = totalSales,
                icon = Icons.Rounded.TrendingUp,
                color = AuroraIndigo
            )
            SummaryItem(
                label = "Txns",
                value = totalTransactions.toString(),
                icon = Icons.Rounded.Receipt,
                color = AuroraAmber
            )
        }
    }
}

@Composable
fun SummaryItem(
    label: String,
    value: String,
    icon: ImageVector,
    color: Color
) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(color.copy(alpha = 0.12f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = color,
                modifier = Modifier.size(18.dp)
            )
        }
        Text(
            text = value,
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold,
            color = OnSurface
        )
        Text(
            text = label,
            fontSize = 10.sp,
            color = TextSecondary,
            fontWeight = FontWeight.Medium
        )
    }
}

@Composable
fun AttendantCard(
    attendant: PumpAttendant,
    onClick: () -> Unit
) {
    AuroraGlassCard(
        modifier = Modifier.fillMaxWidth(),
        cornerRadius = 18.dp,
        borderColor = if (attendant.isActive) AuroraBorderBlue else AuroraBorder,
        onClick = onClick
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.weight(1f)
            ) {
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(
                            brush = Brush.linearGradient(
                                colors = if (attendant.isActive) {
                                    listOf(AuroraNavy, AuroraBlue)
                                } else {
                                    listOf(Color(0xFF94A3B8), Color(0xFFCBD5E1))
                                }
                            )
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Person,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(24.dp)
                    )
                }

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = attendant.fullName,
                            color = OnSurface,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp
                        )
                        AuroraStatusBadge(
                            text = if (attendant.isActive) "Active" else "Offline",
                            color = if (attendant.isActive) AuroraEmerald else TextSecondary,
                            showDot = attendant.isActive
                        )
                    }

                    Text(
                        text = attendant.phoneNumber,
                        color = TextSecondary,
                        fontSize = 12.sp
                    )

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        modifier = Modifier.padding(top = 2.dp)
                    ) {
                        AttendantStat(
                            label = "Sales",
                            value = attendant.todaySales,
                            color = AuroraEmerald
                        )
                        AttendantStat(
                            label = "Txns",
                            value = attendant.transactionCount.toString(),
                            color = AuroraBlue
                        )
                    }
                }
            }

            Icon(
                imageVector = Icons.Rounded.ChevronRight,
                contentDescription = "View Details",
                tint = AuroraBlue,
                modifier = Modifier.size(22.dp)
            )
        }
    }
}

@Composable
fun AttendantStat(
    label: String,
    value: String,
    color: Color
) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(6.dp)
                .clip(RoundedCornerShape(3.dp))
                .background(color)
        )
        Text(
            text = "$label: $value",
            color = OnBackground,
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium
        )
    }
}

@Composable
fun PumpAttendantsDecorativeCircles() {
    // Preserved for backward API compatibility; ambient rendering handled by AuroraScreenCanvas.
}
