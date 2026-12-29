import { useCallback, useEffect, useState } from 'react'
import { FiGitBranch, FiLayers, FiUser, FiUsers } from 'react-icons/fi'
import { hodApi } from '../../api/apiEndpoints.js'
import AsyncState from '../../components/AsyncState'
import InfoCard from '../../components/InfoCard'
import { CompletionSummary } from '../../components/RecordCompletion'
import StatusBadge from '../../components/StatusBadge'
import ViewDialog from '../../components/ViewDialog'
import './DepartmentDetailsDialog.css'

export default function DepartmentDetailsDialog({
  department, typeLabel, unitLabel, branches, members, membersLoaded, loading, error, onRetry, onEdit, onClose,
}) {
  const [hodReports, setHodReports] = useState([])
  const [hodReportsLoading, setHodReportsLoading] = useState(false)
  const [hodReportsError, setHodReportsError] = useState('')
  const [replyDrafts, setReplyDrafts] = useState({})
  const [replyBusy, setReplyBusy] = useState('')
  const loadHodReports = useCallback(async () => {
    if (!department?.id) return
    try {
      const value = await hodApi.adminReports({ departmentId: department.id, pageNumber: 1, pageSize: 100 })
      setHodReports(Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : [])
      setHodReportsError('')
    } catch (reason) {
      setHodReportsError(reason?.backendMessage || reason?.message || 'Unable to load HOD reports.')
    } finally { setHodReportsLoading(false) }
  }, [department.id])
  useEffect(() => { void loadHodReports() }, [loadHodReports])
  const replyToHodReport = async report => {
    const message = String(replyDrafts[report.id] || '').trim()
    if (!message) return
    setReplyBusy(String(report.id))
    setHodReportsError('')
    try {
      await hodApi.replyToReport(report.id, message)
      setReplyDrafts(current => ({ ...current, [report.id]: '' }))
      await loadHodReports()
    } catch (reason) {
      setHodReportsError(reason?.backendMessage || reason?.message || 'Unable to send the Admin reply.')
    } finally { setReplyBusy('') }
  }
  const memberTitle = branches === undefined ? 'Assigned Members' : 'Associated Faculty'
  const head = department.hodName
  const information = [
    ['College', department.collegeName || department.collegeId],
    ...(unitLabel ? [['Unit Type', unitLabel]] : []),
    ['Start Date', department.startDate],
    ['End Date', department.endDate],
    ['Description', department.description],
  ]
  const leadership = [
    ['Head / In-Charge Name', head],
    ['Faculty ID', department.hodUserId],
  ]
  const branchNames = branches?.map(branch => branch.branchName ?? branch.name).filter(Boolean)
  const memberRows = members.map(member => [member.fullName, member.designation || member.employeeId || 'Faculty'])
  const recordSections = [
    { title: 'Department Information', rows: [
      ['Department Name', department.name], ['Department Code', department.code],
      ['Department Type', typeLabel], ['Status', department.status], ...information,
    ] },
    { title: 'Leadership & Faculty In-Charge', rows: leadership },
    { title: 'Linked Branches', rows: [['Branches', branchNames?.join(', ')]] },
    { title: memberTitle, rows: memberRows },
  ]

  return <ViewDialog title="Department Details" icon={FiLayers} className="department-detail-dialog" maxWidth="860px"
    onClose={onClose} showExport={!loading && !error} recordSections={recordSections} exportFilename={`department_${department.id}`}>
    <header className="department-detail-identity">
      <div>
        <h3>{department.name}</h3>
        <div className="department-detail-identity__meta">
          {department.code && <span className="department-detail-code">{department.code}</span>}
          <span>{typeLabel}</span>
        </div>
      </div>
      <StatusBadge status={department.status} />
    </header>
    {loading ? <AsyncState status="loading" title="Loading department details…" /> : error ? <AsyncState status="error" message={error} onRetry={onRetry} /> : <>
      <CompletionSummary completion={department.completion} name={department.name} onClick={onEdit}
        completeMessage="All required department details are complete." />
      <div className="department-detail-grid">
        <InfoCard title="Department Information" icon={FiLayers} rows={information} />
        <InfoCard title="Leadership & Faculty In-Charge" icon={FiUser} rows={leadership}>
          {!head && !department.hodUserId && <p className="department-detail-empty">No head or faculty in-charge is assigned.</p>}
        </InfoCard>
        {branches !== undefined && <InfoCard title="Linked Branches" icon={FiGitBranch}>
          {branchNames?.length ? <ul className="department-detail-branches">{branchNames.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}</ul>
            : <p className="department-detail-empty">{branchNames ? 'No linked branches.' : 'Linked branches are unavailable.'}</p>}
        </InfoCard>}
        <InfoCard title={memberTitle} icon={FiUsers} rows={memberRows}>
          {!memberRows.length && <p className="department-detail-empty">{membersLoaded ? 'No members are assigned.' : 'Member information is unavailable.'}</p>}
        </InfoCard>
      </div>
      <section className="department-hod-reports" aria-labelledby="department-hod-reports-title">
        <header><div><h3 id="department-hod-reports-title">HOD reports</h3><p>Reports submitted by this department to Admin.</p></div><button type="button" onClick={() => { setHodReportsLoading(true); void loadHodReports() }} disabled={hodReportsLoading}>{hodReportsLoading ? 'Refreshing…' : 'Refresh'}</button></header>
        {hodReportsError && <p className="department-hod-reports__error" role="alert">{hodReportsError}</p>}
        {hodReportsLoading && !hodReports.length ? <p role="status">Loading department reports…</p> : hodReports.length ? <div className="department-hod-reports__list">{hodReports.map(report => <article key={report.id}><div className="department-hod-reports__copy"><div><strong>{report.title}</strong><span>{report.category} · {report.priority} · {String(report.status || '').replaceAll('_', ' ')}</span></div><p>{report.details}</p><small>Submitted {report.date ? new Date(report.date).toLocaleDateString() : '—'}</small>{report.reply && <p className="department-hod-reports__reply"><b>Admin reply:</b> {report.reply}</p>}</div>{String(report.status).toUpperCase() === 'SUBMITTED' && !report.repliedAt && <form onSubmit={event => { event.preventDefault(); void replyToHodReport(report) }}><label htmlFor={`hod-report-reply-${report.id}`}>Reply to HOD</label><textarea id={`hod-report-reply-${report.id}`} required rows="2" value={replyDrafts[report.id] || ''} onChange={event => setReplyDrafts(current => ({ ...current, [report.id]: event.target.value }))} /><button type="submit" disabled={replyBusy === String(report.id)}>{replyBusy === String(report.id) ? 'Sending…' : 'Send reply'}</button></form>}</article>)}</div> : !hodReportsError && <p className="department-detail-empty">No reports have been submitted by this department.</p>}
      </section>
    </>}
  </ViewDialog>
}
