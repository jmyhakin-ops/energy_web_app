package com.energyapp.ui.screens.admin

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.energyapp.data.remote.SupabaseApiService
import com.energyapp.data.remote.models.UserResponse
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class AccessFilter {
    ALL, ATTENDANTS, OFF_SHIFT, LOCKED, ALLOWED
}

data class LoginManagementUiState(
    val users: List<UserResponse> = emptyList(),
    val onActiveShiftUserIds: Set<Int> = emptySet(),
    val searchQuery: String = "",
    val selectedFilter: AccessFilter = AccessFilter.ALL,
    val isLoading: Boolean = false,
    val isBulkUpdating: Boolean = false,
    val error: String? = null,
    val operationSuccess: String? = null
)

@HiltViewModel
class LoginManagementViewModel @Inject constructor(
    private val apiService: SupabaseApiService
) : ViewModel() {

    private val _uiState = MutableStateFlow(LoginManagementUiState())
    val uiState: StateFlow<LoginManagementUiState> = _uiState.asStateFlow()

    init {
        loadUsers()
    }

    fun isAttendantUser(user: UserResponse): Boolean {
        return user.roleId == 2 || user.roleName.contains("attendant", ignoreCase = true)
    }

    fun loadUsers() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            try {
                val usersResult = apiService.getAllUsers()
                val openShiftsResult = apiService.getOpenShifts()
                val onShiftIds = openShiftsResult.getOrNull()
                    ?.filter { !it.isClosed }
                    ?.map { it.attendantId }
                    ?.toSet()
                    ?: emptySet()

                usersResult.onSuccess { users ->
                    _uiState.update {
                        it.copy(
                            users = users,
                            onActiveShiftUserIds = onShiftIds,
                            isLoading = false
                        )
                    }
                }.onFailure { e ->
                    _uiState.update { it.copy(error = e.message, isLoading = false) }
                }
            } catch (e: Exception) {
                _uiState.update { it.copy(error = e.message, isLoading = false) }
            }
        }
    }

    fun onSearchChange(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
    }

    fun selectFilter(filter: AccessFilter) {
        _uiState.update { it.copy(selectedFilter = filter) }
    }

    fun toggleUserActive(userId: Int, isActive: Boolean) {
        viewModelScope.launch {
            _uiState.update { it.copy(error = null) }
            try {
                val result = apiService.updateUser(
                    userId = userId,
                    isActive = isActive
                )
                result.onSuccess { updatedUser ->
                    _uiState.update { state ->
                        state.copy(
                            users = state.users.map { user ->
                                if (user.userId == userId) updatedUser else user
                            },
                            operationSuccess = if (isActive) {
                                "🔓 ${updatedUser.fullName} login UNLOCKED"
                            } else {
                                "🔒 ${updatedUser.fullName} login LOCKED OUT"
                            }
                        )
                    }
                }.onFailure { e ->
                    _uiState.update { it.copy(error = e.message) }
                }
            } catch (e: Exception) {
                _uiState.update { it.copy(error = e.message) }
            }
        }
    }

    /**
     * Automatically locks every Pump Attendant whose shift has ended (no active open shift)
     * so they cannot log in or interfere with sales off-shift.
     */
    fun lockAllOffShiftAttendants() {
        val state = _uiState.value
        val targets = state.users.filter { user ->
            isAttendantUser(user) && user.isActive && user.userId !in state.onActiveShiftUserIds
        }
        if (targets.isEmpty()) {
            _uiState.update {
                it.copy(operationSuccess = "All off-shift attendants are already locked.")
            }
            return
        }
        bulkUpdateUsers(
            targets = targets,
            isActive = false,
            successMessage = "🔒 Locked ${targets.size} off-shift attendant account(s)"
        )
    }

    fun lockAllAttendants() {
        val targets = _uiState.value.users.filter { isAttendantUser(it) && it.isActive }
        if (targets.isEmpty()) {
            _uiState.update { it.copy(operationSuccess = "All pump attendants are already locked.") }
            return
        }
        bulkUpdateUsers(
            targets = targets,
            isActive = false,
            successMessage = "🔒 Locked ALL ${targets.size} pump attendant(s)"
        )
    }

    fun unlockAllAttendants() {
        val targets = _uiState.value.users.filter { isAttendantUser(it) && !it.isActive }
        if (targets.isEmpty()) {
            _uiState.update { it.copy(operationSuccess = "All pump attendants already have access.") }
            return
        }
        bulkUpdateUsers(
            targets = targets,
            isActive = true,
            successMessage = "🔓 Granted login access to ${targets.size} pump attendant(s)"
        )
    }

    private fun bulkUpdateUsers(
        targets: List<UserResponse>,
        isActive: Boolean,
        successMessage: String
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isBulkUpdating = true, error = null) }
            val result = apiService.updateUsersActiveBatch(targets.map { it.userId }, isActive)
            result.onSuccess {
                val targetIds = targets.map { it.userId }.toSet()
                _uiState.update { state ->
                    state.copy(
                        isBulkUpdating = false,
                        users = state.users.map { u ->
                            if (u.userId in targetIds) u.copy(isActive = isActive) else u
                        },
                        operationSuccess = successMessage
                    )
                }
            }.onFailure { e ->
                _uiState.update {
                    it.copy(isBulkUpdating = false, error = "Bulk update failed: ${e.message}")
                }
            }
        }
    }

    fun clearSuccess() {
        _uiState.update { it.copy(operationSuccess = null) }
    }

    fun clearError() {
        _uiState.update { it.copy(error = null) }
    }
}
