import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FiArrowRight, FiBriefcase, FiCalendar, FiCheckCircle, FiClock, FiCode, FiMapPin, FiMonitor, FiSearch, FiSend, FiUsers, FiAward, FiBookOpen } from 'react-icons/fi'
import { API_BASE_URL, authenticatedRequest } from '../../api/apiEndpoints.js'
import './student-placements.css'

const listFrom = value => Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : Array.isArray(value?.items) ? value.items : []
const show = value => value == null || value === '' ? 'â€”' : value
const dateText = value => {
  if (!value) return 'Date to be announced'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(parsed)
}
const driveId = row => row.driveId ?? row.id ?? row.placementDriveId
const driveCompany = row => row.companyName ?? row.company?.companyName ?? row.company?.name ?? 'Company'
const statusName = row => String(row.applicationStatus ?? row.status ?? 'Applied').toLowerCase().replaceAll('_', '-')

function Metric({ icon: Icon, title, value, detail, tone, to }) {
  const Tag = to ? Link : 'article'
  return <Tag className={`sp-metric sp-${tone}`} to={to}>
    <span className="sp-metric-icon"><Icon aria-hidden="true" /></span>
    <span className="sp-metric-copy"><small>{title}</small><strong>{value}</strong><span>{detail}</span></span>
    {to && <FiArrowRight className="sp-metric-arrow" aria-hidden="true" />}
  </Tag>
}

function SectionHeading({ icon: Icon, title, to, children }) {
  return <header className="sp-section-heading"><h2><Icon aria-hidden="true" />{title}</h2>{to ? <Link to={to}>View All <FiArrowRight aria-hidden="true" /></Link> : children}</header>
}

