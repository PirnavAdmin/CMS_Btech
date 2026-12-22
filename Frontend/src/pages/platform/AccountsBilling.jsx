import { createPortal } from 'react-dom'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FiAlertCircle, FiArrowUpRight, FiCalendar, FiCheckCircle,
  FiChevronDown, FiChevronLeft, FiChevronRight, FiClock, FiDownload,
  FiEye, FiFileText, FiFilter, FiSearch, FiX,
} from 'react-icons/fi'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import ViewDialog from '../../components/ViewDialog.jsx'
import ExportMenu from '../../components/ExportMenu.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { subscriptionsApi, userDirectoryApi } from '../../api/apiEndpoints.js'
import { fetchCollegeLogo, getCollegeLogoUrl, getCollegeById, getColleges, isBackendCollegeLogo, unwrapCollegeRecord } from '../../auth/collegeApi.js'
import { collegeLogoValue } from '../../utils/collegeLogo.js'
import { exportToXlsx } from '../../utils/exportUtils.js'
import { buildBillingAccounts, filterBillingAccounts, summarizeBillingAccounts } from './accountsBillingData.js'
import './AccountsBilling.css'

const TABS = [
  ['overview', 'Overview'],
  ['accounts', 'College Accounts'],
  ['renewals', 'Renewals'],
  ['payments', 'Payments & Invoices'],
  ['reports', 'Reports'],
  ['audit', 'Audit History'],
]
const PAGE_SIZE = 5
const USER_PAGE_SIZE = 200
const MAX_USER_PAGES = 100
const DEFAULT_FILTERS = Object.freeze({ search: '', college: 'all', plan: 'all', status: 'all', expiry: 'all', cycle: 'all', sort: 'name', direction: 'asc' })
const ACCOUNT_EXPORT_COLUMNS = [
  { label: 'College', printWidth: 13, spreadsheetWidth: 28, value: account => account.name },
  { label: 'College code', printWidth: 7, spreadsheetWidth: 15, value: account => account.code },
  { label: 'Assigned admin', printWidth: 9, spreadsheetWidth: 22, value: account => account.admin?.name || 'Not assigned' },
  { label: 'Admin email', printWidth: 15, spreadsheetWidth: 28, value: account => account.admin?.email },
  { label: 'Plan', printWidth: 7, spreadsheetWidth: 18, value: account => account.subscription?.planName || 'No plan' },
  { label: 'Billing cycle', printWidth: 7, spreadsheetWidth: 15, value: account => account.subscription?.billingCycle },
  { label: 'Renewal date', printWidth: 8, spreadsheetWidth: 18, value: account => account.subscription ? dateLabel(account.subscription.endDate) : 'Not set' },
  { label: 'Days remaining', printWidth: 8, spreadsheetWidth: 18, value: account => account.subscription ? daysLabel(account.daysRemaining) : 'Not set' },
  { label: 'Status', printWidth: 9, spreadsheetWidth: 18, value: account => account.subscription?.status || 'No subscription' },
  { label: 'Active users', printWidth: 5, spreadsheetWidth: 14, value: account => account.activeUserCount },
  { label: 'User limit', printWidth: 5, spreadsheetWidth: 14, value: account => account.subscription?.maximumUsers },
  { label: 'Usage', printWidth: 7, spreadsheetWidth: 14, value: account => account.usagePercentage == null ? 'Unavailable' : `${account.usagePercentage}%` },
]

function listFrom(response) {
  let current = response
  for (let depth = 0; depth < 7 && current; depth += 1) {
    if (Array.isArray(current)) return current
    if (typeof current !== 'object') return []
    const collection = current.organizations ?? current.colleges ?? current.items ?? current.records ?? current.rows
    if (Array.isArray(collection)) return collection
    current = current.data ?? current.result ?? current.payload
  }
  return []
}

async function loadUsers() {
  const users = []
  for (let pageNumber = 1; pageNumber <= MAX_USER_PAGES; pageNumber += 1) {
    const page = await userDirectoryApi.getAll({ pageNumber, pageSize: USER_PAGE_SIZE })
    users.push(...page)
    if (page.length < USER_PAGE_SIZE) return { users, truncated: false }
  }
  return { users, truncated: true }
}

const dateLabel = value => {
  if (!value) return 'Not set'
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}
const money = value => Number.isFinite(value)
  ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value)
  : '—'
const safeCsv = value => {
  const text = String(value ?? '')
  const protectedText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${protectedText.replaceAll('"', '""')}"`
}
const statusClass = value => String(value || 'unknown').toLowerCase().replace(/[^a-z0-9]+/g, '-')
const daysLabel = value => value == null ? '—' : value < 0 ? `${Math.abs(value)} days overdue` : value === 0 ? 'Today' : `${value} days`

function CollegeLogo({ account, size = 'normal' }) {
  const [loadedImage, setLoadedImage] = useState(null)
  const [failedUrl, setFailedUrl] = useState('')
  const url = getCollegeLogoUrl(account.id, collegeLogoValue(account.source), [account.code, account.name])
  const backendImage = Boolean(url && isBackendCollegeLogo(url))
  const source = backendImage ? loadedImage?.url === url ? loadedImage.source : '' : url
  useEffect(() => {
    let active = true
    let objectUrl = ''
    if (!url || !backendImage) return undefined
    fetchCollegeLogo(url).then(blob => {
      if (!active) return
      objectUrl = URL.createObjectURL(blob)
      setLoadedImage({ url, source: objectUrl })
    }).catch(() => {})
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url, backendImage])

  return <span className={`ab-logo ab-logo--${size}`} aria-hidden="true">
    {source && failedUrl !== url ? <img src={source} alt="" onError={() => setFailedUrl(url)} /> : <span>{String(account.name || 'C').trim().charAt(0).toUpperCase()}</span>}
  </span>
}

function EmptyState({ icon: Icon = FiFileText, title, children }) {
  return <div className="ab-empty"><span><Icon aria-hidden="true" /></span><strong>{title}</strong><p>{children}</p></div>
}

