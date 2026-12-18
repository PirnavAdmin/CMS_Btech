import { demoRequestsApi, subscriptionsApi } from '../../api/apiEndpoints.js'
import { dateLabel, statusKey, upcomingRenewals } from './platformDashboardData.js'

const demoAlerts = async () => {
  const rows = await demoRequestsApi.list({ status: 'PENDING' })
  return rows.filter(row => row.requestId != null && statusKey(row.status) === 'pending').map(row => ({
    id: `demo:${row.requestId}`,
    title: `Pending demo request · ${row.institutionName || 'Organization'}`,
    category: 'Demo Requests',
    createdAt: row.createdAt,
  }))
}

const renewalAlerts = async () => {
  const rows = await subscriptionsApi.list({ includeUsage: false })
  return upcomingRenewals(rows, new Date()).filter(row => row.subscriptionId != null).map(row => ({
    id: `renewal:${row.subscriptionId}:${String(row.endDate).slice(0, 10)}`,
    title: `Upcoming renewal · ${row.organizationName || 'Organization'}`,
    category: `Due ${dateLabel(row.endDate)}`,
  }))
}

export async function loadPlatformNotifications({ showDemoAlerts, showRenewalAlerts }) {
  const sources = []
  if (showDemoAlerts) sources.push({ prefix: 'demo:', label: 'demo requests', load: demoAlerts })
  if (showRenewalAlerts) sources.push({ prefix: 'renewal:', label: 'subscription renewals', load: renewalAlerts })

  const results = await Promise.allSettled(sources.map(source => source.load()))
  const failed = sources.filter((_, index) => results[index].status === 'rejected')
  const items = results.flatMap(result => result.status === 'fulfilled' ? result.value : [])
  return { items, failed }
}
