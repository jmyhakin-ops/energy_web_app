package com.energyapp.ui.screens.admin

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.energyapp.data.remote.models.PumpResponse
import com.energyapp.ui.components.BottomNavBar
import com.energyapp.ui.theme.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PumpManagementScreen(
    viewModel: PumpManagementViewModel,
    onNavigateBack: () -> Unit,
    onNavigate: (String) -> Unit = {}
) {
    val uiState by viewModel.uiState.collectAsState()

    com.energyapp.ui.components.AuroraScreenCanvas {
        Scaffold(
            topBar = {
                com.energyapp.ui.components.AuroraTopBanner(
                    title = "Pump Management",
                    subtitle = "${uiState.pumps.size} forecourt dispensers",
                    onNavigateBack = onNavigateBack,
                    badgeText = "${uiState.pumps.count { it.isActive }} ACTIVE",
                    badgeColor = AuroraMint,
                    actions = {
                        com.energyapp.ui.components.AuroraHeaderIconButton(
                            icon = Icons.Rounded.Refresh,
                            contentDescription = "Refresh",
                            onClick = { viewModel.loadPumps() }
                        )
                    }
                )
            },
            floatingActionButton = {
                FloatingActionButton(
                    onClick = { viewModel.showAddDialog() },
                    containerColor = AuroraNavy,
                    contentColor = Color.White
                ) {
                    Icon(Icons.Filled.Add, contentDescription = "Add Pump")
                }
            },
            bottomBar = {
                BottomNavBar(
                    currentRoute = "pump_management",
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
                } else if (uiState.pumps.isEmpty()) {
                Column(
                    modifier = Modifier.align(Alignment.Center),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Icon(
                        Icons.Rounded.LocalGasStation,
                        contentDescription = null,
                        modifier = Modifier.size(64.dp),
                        tint = TextSecondary
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                    Text(
                        "No pumps found",
                        color = TextSecondary,
                        fontSize = 16.sp
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Button(
                        onClick = { viewModel.showAddDialog() },
                        colors = ButtonDefaults.buttonColors(containerColor = LightPrimary)
                    ) {
                        Text("Add First Pump")
                    }
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    items(uiState.pumps) { pump ->
                        PumpCard(
                            pump = pump,
                            onEdit = { viewModel.showEditDialog(pump) },
                            onToggleActive = { viewModel.togglePumpActive(pump) },
                            onDelete = { viewModel.showDeleteConfirmation(pump) }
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

    // Add Dialog
    if (uiState.showAddDialog) {
        AddEditPumpDialog(
            title = "Add New Pump",
            initialName = "",
            initialType = "Petrol",
            existingPumps = uiState.pumps,
            onDismiss = { viewModel.hideAddDialog() },
            onConfirm = { name, type -> viewModel.createPump(name, type) }
        )
    }

    // Edit / Rename Dialog
    if (uiState.showEditDialog && uiState.editingPump != null) {
        AddEditPumpDialog(
            title = "Rename / Edit Pump",
            initialName = uiState.editingPump!!.pumpName,
            initialType = uiState.editingPump!!.pumpType ?: "Petrol",
            existingPumps = uiState.pumps,
            editingPumpId = uiState.editingPump!!.pumpId,
            isActive = uiState.editingPump!!.isActive,
            showActiveToggle = true,
            onDismiss = { viewModel.hideEditDialog() },
            onConfirm = { name, type ->
                viewModel.updatePump(
                    uiState.editingPump!!.pumpId,
                    name,
                    type,
                    uiState.editingPump!!.isActive
                )
            }
        )
    }

    // Delete Confirmation Dialog
    if (uiState.showDeleteConfirmation && uiState.pumpToDelete != null) {
        AlertDialog(
            onDismissRequest = { viewModel.hideDeleteConfirmation() },
            title = { Text("Delete Pump") },
            text = { 
                Text("Are you sure you want to delete '${uiState.pumpToDelete!!.pumpName}'? This action cannot be undone.")
            },
            confirmButton = {
                Button(
                    onClick = { viewModel.deletePump(uiState.pumpToDelete!!.pumpId) },
                    colors = ButtonDefaults.buttonColors(containerColor = Error)
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { viewModel.hideDeleteConfirmation() }) {
                    Text("Cancel")
                }
            }
        )
    }

    // Success Snackbar
    uiState.operationSuccess?.let { message ->
        LaunchedEffect(message) {
            kotlinx.coroutines.delay(2000)
            viewModel.clearSuccess()
        }
    }

    // Error Snackbar
    uiState.error?.let { error ->
        LaunchedEffect(error) {
            kotlinx.coroutines.delay(3000)
            viewModel.clearError()
        }
    }
}

@Composable
fun PumpCard(
    pump: PumpResponse,
    onEdit: () -> Unit,
    onToggleActive: () -> Unit,
    onDelete: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (pump.isActive) CardBackground else CardBackground.copy(alpha = 0.6f)
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(48.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(
                            if (pump.isActive) LightPrimary.copy(alpha = 0.1f)
                            else TextSecondary.copy(alpha = 0.1f)
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        Icons.Rounded.LocalGasStation,
                        contentDescription = null,
                        tint = if (pump.isActive) LightPrimary else TextSecondary,
                        modifier = Modifier.size(24.dp)
                    )
                }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = pump.pumpName,
                        fontSize = 15.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (pump.isActive) OnSurface else TextSecondary
                    )
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = pump.pumpType ?: "Fuel Pump",
                            fontSize = 11.5.sp,
                            color = TextSecondary
                        )
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(4.dp))
                                .background(
                                    if (pump.isActive) Success.copy(alpha = 0.1f)
                                    else Error.copy(alpha = 0.1f)
                                )
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        ) {
                            Text(
                                text = if (pump.isActive) "Active" else "Inactive",
                                fontSize = 9.5.sp,
                                color = if (pump.isActive) Success else Error
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("${pump.pumpName} Nozzle A", "${pump.pumpName} Nozzle B").forEach { nLabel ->
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(5.dp))
                                    .background(GradientPurple.copy(alpha = 0.11f))
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = nLabel,
                                    fontSize = 9.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = GradientPurple
                                )
                            }
                        }
                    }
                }
            }
            
            Row(
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                IconButton(onClick = onToggleActive) {
                    Icon(
                        if (pump.isActive) Icons.Filled.ToggleOn else Icons.Filled.ToggleOff,
                        contentDescription = if (pump.isActive) "Deactivate" else "Activate",
                        tint = if (pump.isActive) Success else TextSecondary
                    )
                }
                IconButton(onClick = onEdit) {
                    Icon(
                        Icons.Rounded.Edit,
                        contentDescription = "Edit",
                        tint = LightPrimary
                    )
                }
                IconButton(onClick = onDelete) {
                    Icon(
                        Icons.Rounded.Delete,
                        contentDescription = "Delete",
                        tint = Error
                    )
                }
            }
        }
    }
}