function StatusBadge({ value }) {
  return <span className={`ab-status ab-status--${statusClass(value)}`}>{value || 'Unknown'}</span>
}

function SnapshotCharts({ summary, loading }) {
  const metrics = [
    { key: 'totalAccounts', label: ['College', 'accounts'], value: summary.totalAccounts, color: 'var(--ab-chart-account)' },
    { key: 'activeSubscriptions', label: ['Active', 'subscriptions'], value: summary.activeSubscriptions, color: 'var(--ab-chart-active)' },
    { key: 'trials', label: ['Trial', 'accounts'], value: summary.trials, color: 'var(--ab-chart-trial)' },
    { key: 'expiring7', label: ['Expiring in', '7 days'], value: summary.expiring7, color: 'var(--ab-chart-expiring)' },
    { key: 'expiring30', label: ['Expiring in', '30 days'], value: summary.expiring30, color: 'var(--ab-chart-expiring-alt)' },
    { key: 'expired', label: ['Expired', 'subscriptions'], value: summary.expired, color: 'var(--ab-chart-expired)' },
  ]
  const maxValue = Math.max(...metrics.map(metric => metric.value), 0)
  const tickStep = Math.max(1, Math.ceil(maxValue / 5))
  const axisMax = tickStep * 5
  const chart = { width: 960, height: 270, left: 48, right: 16, top: 34, bottom: 218 }
  const plotHeight = chart.bottom - chart.top
  const slotWidth = (chart.width - chart.left - chart.right) / metrics.length
  const barWidth = Math.min(58, slotWidth * 0.42)
  return <article className="ab-dark-chart-card ab-count-chart" aria-labelledby="ab-snapshot-chart-heading">
    <header><div><h3 id="ab-snapshot-chart-heading">Account & subscription counts</h3><p>Current totals on a shared count scale. Expiry windows are subsets of active plans.</p></div><span className="ab-chart-tag">SNAPSHOT</span></header>
    {loading ? <div className="ab-chart-loading" role="status">Loading account analytics…</div> : <div className="ab-snapshot-chart-wrap">
      <svg viewBox={`0 0 ${chart.width} ${chart.height}`} role="img" aria-labelledby="ab-snapshot-chart-title ab-snapshot-chart-description">
        <title id="ab-snapshot-chart-title">Platform account and subscription counts</title>
        <desc id="ab-snapshot-chart-description">A bar chart comparing total organizations, active subscriptions, trials, subscriptions expiring in seven and thirty days, and expired subscriptions. Values are shown above every bar.</desc>
        {Array.from({ length: 6 }, (_, index) => {
          const value = tickStep * (5 - index)
          const y = chart.top + (index / 5) * plotHeight
          return <g key={value}><line x1={chart.left} x2={chart.width - chart.right} y1={y} y2={y} className="ab-snapshot-gridline" /><text x={chart.left - 10} y={y + 4} textAnchor="end" className="ab-snapshot-axis-label">{value}</text></g>
        })}
        {metrics.map((metric, index) => {
          const centerX = chart.left + slotWidth * (index + 0.5)
          const barHeight = metric.value / axisMax * plotHeight
          const barY = chart.bottom - barHeight
          return <g key={metric.key}>
            <title>{`${metric.label.join(' ')}: ${metric.value}`}</title>
            {metric.value > 0
              ? <rect x={centerX - barWidth / 2} y={barY} width={barWidth} height={barHeight} rx="6" fill={metric.color} />
              : <circle cx={centerX} cy={chart.bottom - 1} r="4" fill={metric.color} />}
            <text x={centerX} y={Math.max(chart.top - 7, barY - 8)} textAnchor="middle" className="ab-snapshot-value">{metric.value}</text>
            {metric.label.map((line, lineIndex) => <text key={line} x={centerX} y={chart.bottom + 22 + lineIndex * 15} textAnchor="middle" className="ab-snapshot-category">{line}</text>)}
          </g>
        })}
      </svg>
    </div>}
  </article>
}

function SubscriptionDonut({ statusCounts, totalAccounts, loading }) {
  const colors = { active: 'var(--ab-chart-active)', trial: 'var(--ab-chart-trial)', expired: 'var(--ab-chart-expired)', scheduled: 'var(--ab-chart-expiring)', cancelled: 'var(--ab-chart-cancelled)', suspended: 'var(--ab-chart-expiring-alt)', 'no subscription': 'var(--ab-chart-neutral)' }
  const radius = 43
  const circumference = 2 * Math.PI * radius
  const { segments } = statusCounts.reduce((state, [status, count]) => {
    const length = totalAccounts ? count / totalAccounts * circumference : 0
    return {
      offset: state.offset + length,
      segments: [...state.segments, { status, count, length, offset: state.offset, color: colors[status.toLowerCase()] || 'var(--ab-chart-neutral)' }],
    }
  }, { offset: 0, segments: [] })
  return <article className="ab-dark-chart-card ab-donut-card">
    <header><div><h3>Subscription status mix</h3><p>Share of all college accounts by current status.</p></div><span className="ab-chart-tag">{totalAccounts} TOTAL</span></header>
    <div className="ab-donut-layout">
      <svg viewBox="0 0 120 120" role="img" aria-label={`Subscription status mix across ${totalAccounts} college accounts`}>
        <circle cx="60" cy="60" r={radius} fill="none" className="ab-donut-track" strokeWidth="12" />
        {segments.map(segment => <circle key={segment.status} cx="60" cy="60" r={radius} fill="none" stroke={segment.color} strokeWidth="12" strokeDasharray={`${segment.length} ${circumference - segment.length}`} strokeDashoffset={-segment.offset} transform="rotate(-90 60 60)" />)}
        <text x="60" y="57" textAnchor="middle" className="ab-donut-total">{loading ? '—' : totalAccounts}</text>
        <text x="60" y="72" textAnchor="middle" className="ab-donut-caption">{loading ? 'LOADING' : 'COLLEGES'}</text>
      </svg>
      <ul>{segments.map(segment => <li key={segment.status}><i style={{ background: segment.color }} /><span>{segment.status}</span><strong>{segment.count}</strong></li>)}</ul>
    </div>
  </article>
}

