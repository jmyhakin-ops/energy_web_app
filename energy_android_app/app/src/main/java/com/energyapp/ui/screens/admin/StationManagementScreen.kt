package com.energyapp.ui.screens.admin

import androidx.compose.animation.*
import androidx.compose.foundation.*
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.energyapp.data.remote.models.StationResponse
import com.energyapp.ui.theme.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StationManagementScreen(
    viewModel: StationManagementViewModel,
    onBack: () -> Unit
) {
    val stations by viewModel.stations.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val errorMessage by viewModel.errorMessage.collectAsState()
    val successMessage by viewModel.successMessage.collectAsState()

    var searchQuery by remember { mutableStateOf("") }
    var showAddDialog by remember { mutableStateOf(false) }
    var editStation by remember { mutableStateOf<StationResponse?>(null) }
    var viewStation by remember { mutableStateOf<StationResponse?>(null) }
    var deleteConfirmStation by remember { mutableStateOf<StationResponse?>(null) }

    val filteredStations = stations.filter {
        it.stationName.contains(searchQuery, ignoreCase = true) ||
                it.stationCode.contains(searchQuery, ignoreCase = true) ||
                (it.city ?: "").contains(searchQuery, ignoreCase = true)
    }

    val stats = mapOf(
        "total" to stations.size,
        "online" to stations.count { it.isOnline },
        "active" to stations.count { it.isActive }
    )

    // Show snackbar messages
    LaunchedEffect(errorMessage) { errorMessage?.let { viewModel.clearMessages() } }
    LaunchedEffect(successMessage) { successMessage?.let { viewModel.clearMessages() } }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("🏢 Station Management", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text("${stations.size} stations", fontSize = 12.sp, color = Color.White.copy(alpha = 0.7f))
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Rounded.ArrowBack, contentDescription = "Back", tint = Color.White)
                    }
                },
                actions = {
                    IconButton(onClick = { viewModel.loadStations() }) {
                        Icon(Icons.Rounded.Refresh, contentDescription = "Refresh", tint = Color.White)
                    }
                    IconButton(onClick = { showAddDialog = true }) {
                        Icon(Icons.Rounded.Add, contentDescription = "Add", tint = Color.White)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = GradientPurple,
                    titleContentColor = Color.White
                )
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(LightBackground),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Stats Row
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    StationStatCard("Total", stats["total"] ?: 0, Icons.Rounded.Business,
                        listOf(Color(0xFF3B82F6), Color(0xFF2563EB)), Modifier.weight(1f))
                    StationStatCard("Online", stats["online"] ?: 0, Icons.Rounded.Wifi,
                        listOf(Color(0xFF22C55E), Color(0xFF16A34A)), Modifier.weight(1f))
                    StationStatCard("Active", stats["active"] ?: 0, Icons.Rounded.CheckCircle,
                        listOf(Color(0xFF8B5CF6), Color(0xFF7C3AED)), Modifier.weight(1f))
                }
            }

            // Search
            item {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    modifier = Modifier.fillMaxWidth(),
                    placeholder = { Text("🔍 Search stations...") },
                    leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                    shape = RoundedCornerShape(16.dp),
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = GradientPurple,
                        unfocusedBorderColor = CardBorder
                    )
                )
            }

            // Loading
            if (isLoading && stations.isEmpty()) {
                item {
                    Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = GradientPurple)
                    }
                }
            }

            // Station Cards
            items(filteredStations, key = { it.stationId }) { station ->
                StationCard(
                    station = station,
                    onView = { viewStation = station },
                    onEdit = { editStation = station },
                    onDelete = { deleteConfirmStation = station },
                    onToggleOnline = { viewModel.toggleOnline(station) }
                )
            }

            // Empty State
            if (!isLoading && filteredStations.isEmpty()) {
                item {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(32.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(Icons.Rounded.Business, contentDescription = null,
                            modifier = Modifier.size(64.dp), tint = CardBorder)
                        Spacer(Modifier.height(16.dp))
                        Text("No stations found", fontWeight = FontWeight.Bold, color = TextSecondary)
                        Spacer(Modifier.height(8.dp))
                        Button(onClick = { showAddDialog = true }) {
                            Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Add Station")
                        }
                    }
                }
            }

            item { Spacer(Modifier.height(24.dp)) }
        }
    }

    // Add/Edit Dialog
    if (showAddDialog || editStation != null) {
        StationFormDialog(
            station = editStation,
            nextCode = "TP${(stations.size + 1).toString().padStart(2, '0')}",
            onSave = { data ->
                if (editStation != null) {
                    viewModel.updateStation(editStation!!.stationId, data)
                } else {
                    viewModel.createStation(data)
                }
                showAddDialog = false
                editStation = null
            },
            onDismiss = { showAddDialog = false; editStation = null }
        )
    }

    // View Dialog
    if (viewStation != null) {
        ViewStationDialog(station = viewStation!!, onDismiss = { viewStation = null })
    }

    // Delete confirm
    if (deleteConfirmStation != null) {
        AlertDialog(
            onDismissRequest = { deleteConfirmStation = null },
            icon = { Icon(Icons.Rounded.Warning, contentDescription = null, tint = Color(0xFFEF4444)) },
            title = { Text("Delete Station?") },
            text = { Text("Are you sure you want to delete \"${deleteConfirmStation!!.stationName}\"? This cannot be undone.") },
            confirmButton = {
                Button(
                    onClick = {
                        viewModel.deleteStation(deleteConfirmStation!!.stationId)
                        deleteConfirmStation = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEF4444))
                ) { Text("Delete") }
            },
            dismissButton = {
                TextButton(onClick = { deleteConfirmStation = null }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun StationStatCard(
    label: String, value: Int, icon: androidx.compose.ui.graphics.vector.ImageVector,
    gradient: List<Color>, modifier: Modifier
) {
    Card(
        modifier = modifier.shadow(4.dp, RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.Transparent)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(brush = Brush.linearGradient(gradient))
                .padding(14.dp)
        ) {
            Column {
                Icon(icon, contentDescription = null, tint = Color.White.copy(alpha = 0.8f), modifier = Modifier.size(22.dp))
                Spacer(Modifier.height(6.dp))
                Text(value.toString(), fontWeight = FontWeight.Bold, fontSize = 22.sp, color = Color.White)
                Text(label, fontSize = 11.sp, color = Color.White.copy(alpha = 0.8f))
            }
        }
    }
}

@Composable
private fun StationCard(
    station: StationResponse,
    onView: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    onToggleOnline: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth().shadow(4.dp, RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(
                        modifier = Modifier.size(46.dp)
                            .background(brush = Brush.linearGradient(listOf(Color(0xFF3B82F6), Color(0xFF2563EB))),
                                shape = RoundedCornerShape(14.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Rounded.Business, contentDescription = null, tint = Color.White, modifier = Modifier.size(24.dp))
                    }
                    Column {
                        Text(station.stationName, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = OnSurface)
                        Text("${station.stationCode}  •  ${station.city ?: station.physicalAddress ?: "No location"}",
                            fontSize = 12.sp, color = TextSecondary)
                    }
                }
                // Online/Offline badge
                Surface(
                    modifier = Modifier.clickable { onToggleOnline() },
                    shape = RoundedCornerShape(8.dp),
                    color = if (station.isOnline) Color(0x1A22C55E) else Color(0x1AEF4444)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            if (station.isOnline) Icons.Rounded.CheckCircle else Icons.Rounded.Cancel,
                            contentDescription = null,
                            modifier = Modifier.size(14.dp),
                            tint = if (station.isOnline) Color(0xFF22C55E) else Color(0xFFEF4444)
                        )
                        Text(
                            if (station.isOnline) "Online" else "Offline",
                            fontSize = 11.sp, fontWeight = FontWeight.SemiBold,
                            color = if (station.isOnline) Color(0xFF22C55E) else Color(0xFFEF4444)
                        )
                    }
                }
            }

            Spacer(Modifier.height(12.dp))

            // Info chips
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                station.stationPhone?.let {
                    Surface(shape = RoundedCornerShape(8.dp), color = Color(0xFFF0F4FF)) {
                        Row(modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(Icons.Rounded.Phone, contentDescription = null, modifier = Modifier.size(14.dp), tint = Color(0xFF3B82F6))
                            Text(it, fontSize = 11.sp, color = Color(0xFF3B82F6))
                        }
                    }
                }
                station.managerName?.let {
                    Surface(shape = RoundedCornerShape(8.dp), color = Color(0xFFF0FFF0)) {
                        Row(modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(Icons.Rounded.Person, contentDescription = null, modifier = Modifier.size(14.dp), tint = Color(0xFF22C55E))
                            Text(it, fontSize = 11.sp, color = Color(0xFF22C55E))
                        }
                    }
                }
                if (station.is24Hours) {
                    Surface(shape = RoundedCornerShape(8.dp), color = Color(0xFFF5F0FF)) {
                        Row(modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            Icon(Icons.Rounded.Schedule, contentDescription = null, modifier = Modifier.size(14.dp), tint = Color(0xFF8B5CF6))
                            Text("24 Hrs", fontSize = 11.sp, color = Color(0xFF8B5CF6))
                        }
                    }
                }
            }

            Spacer(Modifier.height(10.dp))

            // Action buttons
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                IconButton(onClick = onView, modifier = Modifier.size(36.dp)) {
                    Icon(Icons.Rounded.Visibility, contentDescription = "View", tint = Color(0xFF3B82F6), modifier = Modifier.size(20.dp))
                }
                IconButton(onClick = onEdit, modifier = Modifier.size(36.dp)) {
                    Icon(Icons.Rounded.Edit, contentDescription = "Edit", tint = Color(0xFF8B5CF6), modifier = Modifier.size(20.dp))
                }
                IconButton(onClick = onDelete, modifier = Modifier.size(36.dp)) {
                    Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = Color(0xFFEF4444), modifier = Modifier.size(20.dp))
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun StationFormDialog(
    station: StationResponse?,
    nextCode: String,
    onSave: (Map<String, Any?>) -> Unit,
    onDismiss: () -> Unit
) {
    val isEditing = station != null
    var stationName by remember { mutableStateOf(station?.stationName ?: "") }
    var physicalAddress by remember { mutableStateOf(station?.physicalAddress ?: "") }
    var city by remember { mutableStateOf(station?.city ?: "") }
    var county by remember { mutableStateOf(station?.county ?: "") }
    var region by remember { mutableStateOf(station?.region ?: "") }
    var stationPhone by remember { mutableStateOf(station?.stationPhone ?: "") }
    var stationEmail by remember { mutableStateOf(station?.stationEmail ?: "") }
    var managerName by remember { mutableStateOf(station?.managerName ?: "") }
    var managerPhone by remember { mutableStateOf(station?.managerPhone ?: "") }
    var isActive by remember { mutableStateOf(station?.isActive ?: true) }
    var isOnline by remember { mutableStateOf(station?.isOnline ?: true) }
    var is24Hours by remember { mutableStateOf(station?.is24Hours ?: false) }

    Dialog(onDismissRequest = onDismiss) {
        Card(
            modifier = Modifier.fillMaxWidth().heightIn(max = 600.dp),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
        ) {
            Column {
                // Header
                Box(
                    modifier = Modifier.fillMaxWidth()
                        .background(brush = Brush.horizontalGradient(
                            if (isEditing) listOf(Color(0xFF3B82F6), Color(0xFF2563EB))
                            else listOf(Color(0xFF22C55E), Color(0xFF16A34A))
                        ))
                        .padding(20.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            if (isEditing) Icons.Rounded.Edit else Icons.Rounded.AddBusiness,
                            contentDescription = null, tint = Color.White, modifier = Modifier.size(24.dp)
                        )
                        Spacer(Modifier.width(12.dp))
                        Text(
                            if (isEditing) "✏️ Edit Station" else "➕ Add New Station",
                            fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White
                        )
                    }
                }

                // Form
                LazyColumn(
                    modifier = Modifier.weight(1f).padding(horizontal = 20.dp),
                    contentPadding = PaddingValues(vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    item {
                        Text("Code: ${station?.stationCode ?: nextCode}", fontSize = 13.sp,
                            fontWeight = FontWeight.Medium, color = TextSecondary)
                    }
                    item {
                        OutlinedTextField(
                            value = stationName, onValueChange = { stationName = it },
                            label = { Text("🏢 Station Name *") }, modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp), singleLine = true
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = physicalAddress, onValueChange = { physicalAddress = it },
                            label = { Text("📍 Physical Address") }, modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp), singleLine = true
                        )
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = city, onValueChange = { city = it },
                                label = { Text("🏙️ City") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true
                            )
                            OutlinedTextField(
                                value = county, onValueChange = { county = it },
                                label = { Text("📍 County") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true
                            )
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = stationPhone, onValueChange = { stationPhone = it },
                                label = { Text("📞 Phone") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true
                            )
                            OutlinedTextField(
                                value = stationEmail, onValueChange = { stationEmail = it },
                                label = { Text("📧 Email") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true
                            )
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = managerName, onValueChange = { managerName = it },
                                label = { Text("👤 Manager") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true
                            )
                            OutlinedTextField(
                                value = managerPhone, onValueChange = { managerPhone = it },
                                label = { Text("📱 Mgr Phone") }, modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp), singleLine = true
                            )
                        }
                    }
                    item {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("Active", fontSize = 12.sp)
                                Switch(checked = isActive, onCheckedChange = { isActive = it },
                                    colors = SwitchDefaults.colors(checkedThumbColor = Color(0xFF22C55E)))
                            }
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("Online", fontSize = 12.sp)
                                Switch(checked = isOnline, onCheckedChange = { isOnline = it },
                                    colors = SwitchDefaults.colors(checkedThumbColor = Color(0xFF3B82F6)))
                            }
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("24 Hours", fontSize = 12.sp)
                                Switch(checked = is24Hours, onCheckedChange = { is24Hours = it },
                                    colors = SwitchDefaults.colors(checkedThumbColor = Color(0xFF8B5CF6)))
                            }
                        }
                    }
                }

                // Buttons
                Row(
                    modifier = Modifier.fillMaxWidth().padding(20.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    OutlinedButton(onClick = onDismiss, modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp)) { Text("Cancel") }
                    Button(
                        onClick = {
                            if (stationName.isBlank()) return@Button
                            val data = mutableMapOf<String, Any?>(
                                "station_name" to stationName,
                                "physical_address" to physicalAddress.ifBlank { null },
                                "city" to city.ifBlank { null },
                                "county" to county.ifBlank { null },
                                "region" to region.ifBlank { null },
                                "station_phone" to stationPhone.ifBlank { null },
                                "station_email" to stationEmail.ifBlank { null },
                                "manager_name" to managerName.ifBlank { null },
                                "manager_phone" to managerPhone.ifBlank { null },
                                "is_active" to isActive,
                                "is_online" to isOnline,
                                "is_24_hours" to is24Hours
                            )
                            if (!isEditing) data["station_code"] = nextCode
                            onSave(data)
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = GradientPurple)
                    ) {
                        Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(if (isEditing) "Update" else "Create")
                    }
                }
            }
        }
    }
}

