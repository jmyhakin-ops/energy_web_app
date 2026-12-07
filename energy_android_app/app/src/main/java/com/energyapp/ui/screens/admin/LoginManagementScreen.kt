package com.energyapp.ui.screens.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.data.remote.models.UserResponse
import com.energyapp.ui.components.*
import com.energyapp.ui.theme.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LoginManagementScreen(
    viewModel: LoginManagementViewModel,
    onNavigateBack: () -> Unit,
    onNavigate: (String) -> Unit = {}
) {
    val uiState by viewModel.uiState.collectAsState()

    val attendants = remember(uiState.users) {
        uiState.users.filter { viewModel.isAttendantUser(it) }
    }
    val allowedCount = remember(uiState.users) { uiState.users.count { it.isActive } }
    val lockedCount = remember(uiState.users) { uiState.users.count { !it.isActive } }
    val offShiftUnlockedCount = remember(uiState.users, uiState.onActiveShiftUserIds) {
        attendants.count { it.isActive && it.userId !in uiState.onActiveShiftUserIds }
    }

    val filteredUsers = remember(
        uiState.users,
        uiState.searchQuery,
        uiState.selectedFilter,
        uiState.onActiveShiftUserIds
    ) {
        val query = uiState.searchQuery.trim().lowercase()
        uiState.users.filter { user ->
            val matchesQuery = query.isEmpty() ||
                user.fullName.lowercase().contains(query) ||
                user.username.lowercase().contains(query) ||
                user.roleName.lowercase().contains(query)

            val isAttendant = viewModel.isAttendantUser(user)
            val isOnShift = user.userId in uiState.onActiveShiftUserIds

            val matchesFilter = when (uiState.selectedFilter) {
                AccessFilter.ALL -> true
                AccessFilter.ATTENDANTS -> isAttendant
                AccessFilter.OFF_SHIFT -> isAttendant && !isOnShift
                AccessFilter.LOCKED -> !user.isActive
                AccessFilter.ALLOWED -> user.isActive
            }
            matchesQuery && matchesFilter
        }
    }

    AuroraScreenCanvas {
        Scaffold(
            topBar = {
                AuroraTopBanner(
                    title = "Attendant Access Lock",
                    subtitle = "$allowedCount allowed • $lockedCount locked out",
                    onNavigateBack = onNavigateBack,
                    badgeText = "SHIFT GATE",
                    badgeColor = AuroraRose,
                    actions = {
                        AuroraHeaderIconButton(
                            icon = Icons.Rounded.Refresh,
                            contentDescription = "Refresh Access Status",
                            onClick = { viewModel.loadUsers() },
                            tint = AuroraBlue,
                            containerColor = AuroraSoftBlue,
                            borderColor = AuroraBorderBlue
                        )
                    }
                )
            },
            bottomBar = {
                BottomNavBar(
                    currentRoute = "login_management",
                    onNavigate = onNavigate
                )
            },
            containerColor = Color.Transparent
        ) { paddingValues ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
            ) {
                if (uiState.isLoading) {
                    CircularProgressIndicator(
                        modifier = Modifier.align(Alignment.Center),
                        color = AuroraBlue
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        // 1. AlphaChurch 3D Orb Security Summary Cards
                        item {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                ChurchOrbHeroCard(
                                    label = "Access Granted",
                                    value = "$allowedCount Active",
                                    icon = Icons.Rounded.LockOpen,
                                    variant = ChurchOrbVariant.EMERALD,
                                    badgeText = "${uiState.onActiveShiftUserIds.size} on shift",
                                    modifier = Modifier.weight(1f),
                                    onClick = { viewModel.selectFilter(AccessFilter.ALLOWED) }
                                )
                                ChurchOrbHeroCard(
                                    label = "Locked Accounts",
                                    value = "$lockedCount Locked",
                                    icon = Icons.Rounded.Lock,
                                    variant = ChurchOrbVariant.ROSE,
                                    badgeText = "OFF-DUTY SAFE",
                                    modifier = Modifier.weight(1f),
                                    onClick = { viewModel.selectFilter(AccessFilter.LOCKED) }
                                )
                            }
                        }

                        // 2. Operation Banner Feedback
                        uiState.operationSuccess?.let { msg ->
                            item {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = AuroraSoftEmerald,
                                    border = BorderStroke(1.dp, Color(0xFF86EFAC)),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(
                                        modifier = Modifier.padding(12.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Icon(Icons.Rounded.VerifiedUser, null, tint = AuroraEmerald, modifier = Modifier.size(20.dp))
                                        Text(msg, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = Color(0xFF065F46))
                                    }
                                }
                            }
                        }

                        uiState.error?.let { err ->
                            item {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = AuroraSoftRose,
                                    border = BorderStroke(1.dp, Color(0xFFFECDD3)),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(
                                        modifier = Modifier.padding(12.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Icon(Icons.Rounded.Warning, null, tint = AuroraRose, modifier = Modifier.size(20.dp))
                                        Text(err, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, color = AuroraRose)
                                    }
                                }
                            }
                        }

                        // 3. Executive Deep Navy Master Lockout Command Console
                        item {
                            Surface(
                                shape = RoundedCornerShape(22.dp),
                                color = Color.Transparent,
                                border = BorderStroke(1.dp, AuroraBorderBlue),
                                shadowElevation = 8.dp,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(Brush.verticalGradient(listOf(Color.White, Color(0xFFF5F9FF))))
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .background(Brush.horizontalGradient(listOf(AuroraNavyDark, AuroraNavy, AuroraIndigo)))
                                            .padding(16.dp)
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(44.dp)
                                                    .clip(RoundedCornerShape(14.dp))
                                                    .background(Brush.linearGradient(listOf(AuroraRose, Color(0xFFF43F5E)))),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Icon(
                                                    Icons.Rounded.Security,
                                                    contentDescription = null,
                                                    tint = Color.White,
                                                    modifier = Modifier.size(24.dp)
                                                )
                                            }
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = "Shift Gate & Attendant Lockout",
                                                    color = Color.White,
                                                    fontSize = 15.sp,
                                                    fontWeight = FontWeight.ExtraBold
                                                )
                                                Text(
                                                    text = "Locked attendants are blocked from logging in & making off-shift sales",
                                                    color = Color(0xFFDBEAFE),
                                                    fontSize = 11.sp
                                                )
                                            }
                                        }
                                    }

                                    Column(
                                        modifier = Modifier.padding(14.dp),
                                        verticalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        AuroraPillButton(
                                            text = if (uiState.isBulkUpdating) "Applying Lockout..."
                                            else "Lock Off-Shift Attendants ($offShiftUnlockedCount)",
                                            icon = Icons.Rounded.LockClock,
                                            enabled = !uiState.isBulkUpdating,
                                            isLoading = uiState.isBulkUpdating,
                                            gradientColors = listOf(AuroraNavyDark, AuroraRose),
                                            modifier = Modifier.fillMaxWidth(),
                                            onClick = { viewModel.lockAllOffShiftAttendants() }
                                        )

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            AuroraPillButton(
                                                text = "Lock All Attendants",
                                                icon = Icons.Rounded.Lock,
                                                enabled = !uiState.isBulkUpdating,
                                                gradientColors = listOf(Color(0xFF9F1239), AuroraRose),
                                                modifier = Modifier.weight(1f),
                                                onClick = { viewModel.lockAllAttendants() }
                                            )
                                            AuroraPillButton(
                                                text = "Unlock All",
                                                icon = Icons.Rounded.LockOpen,
                                                enabled = !uiState.isBulkUpdating,
                                                gradientColors = listOf(AuroraEmerald, AuroraMint),
                                                modifier = Modifier.weight(1f),
                                                onClick = { viewModel.unlockAllAttendants() }
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // 4. Filter Pills + Search Bar
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                AuroraSearchField(
                                    query = uiState.searchQuery,
                                    onQueryChange = viewModel::onSearchChange,
                                    placeholder = "Search attendant or manager name..."
                                )
                                val filterOptions = listOf(
                                    AccessFilter.ALL to "All",
                                    AccessFilter.ATTENDANTS to "Attendants",
                                    AccessFilter.OFF_SHIFT to "Off-Shift",
                                    AccessFilter.LOCKED to "Locked",
                                    AccessFilter.ALLOWED to "Allowed"
                                )
                                val selectedIdx = filterOptions.indexOfFirst { it.first == uiState.selectedFilter }
                                    .coerceAtLeast(0)
                                AuroraPillFilterRow(
                                    items = filterOptions.map { it.second },
                                    selectedIndex = selectedIdx,
                                    onSelect = { idx ->
                                        filterOptions.getOrNull(idx)?.let { viewModel.selectFilter(it.first) }
                                    }
                                )
                            }
                        }

                        // 5. Staff Access Cards
                        if (filteredUsers.isEmpty()) {
                            item {
                                AuroraGlassCard(modifier = Modifier.fillMaxWidth()) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(28.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Icon(Icons.Rounded.People, null, tint = TextTertiary, modifier = Modifier.size(44.dp))
                                        Text("No matching staff accounts", fontWeight = FontWeight.Bold, color = AuroraNavy)
                                        Text("Adjust your filter or search query.", fontSize = 12.sp, color = TextSecondary)
                                    }
                                }
                            }
                        } else {
                            items(filteredUsers, key = { it.userId }) { user ->
                                UserLoginCard(
                                    user = user,
                                    isAttendant = viewModel.isAttendantUser(user),
                                    isOnActiveShift = user.userId in uiState.onActiveShiftUserIds,
                                    onToggleActive = { isActive ->
                                        viewModel.toggleUserActive(user.userId, isActive)
                                    }
                                )
                            }
                        }

                        item {
                            Spacer(modifier = Modifier.height(80.dp))
                        }
                    }
                }
            }
        }
    }

    uiState.operationSuccess?.let { message ->
        LaunchedEffect(message) {
            kotlinx.coroutines.delay(2500)
            viewModel.clearSuccess()
        }
    }

    uiState.error?.let { error ->
        LaunchedEffect(error) {
            kotlinx.coroutines.delay(3500)
            viewModel.clearError()
        }
    }
}

