import { useEffect, useMemo, useState } from 'react'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import SearchableSelect from '../../components/SearchableSelect.jsx'
import StatusConfirmDialog from '../../components/StatusConfirmDialog.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { demoRequestsApi } from '../../api/apiEndpoints.js'
import './PlatformManagement.css'

const demoCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })
const demoToday = () => demoCalendar.format(new Date())
const pastDateMessage = 'Past dates are not allowed. Please select today or a future date.'

const dateLabel = value => {
  if (!value) return 'Not scheduled'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}
const statusLabel = value => String(value || 'Pending').replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase())

const statusOptions = [
  'All statuses',
  ...['PENDING', 'ACCEPTED', 'CONTACTED', 'SCHEDULED', 'COMPLETED', 'REJECTED']
    .map(value => ({ value, label: statusLabel(value) })),
]

const scheduleValues = row => ({
  date: row.demoDate?.slice?.(0, 10) || '',
  time: row.demoTime?.slice?.(0, 5) || '',
  remarks: row.remarks || '',
})

export default function DemoRequests() {
  const { access, canView, loading: accessLoading } = useScreenAccess()
  const isSuperAdmin = access?.isSuperAdmin === true
  const permitted = isSuperAdmin && canView('/demo-requests')
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('All statuses')
  const [busyId, setBusyId] = useState(null)
  const [scheduleRow, setScheduleRow] = useState(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [scheduleError, setScheduleError] = useState('')
  const today = demoToday()
  const [scheduleForm, setScheduleForm] = useState({ date: '', time: '', remarks: '' })
  const pastDate = Boolean(scheduleForm.date && scheduleForm.date < today)
  const [page, setPage] = useState(1)
  const pageSize = 5

  useEffect(() => {
    document.body.style.overflow = scheduleRow ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [scheduleRow])

  const refresh = async () => setRequests(await demoRequestsApi.list())
  const updateStatus = async (row, nextStatus) => {
    setError('')
    setBusyId(row.requestId)
    try { await demoRequestsApi.updateStatus(row.requestId, { status: nextStatus, remarks: row.remarks }); await refresh() }
    catch (reason) { setError(reason.message || 'Unable to update demo request status.') }
    finally { setBusyId(null) }
  }
  const openSchedule = row => {
    setScheduleError('')
    setScheduleRow(row)
    setScheduleForm(scheduleValues(row))
  }
  const requestClose = () => {
    if (busyId === scheduleRow.requestId) return
    const initial = scheduleValues(scheduleRow)
    if (Object.keys(initial).some(key => initial[key] !== scheduleForm[key])) {
      setConfirmDiscard(true)
    } else {
      setScheduleRow(null)
    }
  }
  const schedule = async event => {
    event.preventDefault()
    if (!scheduleForm.date || !scheduleForm.time || !scheduleRow) return
    if (scheduleForm.date < demoToday()) {
      setScheduleError(pastDateMessage)
      return
    }
    setScheduleError('')
    setBusyId(scheduleRow.requestId)
    try { await demoRequestsApi.schedule(scheduleRow.requestId, { demoDate: scheduleForm.date, demoTime: `${scheduleForm.time}:00`, remarks: scheduleForm.remarks }); setScheduleRow(null); await refresh() }
    catch (reason) { setScheduleError(reason.message || 'Unable to schedule demo request.') }
    finally { setBusyId(null) }
  }

  useEffect(() => {
    if (!permitted) return
    let active = true
    setLoading(true)
    setError('')
    demoRequestsApi.list()
      .then(rows => { if (active) setRequests(rows) })
      .catch(reason => { if (active) setError(reason.message || 'Demo requests could not be loaded.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [permitted])

  const visibleRequests = useMemo(() => {
    const needle = search.trim().replace(/\s+/g, ' ').toLowerCase()
    const byOrganization = new Map()
    // The API returns the newest submissions first.
    for (const row of requests) {
      const institutionName = String(row.institutionName ?? '').trim().replace(/\s+/g, ' ')
      const matchesStatus = status === 'All statuses' || statusLabel(row.status) === statusLabel(status)
      const matchesSearch = !needle || [row.fullName, row.email, row.mobile, institutionName, row.role, row.city, row.state, row.requestId]
        .some(value => String(value ?? '').toLowerCase().includes(needle))
      if (!matchesStatus || !matchesSearch) continue
      const key = institutionName ? `organization:${institutionName.toLowerCase()}` : `request:${row.requestId}`
      if (!byOrganization.has(key)) byOrganization.set(key, { ...row, institutionName })
    }
    return [...byOrganization.values()]
  }, [requests, search, status])

  useEffect(() => { setPage(1) }, [search, status])
  const pageCount = Math.max(1, Math.ceil(visibleRequests.length / pageSize))
  const activePage = Math.min(page, pageCount)
  const pageStart = (activePage - 1) * pageSize
  const pageRows = visibleRequests.slice(pageStart, pageStart + pageSize)

  const pendingCount = visibleRequests.filter(row => statusLabel(row.status) === 'Pending').length
  const acceptedCount = visibleRequests.filter(row => statusLabel(row.status) === 'Accepted').length
  const scheduledCount = visibleRequests.filter(row => statusLabel(row.status) === 'Scheduled').length
  const completedCount = visibleRequests.filter(row => statusLabel(row.status) === 'Completed').length

  return <DashboardLayout>
    <main className="platform-management">
      <PageHeader title="Demo Requests" subtitle="Review demo requests submitted from the public landing page."
        compactSummary={[
          { label: 'Total requests', value: visibleRequests.length },
          { label: 'Pending', value: pendingCount },
          { label: 'Accepted', value: acceptedCount },
          { label: 'Scheduled', value: scheduledCount },
          { label: 'Completed', value: completedCount },
        ]} />

      {!accessLoading && !permitted && <section className="platform-management__notice" role="alert">This workspace is available to Super Admins.</section>}
      {error && <section className="platform-management__notice platform-management__notice--error" role="alert">{error}</section>}

      {permitted && <section className="platform-management__card" aria-label="Demo request directory">
        <div className="platform-management__toolbar">
          <div>
            <h2>Landing page requests</h2>
            <p>Latest matching demo request for each organization.</p>
          </div>
          <span className="platform-management__count">{visibleRequests.length} {visibleRequests.length === 1 ? 'result' : 'results'}</span>
        </div>
        <div className="platform-management__filters">
          <label className="platform-management__search">
            <span className="platform-management__sr-only">Search requests</span>
            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, organization, email, or phone" />
          </label>
          <label className="platform-management__select-label">
            <span>Status</span>
            <SearchableSelect
              label="Status"
              value={status}
              options={statusOptions}
              onChange={setStatus}
              closeOnScroll
            />
          </label>
        </div>

        {loading ? <p className="platform-management__state" role="status">Loading demo requests…</p> :
          <div className="platform-management__table-wrap platform-demo-requests__table-wrap" role="region" aria-label="Demo requests table" tabIndex={0}><table className="platform-management__table platform-demo-requests__table">
            <thead><tr><th>Contact</th><th>Organization</th><th>Role</th><th>Requested demo</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
            <tbody>{pageRows.map(row => {
              const rowStatus = String(row.status || 'PENDING').trim().toUpperCase()
              return <tr key={row.requestId}>
              <td><strong>{row.fullName || 'Unnamed contact'}</strong><small>{row.email || '—'}{row.mobile ? ` · ${row.mobile}` : ''}</small></td>
              <td>{row.institutionName || '—'}</td>
              <td>{row.role || '—'}</td>
              <td>{row.demoDate ? `${dateLabel(row.demoDate)}${row.demoTime ? ` · ${String(row.demoTime).slice(0, 5)}` : ''}` : 'Not scheduled'}</td>
              <td><span className={`platform-management__status platform-management__status--${rowStatus.toLowerCase()}`}>{statusLabel(rowStatus)}</span></td>
              <td>{dateLabel(row.createdAt)}</td>
              <td><div className="platform-demo-requests__actions">
                {rowStatus === 'PENDING' && <button className="platform-demo-action platform-demo-action--accept" disabled={busyId === row.requestId} onClick={() => updateStatus(row, 'ACCEPTED')}>Accept</button>}
                {['PENDING', 'ACCEPTED'].includes(rowStatus) && <button className="platform-demo-action platform-demo-action--contact" disabled={busyId === row.requestId} onClick={() => updateStatus(row, 'CONTACTED')}>Mark as Contacted</button>}
                {['PENDING', 'ACCEPTED', 'CONTACTED'].includes(rowStatus) && <button className="platform-demo-action platform-demo-action--schedule" disabled={busyId === row.requestId} onClick={() => openSchedule(row)}>Schedule</button>}
                {rowStatus === 'SCHEDULED' && <button className="platform-demo-action platform-demo-action--complete" disabled={busyId === row.requestId} onClick={() => updateStatus(row, 'COMPLETED')}>Complete</button>}
              </div></td>
            </tr>})}</tbody>
          </table>{!visibleRequests.length && <p className="platform-management__state">{requests.length ? 'No requests match these filters.' : 'No demo requests have been submitted yet.'}</p>}
          {visibleRequests.length > 0 && <div className="platform-demo-pagination"><span>Showing {pageStart + 1}-{pageStart + pageRows.length} of {visibleRequests.length}</span><div><button disabled={activePage === 1} onClick={() => setPage(activePage - 1)}>Previous</button><strong>Page {activePage} of {pageCount}</strong><button disabled={activePage >= pageCount} onClick={() => setPage(activePage + 1)}>Next</button></div></div>}
          </div>}
      </section>}
      {scheduleRow && <div className="platform-demo-modal__backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && requestClose()}>
        <section className="platform-demo-modal" role="dialog" aria-modal="true" aria-labelledby="schedule-demo-title">
          <header><div><h2 id="schedule-demo-title">Schedule demo</h2><p>{scheduleRow.institutionName || 'Demo request'}</p></div><button type="button" aria-label="Close" onClick={requestClose}>×</button></header>
          <form onSubmit={schedule}>
            <label><span>Demo date <b aria-hidden="true">*</b></span><input type="date" min={today} value={scheduleForm.date}
              aria-invalid={pastDate} aria-describedby={pastDate ? 'demo-date-error' : undefined}
              onChange={event => {
                const date = event.target.value
                setScheduleError('')
                setScheduleForm(form => ({ ...form, date }))
              }} required /></label>
            {(pastDate || scheduleError) && <div id="demo-date-error" role="alert" className="platform-management__notice platform-management__notice--error">
              {pastDate ? pastDateMessage : scheduleError}
            </div>}
            <label><span>Demo time <b aria-hidden="true">*</b></span><input type="time" value={scheduleForm.time} onChange={event => setScheduleForm(form => ({ ...form, time: event.target.value }))} required /></label>
            <label>Remarks <textarea value={scheduleForm.remarks} onChange={event => setScheduleForm(form => ({ ...form, remarks: event.target.value }))} placeholder="Optional remarks" /></label>
            <footer><button type="button" onClick={requestClose}>Cancel</button><button type="submit" disabled={busyId === scheduleRow.requestId}>Schedule demo</button></footer>
          </form>
        </section>
      </div>}
      {confirmDiscard && <StatusConfirmDialog
        title="Discard changes?"
        message="You have unsaved changes. Are you sure you want to discard them?"
        cancelLabel="Continue Editing"
        confirmLabel="Discard"
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false)
          setScheduleRow(null)
        }}
      />}
    </main>
  </DashboardLayout>
}