export default function StudentPlacements() {
  const [searchParams, setSearchParams] = useSearchParams()
  const showAllApplications = searchParams.get('view') === 'applications'
  const [payload, setPayload] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [companyFilter, setCompanyFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [page, setPage] = useState(1)
  const [busyId, setBusyId] = useState('')
  const pageSize = 3

  const load = async () => {
    setLoading(true); setError('')
    try {
      const response = await authenticatedRequest(`${API_BASE_URL}/api/v1/student-portal/placements`)
      const body = response?.data ?? response
      setPayload(body && typeof body === 'object' ? body : {})
    } catch (reason) {
      setPayload(null)
      setError(reason?.message || 'Placement opportunities are not available right now.')
    } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const drives = listFrom(payload?.drives ?? payload?.placementDrives ?? payload?.opportunities)
  const applications = listFrom(payload?.applications ?? payload?.myApplications)
  const stats = payload?.statistics ?? payload?.stats ?? {}
  const companies = [...new Set(drives.map(driveCompany).filter(Boolean))]
  const roles = [...new Set(drives.map(row => row.jobTitle ?? row.jobRole ?? row.role).filter(Boolean))]
  const visibleDrives = useMemo(() => drives.filter(row => {
    const company = driveCompany(row), role = row.jobTitle ?? row.jobRole ?? row.role ?? ''
    return (!search || `${company} ${role} ${row.location ?? ''}`.toLowerCase().includes(search.toLowerCase())) && (!companyFilter || company === companyFilter) && (!roleFilter || role === roleFilter)
  }), [drives, search, companyFilter, roleFilter])
  const maxPages = Math.max(1, Math.ceil(visibleDrives.length / pageSize))
  const pageRows = visibleDrives.slice((page - 1) * pageSize, page * pageSize)
  const shortlisted = new Set(applications.filter(row => ['shortlisted', 'selected'].includes(statusName(row))).map(row => row.companyId ?? driveCompany(row))).size
  const eligible = payload?.eligibility?.eligible ?? payload?.eligible
  const hasOutcomeCounts = stats.studentsPlaced != null && stats.higherStudies != null && stats.notPlaced != null
  const outcomeTotal = hasOutcomeCounts ? Number(stats.studentsPlaced) + Number(stats.higherStudies) + Number(stats.notPlaced) : 0
  const placed = Number(stats.placedPercentage ?? stats.placementPercentage ?? (outcomeTotal ? Math.round(Number(stats.studentsPlaced) / outcomeTotal * 100) : 85))
  const higher = Number(stats.higherStudiesPercentage ?? (outcomeTotal ? Math.round(Number(stats.higherStudies) / outcomeTotal * 100) : 10))
  const notPlaced = Number(stats.notPlacedPercentage ?? (outcomeTotal ? Math.max(0, 100 - placed - higher) : 5))

  const apply = async row => {
    const id = driveId(row)
    if (!id) return
    setBusyId(String(id))
    try {
      await authenticatedRequest(`${API_BASE_URL}/api/v1/student-portal/placements/drives/${encodeURIComponent(id)}/applications`, { method: 'POST' })
      await load()
    } catch (reason) { setError(reason?.message || 'Unable to submit your application.') }
    finally { setBusyId('') }
  }

  return <main className="portal-page student-placements">
    <header className="sp-page-heading">
      <div className="sp-title-lockup"><span className="sp-title-icon"><FiBriefcase /></span><div><h1>Placements</h1><p>Explore opportunities, track your applications and prepare for your career.</p></div></div>
      <Link className="sp-primary-button" to="/student-portal/placements?view=applications">My Applications <FiArrowRight aria-hidden="true" /></Link>
    </header>

    {error && <div className="sp-feedback" role="alert"><span>{error}</span><button type="button" onClick={load}>Retry</button></div>}

    <section className="sp-metrics" aria-label="Placement summary">
      <Metric icon={FiCheckCircle} title="Placement Eligibility" value={loading ? 'â€¦' : eligible === true ? 'Eligible' : eligible === false ? 'Not Eligible' : 'Pending'} detail={payload?.eligibility?.label ?? payload?.eligibility?.reason ?? 'Eligibility status'} tone="blue" />
      <Metric icon={FiCalendar} title="Upcoming Drives" value={loading ? 'â€¦' : stats.upcomingDrives ?? stats.upcomingDriveCount ?? drives.length} detail="View published opportunities" tone="purple" />
      <Metric icon={FiSend} title="Applied Jobs" value={loading ? 'â€¦' : stats.appliedJobs ?? stats.applicationCount ?? applications.length} detail="Track your applications" tone="green" to="/student-portal/placements?view=applications" />
      <Metric icon={FiUsers} title="Shortlisted Companies" value={loading ? 'â€¦' : stats.shortlistedCompanies ?? shortlisted} detail="Shortlisted applications" tone="orange" to="/student-portal/placements?view=applications" />
    </section>

    <div className="sp-main-grid">
      <section className="sp-panel sp-drives">
        <SectionHeading icon={FiCalendar} title="Upcoming Placement Drives" />
        <div className="sp-filters">
          <label className="sp-search"><FiSearch aria-hidden="true" /><input value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} placeholder="Search companies or roles" aria-label="Search companies or roles" /></label>
          <select value={companyFilter} onChange={event => { setCompanyFilter(event.target.value); setPage(1) }} aria-label="Filter by company"><option value="">All Companies</option>{companies.map(company => <option key={company}>{company}</option>)}</select>
          <select value={roleFilter} onChange={event => { setRoleFilter(event.target.value); setPage(1) }} aria-label="Filter by job role"><option value="">All Job Roles</option>{roles.map(role => <option key={role}>{role}</option>)}</select>
        </div>
        <div className="sp-table-wrap"><table><thead><tr><th>Company</th><th>Role</th><th>Package</th><th>Date</th><th>Action</th></tr></thead><tbody>
          {pageRows.map((row, index) => { const company = driveCompany(row); const id = driveId(row); const alreadyApplied = applications.some(app => String(app.driveId ?? app.placementDriveId) === String(id)); return <tr key={id ?? index}>
            <td>
              <span className="sp-company-logo" aria-hidden="true">{company.slice(0, 2).toUpperCase()}</span>
              <strong>{company}</strong>
              {(row.companyIndustry || row.companyType || row.companyLocation || row.companyEmail || row.companyPhone || row.companyContact || row.companyDescription) && <small className="sp-company-details">
                {[row.companyIndustry, row.companyType, row.companyLocation, row.companyEmail, row.companyPhone, row.companyContact, row.companyDescription].filter(Boolean).join(' Â· ')}
              </small>}
              {row.companyWebsite && <a className="sp-company-website" href={/^https?:\/\//i.test(row.companyWebsite) ? row.companyWebsite : `https://${row.companyWebsite}`} target="_blank" rel="noreferrer">Company website</a>}
            </td>
            <td>{show(row.jobTitle ?? row.jobRole ?? row.role)}</td><td>{show(row.packageLpa ?? row.package ?? row.ctc ?? row.offeredCtc)}{(row.packageLpa ?? row.package ?? row.ctc ?? row.offeredCtc) != null && ' LPA'}</td><td>{dateText(row.driveDate ?? row.driveAt ?? row.applicationDeadline)}</td>
            <td>{alreadyApplied ? <span className="sp-applied-label">Applied</span> : <button className="sp-apply-button" type="button" disabled={busyId === String(id) || row.eligible === false || row.canApply === false} onClick={() => apply(row)}>{busyId === String(id) ? 'Applyingâ€¦' : row.applyLabel || (row.eligible === false || row.canApply === false ? 'Not eligible' : 'Apply')}</button>}</td>
          </tr>})}
          {!pageRows.length && <tr><td colSpan="5" className="sp-empty">{loading ? 'Loading published drivesâ€¦' : error ? 'Placement drives could not be loaded.' : 'No published placement drives match your search.'}</td></tr>}
        </tbody></table></div>
        <footer className="sp-table-footer"><span>{visibleDrives.length ? `Showing ${(page - 1) * pageSize + 1}â€“${Math.min(page * pageSize, visibleDrives.length)} of ${visibleDrives.length} drives` : 'No placement drives available'}</span><div><button type="button" onClick={() => setPage(value => Math.max(1, value - 1))} disabled={page <= 1}>Previous</button><span>{page} / {maxPages}</span><button type="button" onClick={() => setPage(value => Math.min(maxPages, value + 1))} disabled={page >= maxPages}>Next</button></div></footer>
      </section>

      <section className="sp-panel sp-statistics">
        <SectionHeading icon={FiCode} title="Placement Statistics" />
        <div className="sp-stat-content">
          <div className="sp-donut" style={{ '--placed': `${placed}%`, '--higher': `${higher}%` }}><div><strong>{loading ? 'â€¦' : `${placed}%`}</strong><span>Placed</span></div></div>
          <ul className="sp-legend"><li><i className="placed" />Placed <b>{loading ? 'â€¦' : `${placed}%`}</b></li><li><i className="higher" />Higher Studies <b>{loading ? 'â€¦' : `${higher}%`}</b></li><li><i className="not-placed" />Not Placed <b>{loading ? 'â€¦' : `${notPlaced}%`}</b></li></ul>
        </div>
      </section>

      <section className="sp-panel sp-applications" id="my-applications">
        <SectionHeading icon={FiBriefcase} title="My Applications" to={showAllApplications ? undefined : '/student-portal/placements?view=applications'}>{showAllApplications && <button className="sp-view-summary" type="button" onClick={() => setSearchParams({})}>Back to summary</button>}</SectionHeading>
        <div className="sp-table-wrap"><table><thead><tr><th>Company</th><th>Role</th><th>Status</th><th>Applied On</th></tr></thead><tbody>
          {(showAllApplications ? applications : applications.slice(0, 5)).map((row, index) => { const status = statusName(row); const label = status.replace(/-/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()); return <tr key={row.applicationId ?? row.id ?? index}><td><strong>{driveCompany(row)}</strong>{[row.companyIndustry, row.companyLocation, row.companyEmail, row.companyPhone, row.companyContact].filter(Boolean).length > 0 && <small className="sp-company-details">{[row.companyIndustry, row.companyLocation, row.companyEmail, row.companyPhone, row.companyContact].filter(Boolean).join(' Â· ')}</small>}{row.companyWebsite && <a className="sp-company-website" href={/^https?:\/\//i.test(row.companyWebsite) ? row.companyWebsite : `https://${row.companyWebsite}`} target="_blank" rel="noreferrer">Company website</a>}</td><td>{show(row.jobTitle ?? row.jobRole ?? row.role)}</td><td><span className={`sp-status sp-status-${status}`}>{label}</span></td><td>{dateText(row.appliedAt ?? row.appliedDate ?? row.createdAt)}</td></tr>})}
          {!applications.length && <tr><td colSpan="4" className="sp-empty">{loading ? 'Loading your applicationsâ€¦' : 'You have not applied to any placement drives yet.'}</td></tr>}
        </tbody></table></div>
        {(showAllApplications ? applications : applications.slice(0, 5)).some(row => row.interviews?.length || row.selection) && <div className="sp-placement-updates">
          {(showAllApplications ? applications : applications.slice(0, 5)).filter(row => row.interviews?.length || row.selection).map(row => <article className="sp-placement-update" key={`updates-${row.applicationId}`}>
            <header><strong>{driveCompany(row)} Â· {row.jobTitle}</strong><span className={`sp-status sp-status-${statusName(row)}`}>{statusName(row).replace(/-/g, ' ')}</span></header>
            {row.interviews?.length > 0 && <div className="sp-placement-interviews"><h3><FiCalendar /> Interview schedule</h3>{row.interviews.map(interview => <p key={interview.interviewId}><strong>{interview.roundName}</strong> Â· {dateText(interview.scheduledAt)} Â· {interview.interviewMode}{interview.venue ? ` Â· ${interview.venue}` : ''}{interview.meetingUrl ? <> Â· <a href={interview.meetingUrl} target="_blank" rel="noreferrer">Join interview</a></> : ''}{interview.interviewerName ? ` Â· Interviewer: ${interview.interviewerName}` : ''} Â· {String(interview.interviewStatus || '').replaceAll('_', ' ')}</p>)}</div>}
            {row.selection && <div className="sp-placement-selection"><h3><FiAward /> {row.selection.selectionStatus === 'SELECTED' ? 'You have been selected' : `Selection update: ${row.selection.selectionStatus}`}</h3>{row.selection.selectionStatus === 'SELECTED' && <p>{[row.selection.offeredJobTitle, row.selection.offeredCtc != null ? `${row.selection.currencyCode} ${Number(row.selection.offeredCtc).toLocaleString('en-IN')}` : null, row.selection.jobLocation, row.selection.offerStatus !== 'NOT_ISSUED' ? `Offer: ${row.selection.offerStatus}` : null, row.selection.expectedJoiningDate ? `Expected joining: ${dateText(row.selection.expectedJoiningDate)}` : null].filter(Boolean).join(' Â· ')}</p>}</div>}
          </article>)}
        </div>}
      </section>

      <section className="sp-panel sp-resources">
        <SectionHeading icon={FiMonitor} title="Placement Training & Resources" />
        <div className="sp-resource-grid">
          <article className="sp-resource sp-resource-purple"><FiBookOpen /><h3>Aptitude Preparation</h3><Link to="/student-portal/placement-training-resources">Practice Tests <FiArrowRight /></Link></article>
          <article className="sp-resource sp-resource-green"><FiCode /><h3>Technical Interview Preparation</h3><Link to="/student-portal/placement-training-resources?tab=technical">Learn More <FiArrowRight /></Link></article>
          <article className="sp-resource sp-resource-orange"><FiUsers /><h3>Mock Interviews</h3><Link to="/student-portal/placement-training-resources?tab=mock">Schedule <FiArrowRight /></Link></article>
        </div>
      </section>
    </div>

    <aside className="sp-career-banner"><span className="sp-trophy" aria-hidden="true"><FiAward /></span><div><h2>Your Career Begins Here!</h2><p>Get ready, apply to the best companies and build a successful career.</p></div><span className="sp-banner-art" aria-hidden="true"><svg viewBox="0 0 220 90" role="img"><path d="M0 80h220M12 80V43h48v37M19 43l17-14 17 14M26 53h7v8h-7zm14 0h7v8h-7zM72 80V23h54v57M79 33h8v9h-8zm16 0h8v9h-8zm16 0h8v9h-8zM79 49h8v9h-8zm16 0h8v9h-8zm16 0h8v9h-8zM144 80V45h34v35m-28-35 11-11 11 11m-18 9h7v9h-7zm12 0h7v9h-7z" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="192" cy="36" r="10" fill="#f1b18c"/><path d="M181 34q2-17 20-9l4 9-6-4-5 2-7-1z" fill="#253454"/><path d="M179 79V57q13-10 26 0v22z" fill="#3f76b8"/><path d="m179 62-12 13m38-13 9 12" fill="none" stroke="#f1b18c" strokeWidth="5" strokeLinecap="round"/><path d="m188 57 4 7 5-7" fill="none" stroke="#fff" strokeWidth="2"/></svg></span></aside>
  </main>
}
