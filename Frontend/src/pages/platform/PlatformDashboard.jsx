import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity, ArrowRight, ArrowUpRight, Building2, CalendarClock, CircleAlert,
  CreditCard, ClipboardList, RefreshCw, Settings2, ShieldCheck, WalletCards,
} from 'lucide-react'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import { PLATFORM_WORKSPACE_ENTRIES } from '../../config/sidebarNavigation.js'
import { DASHBOARD_SOURCES, dateLabel, demoTrend, recentDemoRequests, statusKey, summarizeSubscriptions } from './platformDashboardData.js'
import './PlatformDashboard.css'

const number = new Intl.NumberFormat('en-IN')
const updatedTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
const workspaceCopy = {
  colleges: { icon: Building2, tone: 'green', description: 'Manage organization profiles' },
  demo_requests: { icon: ClipboardList, tone: 'blue', description: 'Review incoming enquiries' },
  subscriptions: { icon: WalletCards, tone: 'violet', description: 'Manage plans and renewals' },
  accounts_billing: { icon: CreditCard, tone: 'amber', description: 'Review accounts and billing' },
  roles_permissions: { icon: ShieldCheck, tone: 'green', description: 'Configure administrator access' },
  platform_settings: { icon: Settings2, tone: 'violet', description: 'Update the platform logo and demo email' },
}

function usePlatformData(workspaces) {
  const [revision, setRevision] = useState(0)
  const [results, setResults] = useState({})

  useEffect(() => {
    let current = true
    for (const key of workspaces.split(',').filter(Boolean)) {
      const commit = result => {
        if (current) setResults(previous => ({ ...previous, [key]: { ...result, revision } }))
      }
      DASHBOARD_SOURCES[key].load().then(
        rows => commit({ rows, loadedAt: new Date() }),
        () => commit({ failed: true }),
      )
    }
    return () => { current = false }
  }, [workspaces, revision])

  const sources = Object.fromEntries(workspaces.split(',').filter(Boolean).map(key => [key, {
    ...results[key], loading: results[key]?.revision !== revision,
  }]))
  const values = Object.values(sources)
  const loading = values.some(source => source.loading)
  const failures = Object.keys(sources).filter(key => sources[key].failed && !sources[key].loading)
  const loadedAt = values.reduce((latest, source) => source.loadedAt > latest ? source.loadedAt : latest, 0)
  return { sources, loading, failures, loadedAt, refresh: () => setRevision(current => current + 1) }
}

function Metric({ icon: Icon, tone, label, source, value, detail, to }) {
  const displayValue = source.rows ? number.format(value) : '—'
  const description = source.rows ? detail : source.loading ? 'Loading records…' : 'Data unavailable'
  return <Link className="pd-metric pd-surface" to={to} aria-label={`${label} ${displayValue} ${description}`}>
    <span className="pd-metric__top">
      <span className={`pd-icon pd-tone--${tone}`}><Icon size={19} aria-hidden="true" /></span>
      <ArrowUpRight size={17} aria-hidden="true" />
    </span>
    <span className="pd-metric__label">{label}</span>
    <strong>{displayValue}</strong>
    <small>{description}</small>
  </Link>
}

function PanelState({ source, empty }) {
  return <p className="pd-panel-state">{source.loading ? 'Loading records…' : source.failed ? 'Data unavailable.' : empty}</p>
}

