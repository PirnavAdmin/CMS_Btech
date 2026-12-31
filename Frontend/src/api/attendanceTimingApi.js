import apiClient from './axios.js'

export const attendanceTimingApi = {
  async getConfigs() {
    const response = await apiClient.get('/api/v1/attendance/timing-config')
    return response?.data ?? response
  },
}