private fun nextPumpNameForType(
    existingPumps: List<PumpResponse>,
    pumpType: String,
    excludePumpId: Int? = null
): String {
    val cleanType = pumpType.trim().ifBlank { "Petrol" }
    val sameTypePumps = existingPumps.filter {
        it.pumpId != excludePumpId &&
            (it.pumpType ?: "").equals(cleanType, ignoreCase = true)
    }
    val regex = Regex("""^${Regex.escape(cleanType)}(?:\s+Pump)?\s+(\d+)$""", RegexOption.IGNORE_CASE)
    val maxNum = sameTypePumps.maxOfOrNull { p ->
        regex.find(p.pumpName.trim())?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 0
    } ?: 0
    val usedNames = existingPumps
        .filter { it.pumpId != excludePumpId }
        .map { it.pumpName.trim().lowercase() }
        .toSet()
    var next = maxOf(sameTypePumps.size, maxNum) + 1
    while ("${cleanType.lowercase()} $next" in usedNames || "${cleanType.lowercase()} pump $next" in usedNames) {
        next++
    }
    return "$cleanType $next"
}

private fun nextGenericPumpName(
    existingPumps: List<PumpResponse>,
    excludePumpId: Int? = null
): String {
    val others = existingPumps.filter { it.pumpId != excludePumpId }
    val regex = Regex("""^Pump\s+(\d+)$""", RegexOption.IGNORE_CASE)
    val used = others.map { it.pumpName.trim().lowercase() }.toSet()
    val maxNum = others.maxOfOrNull { p ->
        regex.find(p.pumpName.trim())?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 0
    } ?: 0
    var next = maxOf(others.size, maxNum) + 1
    while ("pump $next" in used) {
        next++
    }
    return "Pump $next"
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddEditPumpDialog(
    title: String,
    initialName: String,
    initialType: String = "Petrol",
    existingPumps: List<PumpResponse> = emptyList(),
    editingPumpId: Int? = null,
    isActive: Boolean = true,
    showActiveToggle: Boolean = false,
    onDismiss: () -> Unit,
    onConfirm: (String, String) -> Unit
) {
    var type by remember { mutableStateOf(initialType) }
    var hasCustomName by remember { mutableStateOf(initialName.isNotBlank()) }
    var name by remember {
        mutableStateOf(
            initialName.ifBlank { nextGenericPumpName(existingPumps, editingPumpId) }
        )
    }
    var expanded by remember { mutableStateOf(false) }
    val pumpTypes = listOf("Petrol", "Diesel", "Kerosene", "Super", "Premium", "LPG")
    val suggestedPumpName = remember(existingPumps, editingPumpId) {
        nextGenericPumpName(existingPumps, editingPumpId)
    }
    val suggestedTypeName = remember(existingPumps, type, editingPumpId) {
        nextPumpNameForType(existingPumps, type, editingPumpId)
    }
    val sameTypeCount = remember(existingPumps, type, editingPumpId) {
        existingPumps.count {
            it.pumpId != editingPumpId && (it.pumpType ?: "").equals(type, ignoreCase = true)
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, fontWeight = FontWeight.Bold) },
        text = {
            Column(
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                ExposedDropdownMenuBox(
                    expanded = expanded,
                    onExpandedChange = { expanded = it }
                ) {
                    OutlinedTextField(
                        value = type,
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Fuel / Pump Type") },
                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .menuAnchor(),
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = LightPrimary
                        )
                    )
                    ExposedDropdownMenu(
                        expanded = expanded,
                        onDismissRequest = { expanded = false }
                    ) {
                        pumpTypes.forEach { pumpType ->
                            DropdownMenuItem(
                                text = { Text(pumpType) },
                                onClick = {
                                    type = pumpType
                                    if (!hasCustomName) {
                                        name = nextPumpNameForType(existingPumps, pumpType, editingPumpId)
                                    }
                                    expanded = false
                                }
                            )
                        }
                    }
                }

                OutlinedTextField(
                    value = name,
                    onValueChange = {
                        hasCustomName = true
                        name = it
                    },
                    label = { Text("Pump Name (e.g., Pump 1, Pump 2)") },
                    placeholder = { Text("e.g., $suggestedPumpName") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = LightPrimary
                    ),
                    singleLine = true
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TextButton(
                        onClick = {
                            hasCustomName = false
                            name = suggestedPumpName
                        },
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                    ) {
                        Text(
                            text = "Use: $suggestedPumpName",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = LightPrimary
                        )
                    }
                    TextButton(
                        onClick = {
                            hasCustomName = true
                            name = suggestedTypeName
                        },
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                    ) {
                        Text(
                            text = "Use: $suggestedTypeName",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = GradientPurple
                        )
                    }
                }

                val previewLabel = name.trim().ifBlank { suggestedPumpName }
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(GradientPurple.copy(alpha = 0.08f))
                        .padding(horizontal = 10.dp, vertical = 8.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            text = "Assigned Forecourt Nozzles ($type · $sameTypeCount existing):",
                            fontSize = 10.5.sp,
                            color = TextSecondary,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            text = "• $previewLabel Nozzle A   • $previewLabel Nozzle B",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            color = GradientPurple
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onConfirm(name.trim(), type) },
                enabled = name.isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = LightPrimary)
            ) {
                Text("Save")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel")
            }
        }
    )
}
