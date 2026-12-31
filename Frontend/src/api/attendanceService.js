import apiClient from './axios.js'

// Self-service adapter for employee attendance and leave APIs.
// These endpoints resolve the authenticated employee and tenant on the server;
// callers must not send another employee's identifier as an authority.
export const attendanceService = {
  async getMyTodayStatus() {
    const response = await apiClient.get('/api/v1/faculty-attendance/self')
    return response?.data ?? response
  },

  async punchIn(payload = {}) {
    const response = await apiClient.post('/api/v1/faculty-attendance/self/check-in', payload)
    return response?.data ?? response
  },

  async punchOut(payload = {}) {
    const response = await apiClient.put('/api/v1/faculty-attendance/self/check-out', payload)
    return response?.data ?? response
  },

  async getMyAttendanceHistory(period = 'week') {
    const month = period === 'month' ? new Date().toISOString().slice(0, 7) : undefined
    const response = await apiClient.get('/api/v1/faculty-attendance/self', {
      params: month ? { month } : undefined,
    })
    return response?.data ?? response
  },

  async submitRegularization(payload) {
    // No self-regularization endpoint is exposed by the current backend.
    return apiClient.post('/api/v1/faculty-attendance', payload).then((response) => response?.data ?? response)
  },

  async getMyLeaveHistory() {
    const response = await apiClient.get('/api/v1/faculty-leave/requests', { params: { self: true } })
    return response?.data ?? response
  },

  async createLeaveRequest(payload) {
    const response = await apiClient.post('/api/v1/faculty-leave/requests?self=true', payload)
    return response?.data ?? response
  },

  async actionLeaveRequest(leaveRequestId, payload = {}) {
    if (String(payload.status || '').toLowerCase() === 'cancelled') {
      const response = await apiClient.put('/api/v1/faculty-leave/self/cancel', {
        leaveRequestId,
        reason: payload.rejectionReason || 'Cancelled by employee',
      })
      return response?.data ?? response
    }
    throw new Error('Only cancellation is available for employee self-service leave requests.')
  },
}

export default attendanceService
