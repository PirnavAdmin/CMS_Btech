import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FiArrowRight, FiBriefcase, FiCalendar, FiCheckCircle, FiCode, FiDownload, FiExternalLink, FiFileText, FiMonitor, FiSearch, FiSend, FiUsers, FiAward, FiBookOpen, FiX } from 'react-icons/fi'
import { API_BASE_URL, authenticatedRequest, placementTrainingResourcesApi, profileApi, studentPlacementsApi } from '../../api/apiEndpoints.js'
import './student-placements.css'

const listFrom = value => Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : Array.isArray(value?.items) ? value.items : []
const show = value => value == null || value === '' ? '-' : value
const dateText = value => {
  if (!value) return 'Date to be announced'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(parsed)
}
const appointment = value => {
  if (!value) return 'Time to be announced'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? dateText(value) : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}
const driveId = row => row.driveId ?? row.id ?? row.placementDriveId
const driveCompany = row => row.companyName ?? row.company?.companyName ?? row.company?.name ?? 'Company'
const statusName = row => String(row.applicationStatus ?? row.status ?? 'Applied').toLowerCase().replaceAll('_', '-')
const statusLabel = value => {
  const status = String(value || 'Applied').toUpperCase()
  if (status === 'APPLIED') return 'Application Started'
  return status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase())
}
const packageText = row => { const amount = row?.packageLpa ?? row?.package ?? row?.ctc ?? row?.offeredCtc; return amount == null || amount === '' ? 'Not specified' : `${amount}${row.packageLpa != null || row.packageUnit === 'LPA' ? ' LPA' : ''}` }
const driveCriteria = row => [row.ruleDescription, row.minCgpa != null && `Minimum CGPA: ${row.minCgpa}`, row.maxActiveBacklogs != null && `Maximum active backlogs: ${row.maxActiveBacklogs}`, row.graduationYear != null && `Graduation year: ${row.graduationYear}`, row.eligibilityReason].filter(Boolean).join(' · ')
const driveActionMessage = (row, eligible, closed) => {
  if (closed) return 'Drive Ended'
  if (eligible === false) return row.applyLabel || 'Not eligible for this drive'
  if (eligible == null) return row.applyLabel || 'Eligibility pending'
  if (String(row.status ?? '').toUpperCase() === 'PUBLISHED') return 'Registration not open yet'
  return row.applyLabel || 'Applications not open'
}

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
  const [selectedDrive, setSelectedDrive] = useState(null)
  const [profile, setProfile] = useState(null)
  const [notice, setNotice] = useState('')
  const [companyDirectory, setCompanyDirectory] = useState([])
  const [trainingResources, setTrainingResources] = useState([])
  const [resourcesLoading, setResourcesLoading] = useState(true)
  const [resourcesError, setResourcesError] = useState('')
  const pending = useRef(false)
  const latest = useRef(0)
  const pageSize = 3

  const load = async () => {
    const requestId = ++latest.current
    setLoading(true)
    setError('')
    try {
      const overview = await studentPlacementsApi.overview()
      if (requestId === latest.current) setPayload(overview)
    } catch (reason) {
      if (requestId !== latest.current) return
      setPayload(null)
      setError(reason?.status === 403
        ? 'Placement access is unavailable for your account. Contact your college placement office.'
        : reason?.message || 'Unable to load placements.')
    } finally {
      if (requestId === latest.current) setLoading(false)
    }
  }
  useEffect(() => {
    let active = true
    Promise.resolve().then(() => { if (active) load() })
    return () => { active = false; latest.current++ }
  }, [])
  useEffect(() => { profileApi.getProfile().then(setProfile).catch(() => setProfile(null)) }, [])
  useEffect(() => {
    authenticatedRequest(`${API_BASE_URL}/api/v1/placements/companies`)
      .then(response => setCompanyDirectory(listFrom(response?.data ?? response)))
      .catch(() => setCompanyDirectory([]))
  }, [])
  useEffect(() => {
    if (showAllApplications && payload) document.getElementById('my-applications')?.scrollIntoView?.({ block: 'start' })
  }, [showAllApplications, payload])
  useEffect(() => {
    let active = true
    placementTrainingResourcesApi.studentList()
      .then(rows => { if (active) setTrainingResources(Array.isArray(rows) ? rows : []) })
      .catch(reason => { if (active) setResourcesError(reason?.message || 'Published placement resources could not be loaded.') })
      .finally(() => { if (active) setResourcesLoading(false) })
    return () => { active = false }
  }, [])

  const downloadTrainingResource = async resource => {
    setBusyId(`resource-${resource.resourceId}`)
    setResourcesError('')
    try {
      const response = await placementTrainingResourcesApi.studentDownload(resource.resourceId)
      const url = URL.createObjectURL(response.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = resource.fileName || resource.title || 'placement-resource'
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (reason) {
      setResourcesError(reason?.message || 'Resource download failed.')
    } finally {
      setBusyId('')
    }
  }

  const drives = listFrom(payload?.drives ?? payload?.placementDrives ?? payload?.opportunities)
  const applications = listFrom(payload?.applications ?? payload?.myApplications)
  const stats = payload?.statistics ?? payload?.stats ?? {}
  const companies = [...new Set(drives.map(driveCompany).filter(Boolean))]
  const roles = [...new Set(drives.map(row => row.jobTitle ?? row.jobRole ?? row.role).filter(Boolean))]
  const visibleDrives = drives.filter(row => {
    const company = driveCompany(row), role = row.jobTitle ?? row.jobRole ?? row.role ?? ''
    return (!search || `${company} ${row.driveName ?? ''} ${role} ${row.location ?? ''}`.toLowerCase().includes(search.toLowerCase())) && (!companyFilter || company === companyFilter) && (!roleFilter || role === roleFilter)
  })
  const maxPages = Math.max(1, Math.ceil(visibleDrives.length / pageSize))
  const pageRows = visibleDrives.slice((page - 1) * pageSize, page * pageSize)
  const shortlisted = new Set(applications.filter(row => ['shortlisted', 'selected'].includes(statusName(row))).map(row => row.companyId ?? driveCompany(row))).size
  const eligible = payload?.eligibility?.eligible ?? payload?.eligible
  const selected = applications.filter(row => statusName(row) === 'selected').length
  const inShortlist = applications.filter(row => statusName(row) === 'shortlisted').length
  const canApply = row => Boolean(driveId(row)) && !row.isPast && row.canApply === true && row.eligible === true && !busyId && !loading
  const apply = async row => {
    const id = driveId(row)
    if (!canApply(row) || pending.current) return
    const company = companyDirectory.find(item => String(item.companyId ?? item.id) === String(row.companyId))
      ?? companyDirectory.find(item => String(item.companyName ?? item.name ?? '').trim().toLowerCase() === driveCompany(row).trim().toLowerCase())
    const configuredUrl = row.applicationUrl ?? row.applicationLink ?? row.jobApplicationUrl ?? row.applyUrl
      ?? row.companyWebsite ?? row.website ?? company?.website
    let destination
    try {
      if (configuredUrl) {
        const parsed = new URL(/^https?:\/\//i.test(String(configuredUrl).trim()) ? String(configuredUrl).trim() : `https://${String(configuredUrl).trim()}`)
        if (['http:', 'https:'].includes(parsed.protocol)) destination = parsed.href
      }
    } catch { destination = undefined }
    if (!destination) {
      setError('Application link is currently unavailable. Please contact the placement administrator.')
      setSelectedDrive(null)
      return
    }

    // Reserve the tab during the user gesture so the browser does not block
    // navigation after the authenticated application request completes.
    const externalTab = window.open('about:blank', '_blank')
    if (!externalTab) {
      setError('Your browser blocked the new tab. Allow pop-ups for this site and try again.')
      return
    }
    pending.current = true
    setBusyId(String(id))
    setNotice('')
    setError('')
    try {
      await studentPlacementsApi.apply(id)
      setSelectedDrive(null)
      setNotice(`Application initiation for ${driveCompany(row)} was recorded. Complete the application on the company website.`)
      setSearchParams({ view: 'applications' })
      externalTab.opener = null
      externalTab.location.replace(destination)
      await load()
    } catch (reason) {
      externalTab.close()
      if (reason?.status === 409) await load()
      setError(reason?.message || 'Unable to record your application. Please try again.')
    }
    finally {
      pending.current = false
      setBusyId('')
    }
  }

  const respondOffer = async (applicationId, offerStatus, companyName) => {
    if (pending.current || !applicationId) return
    pending.current = true
    setBusyId(`offer-${applicationId}`)
    setNotice('')
    setError('')
    try {
      await studentPlacementsApi.respondOffer(applicationId, offerStatus)
      setNotice(`Offer ${offerStatus === 'ACCEPTED' ? 'accepted' : 'declined'} for ${companyName || 'this drive'}.`)
      await load()
    } catch (reason) {
      setError(reason?.message || 'Unable to update offer response.')
    } finally {
      pending.current = false
      setBusyId('')
    }
  }

  const withdrawApplication = async (applicationId, companyName) => {
    if (pending.current || !applicationId) return
    pending.current = true
    setBusyId(`withdraw-${applicationId}`)
    setNotice('')
    setError('')
    try {
      await studentPlacementsApi.withdraw(applicationId, 'Withdrawn by student')
      setNotice(`Application for ${companyName || 'this drive'} withdrawn.`)
      await load()
    } catch (reason) {
      setError(reason?.message || 'Unable to withdraw application.')
    } finally {
      pending.current = false
      setBusyId('')
    }
  }

  return <main className={`portal-page student-placements${showAllApplications ? ' sp-show-applications' : ''}`}>
    <header className="sp-page-heading">
      <div className="sp-title-lockup"><span className="sp-title-icon"><FiBriefcase /></span><div><h1>{showAllApplications ? 'My Applications' : 'Placements'}</h1><p>{showAllApplications ? 'Track every application and its latest status.' : 'Explore opportunities, track your applications and prepare for your career.'}</p></div></div>
      {showAllApplications ? <Link className="sp-primary-button" to="/student-portal/placements">Back to Placement Drives <FiArrowRight aria-hidden="true" /></Link> : <Link className="sp-primary-button" to="/student-portal/placements?view=applications">My Applications ({applications.length}) <FiArrowRight aria-hidden="true" /></Link>}
    </header>

    {notice && <p role="status">{notice}</p>}
    {loading && <p role="status">Loading placements...</p>}
    {error && <div className="sp-feedback" role="alert"><span>{error}</span><button type="button" onClick={load}>Retry</button></div>}

    {payload && !showAllApplications && <section className="sp-metrics" aria-label="Placement summary">
      <Metric icon={FiCheckCircle} title="Placement Eligibility" value={loading ? '…' : eligible === true ? 'Eligible' : eligible === false ? 'Not Eligible' : 'Pending'} detail={payload?.eligibility?.label ?? payload?.eligibility?.reason ?? 'Eligibility status'} tone="blue" />
      <Metric icon={FiCalendar} title="Upcoming Drives" value={loading ? '…' : stats.upcomingDrives ?? stats.upcomingDriveCount ?? drives.length} detail="View published opportunities" tone="purple" />
      <Metric icon={FiSend} title="Applied Jobs" value={loading ? '…' : stats.appliedJobs ?? stats.applicationCount ?? applications.length} detail="Track your applications" tone="green" to="/student-portal/placements?view=applications" />
      <Metric icon={FiUsers} title="Shortlisted Companies" value={loading ? '…' : stats.shortlistedCompanies ?? shortlisted} detail="Shortlisted applications" tone="orange" to="/student-portal/placements?view=applications" />
    </section>}

    <div className="sp-main-grid">
      {payload && <>
      <section className="sp-panel sp-drives">
        <SectionHeading icon={FiCalendar} title="All Placement Drives">
          <button type="button" className="sp-view-summary" disabled={loading || Boolean(busyId)}
            onClick={() => { setPage(1); setSearch(''); setRoleFilter(''); setCompanyFilter(''); load() }}>Refresh</button>
        </SectionHeading>
        <div className="sp-filters">
          <label className="sp-search"><FiSearch aria-hidden="true" /><input value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} placeholder="Search companies or roles" aria-label="Search companies or roles" /></label>
          <select value={companyFilter} onChange={event => { setCompanyFilter(event.target.value); setPage(1) }} aria-label="Filter by company"><option value="">All Companies</option>{companies.map(company => <option key={company}>{company}</option>)}</select>
          <select value={roleFilter} onChange={event => { setRoleFilter(event.target.value); setPage(1) }} aria-label="Filter by job role"><option value="">All Job Roles</option>{roles.map(role => <option key={role}>{role}</option>)}</select>
        </div>
        <div className="sp-table-wrap"><table><thead><tr><th>Company</th><th>Role</th><th>Package</th><th>Date</th><th>Action</th></tr></thead><tbody>
          {pageRows.map((row, index) => { const company = driveCompany(row); const id = driveId(row); const application = applications.find(app => String(app.driveId ?? app.placementDriveId) === String(id)); const alreadyApplied = Boolean(application); const status = String(row.status ?? '').toUpperCase(); const isClosed = ['REGISTRATION_CLOSED', 'COMPLETED', 'CANCELLED'].includes(status) || Boolean(row.applicationDeadline && new Date(row.applicationDeadline) < new Date()) || Boolean(row.driveEndAt && new Date(row.driveEndAt) < new Date()); const eligibleForDrive = row.eligible === true || row.eligible === 1 || row.eligible === 'true'; const canApply = row.canApply === true || row.canApply === 1 || row.canApply === 'true'; const drivePapers = trainingResources.filter(res => String(res.driveId || '') === String(id)); return <tr key={id ?? index}>
            <td>
              <span className="sp-company-logo" aria-hidden="true">{company.slice(0, 2).toUpperCase()}</span>
              <strong>{company}</strong>
              {row.driveName && <small className="sp-company-details">{row.driveName}</small>}
              {row.status && <small className="sp-company-details">{row.isPast ? 'Past drive' : row.status.replaceAll('_', ' ').toLowerCase()}</small>}
              {(row.companyIndustry || row.companyType || row.companyLocation || row.companyEmail || row.companyPhone || row.companyContact || row.companyDescription) && <small className="sp-company-details">
                {[row.companyIndustry, row.companyType, row.companyLocation, row.companyEmail, row.companyPhone, row.companyContact, row.companyDescription].filter(Boolean).join(' · ')}
              </small>}
              {row.companyWebsite && <a className="sp-company-website" href={/^https?:\/\//i.test(row.companyWebsite) ? row.companyWebsite : `https://${row.companyWebsite}`} target="_blank" rel="noreferrer">Company website</a>}
            </td>
            <td>{show(row.jobTitle ?? row.jobRole ?? row.role)}
              {row.location && <small className="sp-company-details">{row.location}</small>}
              {row.selectionRounds && <small className="sp-company-details">Rounds: {row.selectionRounds}</small>}
            </td><td>{packageText(row)}</td><td>{dateText(row.driveDate ?? row.driveAt ?? row.applicationDeadline)}{row.applicationDeadline && <small className="sp-company-details">Apply by {appointment(row.applicationDeadline)}</small>}</td>
            <td><div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>{alreadyApplied ? <span className={`sp-status sp-status-${statusName(application)}`}>{statusLabel(application.applicationStatus ?? application.status)}</span> : canApply ? <button className="sp-apply-button" type="button" disabled={busyId === String(id)} onClick={() => setSelectedDrive(row)}>{busyId === String(id) ? 'Submitting…' : 'Apply Now'}</button> : <span className={isClosed ? 'sp-drive-ended' : 'sp-ineligible'} title={driveCriteria(row) || row.applyLabel || ''}>{driveActionMessage(row, row.eligible == null ? null : eligibleForDrive, isClosed)}</span>}<button className="sp-details-button" type="button" onClick={() => setSelectedDrive({ ...row, isViewOnly: !canApply || alreadyApplied })}>{drivePapers.length ? `Details & Papers (${drivePapers.length})` : 'Details'}</button></div></td>
          </tr>})}
          {!pageRows.length && <tr><td colSpan="5" className="sp-empty">{loading ? 'Loading published drives...' : error ? 'Placement drives could not be loaded.' : 'No published placement drives match your search.'}</td></tr>}
        </tbody></table></div>
        <footer className="sp-table-footer"><span>{visibleDrives.length ? `Showing ${(page - 1) * pageSize + 1}-${Math.min(page * pageSize, visibleDrives.length)} of ${visibleDrives.length} drives` : 'No placement drives available'}</span><div><button type="button" onClick={() => setPage(value => Math.max(1, value - 1))} disabled={page <= 1}>Previous</button><span>{page} / {maxPages}</span><button type="button" onClick={() => setPage(value => Math.min(maxPages, value + 1))} disabled={page >= maxPages}>Next</button></div></footer>
      </section>

      <section className="sp-panel sp-statistics">
        <SectionHeading icon={FiCode} title="My Application Status" />
        {applications.length ? <div className="sp-stat-content">
          <div className="sp-donut" style={{ '--placed': selected * 100 / applications.length + '%', '--higher': inShortlist * 100 / applications.length + '%' }}><div><strong>{applications.length}</strong><span>Total</span></div></div>
          <ul className="sp-legend">
            <li><i className="placed" />Selected <b>{selected}</b></li>
            <li><i className="higher" />Shortlisted <b>{inShortlist}</b></li>
            <li><i className="not-placed" />Other statuses <b>{applications.length - selected - inShortlist}</b></li>
          </ul>
        </div> : <p className="sp-empty">Application statistics will appear after you apply.</p>}
      </section>

      <section className="sp-panel sp-applications" id="my-applications">
        <SectionHeading icon={FiBriefcase} title="My Applications" to={showAllApplications ? undefined : '/student-portal/placements?view=applications'}>{showAllApplications && <button className="sp-view-summary" type="button" onClick={() => setSearchParams({})}>Back to summary</button>}</SectionHeading>
        <div className="sp-table-wrap"><table><thead><tr><th>Company</th><th>Role</th><th>Package</th><th>Status</th><th>Applied On</th><th>Details</th></tr></thead><tbody>
          {(showAllApplications ? applications : applications.slice(0, 5)).map((row, index) => { const status = statusName(row); const rawAppStatus = String(row.applicationStatus ?? row.status ?? '').toUpperCase(); const canWithdraw = !row.selection && ['APPLIED', 'UNDER_REVIEW', 'ON_HOLD'].includes(rawAppStatus); const relatedDrive = drives.find(drive => String(driveId(drive)) === String(row.driveId ?? row.placementDriveId)); return <tr key={row.applicationId ?? row.id ?? index}><td><strong>{driveCompany(row)}</strong></td><td>{show(row.jobTitle ?? row.jobRole ?? row.role)}</td><td>{packageText(row.packageLpa != null ? row : relatedDrive || row)}</td><td><span className={`sp-status sp-status-${status}`}>{statusLabel(row.applicationStatus ?? row.status)}</span>{row.remarks && <small className="sp-company-details">{row.remarks}</small>}</td><td>{dateText(row.appliedAt ?? row.appliedDate ?? row.createdAt)}</td><td><div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}><button className="sp-details-button" type="button" onClick={() => setSelectedDrive({ ...(relatedDrive || {}), ...row, isApplicationDetails: true })}>View</button>{canWithdraw && <button className="sp-details-button" type="button" disabled={busyId === `withdraw-${row.applicationId}`} onClick={() => withdrawApplication(row.applicationId, driveCompany(row))}>{busyId === `withdraw-${row.applicationId}` ? 'Withdrawing…' : 'Withdraw'}</button>}</div></td></tr>})}
          {!applications.length && <tr><td colSpan="6" className="sp-empty">{loading ? 'Loading your applications…' : 'You have not applied to any placement drives yet.'}</td></tr>}
        </tbody></table></div>
        {(showAllApplications ? applications : applications.slice(0, 5)).some(row => row.interviews?.length || row.selection) && <div className="sp-placement-updates">
          {(showAllApplications ? applications : applications.slice(0, 5)).filter(row => row.interviews?.length || row.selection).map(row => { const sel = row.selection; const offerIssued = sel?.selectionStatus === 'SELECTED' && sel?.offerStatus === 'ISSUED' && (!sel?.offerExpiresAt || new Date(sel.offerExpiresAt) > new Date()); return <article className="sp-placement-update" key={`updates-${row.applicationId}`}>
            <header><strong>{driveCompany(row)} · {row.jobTitle}</strong><span className={`sp-status sp-status-${statusName(row)}`}>{statusName(row).replace(/-/g, ' ')}</span></header>
            {row.interviews?.length > 0 && <div className="sp-placement-interviews"><h3><FiCalendar /> Interview schedule</h3>{row.interviews.map(interview => <p key={interview.interviewId}><strong>{interview.roundName}</strong> · {appointment(interview.scheduledAt)} · {interview.interviewMode}{interview.venue ? ` · ${interview.venue}` : ''}{/^https?:\/\//i.test(interview.meetingUrl) ? <> · <a href={interview.meetingUrl} target="_blank" rel="noreferrer">Join interview</a></> : ''}{interview.interviewerName ? ` · Interviewer: ${interview.interviewerName}` : ''} · {String(interview.interviewStatus || '').replaceAll('_', ' ')}</p>)}</div>}
            {sel && <div className="sp-placement-selection"><h3><FiAward /> {sel.offerStatus === 'REVOKED' ? 'Offer revoked' : sel.selectionStatus === 'SELECTED' ? 'You have been selected' : `Selection update: ${sel.selectionStatus}`}</h3>{sel.selectionStatus === 'SELECTED' && <p>{[sel.offeredJobTitle, sel.offeredCtc != null ? `${sel.currencyCode} ${Number(sel.offeredCtc).toLocaleString('en-IN')}` : null, sel.jobLocation, sel.offerStatus !== 'NOT_ISSUED' ? `Offer: ${sel.offerStatus}` : null, sel.expectedJoiningDate ? `Expected joining: ${dateText(sel.expectedJoiningDate)}` : null, sel.offerExpiresAt ? `Respond by: ${dateText(sel.offerExpiresAt)}` : null].filter(Boolean).join(' · ')}</p>}{sel.remarks && <p>{sel.remarks}</p>}{sel.offerLetterPath && /^https?:\/\//i.test(sel.offerLetterPath) && <p><a href={sel.offerLetterPath} target="_blank" rel="noreferrer">View Offer Letter</a></p>}{offerIssued && <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}><button type="button" className="sp-apply-button" disabled={busyId === `offer-${row.applicationId}`} onClick={() => respondOffer(row.applicationId, 'ACCEPTED', driveCompany(row))}>{busyId === `offer-${row.applicationId}` ? 'Saving…' : 'Accept Offer'}</button><button type="button" className="sp-details-button" disabled={busyId === `offer-${row.applicationId}`} onClick={() => respondOffer(row.applicationId, 'DECLINED', driveCompany(row))}>Decline Offer</button></div>}</div>}
          </article>})}
        </div>}
      </section>

      </>}
      <section className="sp-panel sp-resources">
        <SectionHeading icon={FiMonitor} title="Placement Training & Resources" />
        <div className="sp-resource-grid">
          <article className="sp-resource sp-resource-purple"><FiBookOpen /><h3>Aptitude Preparation</h3><Link to="/student-portal/placement-training-resources">Practice Tests <FiArrowRight /></Link></article>
          <article className="sp-resource sp-resource-green"><FiCode /><h3>Technical Interview Preparation</h3><Link to="/student-portal/placement-training-resources?tab=technical">Learn More <FiArrowRight /></Link></article>
          <article className="sp-resource sp-resource-orange"><FiUsers /><h3>Mock Interviews</h3><Link to="/student-portal/placement-training-resources?tab=mock">Schedule <FiArrowRight /></Link></article>
        </div>
        <section className="sp-published-resource-list" aria-label="Published placement resources">
          <h3><FiFileText aria-hidden="true" /> Published materials</h3>
          {resourcesError && <p className="sp-resource-feedback" role="alert">{resourcesError}</p>}
          {resourcesLoading ? <p className="sp-resource-empty" role="status">Loading published materials…</p> : trainingResources.length ? <ul>
            {trainingResources.map(resource => <li key={resource.resourceId}>
              <div className="sp-published-resource-copy">
                <strong>{resource.title}</strong>
                <small>{[resource.companyName, resource.driveName, resource.jobRole, resource.type?.replaceAll('_', ' ')].filter(Boolean).join(' · ')}</small>
                {resource.description && <p>{resource.description}</p>}
              </div>
              {resource.fileName ? <button type="button" disabled={busyId === `resource-${resource.resourceId}`} onClick={() => downloadTrainingResource(resource)}><FiDownload /> {busyId === `resource-${resource.resourceId}` ? 'Downloading…' : 'Download'}</button> : resource.link ? <a href={resource.link} target="_blank" rel="noopener noreferrer"><FiExternalLink /> Open</a> : <span className="sp-resource-no-content">No file attached</span>}
            </li>)}
          </ul> : !resourcesError && <p className="sp-resource-empty">No published materials are available for your account yet.</p>}
        </section>
      </section>
    </div>

    <aside className="sp-career-banner"><span className="sp-trophy" aria-hidden="true"><FiAward /></span><div><h2>Your Career Begins Here!</h2><p>Get ready, apply to the best companies and build a successful career.</p></div><span className="sp-banner-art" aria-hidden="true"><svg viewBox="0 0 220 90" role="img"><path d="M0 80h220M12 80V43h48v37M19 43l17-14 17 14M26 53h7v8h-7zm14 0h7v8h-7zM72 80V23h54v57M79 33h8v9h-8zm16 0h8v9h-8zm16 0h8v9h-8zM79 49h8v9h-8zm16 0h8v9h-8zm16 0h8v9h-8zM144 80V45h34v35m-28-35 11-11 11 11m-18 9h7v9h-7zm12 0h7v9h-7z" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="192" cy="36" r="10" fill="#f1b18c"/><path d="M181 34q2-17 20-9l4 9-6-4-5 2-7-1z" fill="#253454"/><path d="M179 79V57q13-10 26 0v22z" fill="#3f76b8"/><path d="m179 62-12 13m38-13 9 12" fill="none" stroke="#f1b18c" strokeWidth="5" strokeLinecap="round"/><path d="m188 57 4 7 5-7" fill="none" stroke="#fff" strokeWidth="2"/></svg></span></aside>
    {selectedDrive && (() => { const modalDriveId = driveId(selectedDrive); const modalPapers = trainingResources.filter(res => String(res.driveId || '') === String(modalDriveId) || (selectedDrive.companyId && String(res.companyId || '') === String(selectedDrive.companyId))); const readOnlyModal = Boolean(selectedDrive.isApplicationDetails || selectedDrive.isViewOnly); return <div className="sp-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedDrive(null) }}><section className="sp-apply-modal" role="dialog" aria-modal="true" aria-labelledby="sp-modal-title"><header><div><small>{selectedDrive.isApplicationDetails ? 'APPLICATION DETAILS' : selectedDrive.isViewOnly ? 'DRIVE DETAILS' : 'PLACEMENT APPLICATION'}</small><h2 id="sp-modal-title">{selectedDrive.isApplicationDetails ? 'Your application' : selectedDrive.isViewOnly ? (selectedDrive.driveName || 'Drive details') : 'Review before applying'}</h2></div><button type="button" className="sp-modal-close" onClick={() => setSelectedDrive(null)} aria-label="Close"><FiX /></button></header><div className="sp-modal-body"><div className="sp-modal-company"><span className="sp-company-logo">{driveCompany(selectedDrive).slice(0, 2).toUpperCase()}</span><div><strong>{driveCompany(selectedDrive)}</strong><span>{selectedDrive.jobTitle ?? selectedDrive.jobRole ?? 'Placement opportunity'}</span></div></div><dl className="sp-drive-details"><div><dt>Package</dt><dd>{packageText(selectedDrive)}</dd></div><div><dt>Drive date</dt><dd>{dateText(selectedDrive.driveDate ?? selectedDrive.driveAt)}</dd></div><div><dt>Application deadline</dt><dd>{dateText(selectedDrive.applicationDeadline)}</dd></div><div><dt>Location</dt><dd>{selectedDrive.location || selectedDrive.jobLocation || 'Not specified'}</dd></div>{selectedDrive.selectionRounds && <div><dt>Selection rounds</dt><dd>{selectedDrive.selectionRounds}</dd></div>}{selectedDrive.companyDescription && <div className="sp-criteria"><dt>Company &amp; drive info</dt><dd>{selectedDrive.companyDescription}</dd></div>}<div className="sp-criteria"><dt>Eligibility criteria</dt><dd>{driveCriteria(selectedDrive) || (selectedDrive.eligible ? 'You meet the configured eligibility criteria.' : 'Eligibility has not been confirmed for this drive.')}</dd></div></dl>{modalPapers.length > 0 && <div className="sp-student-profile"><h3>Question papers &amp; drive materials ({modalPapers.length})</h3><ul style={{ margin: '8px 0 0', paddingLeft: '18px', display: 'grid', gap: '6px' }}>{modalPapers.map(paper => <li key={paper.resourceId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}><span><strong>{paper.title}</strong>{paper.type ? ` (${paper.type.replaceAll('_', ' ')})` : ''}</span>{paper.fileName ? <button type="button" className="sp-details-button" disabled={busyId === `resource-${paper.resourceId}`} onClick={() => downloadTrainingResource(paper)}><FiDownload /> {busyId === `resource-${paper.resourceId}` ? 'Downloading…' : 'Download PDF'}</button> : paper.link ? <a href={paper.link} target="_blank" rel="noopener noreferrer">Open Link</a> : null}</li>)}</ul></div>}<div className="sp-student-profile"><h3>Your profile</h3><p><strong>{profile?.fullName || profile?.studentName || 'Student profile'}</strong><span>{profile?.registrationNumber || profile?.identifier || profile?.studentId ? `ID: ${profile.registrationNumber || profile.identifier || profile.studentId}` : ''}</span><span>{profile?.email || ''}</span><span>{[profile?.course, profile?.branch, profile?.academicYear].filter(Boolean).join(' · ')}</span></p></div>{!readOnlyModal && <p className="sp-redirect-note">We’ll record your application initiation, then open the company’s configured website in a new tab. Complete the application on that website.</p>}</div><footer><button type="button" className="sp-secondary-button" onClick={() => setSelectedDrive(null)}>Close</button>{!readOnlyModal && <button type="button" className="sp-apply-button sp-confirm-apply" disabled={busyId === String(modalDriveId)} onClick={() => apply(selectedDrive)}>{busyId === String(modalDriveId) ? 'Submitting…' : 'Continue to company site'}</button>}</footer></section></div> })()}
    {notice && <div className="sp-success-toast" role="status">{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss notification"><FiX /></button></div>}
  </main>
}