function DemoChart({ source, now }) {
  const [days, setDays] = useState(30)
  const trend = demoTrend(source.rows || [], days, now)
  return <section className="pd-surface pd-panel pd-chart-panel" aria-labelledby="pd-demand-title">
    <div className="pd-panel__header">
      <div><h2 id="pd-demand-title">Demo demand</h2><p>Requests submitted through the public site</p></div>
      <select aria-label="Demo demand date range" value={days} onChange={event => setDays(Number(event.target.value))}>
        <option value={7}>Last 7 days</option>
        <option value={30}>Last 30 days</option>
        <option value={90}>Last 90 days</option>
      </select>
    </div>
    {source.rows ? <>
      <p className="pd-chart__summary"><strong>{number.format(trend.total)}</strong> {trend.total === 1 ? 'request' : 'requests'}</p>
      <div className="pd-chart">
        <div className="pd-chart__scale" aria-hidden="true">
          {[4, 3, 2, 1, 0].map(tick => <span key={tick}>{number.format(tick * trend.step)}</span>)}
        </div>
        <div className="pd-chart__body">
          <ul className="pd-chart__bars" aria-label="Demo request counts by date">
            {trend.buckets.map(({ day, label, end, count }) => {
              const description = `${label}${end ? ` to ${end}` : ''}: ${count} ${count === 1 ? 'request' : 'requests'}`
              return <li key={day} title={description}>
                <span className="pd-sr-only">{description}</span>
                <span className="pd-chart__bar" aria-hidden="true" style={{ '--pd-bar-height': `${count / (trend.step * 4) * 100}%` }} />
              </li>
            })}
          </ul>
          {!trend.total && <span className="pd-chart__empty">No requests in this period</span>}
          <div className="pd-chart__labels" aria-hidden="true">
            {trend.buckets.map(({ day, label }) => <span key={day}>{label}</span>)}
          </div>
        </div>
      </div>
    </> : <PanelState source={source} />}
  </section>
}

function RenewalPanel({ source, renewals, canViewBilling }) {
  return <section className="pd-surface pd-panel" aria-labelledby="pd-renewals-title">
    <div className="pd-panel__header">
      <div><h2 id="pd-renewals-title">Upcoming renewals</h2><p>Active plans and trials ending in 30 days</p></div>
      <span className="pd-icon pd-tone--amber"><CalendarClock size={19} aria-hidden="true" /></span>
    </div>
    {source.rows && renewals.length > 0 ? <ul className="pd-rows">
      {renewals.slice(0, 4).map(row => <li key={row.subscriptionId}>
        <div><strong>{row.organizationName || 'Organization'}</strong><small>{row.planName} · {dateLabel(row.endDate)}</small></div>
        <span className="pd-badge pd-tone--amber">{row.daysLeft === 0 ? 'Today' : `${row.daysLeft}d left`}</span>
      </li>)}
    </ul> : <PanelState source={source} empty="No renewals due in the next 30 days." />}
    <Link className="pd-text-link" to={canViewBilling ? '/accounts-billing' : '/subscriptions'}>{canViewBilling ? 'Open Accounts & Billing' : 'Open Subscriptions'} <ArrowRight size={15} aria-hidden="true" /></Link>
  </section>
}

function DemoActivity({ source }) {
  const rows = recentDemoRequests(source.rows || [])
  return <section className="pd-surface pd-panel" aria-labelledby="pd-activity-title">
    <div className="pd-panel__header">
      <div><h2 id="pd-activity-title">Recent demo requests</h2><p>Latest organization enquiries</p></div>
      <Link className="pd-text-link" to="/demo-requests">View all <ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
    {rows.length ? <ul className="pd-rows">
      {rows.map(row => {
        const status = statusKey(row.status)
        const tone = { pending: 'amber', scheduled: 'blue', completed: 'green', contacted: 'violet' }[status]
        return <li key={row.requestId}>
          <div><strong>{row.institutionName || row.fullName || 'Demo request'}</strong><small>{[row.city, row.state, dateLabel(row.createdAt)].filter(Boolean).join(' · ')}</small></div>
          <span className={`pd-badge ${tone ? `pd-tone--${tone}` : ''}`}>{status.replaceAll('_', ' ') || 'Unknown'}</span>
        </li>
      })}
    </ul> : <PanelState source={source} empty="No demo requests have been submitted yet." />}
  </section>
}