@Composable
fun UserLoginCard(
    user: UserResponse,
    onToggleActive: (Boolean) -> Unit,
    isAttendant: Boolean = false,
    isOnActiveShift: Boolean = false
) {
    val isAllowed = user.isActive
    val borderColor = if (isAllowed) Color(0xFFBBF7D0) else Color(0xFFFECDD3)
    val bgBottom = if (isAllowed) Color(0xFFF4FDF8) else Color(0xFFFFF5F6)
    val isAdminProtected = !isAttendant && (
        user.roleName.contains("super admin", ignoreCase = true) ||
            user.roleName.equals("admin", ignoreCase = true)
        )

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(
                elevation = 5.dp,
                shape = RoundedCornerShape(20.dp),
                spotColor = (if (isAllowed) AuroraEmerald else AuroraRose).copy(alpha = 0.14f)
            ),
        shape = RoundedCornerShape(20.dp),
        color = Color.Transparent,
        border = BorderStroke(1.2.dp, borderColor)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(Brush.verticalGradient(listOf(Color.White, bgBottom)))
                .padding(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    // 3D Gradient Status Orb Icon
                    Box(
                        modifier = Modifier
                            .size(48.dp)
                            .clip(RoundedCornerShape(15.dp))
                            .background(
                                Brush.linearGradient(
                                    if (isAllowed) listOf(AuroraEmerald, AuroraMint)
                                    else listOf(AuroraRose, Color(0xFFBE123C))
                                )
                            ),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = when {
                                isAdminProtected -> Icons.Rounded.AdminPanelSettings
                                isAllowed -> Icons.Rounded.VerifiedUser
                                else -> Icons.Rounded.Lock
                            },
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(23.dp)
                        )
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = user.fullName,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = AuroraNavy,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "@${user.username} • ${user.roleName}",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = TextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )

                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            AuroraStatusBadge(
                                text = if (isAllowed) "🔓 ALLOWED" else "🔒 LOCKED OUT",
                                color = if (isAllowed) AuroraEmerald else AuroraRose
                            )
                            if (isAttendant) {
                                AuroraStatusBadge(
                                    text = if (isOnActiveShift) "ON SHIFT" else "OFF SHIFT",
                                    color = if (isOnActiveShift) AuroraBlue else AuroraAmber
                                )
                            }
                        }
                    }
                }

                // Prominent Pill Action Toggle
                if (isAdminProtected) {
                    AuroraStatusBadge(text = "ADMIN", color = AuroraIndigo)
                } else {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = Color.Transparent,
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(
                                Brush.horizontalGradient(
                                    if (isAllowed) listOf(AuroraRose, Color(0xFFBE123C))
                                    else listOf(AuroraEmerald, AuroraMint)
                                )
                            )
                            .clickable { onToggleActive(!isAllowed) }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(
                                imageVector = if (isAllowed) Icons.Rounded.Lock else Icons.Rounded.LockOpen,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = if (isAllowed) "Lock" else "Allow",
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color.White
                            )
                        }
                    }
                }
            }
        }
    }
}