@Composable
private fun ViewStationDialog(station: StationResponse, onDismiss: () -> Unit) {
    Dialog(onDismissRequest = onDismiss) {
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
        ) {
            Column(modifier = Modifier.padding(24.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(
                        modifier = Modifier.size(56.dp)
                            .background(brush = Brush.linearGradient(listOf(Color(0xFF3B82F6), Color(0xFF2563EB))),
                                shape = RoundedCornerShape(16.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Rounded.Business, contentDescription = null, tint = Color.White, modifier = Modifier.size(28.dp))
                    }
                    Column {
                        Text(station.stationName, fontWeight = FontWeight.Bold, fontSize = 20.sp)
                        Text("Code: ${station.stationCode}", fontSize = 13.sp, color = TextSecondary)
                    }
                }

                Spacer(Modifier.height(20.dp))

                val infoItems = listOf(
                    "📍 Location" to (station.city ?: station.physicalAddress ?: "N/A"),
                    "📞 Phone" to (station.stationPhone ?: "N/A"),
                    "📧 Email" to (station.stationEmail ?: "N/A"),
                    "👤 Manager" to (station.managerName ?: "N/A"),
                    "📱 Mgr Phone" to (station.managerPhone ?: "N/A"),
                    "🗺️ County" to (station.county ?: "N/A"),
                    "🌍 Region" to (station.region ?: "N/A")
                )

                infoItems.chunked(2).forEach { row ->
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        row.forEach { (label, value) ->
                            Surface(modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp), color = Color(0xFFF5F5F5)) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text(label, fontSize = 11.sp, color = TextSecondary)
                                    Text(value, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                }

                // Status badges
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Surface(shape = RoundedCornerShape(8.dp),
                        color = if (station.isActive) Color(0x1A22C55E) else Color(0x1AEF4444)) {
                        Text(if (station.isActive) "✅ Active" else "❌ Inactive",
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                            fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                            color = if (station.isActive) Color(0xFF22C55E) else Color(0xFFEF4444))
                    }
                    Surface(shape = RoundedCornerShape(8.dp),
                        color = if (station.isOnline) Color(0x1A3B82F6) else Color(0x1A6B7280)) {
                        Text(if (station.isOnline) "🌐 Online" else "⚫ Offline",
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                            fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                            color = if (station.isOnline) Color(0xFF3B82F6) else Color(0xFF6B7280))
                    }
                    if (station.is24Hours) {
                        Surface(shape = RoundedCornerShape(8.dp), color = Color(0x1A8B5CF6)) {
                            Text("🕐 24 Hours", modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF8B5CF6))
                        }
                    }
                }

                Spacer(Modifier.height(16.dp))
                Button(onClick = onDismiss, modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp)) { Text("Close") }
            }
        }
    }
}