function AnalyticsCharts({ accounts, usersUnavailable, usersTruncated, loading }) {
  const planCounts = new Map()
  accounts.forEach(account => {
    const plan = account.subscription?.planName || 'No plan assigned'
    planCounts.set(plan, (planCounts.get(plan) || 0) + 1)
  })
  const plans = [...planCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const usage = accounts.filter(account => account.usagePercentage != null && account.subscription?.maximumUsers)
    .sort((a, b) => b.usagePercentage - a.usagePercentage).slice(0, 8)
  const shownPlans = plans.slice(0, 7)
  const total = Math.max(accounts.length, 1)
  const planChart = { width: 720, height: 256, left: 44, right: 14, top: 22, bottom: 183 }
  const planTick = Math.max(1, Math.ceil(Math.max(...plans.map(([, count]) => count), 1) / 4))
  const planAxisMax = planTick * 4
  const planPlotHeight = planChart.bottom - planChart.top
  const planSlotWidth = (planChart.width - planChart.left - planChart.right) / Math.max(shownPlans.length, 1)
  const planBarWidth = Math.min(48, planSlotWidth * 0.52)
  const capacityChart = { width: 760, left: 178, right: 112, top: 28, rowHeight: 38 }
  const capacityPlotWidth = capacityChart.width - capacityChart.left - capacityChart.right
  const capacityPlotBottom = capacityChart.top + usage.length * capacityChart.rowHeight
  const capacityChartHeight = capacityPlotBottom + 30
  const capacityTicks = [0, 25, 50, 75, 100]

  return <div className="ab-dashboard-secondary-grid">
      <article className="ab-dark-chart-card">
        <header><div><h3>Plan mix</h3><p>Organizations by plan, with each plan’s share of all accounts.</p></div></header>
        {loading ? <div className="ab-chart-loading" role="status">Loading organization records…</div> : plans.length ? <>
          {plans.length > 7 && <p className="ab-chart-note">Showing the 7 most common plans.</p>}
          <div className="ab-plan-chart-wrap">
            <svg viewBox={`0 0 ${planChart.width} ${planChart.height}`} role="img" aria-labelledby="ab-plan-chart-title ab-plan-chart-description">
              <title id="ab-plan-chart-title">Organizations by subscription plan</title>
              <desc id="ab-plan-chart-description">A column chart showing the count and percentage of organizations in each plan.</desc>
              {Array.from({ length: 5 }, (_, index) => {
                const value = planTick * (4 - index)
                const y = planChart.top + (index / 4) * planPlotHeight
                return <g key={value}><line x1={planChart.left} x2={planChart.width - planChart.right} y1={y} y2={y} className="ab-snapshot-gridline" /><text x={planChart.left - 9} y={y + 4} textAnchor="end" className="ab-snapshot-axis-label">{value}</text></g>
              })}
              {shownPlans.map(([plan, count], index) => {
                const centerX = planChart.left + planSlotWidth * (index + 0.5)
                const barHeight = count / planAxisMax * planPlotHeight
                const barY = planChart.bottom - barHeight
                const percentage = Math.round(count / total * 100)
                const displayName = plan.length > 14 ? `${plan.slice(0, 13)}…` : plan
                return <g key={plan}>
                  <title>{`${plan}: ${count} organizations (${percentage}%)`}</title>
                  <rect x={centerX - planBarWidth / 2} y={barY} width={planBarWidth} height={Math.max(barHeight, 2)} rx="5" fill="var(--ab-chart-account)" />
                  <text x={centerX} y={Math.max(planChart.top - 6, barY - 7)} textAnchor="middle" className="ab-snapshot-value">{count}</text>
                  <text x={centerX} y={planChart.bottom + 19} textAnchor="middle" className="ab-snapshot-category">{displayName}</text>
                  <text x={centerX} y={planChart.bottom + 34} textAnchor="middle" className="ab-plan-chart-percent">{percentage}%</text>
                </g>
              })}
            </svg>
          </div>
        </> : <EmptyState title="No organization records">Plan mix will appear when organization records are available.</EmptyState>}
      </article>
      <article className="ab-dark-chart-card">
        <header><div><h3>Highest user-cap usage</h3><p>Ranked against a 0–100% scale of each subscription’s user limit.</p></div></header>
        {loading ? <div className="ab-chart-loading" role="status">Loading directory and subscription records…</div> : usersUnavailable ? <EmptyState title="Usage data unavailable">The user directory could not be loaded, so capacity cannot be calculated.</EmptyState> : usage.length ? <>
          {usersTruncated && <p className="ab-chart-note">Directory paging was incomplete; these counts may be understated.</p>}
          <div className="ab-capacity-chart-wrap">
            <svg viewBox={`0 0 ${capacityChart.width} ${capacityChartHeight}`} role="img" aria-labelledby="ab-capacity-chart-title ab-capacity-chart-description">
              <title id="ab-capacity-chart-title">Colleges with the highest user-cap usage</title>
              <desc id="ab-capacity-chart-description">A ranked horizontal bar chart comparing active users to each college’s maximum user limit, on a scale from zero to one hundred percent.</desc>
              {capacityTicks.map(tick => {
                const x = capacityChart.left + capacityPlotWidth * tick / 100
                return <g key={tick}><line x1={x} x2={x} y1={capacityChart.top - 10} y2={capacityPlotBottom} className="ab-snapshot-gridline" /><text x={x} y={capacityPlotBottom + 19} textAnchor="middle" className="ab-snapshot-axis-label">{tick}%</text></g>
              })}
              {usage.map((account, index) => {
                const centerY = capacityChart.top + capacityChart.rowHeight * (index + 0.5)
                const percentage = account.usagePercentage
                const limit = Number(account.subscription.maximumUsers)
                const displayName = account.name.length > 24 ? `${account.name.slice(0, 23)}…` : account.name
                return <g key={account.id}>
                  <title>{`${account.name}: ${account.activeUserCount} of ${limit} active users (${percentage}%)`}</title>
                  <text x={capacityChart.left - 12} y={centerY + 4} textAnchor="end" className="ab-capacity-chart-label">{displayName}</text>
                  <rect x={capacityChart.left} y={centerY - 5} width={capacityPlotWidth} height="10" rx="5" fill="var(--surface-soft)" />
                  <rect x={capacityChart.left} y={centerY - 5} width={Math.max(capacityPlotWidth * percentage / 100, 2)} height="10" rx="5" fill={percentage >= 90 ? 'var(--ab-chart-expired)' : 'var(--ab-chart-active)'} />
                  <text x={capacityChart.width - capacityChart.right + 12} y={centerY + 4} className="ab-capacity-chart-value">{account.activeUserCount}/{limit} · {percentage}%</text>
                </g>
              })}
            </svg>
          </div>
        </> : <EmptyState title="No configured user caps">A capacity graph needs a subscription maximum-user limit and directory user data.</EmptyState>}
      </article>
  </div>
}

function AccountDetails({ account, onClose, onManage, usersUnavailable }) {
  const [profile, setProfile] = useState(null)
  const [failed, setFailed] = useState(false)
  const { subscription, admin } = account

  useEffect(() => {
    let current = true
    getCollegeById(account.id).then(response => {
      if (!current) return
      const record = unwrapCollegeRecord(response?.data ?? response)
      const id = record?.collegeId ?? record?.CollegeId ?? record?.id
      if (!record || (id != null && String(id) !== String(account.id))) {
        setFailed(true)
        return
      }
      setProfile(record)
    }).catch(() => { if (current) setFailed(true) })
    return () => { current = false }
  }, [account.id])

  const college = { ...account.source, ...profile }
  const contact = college.contactDetails || college.contactInfo || college
  const address = college.addressDetails || college.addressInfo || college
  const location = [address.addressLine1 || address.address, address.addressLine2, address.city,
    address.district, address.state, address.pincode || address.pinCode].filter(Boolean).join(', ')

  return createPortal(<ViewDialog title="College details" className="ab-account-dialog"
    onClose={onClose} showExport={false} maxWidth="860px"
    footerActions={<button type="button" className="erp-btn erp-btn--primary" onClick={onManage}>
      Manage subscription <FiArrowUpRight aria-hidden="true" />
    </button>}>
    <div className="ab-account-content">
      <section className="ab-detail-section">
        <div className="ab-account-heading">
          <CollegeLogo account={account} size="large" />
          <div><h3>{college.collegeName || account.name}</h3><span>{college.collegeCode || account.code || 'No college code'}</span></div>
          <StatusBadge value={subscription?.status || 'No subscription'} />
        </div>
        {!profile && <p role="status">{failed ? 'Full profile unavailable. Showing directory details.' : 'Loading college profile...'}</p>}
        <dl className="ab-detail-grid">
          <Detail label="College email" value={contact.email || contact.collegeEmail || account.email} />
          <Detail label="Contact number" value={contact.contactNumber || contact.phoneNumber || contact.phone || contact.mobile || account.phone} />
          <Detail label="Assigned administrator" value={admin?.name || (usersUnavailable ? 'Unavailable' : 'Not assigned')} />
          <Detail label="Administrator email" value={admin?.email} />
          <Detail label="Address" value={location} />
          <Detail label="Website" value={contact.website || college.website} />
        </dl>
      </section>
      <section className="ab-detail-section">
        <h3>Subscription and usage</h3>
        {subscription ? <dl className="ab-detail-grid">
          <Detail label="Plan" value={subscription.planName} />
          <Detail label="Billing cycle" value={subscription.billingCycle} />
          <Detail label="Price" value={money(subscription.price)} />
          <Detail label="Active users / limit" value={(usersUnavailable ? 'Unavailable' : account.activeUserCount) + ' / ' + (subscription.maximumUsers ?? 'Not set')} />
          <Detail label="Start date" value={dateLabel(subscription.startDate)} />
          <Detail label="End date" value={dateLabel(subscription.endDate)} />
        </dl> : <p>No subscription is linked to this college.</p>}
      </section>
      {account.subscriptionHistory.length > 0 && <details className="ab-detail-section ab-account-history">
        <summary>Subscription history ({account.subscriptionHistory.length})</summary>
        <div className="ab-history-list">{account.subscriptionHistory.map((item, index) =>
          <article key={item.subscriptionId ?? item.SubscriptionId ?? item.id ?? index}>
            <span className="ab-history-list__dot" aria-hidden="true" />
            <div><strong>{item.planName}</strong><small>{dateLabel(item.startDate)} &ndash; {dateLabel(item.endDate)} &middot; {item.billingCycle || 'Cycle not set'}</small></div>
            <StatusBadge value={item.status} />
          </article>)}</div>
      </details>}
    </div>
  </ViewDialog>, document.body)
}

function Detail({ label, value }) {
  return <div className="ab-detail"><dt>{label}</dt><dd>{value || 'Not available'}</dd></div>
}

function ReportSummaryStrip({ accounts, usersUnavailable }) {
  const activeOrTrial = accounts.filter(a => ['Active', 'Trial'].includes(a.subscription?.status)).length
  const attention = accounts.filter(a => ['Expired', 'Cancelled'].includes(a.subscription?.status) || (a.daysRemaining != null && a.daysRemaining <= 30)).length
  const totalUsers = accounts.reduce((sum, a) => sum + (Number(a.activeUserCount) || 0), 0)
  const totalLimit = accounts.reduce((sum, a) => sum + (Number(a.subscription?.maximumUsers) || 0), 0)
  const utilization = !usersUnavailable && totalLimit > 0 ? `${Math.round((totalUsers / totalLimit) * 100)}%` : 'Unavailable'
  return <div className="ab-report-kpis">
    <article><span>In report scope</span><strong>{accounts.length}</strong><small>Filtered organizations</small></article>
    <article><span>Active &amp; trial</span><strong>{activeOrTrial}</strong><small>Current plans</small></article>
    <article><span>Needs attention</span><strong>{attention}</strong><small>Expired, cancelled, or ≤30d</small></article>
    <article><span>Seat utilization</span><strong>{utilization}</strong><small>{usersUnavailable ? 'Users unavailable' : `${totalUsers} / ${totalLimit} seats`}</small></article>
  </div>
}

function PlanBreakdownReport({ accounts, usersUnavailable, loading }) {
  if (loading) return <div className="ab-empty"><p>Generating plan breakdown…</p></div>
  if (!accounts.length) return <EmptyState icon={FiSearch} title="No matching organizations">Adjust filters to generate a report.</EmptyState>
  const groups = new Map()
  accounts.forEach(account => {
    const plan = account.subscription?.planName || 'No subscription'
    const cycle = account.subscription?.billingCycle || '—'
    const key = `${plan}::${cycle}`
    const row = groups.get(key) || { key, plan, cycle, total: 0, active: 0, trial: 0, attention: 0, users: 0, limit: 0 }
    row.total += 1
    const status = account.subscription?.status
    if (status === 'Active') row.active += 1
    else if (status === 'Trial') row.trial += 1
    else if (status === 'Expired' || status === 'Cancelled') row.attention += 1
    row.users += Number(account.activeUserCount) || 0
    row.limit += Number(account.subscription?.maximumUsers) || 0
    groups.set(key, row)
  })
  const rows = [...groups.values()].sort((a, b) => b.total - a.total || a.plan.localeCompare(b.plan))
  return <div className="ab-table-scroll" role="region" aria-label="Plan breakdown report" tabIndex={0}>
    <table className="ab-table">
      <thead><tr><th>Plan</th><th>Billing cycle</th><th>Colleges</th><th>Active</th><th>Trial</th><th>Expired / Cancelled</th><th>Active users</th><th>Seat limit</th><th>Utilization</th></tr></thead>
      <tbody>{rows.map(row => {
        const pct = !usersUnavailable && row.limit > 0 ? `${Math.round((row.users / row.limit) * 100)}%` : '—'
        return <tr key={row.key}>
          <td><strong>{row.plan}</strong></td>
          <td>{row.cycle}</td>
          <td><strong>{row.total}</strong></td>
          <td>{row.active}</td>
          <td>{row.trial}</td>
          <td>{row.attention}</td>
          <td>{usersUnavailable ? 'Unavailable' : row.users}</td>
          <td>{row.limit || '—'}</td>
          <td>{pct}</td>
        </tr>
      })}</tbody>
    </table>
  </div>
}

function AccountsTable({ accounts, onOpen, page, setPage, loading, usersUnavailable = false, emptyMessage = 'No college accounts match these filters.' }) {
  const pageCount = Math.max(1, Math.ceil(accounts.length / PAGE_SIZE))
  const rows = accounts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  useEffect(() => { if (page > pageCount) setPage(pageCount) }, [page, pageCount, setPage])

  return <>
    <div className="ab-table-scroll" role="region" aria-label="College accounts table" tabIndex={0}>
      <table className="ab-table">
        <thead><tr>
          <th>College</th><th>Code</th><th>Assigned admin</th><th>Plan</th><th>Renewal</th><th>Status</th><th>Usage</th><th>Actions</th>
        </tr></thead>
        <tbody>{rows.map(account => <tr key={account.id}>
          <td><button type="button" className="ab-college-cell" aria-haspopup="dialog" onClick={() => onOpen(account)}><CollegeLogo account={account} /><span><strong>{account.name}</strong><small>{account.email || 'College details'}</small></span></button></td>
          <td>{account.code || '—'}</td>
          <td>{account.admin ? <><strong>{account.admin.name}</strong><small>{account.admin.email || 'Email not available'}</small></> : <span className="ab-muted">Not assigned</span>}</td>
          <td>{account.subscription ? <><strong>{account.subscription.planName || 'Plan not named'}</strong><small>{account.subscription.billingCycle || 'Cycle not set'}</small></> : <span className="ab-muted">No plan</span>}</td>
          <td>{account.subscription ? <><strong>{dateLabel(account.subscription.endDate)}</strong><small className={account.daysRemaining != null && account.daysRemaining <= 7 ? 'ab-days--urgent' : ''}>{daysLabel(account.daysRemaining)}</small></> : <span className="ab-muted">Not set</span>}</td>
          <td><StatusBadge value={account.subscription?.status || 'No subscription'} /></td>
          <td>{usersUnavailable || account.usagePercentage == null ? <span className="ab-muted">{usersUnavailable ? 'Unavailable' : '—'}</span> : <div className="ab-usage-cell"><span>{account.usagePercentage}%</span><i><b style={{ width: `${account.usagePercentage}%` }} /></i><small>{account.activeUserCount} / {account.subscription.maximumUsers}</small></div>}</td>
          <td><button type="button" className="ab-button ab-view-details" aria-haspopup="dialog" aria-label={'View details for ' + account.name} onClick={() => onOpen(account)}><FiEye aria-hidden="true" /> View details</button></td>
        </tr>)}</tbody>
      </table>
      {loading && <div className="ab-table-loading" role="status"><span /> Loading account records…</div>}
      {!loading && !rows.length && <EmptyState icon={FiSearch} title="No results">{emptyMessage}</EmptyState>}
    </div>
    <footer className="ab-pagination"><span>{accounts.length ? `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, accounts.length)} of ${accounts.length}` : 'No records'}</span><div>
      <button type="button" className="ab-button ab-button--quiet" disabled={page <= 1} onClick={() => setPage(value => value - 1)}><FiChevronLeft /> Previous</button><span>Page {page} of {pageCount}</span><button type="button" className="ab-button ab-button--quiet" disabled={page >= pageCount} onClick={() => setPage(value => value + 1)}>Next <FiChevronRight /></button>
    </div></footer>
  </>
}

export default function AccountsBilling() {
  const navigate = useNavigate()
  const { access, canView, loading: accessLoading } = useScreenAccess()
  const isSuperAdmin = access?.isSuperAdmin === true
  const permitted = isSuperAdmin && canView('/accounts-billing')
  const [organizations, setOrganizations] = useState([])
  const [subscriptions, setSubscriptions] = useState([])
  const [users, setUsers] = useState([])
  const [usersUnavailable, setUsersUnavailable] = useState(false)
  const [usersTruncated, setUsersTruncated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [activeTab, setActiveTab] = useState('overview')
  const [renewalsSeen, setRenewalsSeen] = useState(false)
  const [selectedAccount, setSelectedAccount] = useState(null)
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [lastRefreshed, setLastRefreshed] = useState(null)
  const [page, setPage] = useState(1)
  const [reportPeriod, setReportPeriod] = useState('month')

  useEffect(() => {
    if (!permitted) return undefined
    let active = true
    Promise.allSettled([getColleges(), subscriptionsApi.list(), loadUsers()]).then(results => {
      if (!active) return
      const [organizationResult, subscriptionResult, userResult] = results
      if (organizationResult.status === 'fulfilled') {
        const rows = listFrom(organizationResult.value).map(unwrapCollegeRecord)
        setOrganizations(rows)
      } else {
        setError(organizationResult.reason?.message || 'College accounts could not be loaded.')
      }
      if (subscriptionResult.status === 'fulfilled') setSubscriptions(subscriptionResult.value)
      else setError(current => [current, subscriptionResult.reason?.message || 'Subscriptions could not be loaded.'].filter(Boolean).join(' '))
      if (userResult.status === 'fulfilled') {
        setUsers(userResult.value.users)
        setUsersTruncated(userResult.value.truncated)
        setUsersUnavailable(false)
      } else {
        setUsers([])
        setUsersTruncated(false)
        setUsersUnavailable(true)
      }
    }).finally(() => { if (active) { setLoading(false); setLastRefreshed(new Date()) } })
    return () => { active = false }
  }, [permitted, refreshKey])

  const accounts = useMemo(() => buildBillingAccounts(organizations, subscriptions, users), [organizations, subscriptions, users])
  const summary = useMemo(() => summarizeBillingAccounts(accounts), [accounts])
  const visibleAccounts = useMemo(() => filterBillingAccounts(accounts, filters), [accounts, filters])
  const plans = useMemo(() => [...new Set(accounts.map(account => account.subscription?.planName).filter(Boolean))].sort(), [accounts])
  const cycles = useMemo(() => [...new Set(accounts.map(account => account.subscription?.billingCycle).filter(Boolean))].sort(), [accounts])
  const statusCounts = useMemo(() => {
    const counts = new Map()
    accounts.forEach(account => {
      const status = account.subscription?.status || 'No subscription'
      counts.set(status, (counts.get(status) || 0) + 1)
    })
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [accounts])
  const renewalAccounts = useMemo(() => accounts.filter(account => {
    const status = account.subscription?.status?.toLowerCase()
    return status === 'expired' || ['active', 'trial'].includes(status) && account.daysRemaining != null && account.daysRemaining >= 0 && account.daysRemaining <= 30
  }).sort((a, b) => (a.daysRemaining ?? 0) - (b.daysRemaining ?? 0)), [accounts])

  const setFilter = (name, value) => {
    setPage(1)
    setFilters(current => ({ ...current, [name]: value }))
  }
  const clearFilters = () => { setPage(1); setFilters(DEFAULT_FILTERS) }
  const refresh = () => {
    setLoading(true)
    setError('')
    setRefreshKey(value => value + 1)
  }
  const openAccount = account => setSelectedAccount(account)
  const goManageSubscription = () => navigate('/subscriptions')
  const exportReport = async () => {
    if (!visibleAccounts.length) return
    const columns = [
      { label: 'College', spreadsheetWidth: 28, value: account => account.name },
      { label: 'College Code', spreadsheetWidth: 14, value: account => account.code },
      { label: 'Administrator', spreadsheetWidth: 22, value: account => account.admin?.name || 'Not assigned' },
      { label: 'Admin Email', spreadsheetWidth: 28, value: account => account.admin?.email || '' },
      { label: 'Plan', spreadsheetWidth: 18, value: account => account.subscription?.planName || 'No subscription' },
      { label: 'Billing Cycle', spreadsheetWidth: 14, value: account => account.subscription?.billingCycle || '' },
      { label: 'Subscription Start', spreadsheetWidth: 18, value: account => account.subscription?.startDate ? dateLabel(account.subscription.startDate) : '' },
      { label: 'Expiry', spreadsheetWidth: 18, value: account => account.subscription?.endDate ? dateLabel(account.subscription.endDate) : '' },
      { label: 'Days Remaining', spreadsheetWidth: 16, value: account => account.subscription ? (account.daysRemaining ?? '') : '' },
      { label: 'Status', spreadsheetWidth: 16, value: account => account.subscription?.status || 'No subscription' },
      { label: 'Active Users', spreadsheetWidth: 14, value: account => usersUnavailable ? 'Unavailable' : account.activeUserCount },
      { label: 'User Limit', spreadsheetWidth: 14, value: account => account.subscription?.maximumUsers ?? '' },
      { label: 'Usage Percentage', spreadsheetWidth: 18, value: account => usersUnavailable || account.usagePercentage == null ? 'Unavailable' : `${account.usagePercentage}%` },
      { label: 'Payment Status', spreadsheetWidth: 16, value: () => 'Not tracked' },
    ]
    await exportToXlsx({
      rows: visibleAccounts,
      columns,
      filename: `accounts-billing-${new Date().toISOString().slice(0, 10)}`,
      title: 'Accounts & Billing',
    })
  }

  const showLoading = accessLoading || permitted && loading
  return <DashboardLayout>
    <main className="accounts-billing">
      <PageHeader title="Accounts & Billing" />

      {!accessLoading && !permitted && <section className="ab-alert ab-alert--error" role="alert">This platform dashboard is available to verified Super Admins only.</section>}
      {error && <section className="ab-alert ab-alert--error" role="alert"><FiAlertCircle />{error}<button type="button" className="ab-alert__action" onClick={refresh}>Retry</button></section>}
      {permitted && usersUnavailable && <section className="ab-alert" role="status"><FiAlertCircle />User directory data is unavailable. Administrator and usage counts are incomplete; organization and subscription records remain available.</section>}
      {permitted && usersTruncated && <section className="ab-alert" role="status"><FiAlertCircle />The user directory reached its paging safety limit. Usage totals may be incomplete.</section>}

      {permitted && <>
        <nav className="ab-tabs" aria-label="Accounts and billing sections" role="tablist">
          {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={activeTab === id} className={activeTab === id ? 'is-active' : ''} onClick={() => { setActiveTab(id); setPage(1); if (id === 'renewals') setRenewalsSeen(true) }}>{label}{id === 'renewals' && !renewalsSeen && renewalAccounts.length > 0 && <span>{renewalAccounts.length}</span>}</button>)}
        </nav>

        {activeTab === 'overview' && <>
          <section className="ab-portfolio-dashboard" aria-labelledby="ab-portfolio-title">
            <header className="ab-portfolio-header">
              <div><span className="ab-portfolio-eyebrow">ACCOUNTS & BILLING</span><h2 id="ab-portfolio-title">Portfolio overview</h2><p>Live organization, subscription, and capacity snapshot.</p></div>
              <div className="ab-portfolio-controls">
                <label><span>Revenue period</span><select className="ab-dark-select" value={reportPeriod} onChange={event => setReportPeriod(event.target.value)}><option value="month">This month</option><option value="quarter">This quarter</option><option value="year">This year</option></select></label>
                <div><small>{lastRefreshed ? `Updated ${lastRefreshed.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : 'Loading data'}</small><button type="button" className="ab-dashboard-export" onClick={exportReport}><FiDownload /> Export</button></div>
              </div>
            </header>
            <div className="ab-dashboard-primary-grid">
              <SnapshotCharts summary={summary} loading={showLoading && !accounts.length} />
              <SubscriptionDonut statusCounts={statusCounts} totalAccounts={accounts.length} loading={showLoading && !accounts.length} />
            </div>
            <AnalyticsCharts accounts={accounts} usersUnavailable={usersUnavailable} usersTruncated={usersTruncated} loading={showLoading && !accounts.length} />
          </section>
          <div className="ab-overview-grid">
            <section className="ab-card">
              <div className="ab-card__heading"><div><h2>Renewal alerts</h2><p>Expired and active subscriptions expiring within 30 days.</p></div><FiCalendar aria-hidden="true" /></div>
              {renewalAccounts.length ? <div className="ab-renewal-list">{renewalAccounts.slice(0, 5).map(account => <button type="button" key={account.id} onClick={() => openAccount(account)}><CollegeLogo account={account} /><span><strong>{account.name}</strong><small>{account.subscription?.planName || 'No plan'} · {dateLabel(account.subscription?.endDate)}</small></span><b className={account.daysRemaining < 0 ? 'is-overdue' : ''}>{daysLabel(account.daysRemaining)}</b></button>)}</div> : <EmptyState icon={FiCheckCircle} title="No renewals need attention">No active plan expires within the next 30 days.</EmptyState>}
              <div className="ab-info-strip"><FiAlertCircle />Grace periods, reminders, and renewal confirmation are not available in the connected billing API.</div>
            </section>
          </div>
        </>}

        {activeTab === 'accounts' && <section className="ab-card ab-card--directory">
          <div className="ab-card__heading"><div><h2>College accounts</h2><p>Search and compare organization plans, renewals, and user limits.</p></div><span className="ab-count">{visibleAccounts.length} accounts</span></div>
          <TableControls filters={filters} setFilter={setFilter} rows={visibleAccounts} loading={showLoading} filtersOpen={filtersOpen} onToggleFilters={() => setFiltersOpen(value => !value)} activeFilterCount={activeDropdownFilterCount(filters)} filterPanelId="ab-account-filter-panel" />
          {filtersOpen && <div className="ab-filter-panel" id="ab-account-filter-panel" role="region" aria-label="College account filters"><FilterPanelHeader activeCount={activeDropdownFilterCount(filters)} onClear={clearFilters} /><FilterBar filters={filters} setFilter={setFilter} accounts={accounts} plans={plans} cycles={cycles} oneLine /></div>}
          <AccountsTable accounts={visibleAccounts} onOpen={openAccount} page={page} setPage={setPage} loading={showLoading} usersUnavailable={usersUnavailable} />
        </section>}

        {activeTab === 'renewals' && <section className="ab-card">
          <div className="ab-card__heading"><div><h2>Renewals</h2><p>Renewal attention is derived from the subscription end date.</p></div><span className="ab-count">{renewalAccounts.length} to review</span></div>
          <div className="ab-info-strip ab-info-strip--wide"><FiAlertCircle />No grace-period field or reminder / renewal workflow is connected. No subscription is renewed or charged automatically. Use Manage subscriptions for existing plan configuration.</div>
          <AccountsTable accounts={renewalAccounts} onOpen={openAccount} page={page} setPage={setPage} loading={showLoading} usersUnavailable={usersUnavailable} emptyMessage="No upcoming or expired subscriptions need review." />
        </section>}

        {activeTab === 'payments' && <section className="ab-card">
          <div className="ab-card__heading"><div><h2>Payments & invoices</h2><p>Financial records require a connected billing ledger.</p></div></div>
          <EmptyState icon={FiFileText} title="No payment or invoice records are connected">The backend currently provides subscription plan records only. Invoice numbers, payment status, amounts paid, balances, transaction references, tax, and downloadable invoices are unavailable.</EmptyState>
        </section>}

        {activeTab === 'reports' && <section className="ab-card ab-card--directory">
          <div className="ab-card__heading"><div><h2>Accounts report</h2><p>Plan-wise subscription summary and filtered exports across connected organizations.</p></div><span className="ab-count">{visibleAccounts.length} accounts in scope</span></div>
          <div className="ab-report-controls"><label><span>Revenue period</span><select value={reportPeriod} onChange={event => setReportPeriod(event.target.value)}><option value="month">This month</option><option value="quarter">This quarter</option><option value="year">This year</option></select></label><p><FiAlertCircle />Revenue for {reportPeriod === 'month' ? 'this month' : reportPeriod === 'quarter' ? 'this quarter' : 'this year'} is unavailable because payment records are not connected.</p></div>
          <ReportSummaryStrip accounts={visibleAccounts} usersUnavailable={usersUnavailable} />
          <TableControls filters={filters} setFilter={setFilter} rows={visibleAccounts} loading={showLoading} filtersOpen={filtersOpen} onToggleFilters={() => setFiltersOpen(value => !value)} activeFilterCount={activeDropdownFilterCount(filters)} filterPanelId="ab-report-filter-panel" />
          {filtersOpen && <div className="ab-filter-panel" id="ab-report-filter-panel" role="region" aria-label="College account filters"><FilterPanelHeader activeCount={activeDropdownFilterCount(filters)} onClear={clearFilters} /><FilterBar filters={filters} setFilter={setFilter} accounts={accounts} plans={plans} cycles={cycles} oneLine /></div>}
          <PlanBreakdownReport accounts={visibleAccounts} usersUnavailable={usersUnavailable} loading={showLoading} />
        </section>}

        {activeTab === 'audit' && <section className="ab-card">
          <div className="ab-card__heading"><div><h2>Audit history</h2><p>Subscription and billing changes should be read from a server audit trail.</p></div></div>
          <EmptyState icon={FiClock} title="No billing audit history API is connected">Subscription mutations are handled in the existing Subscriptions module, but its audit records are not exposed to this dashboard.</EmptyState>
        </section>}
      </>}

      {selectedAccount && <AccountDetails key={selectedAccount.id} account={selectedAccount} onClose={() => setSelectedAccount(null)} onManage={goManageSubscription} usersUnavailable={usersUnavailable} />}
    </main>
  </DashboardLayout>
}

function activeDropdownFilterCount(filters) {
  return Object.keys(DEFAULT_FILTERS).filter(key => key !== 'search' && filters[key] !== DEFAULT_FILTERS[key]).length
}

function TableControls({ filters, setFilter, rows, loading, filtersOpen, onToggleFilters, activeFilterCount, filterPanelId }) {
  return <div className="ab-table-toolbar">
    <label className="ab-table-search"><FiSearch aria-hidden="true" /><span className="ab-sr-only">Search accounts</span><input value={filters.search} onChange={event => setFilter('search', event.target.value)} placeholder="Search college, code, admin, or plan" />{filters.search && <button type="button" className="ab-table-search__clear" onClick={() => setFilter('search', '')} aria-label="Clear search"><FiX /></button>}</label>
    <div className="ab-table-toolbar__actions">
      <ExportMenu rows={rows} columns={ACCOUNT_EXPORT_COLUMNS} title="College Accounts" filename="college-accounts" loading={loading} scope="Current filtered results" reportType="Excel" onDownload={rows.length ? exportToXlsx : undefined} includeCsv printLandscape />
      <button type="button" className={`ab-filters-btn ${filtersOpen ? 'is-active' : ''} ${activeFilterCount > 0 ? 'has-active' : ''}`} onClick={onToggleFilters} aria-expanded={filtersOpen} aria-controls={filterPanelId}>
        <FiFilter aria-hidden="true" /><span>Filters</span>{activeFilterCount > 0 && <span className="ab-filter-count">{activeFilterCount}</span>}<FiChevronDown className={`ab-filter-chevron ${filtersOpen ? 'is-rotated' : ''}`} aria-hidden="true" />
      </button>
    </div>
  </div>
}

function FilterPanelHeader({ activeCount, onClear }) {
  return <div className="ab-filter-panel__header">
    <div><FiFilter aria-hidden="true" /><strong>College account filters</strong>{activeCount > 0 && <span>{activeCount} active</span>}</div>
    {activeCount > 0 && <button type="button" onClick={onClear}><FiX aria-hidden="true" /> Reset filters</button>}
  </div>
}

function FilterBar({ filters, setFilter, accounts, plans, cycles, oneLine = false }) {
  return <div className={`ab-filters ${oneLine ? 'ab-filters--one-line' : ''}`}>
    <label><span>College</span><select value={filters.college} onChange={event => setFilter('college', event.target.value)}><option value="all">All colleges</option>{accounts.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
    <label><span>Plan</span><select value={filters.plan} onChange={event => setFilter('plan', event.target.value)}><option value="all">All plans</option>{plans.map(plan => <option key={plan}>{plan}</option>)}</select></label>
    <label><span>Status</span><select value={filters.status} onChange={event => setFilter('status', event.target.value)}><option value="all">All statuses</option>{['Active', 'Trial', 'Scheduled', 'Expired', 'Suspended', 'Cancelled', 'No subscription'].map(status => <option key={status}>{status}</option>)}</select></label>
    <label><span>Expiry</span><select value={filters.expiry} onChange={event => setFilter('expiry', event.target.value)}><option value="all">Any expiry</option><option value="7">Within 7 days</option><option value="30">Within 30 days</option><option value="expired">Expired</option><option value="no-plan">No subscription</option></select></label>
    <label><span>Cycle</span><select value={filters.cycle} onChange={event => setFilter('cycle', event.target.value)}><option value="all">All cycles</option>{cycles.map(cycle => <option key={cycle}>{cycle}</option>)}</select></label>
    <label><span>Sort by</span><select value={filters.sort} onChange={event => setFilter('sort', event.target.value)}><option value="name">College name</option><option value="plan">Plan</option><option value="expiry">Expiry</option><option value="usage">Usage</option></select></label>
    <label><span>Order</span><select value={filters.direction} onChange={event => setFilter('direction', event.target.value)}><option value="asc">Ascending</option><option value="desc">Descending</option></select></label>
  </div>
}
