package com.energyapp.ui.screens.admin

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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.energyapp.data.remote.models.FuelTypeResponse
import com.energyapp.ui.theme.*

private val FUEL_COLORS = listOf(
    "#DC2626" to "Red",
    "#3B82F6" to "Blue",
    "#059669" to "Green",
    "#EAB308" to "Yellow",
    "#8B5CF6" to "Purple",
    "#F97316" to "Orange",
    "#14B8A6" to "Teal",
    "#64748B" to "Gray",
    "#000000" to "Black"
)

private fun parseColor(hex: String?): Color {
    return try {
        Color(android.graphics.Color.parseColor(hex ?: "#3B82F6"))
    } catch (e: Exception) {
        Color(0xFF3B82F6)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FuelTypesScreen(
    viewModel: FuelTypesViewModel,
    onBack: () -> Unit
) {
    val fuelTypes by viewModel.fuelTypes.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val message by viewModel.message.collectAsState()
    val errorMessage by viewModel.errorMessage.collectAsState()

    var showAddEditDialog by remember { mutableStateOf<FuelTypeResponse?>(null) }
    var isAddingNew by remember { mutableStateOf(false) }
    var showDeleteDialog by remember { mutableStateOf<FuelTypeResponse?>(null) }

    LaunchedEffect(message, errorMessage) {
        if (message != null || errorMessage != null) {
            kotlinx.coroutines.delay(3000)
            viewModel.clearMessages()
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("⛽ Fuel Types", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text("${fuelTypes.size} configured", fontSize = 12.sp, color = Color.White.copy(alpha = 0.7f))
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.Rounded.ArrowBack, contentDescription = "Back", tint = Color.White)
                    }
                },
                actions = {
                    IconButton(onClick = { viewModel.loadData() }) {
                        Icon(Icons.Rounded.Refresh, null, tint = Color.White)
                    }
                    IconButton(onClick = { isAddingNew = true; showAddEditDialog = FuelTypeResponse(0, "", "", "", 0.0, "#3B82F6", true) }) {
                        Icon(Icons.Rounded.Add, null, tint = Color.White)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = GradientPurple,
                    titleContentColor = Color.White
                )
            )
        }
    ) { padding ->
        Box(modifier = Modifier.fillMaxSize().padding(padding).background(LightBackground)) {
            // Error / Success Messages
            Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                if (errorMessage != null) {
                    Surface(shape = RoundedCornerShape(8.dp), color = Color(0xFFFEF2F2)) {
                        Text(errorMessage!!, color = Color(0xFFDC2626), modifier = Modifier.padding(12.dp), fontSize = 13.sp)
                    }
                }
                if (message != null) {
                    Surface(shape = RoundedCornerShape(8.dp), color = Color(0xFFF0FDF4)) {
                        Text(message!!, color = Color(0xFF16A34A), modifier = Modifier.padding(12.dp), fontSize = 13.sp)
                    }
                }
            }

            LazyColumn(
                contentPadding = PaddingValues(top = if (errorMessage != null || message != null) 64.dp else 16.dp, start = 16.dp, end = 16.dp, bottom = 80.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                if (isLoading && fuelTypes.isEmpty()) {
                    item {
                        Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator(color = GradientPurple)
                        }
                    }
                }

                items(fuelTypes, key = { it.fuelTypeId }) { fuelType ->
                    FuelTypeCard(
                        fuelType = fuelType,
                        onEdit = { isAddingNew = false; showAddEditDialog = fuelType },
                        onDelete = { showDeleteDialog = fuelType }
                    )
                }

                if (!isLoading && fuelTypes.isEmpty()) {
                    item {
                        Column(Modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Icon(Icons.Rounded.LocalGasStation, null, Modifier.size(64.dp), tint = CardBorder)
                            Spacer(Modifier.height(12.dp))
                            Text("No fuel types configured", fontWeight = FontWeight.Bold, color = TextSecondary)
                            Spacer(Modifier.height(8.dp))
                            Button(onClick = { isAddingNew = true; showAddEditDialog = FuelTypeResponse(0, "", "", "", 0.0, "#3B82F6", true) },
                                colors = ButtonDefaults.buttonColors(containerColor = GradientPurple)) {
                                Icon(Icons.Rounded.Add, null, Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Add Fuel Type")
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddEditDialog != null) {
        AddEditFuelTypeDialog(
            fuelType = showAddEditDialog!!,
            isNew = isAddingNew,
            onSave = { data ->
                if (isAddingNew) {
                    viewModel.createFuelType(data)
                } else {
                    viewModel.updateFuelType(showAddEditDialog!!.fuelTypeId, data)
                }
                showAddEditDialog = null
            },
            onDismiss = { showAddEditDialog = null }
        )
    }

    if (showDeleteDialog != null) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = null },
            icon = { Icon(Icons.Rounded.Warning, contentDescription = null, tint = Color(0xFFEF4444)) },
            title = { Text("Delete Fuel Type") },
            text = { Text("Are you sure you want to delete ${showDeleteDialog!!.fuelName}? This cannot be undone.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.deleteFuelType(showDeleteDialog!!.fuelTypeId)
                        showDeleteDialog = null
                    },
                    colors = ButtonDefaults.textButtonColors(contentColor = Color(0xFFEF4444))
                ) {
                    Text("Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
private fun FuelTypeCard(
    fuelType: FuelTypeResponse,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    val color = parseColor(fuelType.colorCode)
    Card(
        modifier = Modifier.fillMaxWidth().shadow(4.dp, RoundedCornerShape(16.dp)),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = CardBackground)
    ) {
        Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            // Color Banner / Icon
            Box(
                modifier = Modifier.size(48.dp).background(color.copy(alpha = 0.15f), RoundedCornerShape(12.dp)),
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Rounded.WaterDrop, contentDescription = null, tint = color, modifier = Modifier.size(28.dp))
            }
            
            Spacer(Modifier.width(16.dp))
            
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = fuelType.fuelName,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = OnSurface
                    )
                    if (!fuelType.isActive) {
                        Surface(shape = RoundedCornerShape(6.dp), color = Color(0xFFF1F5F9)) {
                            Text("Inactive", fontSize = 10.sp, color = Color(0xFF64748B), modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                        }
                    }
                }
                
                Spacer(Modifier.height(4.dp))
                
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    fuelType.fuelCode?.let {
                        Text("Code: $it", fontSize = 13.sp, color = TextSecondary)
                    }
                    Text("KES ${fuelType.pricePerLiter}/L", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = GradientPurple)
                }
                
                fuelType.description?.let {
                    if (it.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(it, fontSize = 12.sp, color = TextSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }

            // Actions
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                IconButton(onClick = onEdit, modifier = Modifier.size(32.dp)) {
                    Icon(Icons.Rounded.Edit, contentDescription = "Edit", tint = GradientPurple, modifier = Modifier.size(18.dp))
                }
                IconButton(onClick = onDelete, modifier = Modifier.size(32.dp)) {
                    Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = Color(0xFFEF4444), modifier = Modifier.size(18.dp))
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AddEditFuelTypeDialog(
    fuelType: FuelTypeResponse,
    isNew: Boolean,
    onSave: (Map<String, Any?>) -> Unit,
    onDismiss: () -> Unit
) {
    var name by remember { mutableStateOf(fuelType.fuelName) }
    var code by remember { mutableStateOf(fuelType.fuelCode ?: "") }
    var price by remember { mutableStateOf(if (fuelType.pricePerLiter > 0) fuelType.pricePerLiter.toString() else "") }
    var description by remember { mutableStateOf(fuelType.description ?: "") }
    var colorCode by remember { mutableStateOf(fuelType.colorCode ?: "#3B82F6") }
    var isActive by remember { mutableStateOf(fuelType.isActive) }

    Dialog(onDismissRequest = onDismiss) {
        Card(
            modifier = Modifier.fillMaxWidth().heightIn(max = 600.dp),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = Color.White)
        ) {
            Column {
                // Header
                Box(Modifier.fillMaxWidth().background(brush = Brush.horizontalGradient(
                    listOf(GradientPurple, NeonPink))).padding(20.dp)) {
                    Text(if (isNew) "✨ Add Fuel Type" else "✏️ Edit ${fuelType.fuelName}", 
                        fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
                }

                Column(
                    modifier = Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    OutlinedTextField(
                        value = name, onValueChange = { name = it },
                        label = { Text("Fuel Name *") }, modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp), singleLine = true
                    )
                    
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        OutlinedTextField(
                            value = code, onValueChange = { code = it },
                            label = { Text("Code (e.g. PMS)") }, modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp), singleLine = true
                        )
                        OutlinedTextField(
                            value = price, onValueChange = { price = it.filter { c -> c.isDigit() || c == '.' } },
                            label = { Text("Price per Liter *") }, modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp), singleLine = true
                        )
                    }

                    OutlinedTextField(
                        value = description, onValueChange = { description = it },
                        label = { Text("Description") }, modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp), maxLines = 2
                    )

                    // Color Picker
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Display Color", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = TextSecondary)
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            FUEL_COLORS.forEach { (hex, colorName) ->
                                val rgb = parseColor(hex)
                                val isSelected = colorCode.equals(hex, ignoreCase = true)
                                Box(
                                    modifier = Modifier
                                        .size(40.dp)
                                        .clip(CircleShape)
                                        .background(rgb)
                                        .border(
                                            width = if (isSelected) 3.dp else 1.dp,
                                            color = if (isSelected) OnSurface else Color.Transparent,
                                            shape = CircleShape
                                        )
                                        .clickable { colorCode = hex },
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (isSelected) {
                                        Icon(Icons.Rounded.Check, null, tint = Color.White, modifier = Modifier.size(20.dp))
                                    }
                                }
                            }
                        }
                    }

                    // Status
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Switch(
                            checked = isActive,
                            onCheckedChange = { isActive = it },
                            colors = SwitchDefaults.colors(checkedTrackColor = GradientPurple)
                        )
                        Text(if (isActive) "Active & Available" else "Inactive", fontWeight = FontWeight.Medium)
                    }
                }

                // Actions
                Row(Modifier.fillMaxWidth().padding(20.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedButton(onClick = onDismiss, Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) { Text("Cancel") }
                    Button(
                        onClick = {
                            val p = price.toDoubleOrNull() ?: 0.0
                            if (name.isBlank() || p <= 0) return@Button
                            onSave(mapOf(
                                "fuel_name" to name,
                                "fuel_code" to code.ifBlank { null },
                                "description" to description.ifBlank { null },
                                "price_per_liter" to p,
                                "color_code" to colorCode,
                                "is_active" to isActive
                            ))
                        },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = GradientPurple)
                    ) {
                        Icon(Icons.Rounded.Save, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Save")
                    }
                }
            }
        }
    }
}
