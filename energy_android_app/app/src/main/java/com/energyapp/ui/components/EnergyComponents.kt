package com.energyapp.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.HelpOutline
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.energyapp.ui.theme.*

@Composable
fun EnergyButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: ImageVector? = null
) {
    AuroraPillButton(
        text = text,
        onClick = onClick,
        modifier = modifier.fillMaxWidth().height(52.dp),
        icon = icon,
        enabled = enabled,
        gradientColors = listOf(AuroraNavy, AuroraBlue)
    )
}

@Composable
fun EnergyOutlinedButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: ImageVector? = null
) {
    OutlinedButton(
        onClick = onClick,
        modifier = modifier
            .fillMaxWidth()
            .height(52.dp),
        enabled = enabled,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, AuroraBorder),
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = AuroraCardWhite,
            contentColor = AuroraNavy
        )
    ) {
        if (icon != null) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                modifier = Modifier.size(20.dp)
            )
            Spacer(modifier = Modifier.width(8.dp))
        }
        Text(
            text = text,
            style = MaterialTheme.typography.labelLarge
        )
    }
}

@Composable
fun EnergyTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    readOnly: Boolean = false,
    isError: Boolean = false,
    errorMessage: String? = null,
    leadingIcon: ImageVector? = null,
    trailingIcon: @Composable (() -> Unit)? = null,
    keyboardType: KeyboardType = KeyboardType.Text,
    singleLine: Boolean = true,
    maxLines: Int = 1,
    isPassword: Boolean = false
) {
    Column(modifier = modifier) {
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            label = { Text(label) },
            modifier = Modifier.fillMaxWidth(),
            enabled = enabled,
            readOnly = readOnly,
            isError = isError,
            leadingIcon = if (leadingIcon != null) {
                { Icon(imageVector = leadingIcon, contentDescription = null) }
            } else null,
            trailingIcon = trailingIcon,
            keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
            singleLine = singleLine,
            maxLines = maxLines,
            visualTransformation = if (isPassword) PasswordVisualTransformation() else VisualTransformation.None,
            shape = RoundedCornerShape(14.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = Color.White,
                unfocusedContainerColor = Color(0xFFF5F8FD),
                focusedBorderColor = AuroraBlue,
                unfocusedBorderColor = AuroraBorder,
                focusedLabelColor = AuroraBlue
            )
        )
        if (isError && errorMessage != null) {
            Text(
                text = errorMessage,
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.padding(start = 16.dp, top = 4.dp)
            )
        }
    }
}

@Composable
fun LoadingDialog(
    message: String = "Loading..."
) {
    Dialog(onDismissRequest = {}) {
        AuroraGlassCard(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            cornerRadius = 22.dp
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(24.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                CircularProgressIndicator(
                    modifier = Modifier.size(36.dp),
                    color = AuroraBlue,
                    strokeWidth = 3.dp
                )
                Spacer(modifier = Modifier.width(16.dp))
                Text(
                    text = message,
                    style = MaterialTheme.typography.bodyLarge,
                    color = OnSurface,
                    fontWeight = FontWeight.Medium
                )
            }
        }
    }
}

@Composable
fun ErrorDialog(
    title: String = "Error",
    message: String,
    onDismiss: () -> Unit
) {
    AuroraModalShell(
        title = title,
        subtitle = "Please review details",
        icon = Icons.Rounded.ErrorOutline,
        onDismiss = onDismiss,
        headerColors = listOf(Color(0xFF7F1D1D), Color(0xFFB91C1C), AuroraRose),
        footer = {
            AuroraPillButton(
                text = "Dismiss",
                onClick = onDismiss,
                modifier = Modifier.fillMaxWidth(),
                gradientColors = listOf(Color(0xFFDC2626), AuroraRose)
            )
        }
    ) {
        Text(text = message, fontSize = 14.sp, color = OnBackground)
    }
}

@Composable
fun SuccessDialog(
    title: String = "Success",
    message: String,
    onDismiss: () -> Unit
) {
    AuroraModalShell(
        title = title,
        subtitle = "Completed cleanly",
        icon = Icons.Rounded.CheckCircle,
        onDismiss = onDismiss,
        headerColors = listOf(AuroraNavyDark, Color(0xFF047857), AuroraMint),
        footer = {
            AuroraPillButton(
                text = "OK",
                onClick = onDismiss,
                modifier = Modifier.fillMaxWidth(),
                gradientColors = listOf(AuroraEmerald, AuroraMint)
            )
        }
    ) {
        Text(text = message, fontSize = 14.sp, color = OnBackground)
    }
}

@Composable
fun ConfirmationDialog(
    title: String,
    message: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit
) {
    AuroraModalShell(
        title = title,
        subtitle = "Confirm action",
        icon = Icons.Rounded.HelpOutline,
        onDismiss = onDismiss,
        footer = {
            OutlinedButton(
                onClick = onDismiss,
                modifier = Modifier.weight(1f).height(46.dp),
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, AuroraBorder)
            ) {
                Text("Cancel", color = TextSecondary, fontWeight = FontWeight.SemiBold)
            }
            AuroraPillButton(
                text = "Confirm",
                onClick = onConfirm,
                modifier = Modifier.weight(1.3f).height(46.dp),
                gradientColors = listOf(AuroraNavy, AuroraBlue)
            )
        }
    ) {
        Text(text = message, fontSize = 14.sp, color = OnBackground)
    }
}

@Composable
fun DashboardCard(
    title: String,
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    ChurchPastelActionTile(
        label = title,
        icon = icon,
        tintColor = AuroraBlue,
        bgTop = Color.White,
        bgBottom = AuroraSoftBlue,
        borderColor = AuroraBorderBlue,
        modifier = modifier,
        onClick = onClick
    )
}
