import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiArrowRight, FiBriefcase, FiCalendar, FiCheckCircle, FiClock, FiCode, FiMapPin, FiMonitor, FiSearch, FiSend, FiUsers } from 'react-icons/fi'
import { API_BASE_URL, authenticatedRequest } from '../../api/apiEndpoints.js'
import './student-placements.css'

const listFrom = value => Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : Array.isArray(value?.items) ? value.items : []
const show = value => value == null || value === '' ? '—' : value
const dateText = value => {
  if (!value) return 'Date to be announced'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(parsed)
}
const driveId = row => row.driveId ?? row.id ?? row.placementDriveId
const driveCompany = row => row.companyName ?? row.company?.companyName ?? row.company?.name ?? 'Company'
const statusName = row => String(row.applicationStatus ?? row.status ?? 'Applied').toLowerCase()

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
  const roles = [...new Set(drives.map(row => row.jobRole ?? row.role ?? row.jobTitle).filter(Boolean))]
  const visibleDrives = useMemo(() => drives.filter(row => {
    const company = driveCompany(row), role = row.jobRole ?? row.role ?? row.jobTitle ?? ''
    return (!search || `${company} ${role} ${row.location ?? ''}`.toLowerCase().includes(search.toLowerCase())) && (!companyFilter || company === companyFilter) && (!roleFilter || role === roleFilter)
  }), [drives, search, companyFilter, roleFilter])
  const maxPages = Math.max(1, Math.ceil(visibleDrives.length / pageSize))
  const pageRows = visibleDrives.slice((page - 1) * pageSize, page * pageSize)
  const shortlisted = applications.filter(row => ['shortlisted', 'selected'].includes(statusName(row))).length
  const eligible = payload?.eligibility?.eligible ?? payload?.eligible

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
      <a className="sp-primary-button" href="#my-applications">My Applications <FiArrowRight aria-hidden="true" /></a>
    </header>

    {error && <div className="sp-feedback" role="alert"><span>{error}</span><button type="button" onClick={load}>Retry</button></div>}

    <section className="sp-metrics" aria-label="Placement summary">
      <Metric icon={FiCheckCircle} title="Placement Eligibility" value={loading ? '…' : eligible === true ? 'Eligible' : eligible === false ? 'Not Eligible' : 'Pending'} detail={payload?.eligibility?.label ?? payload?.eligibility?.reason ?? 'Eligibility status'} tone="blue" />
      <Metric icon={FiCalendar} title="Upcoming Drives" value={loading ? '…' : stats.upcomingDrives ?? stats.upcomingDriveCount ?? drives.length} detail="View published opportunities" tone="purple" />
      <Metric icon={FiSend} title="Applied Jobs" value={loading ? '…' : stats.appliedJobs ?? stats.applicationCount ?? applications.length} detail="Track your applications" tone="green" to="#my-applications" />
      <Metric icon={FiUsers} title="Shortlisted Companies" value={loading ? '…' : stats.shortlistedCompanies ?? shortlisted} detail="Shortlisted applications" tone="orange" to="#my-applications" />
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
            <td><span className="sp-company-logo" aria-hidden="true">{company.slice(0, 2).toUpperCase()}</span><strong>{company}</strong></td>
            <td>{show(row.jobRole ?? row.role ?? row.jobTitle)}</td><td>{show(row.packageLpa ?? row.package ?? row.ctc ?? row.offeredCtc)}{(row.packageLpa ?? row.package ?? row.ctc ?? row.offeredCtc) != null && ' LPA'}</td><td>{dateText(row.driveDate ?? row.driveAt ?? row.applicationDeadline)}</td>
            <td>{alreadyApplied ? <span className="sp-applied-label">Applied</span> : <button className="sp-apply-button" type="button" disabled={busyId === String(id) || row.eligible === false} onClick={() => apply(row)}>{busyId === String(id) ? 'Applying…' : row.eligible === false ? 'Not eligible' : 'Apply'}</button>}</td>
          </tr>})}
          {!pageRows.length && <tr><td colSpan="5" className="sp-empty">{loading ? 'Loading published drives…' : error ? 'Placement drives could not be loaded.' : 'No published placement drives match your search.'}</td></tr>}
        </tbody></table></div>
        <footer className="sp-table-footer"><span>{visibleDrives.length ? `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, visibleDrives.length)} of ${visibleDrives.length} drives` : 'No placement drives available'}</span><div><button type="button" onClick={() => setPage(value => Math.max(1, value - 1))} disabled={page <= 1}>Previous</button><span>{page} / {maxPages}</span><button type="button" onClick={() => setPage(value => Math.min(maxPages, value + 1))} disabled={page >= maxPages}>Next</button></div></footer>
      </section>

      <section className="sp-panel sp-statistics">
        <SectionHeading icon={FiCode} title="Placement Statistics" />
        <div className="sp-stat-content">
          <div className="sp-donut" style={{ '--placed': `${Number(stats.placementPercentage ?? stats.placedPercentage ?? 0)}%` }}><div><strong>{stats.placementPercentage ?? stats.placedPercentage ?? '—'}{stats.placementPercentage != null || stats.placedPercentage != null ? '%' : ''}</strong><span>Placed</span></div></div>
          <ul className="sp-legend"><li><i className="placed" />Placed <b>{show(stats.studentsPlaced ?? stats.placed)}</b></li><li><i className="higher" />Higher Studies <b>{show(stats.higherStudies)}</b></li><li><i className="not-placed" />Not Placed <b>{show(stats.notPlaced)}</b></li></ul>
        </div>
      </section>

      <section className="sp-panel sp-applications" id="my-applications">
        <SectionHeading icon={FiBriefcase} title="My Applications" />
        <div className="sp-table-wrap"><table><thead><tr><th>Company</th><th>Role</th><th>Status</th><th>Applied On</th></tr></thead><tbody>
          {applications.slice(0, 5).map((row, index) => <tr key={row.applicationId ?? row.id ?? index}><td><strong>{driveCompany(row)}</strong></td><td>{show(row.jobRole ?? row.role ?? row.jobTitle)}</td><td><span className={`sp-status sp-status-${statusName(row).replace(/\s+/g, '-')}`}>{row.applicationStatus ?? row.status ?? 'Applied'}</span></td><td>{dateText(row.appliedAt ?? row.appliedDate ?? row.createdAt)}</td></tr>)}
          {!applications.length && <tr><td colSpan="4" className="sp-empty">{loading ? 'Loading your applications…' : 'You have not applied to any placement drives yet.'}</td></tr>}
        </tbody></table></div>
      </section>

      <section className="sp-panel sp-resources">
        <SectionHeading icon={FiMonitor} title="Placement Training & Resources" />
        <div className="sp-resource-grid">
          <article className="sp-resource sp-resource-purple"><FiMonitor /><h3>Aptitude Preparation</h3><a href="#aptitude">Practice tests <FiArrowRight /></a></article>
          <article className="sp-resource sp-resource-green"><FiCode /><h3>Technical Interview Prep</h3><a href="#technical">Learn more <FiArrowRight /></a></article>
          <article className="sp-resource sp-resource-orange"><FiUsers /><h3>Mock Interviews</h3><a href="#mock-interviews">Schedule <FiArrowRight /></a></article>
        </div>
      </section>
    </div>

    <aside className="sp-career-banner"><span className="sp-trophy" aria-hidden="true">🏆</span><div><h2>Your Career Begins Here!</h2><p>Get ready, apply to the best companies and build a successful career.</p></div><span className="sp-banner-art" aria-hidden="true"><FiBriefcase /><FiMapPin /><FiClock /></span></aside>
  </main>
}