export default function PlatformDashboard({ canView }) {
  const entries = PLATFORM_WORKSPACE_ENTRIES.filter(({ path }) => canView(path))
  const paths = new Set(entries.map(entry => entry.path))
  const workspaces = Object.keys(DASHBOARD_SOURCES).filter(key => paths.has(DASHBOARD_SOURCES[key].path)).join(',')
  const { sources, loading, failures, loadedAt, refresh } = usePlatformData(workspaces)
  const now = new Date()
  const { organizations, subscriptions, demos } = sources
  const portfolio = summarizeSubscriptions(subscriptions?.rows || [], now)
  const pendingDemos = demos?.rows?.filter(row => statusKey(row.status) === 'pending').length
  const canViewBilling = paths.has('/accounts-billing')

  return <DashboardLayout>
    <div className="platform-dashboard">
      <header className="pd-hero">
        <div className="pd-hero__copy">
          <h1>Platform Dashboard</h1>
          <p>Monitor organizations, demo demand, and subscription renewals across the platform.</p>
          {organizations && <Link className="pd-hero__link" to="/college-institution-management">Manage organizations <ArrowUpRight size={16} aria-hidden="true" /></Link>}
        </div>
        {workspaces && <div className="pd-hero__status">
          <span className="pd-hero__pulse"><Activity size={18} aria-hidden="true" /></span>
          <div role="status">
            <strong>{loading ? 'Refreshing data' : failures.length ? 'Refresh incomplete' : 'Data refreshed'}</strong>
            {loadedAt > 0 && <time dateTime={loadedAt.toISOString()}>{updatedTime.format(loadedAt)}</time>}
          </div>
          <button type="button" onClick={refresh} disabled={loading} aria-label="Refresh dashboard" title="Refresh dashboard"><RefreshCw size={17} aria-hidden="true" /></button>
        </div>}
      </header>

      {failures.length > 0 && <div className="pd-alert" role="alert"><CircleAlert size={18} aria-hidden="true" /> Could not load {failures.map(key => DASHBOARD_SOURCES[key].label.toLowerCase()).join(', ')}. Refresh dashboard data to retry.</div>}

      {workspaces && <section className="pd-metrics" aria-label="Platform metrics">
        {organizations && <Metric icon={Building2} tone="green" label="Organizations" source={organizations} value={organizations.rows?.length} detail="In the organization directory" to="/college-institution-management" />}
        {subscriptions && <Metric icon={WalletCards} tone="violet" label="Active subscriptions" source={subscriptions} value={portfolio.active} detail={`${number.format(portfolio.trials)} in trial`} to="/subscriptions" />}
        {demos && <Metric icon={ClipboardList} tone="blue" label="Pending demo requests" source={demos} value={pendingDemos} detail={`${number.format(demos.rows?.length || 0)} total requests`} to="/demo-requests" />}
        {subscriptions && <Metric icon={CalendarClock} tone="amber" label="Upcoming renewals" source={subscriptions} value={portfolio.renewals.length} detail="Due in the next 30 days" to={canViewBilling ? '/accounts-billing' : '/subscriptions'} />}
      </section>}

      {(demos || subscriptions) && <div className="pd-grid">
        {demos && <DemoChart source={demos} now={now} />}
        {subscriptions && <RenewalPanel source={subscriptions} renewals={portfolio.renewals} canViewBilling={canViewBilling} />}
      </div>}

      <div className="pd-grid">
        {demos && <DemoActivity source={demos} />}
        {entries.length > 0 && <section className="pd-surface pd-panel" aria-labelledby="pd-workspaces-title">
          <div className="pd-panel__header"><h2 id="pd-workspaces-title">Platform workspaces</h2></div>
          <div className="pd-workspaces">
            {entries.map(({ id, path, label }) => {
              const { icon: Icon, description, tone } = workspaceCopy[id]
              return <Link to={path} key={id}>
                <span className={`pd-icon pd-tone--${tone}`}><Icon size={17} aria-hidden="true" /></span>
                <span><strong>{label}</strong><small>{description}</small></span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            })}
          </div>
        </section>}
      </div>
    </div>
  </DashboardLayout>
}
