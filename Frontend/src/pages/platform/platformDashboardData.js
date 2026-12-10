import { demoRequestsApi, subscriptionsApi } from '../../api/apiEndpoints.js'
import { getColleges } from '../../auth/collegeApi.js'

export const DASHBOARD_SOURCES = {
  organizations: {
    label: 'Organizations', path: '/college-institution-management',
    load: async () => {
      const response = await getColleges()
      const rows = response?.data?.data ?? response?.data ?? response
      if (!Array.isArray(rows)) throw new Error('The organization directory returned an unexpected response.')
      return rows
    },
  },
  subscriptions: { label: 'Subscriptions', path: '/subscriptions', load: () => subscriptionsApi.list() },
  demos: { label: 'Demo requests', path: '/demo-requests', load: () => demoRequestsApi.list() },
}

const DAY = 86_400_000
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

const calendarDay = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY
const dateOnlyDay = value => value ? Date.parse(`${String(value).slice(0, 10)}T00:00:00Z`) / DAY : NaN
const timestamp = value => value ? Date.parse(value) : NaN
export const statusKey = value => String(value ?? '').trim().toLowerCase()

export function dateLabel(value) {
  const day = dateOnlyDay(value)
  return Number.isFinite(day) ? fullDate.format(day * DAY) : 'Date unavailable'
}

export function summarizeSubscriptions(rows, now) {
  const today = calendarDay(now)
  const active = rows.filter(row => statusKey(row.status) === 'active')
  const trials = rows.filter(row => statusKey(row.status) === 'trial')
  const renewals = [...active, ...trials]
    .map(row => ({ ...row, daysLeft: dateOnlyDay(row.endDate) - today }))
    .filter(row => row.daysLeft >= 0 && row.daysLeft <= 30)
    .sort((left, right) => left.daysLeft - right.daysLeft)
  return { active: active.length, trials: trials.length, renewals }
}

export function recentDemoRequests(rows) {
  return rows.map(row => ({ row, time: timestamp(row.createdAt) }))
    .sort((left, right) => (Number.isFinite(right.time) ? right.time : -Infinity) - (Number.isFinite(left.time) ? left.time : -Infinity))
    .slice(0, 5).map(({ row }) => row)
}

export function demoTrend(rows, days, now) {
  const bucketSize = { 7: 1, 30: 5, 90: 10 }[days]
  const firstDay = calendarDay(now) - days + 1
  const buckets = Array.from({ length: days / bucketSize }, (_, index) => {
    const day = firstDay + index * bucketSize
    return {
      day,
      label: shortDate.format(day * DAY),
      end: bucketSize > 1 ? shortDate.format((day + bucketSize - 1) * DAY) : null,
      count: 0,
    }
  })
  for (const row of rows) {
    const time = timestamp(row.createdAt)
    if (!Number.isFinite(time) || time > now.getTime()) continue
    const offset = calendarDay(new Date(time)) - firstDay
    if (offset >= 0 && offset < days) buckets[Math.floor(offset / bucketSize)].count++
  }
  const highest = Math.max(...buckets.map(bucket => bucket.count))
  const step = Math.max(1, Math.ceil(highest / 4))
  return { buckets, step, total: buckets.reduce((total, bucket) => total + bucket.count, 0) }
}
