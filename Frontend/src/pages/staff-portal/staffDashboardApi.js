import { API_ENDPOINTS, authenticatedRequest } from '../../api/apiEndpoints.js'

export const staffDashboardApi = Object.freeze({
  getDashboard: () => authenticatedRequest(API_ENDPOINTS.staff.dashboard, { silentStatuses: [401, 403] }),
})
