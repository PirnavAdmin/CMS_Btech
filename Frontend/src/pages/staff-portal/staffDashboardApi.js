import { API_BASE_URL, authenticatedRequest } from '../../api/apiEndpoints.js'

const dashboardUrl = `${API_BASE_URL}/api/v1/staff/dashboard`

export const staffDashboardApi = Object.freeze({
  getDashboard: () => authenticatedRequest(dashboardUrl, { silentStatuses: [401, 403] }),
})
