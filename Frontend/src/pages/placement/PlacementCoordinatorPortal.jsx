import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  FiAward, FiBell, FiBriefcase, FiCalendar, FiClipboard, FiFileText, FiFolder, FiGrid, FiUsers, FiUser, FiDownload, FiPlus, FiTrendingUp,
} from 'react-icons/fi'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { getAuthStorage } from '../../auth/auth.js'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { announcementsApi } from '../../api/apiEndpoints.js'
import ExportMenu from '../../components/ExportMenu.jsx'
import useScopedModule from '../../services/useScopedModule.js'
import * as placementApi from '../../services/scopedModulesService.js'
import { placementDateLabel, placementMoney, placementMoneyRange } from '../../utils/placementWorkflow.js'
import StaffPortalLayout from '../staff-portal/StaffPortalLayout.jsx'
import StaffDocuments from '../staff-portal/StaffDocuments.jsx'
import { MyProfile } from '../profile/MyProfile.jsx'
import { getStaffEmployeeIdentity, isPlacementCoordinator } from '../staff-portal/staffPortalConfig.js'
import PlacementWorkspace from '../campus/PlacementWorkspace.jsx'
import { exportToXlsx } from '../../utils/exportUtils.js'
import campusHero from '../../assets/college-campus-hero.png'
import './placement-coordinator.css'

const EMPTY = { companies: [], drives: [], applications: [], interviews: [], offers: [], students: [], rules: [], eligibility: [], resourceErrors: {} }
const nav = [
  ['dashboard', 'Home', FiGrid], ['interviews', 'Calendar', FiCalendar], ['students', 'Students', FiUsers],
  ['companies', 'Companies', FiBriefcase], ['drives', 'Job Tracker', FiClipboard], ['applications', 'Applications', FiFileText],
  ['tracking', 'Placement Tracking', FiAward], ['offers', 'Offers', FiFileText],
  ['reports', 'Reports', FiGrid], ['notices', 'Announcements', FiBell], ['documents', 'Documents', FiFolder], ['profile', 'My Profile', FiUser],
].map(([key, label, icon]) => ({ key, label, icon, path: `/placement-coordinator/${key}`, desc: 'Placement coordinator workspace.' }))

const SCREEN_COPY = Object.fromEntries(nav.map(item => [item.key, item]))
const normalize = value => String(value ?? '').trim().toLowerCase()
const studentName = row => row.studentName || row.fullName || row.name || 'Unnamed student'
const studentCode = row => row.rollNumber || row.studentCode || row.admissionNumber || row.registrationNumber || '—'
const departmentOf = row => row.departmentName || row.department || row.courseName || 'Unassigned'
const placementState = row => String(row.selectionStatus || row.placementStatus || row.offerStatus || row.applicationStatus || row.status || '').toUpperCase()
const activePlaced = row => ['SELECTED', 'ACCEPTED', 'JOINED', 'ISSUED'].includes(placementState(row))
const dateValue = row => row.driveStartAt || row.scheduledAt || row.offerIssuedAt || row.appliedAt || row.createdAt
const safeCount = value => Number.isFinite(Number(value)) ? Number(value) : 0

export default function PlacementCoordinatorPortal({ initialScreen } = {}) {
  const { screen: routeScreen } = useParams()
  const screen = routeScreen || initialScreen || 'dashboard'
  const { canAction } = useScreenAccess()
  const coordinator = isPlacementCoordinator(getStaffEmployeeIdentity())
  const current = SCREEN_COPY[screen] || SCREEN_COPY.dashboard
  const view = canAction('/placement', 'view')
  const page = (() => {
    if (!view && !coordinator) return <AccessNotice />
    if (screen === 'dashboard') return <PlacementDashboard />
    if (screen === 'students') return <StudentManagement />
    if (screen === 'companies') return <PlacementWorkspace embedded initialTab="companies" />
    if (screen === 'drives') return <PlacementWorkspace embedded initialTab="drives" />
    if (screen === 'applications') return <PlacementWorkspace embedded initialTab="applications" />
    if (screen === 'interviews') return <PlacementWorkspace embedded initialTab="interviews" />
    if (screen === 'tracking' || screen === 'offers') return <PlacementWorkspace embedded initialTab="offers" />
    if (screen === 'notices') return <PlacementNotices />
    if (screen === 'documents') return <StaffDocuments />
    if (screen === 'profile') return <MyProfile layout={PlacementProfileLayout} />
    if (screen === 'reports') return <PlacementReports />
    return <PlacementDashboard />
  })()

  return <div className="placement-coordinator-shell"><StaffPortalLayout
    currentScreen={current.key}
    title={current.label}
    subtitle="Placement Coordinator Portal"
    navigation={nav}
  >{page}</StaffPortalLayout></div>
}

