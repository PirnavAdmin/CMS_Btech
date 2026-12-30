import { useEffect, useState } from 'react'
import { FiAlertCircle, FiRefreshCw } from 'react-icons/fi'
import { staffDashboardApi } from './staffDashboardApi.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
import './staff-dashboard-data.css'

const labelFor = value => String(value).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, letter => letter.toUpperCase())
const displayValue = value => {
  if (value == null) return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function ResponseContent({ value, depth = 0 }) {
  if (value == null || value === '') return <p className="sd-api-empty">No dashboard information is available.</p>
  if (Array.isArray(value)) {
    if (!value.length) return <p className="sd-api-empty">No records returned.</p>
    if (value.every(item => item == null || ['string', 'number', 'boolean'].includes(typeof item))) {
      return <ul className="sd-api-values">{value.map((item, index) => <li key={index}>{displayValue(item)}</li>)}</ul>
    }
    return <div className="sd-api-records">{value.map((item, index) => <article className="sd-api-record" key={item?.id ?? item?.key ?? index}><strong>{item?.title || item?.name || item?.label || `Record ${index + 1}`}</strong><ResponseContent value={item} depth={depth + 1} /></article>)}</div>
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value)
    if (!entries.length) return <p className="sd-api-empty">No dashboard information is available.</p>
    const metrics = entries.filter(([, item]) => ['number', 'string', 'boolean'].includes(typeof item) || item === null)
    const groups = entries.filter(([, item]) => item && typeof item === 'object')
    return <>
      {metrics.length > 0 && <dl className="sd-api-fields">{metrics.map(([key, item]) => <div key={key}><dt>{labelFor(key)}</dt><dd>{displayValue(item)}</dd></div>)}</dl>}
      {groups.map(([key, item]) => <section className="sd-api-group" key={key}><h4>{labelFor(key)}</h4><ResponseContent value={item} depth={depth + 1} /></section>)}
    </>
  }
  return <p className="sd-api-value">{displayValue(value)}</p>
}

export default function StaffDashboardData() {
  const [state, setState] = useState({ status: 'loading', data: null, error: null, errorStatus: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    setState({ status: 'loading', data: null, error: null, errorStatus: null })
    if (isPortalPreview()) {
      setState({ status: 'success', data: { attendance: { presentDays: 19, lateDays: 1, leaveDays: 2 }, payroll: { latestNetPay: 50100, payrollMonth: 'Previous month' }, pendingTasks: [{ id: 'preview-task-1', title: 'Review laboratory inventory', status: 'In Progress', dueDate: 'This week' }, { id: 'preview-task-2', title: 'Submit monthly finance summary', status: 'Pending', dueDate: 'This month' }], upcomingEvents: [{ id: 'preview-event-1', title: 'Department planning meeting', date: 'Next week' }] }, error: null, errorStatus: null })
      return () => { active = false }
    }
    staffDashboardApi.getDashboard()
      .then(data => { if (active) setState({ status: 'success', data, error: null, errorStatus: null }) })
      .catch(error => {
        if (!active) return
        const status = error?.status
        const message = status === 401
          ? 'Your session has expired. Sign in again to view staff dashboard data.'
          : status === 403
            ? 'You do not have permission to view this staff dashboard.'
            : status === 404
              ? 'The staff dashboard endpoint was not found. Confirm that this route is deployed by the backend.'
              : status >= 500
                ? 'The staff dashboard service returned a server error. Check the backend logs for this request.'
                : !status
                  ? 'The staff dashboard service could not be reached. Check the API base URL and development proxy.'
            : error?.message || 'Staff dashboard information could not be loaded.'
        setState({ status: 'error', data: null, error: message, errorStatus: status || null })
      })
    return () => { active = false }
  }, [attempt])

  const empty = state.status === 'success' && (state.data == null || (typeof state.data === 'object' && !Array.isArray(state.data) && Object.keys(state.data).length === 0))
  return <section className="sd-api-panel" aria-labelledby="staff-dashboard-api-title">
    <header><div><p className="sd-api-eyebrow">{isPortalPreview() ? 'SAMPLE STAFF DATA' : 'LIVE STAFF DATA'}</p><h2 id="staff-dashboard-api-title">Staff dashboard overview</h2></div>{state.status === 'error' && <button type="button" onClick={() => setAttempt(value => value + 1)}><FiRefreshCw aria-hidden="true" /> Retry</button>}</header>
    {state.status === 'loading' && <p className="sd-api-feedback" role="status">Loading staff dashboard information…</p>}
    {state.status === 'error' && <div className="sd-api-feedback is-error" role="alert"><FiAlertCircle aria-hidden="true" /><span>{state.error}{state.errorStatus ? ` (HTTP ${state.errorStatus})` : ''}</span></div>}
    {empty && <p className="sd-api-feedback" role="status">The staff dashboard API returned no data.</p>}
    {state.status === 'success' && !empty && <ResponseContent value={state.data} />}
  </section>
}
