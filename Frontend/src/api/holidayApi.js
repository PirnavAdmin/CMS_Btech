import apiClient from './axios.js'

export const holidayApi = {
  async getHolidays(params = {}) {
    // Holidays are published announcements in the BTech API.  Keep the
    // staff-facing adapter on the real tenant-scoped endpoint instead of the
    // removed /holidays compatibility URL.
    const response = await apiClient.get('/api/v1/announcements', {
      params: { category: 'Holiday', ...params },
    })
    return response?.data ?? response
  },
}

export const clearHolidayCache = () => {}