function PlacementProfileLayout({ children }) {
  return children
}

function usePlacementData() {
  const academic = useAcademic()
  const scope = { collegeId: academic.selectedCollegeId, academicYearId: academic.selectedAcademicYearId, enabled: Boolean(academic.selectedCollegeId) }
  const result = useScopedModule(placementApi.loadPlacements, scope, EMPTY)
  return { ...result, academic, scope }
}

function AccessNotice() {
  return <main className="pc-page"><section className="pc-card pc-empty"><h1>Placement access is not enabled</h1><p>Ask your college administrator to grant your role View access to the Placement module.</p></section></main>
}

function PlacementDashboard() {
  const { data, state, reload } = usePlacementData()
  const [view, setView] = useState('overview')
  const students = data.students || []
  const offers = data.offers || []
  const placedIds = new Set(offers.filter(activePlaced).map(row => String(row.studentId)))
  const eligibleIds = new Set((data.eligibility || []).filter(row => String(row.eligibilityStatus || '').toUpperCase() === 'ELIGIBLE').map(row => String(row.studentId)))
  const eligible = eligibleIds.size || students.filter(row => row.placementEligible === true || row.isPlacementEligible === true || String(row.eligibilityStatus || '').toUpperCase() === 'ELIGIBLE').length
  const placementPercent = students.length ? Math.round((placedIds.size / students.length) * 100) : 0
  const departments = useMemo(() => {
    const byDepartment = new Map()
    for (const student of students) {
      const key = departmentOf(student)
      const row = byDepartment.get(key) || { department: key, students: 0, placed: 0 }
      row.students += 1
      if (placedIds.has(String(student.studentId ?? student.id))) row.placed += 1
      byDepartment.set(key, row)
    }
    return [...byDepartment.values()].sort((a, b) => b.students - a.students).slice(0, 8)
  }, [students, offers])
  const statusData = [
    { name: 'Placed', value: placedIds.size, color: '#14866d' },
    { name: 'Eligible / active', value: Math.max(eligible - placedIds.size, 0), color: '#3478d4' },
    { name: 'Other', value: Math.max(students.length - Math.max(eligible, placedIds.size), 0), color: '#a8b7c9' },
  ].filter(row => row.value > 0)
  const activeDrives = (data.drives || []).filter(row => ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING'].includes(String(row.driveStatus || row.status).toUpperCase()))
  const upcomingDrives = [...(data.drives || [])].filter(row => row.driveStartAt && new Date(row.driveStartAt) >= new Date(new Date().toDateString())).sort((a, b) => new Date(a.driveStartAt) - new Date(b.driveStartAt)).slice(0, 4)
  const recruiters = (data.companies || []).map(company => {
    const id = String(company.companyId ?? company.id)
    const selectedOffers = offers.filter(row => String(row.companyId) === id && activePlaced(row))
    return { name: company.companyName || company.name || 'Company', placed: selectedOffers.length }
  }).sort((a, b) => b.placed - a.placed).slice(0, 4)
  const needsAttention = departments.map(row => ({ ...row, rate: row.students ? Math.round(row.placed / row.students * 100) : 0 })).filter(row => row.rate < 75).slice(0, 4)
  const quickActions = [
    { label: 'Manage students', caption: 'Review student eligibility', icon: FiUsers, to: '/placement-coordinator/students' },
    { label: 'Export placement data', caption: 'Download reports', icon: FiDownload, to: '/placement-coordinator/reports' },
    { label: 'Add company', caption: 'Register a recruiter', icon: FiBriefcase, to: '/placement-coordinator/companies' },
    { label: 'Add placement drive', caption: 'Post an opportunity', icon: FiPlus, to: '/placement-coordinator/drives' },
    { label: 'Schedule interview', caption: 'Plan interview rounds', icon: FiCalendar, to: '/placement-coordinator/interviews' },
  ]
  return <main className="pc-page pc-dashboard-reference">
    <div className="pc-dashboard-toolbar"><div className="pc-view-tabs" role="tablist" aria-label="Dashboard view"><button type="button" role="tab" aria-selected={view === 'overview'} className={view === 'overview' ? 'is-active' : ''} onClick={() => setView('overview')}>Overview</button><button type="button" role="tab" aria-selected={view === 'analytics'} className={view === 'analytics' ? 'is-active' : ''} onClick={() => setView('analytics')}>Analytics</button></div><ExportMenu rows={reportExportRows(students, eligible, placedIds.size, placementPercent, data.companies.length, activeDrives.length)} columns={[{ key: 'metric', label: 'Metric' }, { key: 'value', label: 'Value' }]} filename="placement-dashboard" title="Placement Dashboard" reportType="Excel" onDownload={exportToXlsx} includeCsv /></div>
    <section className="pc-reference-metrics" aria-label="Placement summary">
      <Metric label="Total students" value={state.loading ? '…' : students.length} icon={FiUsers} tone="blue" />
      <Metric label="Students placed" value={state.loading ? '…' : placedIds.size} icon={FiAward} tone="green" />
      <Metric label="Placement rate" value={state.loading ? '…' : `${placementPercent}%`} icon={FiTrendingUp} tone="orange" />
      <Metric label="Active jobs" value={state.loading ? '…' : activeDrives.length} icon={FiBriefcase} tone="purple" />
    </section>
    {state.error && <InlineError message={state.error.message || 'Placement data could not be loaded.'} retry={() => reload()} />}
    <Panel title="Quick Actions" className="pc-quick-actions"><p className="pc-panel-subtitle">Common actions and shortcuts</p><div>{quickActions.map(action => { const Icon = action.icon; return <Link key={action.label} to={action.to}><span><Icon aria-hidden="true" /></span><strong>{action.label}</strong><small>{action.caption}</small></Link> })}</div></Panel>
    <section className="pc-dashboard-grid">
      {view === 'overview' ? <>
        <Panel title="Upcoming deadlines"><p className="pc-panel-subtitle">Critical application windows</p><CompactList rows={upcomingDrives} empty="No upcoming drive deadlines." render={row => <><strong>{row.jobTitle || row.driveName || row.title || 'Placement drive'}</strong><span>{row.companyName || 'Recruiter'} · {placementDateLabel(row.applicationEndAt || row.driveStartAt)}</span></>} /></Panel>
        <Panel title="Top recruiters"><p className="pc-panel-subtitle">Companies with the most placements</p><CompactList rows={recruiters} empty="Placement results will appear after selections are recorded." render={row => <><strong>{row.name}</strong><span>{row.placed} students placed</span></>} /></Panel>
        <Panel title="Needs attention"><p className="pc-panel-subtitle">Departments with placement rates below 75%</p><CompactList rows={needsAttention} empty="Department placement rates are on track." render={row => <><strong>{row.department}</strong><span>{row.placed} of {row.students} students placed · {row.rate}%</span></>} /></Panel>
      </> : <>
        <Panel title="Department placement statistics" className="pc-panel--wide">{departments.length ? <SimpleBarChart data={departments} labelKey="department" series={[{ key: 'students', name: 'Registered', color: '#3478d4' }, { key: 'placed', name: 'Placed', color: '#14866d' }]} /> : <EmptyCopy loading={state.loading} error={data.resourceErrors?.students} message="Student department statistics will appear when records are available." />}</Panel>
        <Panel title="Placement status overview">{statusData.length ? <SimpleDonutChart data={statusData} /> : <EmptyCopy loading={state.loading} message="Placement status will appear as records are loaded." />}</Panel>
      </>}
    </section>
  </main>
}

function StudentManagement() {
  const { data, state, reload, academic } = usePlacementData()
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const [eligibility, setEligibility] = useState('')
  const [academicYear, setAcademicYear] = useState('')
  const [selected, setSelected] = useState(null)
  const students = data.students || []
  const departments = [...new Set(students.map(departmentOf))].sort()
  const filtered = students.filter(row => {
    const name = studentName(row)
    const code = studentCode(row)
    const eligible = row.placementEligible === true || row.isPlacementEligible === true || String(row.eligibilityStatus || '').toUpperCase() === 'ELIGIBLE' || data.eligibility?.some(item => String(item.studentId) === String(row.studentId ?? row.id) && String(item.eligibilityStatus).toUpperCase() === 'ELIGIBLE')
    return (!query || `${name} ${code}`.toLowerCase().includes(query.toLowerCase())) && (!department || departmentOf(row) === department) && (!academicYear || String(row.academicYearId ?? row.yearId ?? '') === academicYear) && (!eligibility || (eligibility === 'eligible') === eligible)
  })
  return <main className="pc-page">
    <PageHeading title="Student Management" description="Review student placement profiles, academic standing, eligibility and resumes." />
    {data.resourceErrors?.students && <InlineError message="Student records require Student Profiles view access. Ask your administrator to grant it." retry={() => reload()} />}
    <section className="pc-card">
      <div className="pc-toolbar"><label className="pc-search"><span className="sr-only">Search students</span><input type="search" placeholder="Search by student name or roll number" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label>Department<select value={department} onChange={event => setDepartment(event.target.value)}><option value="">All departments</option>{departments.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Academic year<select value={academicYear} onChange={event => setAcademicYear(event.target.value)}><option value="">Current scope</option>{(academic.academicYears || []).map(row => <option key={row.academicYearId || row.id} value={row.academicYearId || row.id}>{row.academicYearName || row.yearName || row.name}</option>)}</select></label>
        <label>Eligibility<select value={eligibility} onChange={event => setEligibility(event.target.value)}><option value="">All students</option><option value="eligible">Eligible</option><option value="other">Not eligible / pending</option></select></label>
        <span className="pc-count">{filtered.length} students</span>
      </div>
      <div className="pc-table-wrap"><table className="pc-table"><thead><tr><th>Student</th><th>Roll number</th><th>Department</th><th>Year / batch</th><th>CGPA</th><th>Backlogs</th><th>Eligibility</th><th /></tr></thead><tbody>
        {filtered.map(row => { const eligible = row.placementEligible === true || row.isPlacementEligible === true || String(row.eligibilityStatus || '').toUpperCase() === 'ELIGIBLE'; return <tr key={row.studentId || row.id}><td><strong>{studentName(row)}</strong><small>{row.email || row.studentEmail || '—'}</small></td><td>{studentCode(row)}</td><td>{departmentOf(row)}</td><td>{row.graduationYear || row.batch || row.academicYearName || '—'}</td><td>{row.cgpa ?? row.cgpaValue ?? row.currentCgpa ?? '—'}</td><td>{row.backlogCount ?? row.backlogs ?? row.activeBacklogs ?? '—'}</td><td><span className={`pc-badge ${eligible ? 'is-good' : ''}`}>{eligible ? 'Eligible' : row.eligibilityStatus || 'Pending'}</span></td><td><button type="button" className="pc-link-button" onClick={() => setSelected(row)}>View profile</button></td></tr> })}
      </tbody></table>{!filtered.length && <EmptyCopy loading={state.loading} error={data.resourceErrors?.students} message="No student records match these filters." />}</div>
    </section>
    {selected && <div className="pc-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null) }}><section className="pc-modal" role="dialog" aria-modal="true" aria-labelledby="pc-student-title"><header><div><p className="pc-kicker">STUDENT PROFILE</p><h2 id="pc-student-title">{studentName(selected)}</h2></div><button type="button" onClick={() => setSelected(null)} aria-label="Close student profile">×</button></header><dl className="pc-details"><Detail label="Roll number" value={studentCode(selected)} /><Detail label="Department" value={departmentOf(selected)} /><Detail label="Course / branch" value={[selected.courseName, selected.branchName].filter(Boolean).join(' / ') || '—'} /><Detail label="Academic year" value={selected.academicYearName || selected.academicYear || '—'} /><Detail label="CGPA" value={selected.cgpa ?? selected.cgpaValue ?? selected.currentCgpa ?? '—'} /><Detail label="Backlogs" value={selected.backlogCount ?? selected.backlogs ?? '—'} /><Detail label="Technical skills" value={selected.technicalSkills || selected.skills || 'Not provided'} /><Detail label="Soft skills" value={selected.softSkills || 'Not provided'} /><Detail label="Email" value={selected.email || selected.studentEmail || '—'} /><Detail label="Phone" value={selected.mobile || selected.phone || '—'} /></dl>{(selected.resumeUrl || selected.resumePath) && <a className="pc-primary-link" href={selected.resumeUrl || selected.resumePath} target="_blank" rel="noreferrer">Preview resume</a>}</section></div>}
  </main>
}

function PlacementReports() {
  const { data, state } = usePlacementData()
  const students = data.students || []
  const offers = data.offers || []
  const placed = offers.filter(activePlaced)
  const uniquePlaced = new Set(placed.map(row => String(row.studentId)))
  const packages = placed.map(row => safeCount(row.offeredCtc)).filter(value => value > 0)
  const highest = packages.length ? Math.max(...packages) : null
  const average = packages.length ? packages.reduce((sum, value) => sum + value, 0) / packages.length : null
  const departmentData = [...new Set(students.map(departmentOf))].map(name => {
    const members = students.filter(row => departmentOf(row) === name)
    const count = members.filter(row => uniquePlaced.has(String(row.studentId ?? row.id))).length
    return { department: name, registered: members.length, placed: count, percentage: members.length ? Math.round(count / members.length * 100) : 0 }
  }).sort((a, b) => b.percentage - a.percentage)
  const reportRows = [{ metric: 'Registered students', value: students.length }, { metric: 'Eligible students', value: students.filter(row => row.placementEligible === true || row.isPlacementEligible === true || row.eligibilityStatus === 'ELIGIBLE').length }, { metric: 'Placed students', value: uniquePlaced.size }, { metric: 'Unplaced students', value: Math.max(students.length - uniquePlaced.size, 0) }, { metric: 'Highest package', value: highest ? placementMoney(highest) : '—' }, { metric: 'Average package', value: average ? placementMoney(average) : '—' }]
  return <main className="pc-page"><PageHeading title="Reports & Analytics" description="Placement outcomes calculated from the current academic-year placement records." />
    <div className="pc-report-actions"><ExportMenu rows={reportRows} filename="placement-summary" title="Placement Summary" columns={[{ key: 'metric', label: 'Metric' }, { key: 'value', label: 'Value' }]} reportType="Excel" onDownload={exportToXlsx} includeCsv /></div>
    <section className="pc-metrics pc-metrics--reports">{reportRows.map(row => <Metric key={row.metric} label={row.metric} value={state.loading ? '…' : row.value} />)}</section>
    <section className="pc-dashboard-grid"><Panel title="Department-wise placement percentage" className="pc-panel--wide">{departmentData.length ? <SimpleBarChart data={departmentData} labelKey="department" unit="%" maxOverride={100} series={[{ key: 'percentage', name: 'Placed', color: '#3478d4' }]} /> : <EmptyCopy loading={state.loading} message="Department data is not available." />}</Panel>
      <Panel title="Selection round statistics">{data.interviews?.length ? <SimpleBarChart data={[...new Set(data.interviews.map(row => row.roundName || row.roundType || 'Interview'))].map(round => ({ round, scheduled: data.interviews.filter(row => (row.roundName || row.roundType || 'Interview') === round).length, passed: data.interviews.filter(row => (row.roundName || row.roundType || 'Interview') === round && String(row.interviewResult || '').toUpperCase() === 'PASSED').length }))} labelKey="round" series={[{ key: 'scheduled', name: 'Scheduled', color: '#3478d4' }, { key: 'passed', name: 'Passed', color: '#14866d' }]} /> : <EmptyCopy loading={state.loading} message="Interview rounds will appear when interview results are recorded." />}</Panel>
    </section>
    <Panel title="Department report"><div className="pc-table-wrap"><table className="pc-table"><thead><tr><th>Department</th><th>Registered</th><th>Placed</th><th>Placement rate</th></tr></thead><tbody>{departmentData.map(row => <tr key={row.department}><td>{row.department}</td><td>{row.registered}</td><td>{row.placed}</td><td>{row.percentage}%</td></tr>)}</tbody></table></div></Panel>
  </main>
}

function PlacementNotices() {
  const { selectedCollegeId } = useAcademic()
  const { canAction } = useScreenAccess()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const load = async () => {
    setLoading(true); setError('')
    try { setItems(await announcementsApi.listManage({ collegeId: selectedCollegeId })) }
    catch (reason) { setError(reason.message || 'Notices could not be loaded.') }
    finally { setLoading(false) }
  }
  useEffect(() => { if (selectedCollegeId) void load(); else { setItems([]); setLoading(false) } }, [selectedCollegeId])
  const filtered = items.filter(row => `${row.title || ''} ${row.category || ''} ${row.description || ''}`.toLowerCase().includes(query.toLowerCase()))
  const save = async event => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const payload = { title: form.title, description: form.description, category: form.category || 'Placement', priority: form.priority || 'Normal', isImportant: Boolean(form.isImportant), targetAudience: form.targetAudience || 'All', status: form.status || 'Draft' }
      if (form.id) await announcementsApi.update(form.id, payload, { collegeId: selectedCollegeId })
      else await announcementsApi.create(payload, { collegeId: selectedCollegeId })
      setForm(null); await load()
    } catch (reason) { setError(reason.message || 'Notice could not be saved.') } finally { setBusy(false) }
  }
  const changeStatus = async (row, status) => {
    try { await announcementsApi.updateStatus(row.announcementId || row.id, status, selectedCollegeId); await load() }
    catch (reason) { setError(reason.message || 'Notice status could not be updated.') }
  }
  const remove = async row => {
    if (!window.confirm(`Delete “${row.title}”?`)) return
    try { await announcementsApi.remove(row.announcementId || row.id, { collegeId: selectedCollegeId }); await load() }
    catch (reason) { setError(reason.message || 'Notice could not be deleted.') }
  }
  return <main className="pc-page"><PageHeading title="Notices & Announcements" description="Publish placement updates and important campus communications." action={canAction('/placement', 'create') && <button className="pc-primary-link" type="button" onClick={() => setForm({ title: '', description: '', category: 'Placement', priority: 'Normal', targetAudience: 'All', status: 'Draft' })}>Create notice</button>} />
    <section className="pc-card"><div className="pc-toolbar"><label className="pc-search"><span className="sr-only">Search notices</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search notices..." /></label><span className="pc-count">{filtered.length} notices</span></div>
    {error && <InlineError message={error} retry={load} />}{loading ? <p className="pc-empty-copy">Loading notices...</p> : <div className="pc-table-wrap"><table className="pc-table"><thead><tr><th>Title</th><th>Category</th><th>Audience</th><th>Published</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.map(row => <tr key={row.announcementId || row.id}><td><strong>{row.title}</strong><small>{row.description}</small></td><td>{row.category || 'General'}</td><td>{row.targetAudience || 'All'}</td><td>{placementDateLabel(row.publishedOn || row.createdAt)}</td><td><span className="pc-badge">{row.status || 'Published'}</span></td><td><div className="pc-row-actions">{canAction('/placement', 'edit') && <button className="pc-link-button" type="button" onClick={() => setForm({ ...row, id: row.announcementId || row.id })}>Edit</button>}{canAction('/placement', 'edit') && <button className="pc-link-button" type="button" onClick={() => changeStatus(row, String(row.status).toLowerCase() === 'published' ? 'Draft' : 'Published')}>{String(row.status).toLowerCase() === 'published' ? 'Unpublish' : 'Publish'}</button>}{canAction('/placement', 'delete') && <button className="pc-link-button is-danger" type="button" onClick={() => remove(row)}>Delete</button>}</div></td></tr>)}</tbody></table>{!filtered.length && <EmptyCopy loading={false} message="No notices match your search." />}</div>}</section>
    {form && <div className="pc-modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setForm(null) }}><form className="pc-modal" role="dialog" aria-modal="true" onSubmit={save}><header><h2>{form.id ? 'Edit notice' : 'Create notice'}</h2><button type="button" onClick={() => setForm(null)}>×</button></header><div className="pc-form-grid"><label>Title<input required value={form.title || ''} onChange={e => setForm({ ...form, title: e.target.value })} /></label><label>Category<input value={form.category || ''} onChange={e => setForm({ ...form, category: e.target.value })} /></label><label>Audience<select value={form.targetAudience || 'All'} onChange={e => setForm({ ...form, targetAudience: e.target.value })}><option>All</option><option>Students</option><option>Staff</option><option>Placement</option></select></label><label>Priority<select value={form.priority || 'Normal'} onChange={e => setForm({ ...form, priority: e.target.value })}><option>Normal</option><option>High</option><option>Urgent</option></select></label><label className="pc-form-wide">Message<textarea required rows="5" value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })} /></label><label>Status<select value={form.status || 'Draft'} onChange={e => setForm({ ...form, status: e.target.value })}><option>Draft</option><option>Published</option></select></label></div><footer><button className="pc-secondary-button" type="button" onClick={() => setForm(null)}>Cancel</button><button className="pc-primary-link" type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save notice'}</button></footer></form></div>}
  </main>
}

function PageHeading({ title, description, action }) { return <header className="pc-heading"><div><p className="pc-kicker">PLACEMENT COORDINATOR</p><h1>{title}</h1><p>{description}</p></div>{action}</header> }
function Metric({ label, value, icon: Icon, tone = 'blue' }) { return <article className={`pc-metric pc-metric--${tone}`}><span className="pc-metric-icon">{Icon && <Icon aria-hidden="true" />}</span><div><small>{label}</small><strong>{value}</strong></div></article> }
function Panel({ title, children, className = '' }) { return <section className={`pc-card pc-panel ${className}`}><header><h2>{title}</h2></header>{children}</section> }
function CompactList({ rows, render, empty }) { return rows.length ? <ul className="pc-compact-list">{rows.map((row, index) => <li key={row.id ?? row.driveId ?? row.interviewId ?? row.companyId ?? index}>{render(row)}</li>)}</ul> : <p className="pc-empty-copy">{empty}</p> }
function Detail({ label, value }) { return <div><dt>{label}</dt><dd>{value || '—'}</dd></div> }
function EmptyCopy({ loading, error, message }) { return <p className="pc-empty-copy" role={error ? 'alert' : 'status'}>{loading ? 'Loading placement records…' : error?.message || message}</p> }
function InlineError({ message, retry }) { return <div className="pc-inline-error" role="alert"><span>{message}</span><button type="button" onClick={retry}>Retry</button></div> }
function reportExportRows(students, eligible, placed, rate, companies, drives) { return [
  { metric: 'Total students', value: students.length }, { metric: 'Eligible students', value: eligible },
  { metric: 'Students placed', value: placed }, { metric: 'Placement rate', value: `${rate}%` },
  { metric: 'Companies visited', value: companies }, { metric: 'Active jobs', value: drives },
] }

function SimpleBarChart({ data, labelKey, series, unit = '', maxOverride = 0 }) {
  const maxVal = maxOverride || Math.max(1, ...data.flatMap(row => series.map(s => Number(row[s.key]) || 0)))
  return (
    <div className="pc-chart" style={{ display: 'grid', gap: 10, padding: '8px 0', overflowY: 'auto' }}>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
        {series.map(s => (
          <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: s.color, display: 'inline-block' }} />
            {s.name}
          </span>
        ))}
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        {data.map((row, idx) => (
          <div key={row[labelKey] || idx} style={{ display: 'grid', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600 }}>
              <span>{row[labelKey]}</span>
              <span style={{ color: 'var(--text-muted)' }}>
                {series.map(s => `${s.name}: ${row[s.key] ?? 0}${unit}`).join(' · ')}
              </span>
            </div>
            <div style={{ display: 'grid', gap: 3 }}>
              {series.map(s => {
                const val = Number(row[s.key]) || 0
                const pct = Math.min(100, Math.round((val / maxVal) * 100))
                return (
                  <div key={s.key} style={{ height: 8, borderRadius: 999, background: '#edf2f7', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: s.color, borderRadius: 999 }} />
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function SimpleDonutChart({ data }) {
  const total = Math.max(1, data.reduce((sum, item) => sum + (Number(item.value) || 0), 0))
  let offset = 0
  const segments = data.map(item => {
    const start = (offset / total) * 100
    offset += Number(item.value) || 0
    const end = (offset / total) * 100
    return `${item.color} ${start.toFixed(2)}% ${end.toFixed(2)}%`
  })
  return (
    <div className="pc-chart pc-chart--donut" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, flexWrap: 'wrap' }}>
      <div style={{
        width: 148, height: 148, borderRadius: '50%',
        background: `conic-gradient(${segments.join(', ')})`,
        display: 'grid', placeItems: 'center',
      }}>
        <div style={{ width: 88, height: 88, borderRadius: '50%', background: 'var(--surface, #fff)', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 16 }}>
          {total}
        </div>
      </div>
      <div style={{ display: 'grid', gap: 6, fontSize: 12 }}>
        {data.map(item => (
          <span key={item.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: item.color, display: 'inline-block' }} />
            <strong>{item.name}:</strong> {item.value}
          </span>
        ))}
      </div>
    </div>
  )
}
