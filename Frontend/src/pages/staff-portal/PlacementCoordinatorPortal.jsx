import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FiAward, FiBriefcase, FiCalendar, FiCheckCircle, FiDownload, FiFileText, FiRefreshCw, FiTrendingUp } from 'react-icons/fi'
import NavigationIcon from '../../config/NavigationIcon.jsx'
import { useAcademic } from '../../context/AcademicContext'
import * as api from '../../services/scopedModulesService'
import { placementLpaHint, placementMoney } from '../../utils/placementWorkflow'
import PlacementWorkspace from '../campus/PlacementWorkspace.jsx'
import PlacementTrainingResources from './PlacementTrainingResources.jsx'
import PlacementInventoryScreen from './PlacementInventoryScreen.jsx'
import { isPortalPreview } from '../../auth/portalPreview.js'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import './staff-leave.css'
import './placement-coordinator.css'

const TAB_BY_SCREEN = {
  'placement-drives': 'drives',
  'placement-companies': 'companies',
  'placement-applications': 'applications',
  'placement-interviews': 'interviews',
  'placement-offers': 'offers',
}

const PLACEMENT_PREVIEW_RECORDS = {
  'placement-drives': {
    title: 'Recruitment drives', columns: ['Drive', 'Company', 'Role', 'Eligible students', 'Status'],
    rows: [
      ['DRV-2026-021', 'Aster Digital', 'Graduate Engineer Trainee', '42', 'Applications open'],
      ['DRV-2026-018', 'Northstar Systems', 'Associate Software Engineer', '28', 'Shortlisting'],
      ['DRV-2026-011', 'Vertex Manufacturing', 'Graduate Trainee', '16', 'Completed'],
    ],
  },
  'placement-companies': {
    title: 'Partner companies', columns: ['Company', 'Industry', 'Contact', 'Active drives', 'Status'],
    rows: [
      ['Aster Digital', 'Information Technology', 'recruiting@aster.example', '1', 'Active'],
      ['Northstar Systems', 'Software Services', 'campus@northstar.example', '1', 'Active'],
      ['Vertex Manufacturing', 'Engineering', 'talent@vertex.example', '1', 'Active'],
    ],
  },
  'placement-applications': {
    title: 'Student applications', columns: ['Student', 'Student ID', 'Drive', 'Applied on', 'Status'],
    rows: [
      ['Poorna Sai', '26REC0503', 'Aster Digital · DRV-2026-021', 'Dec 18, 2026', 'Shortlisted'],
      ['Kiran Kumar', '26REC0524', 'Northstar Systems · DRV-2026-018', 'Dec 19, 2026', 'Under review'],
      ['Ananya Reddy', '26REC0541', 'Aster Digital · DRV-2026-021', 'Dec 20, 2026', 'Applied'],
    ],
  },
  'placement-interviews': {
    title: 'Interview schedule', columns: ['Student', 'Company', 'Round', 'Scheduled', 'Status'],
    rows: [
      ['Poorna Sai', 'Aster Digital', 'Technical round', 'Jan 08, 2027 · 10:00 AM', 'Scheduled'],
      ['Kiran Kumar', 'Northstar Systems', 'Online assessment', 'Jan 09, 2027 · 02:00 PM', 'Confirmed'],
      ['Ananya Reddy', 'Aster Digital', 'HR discussion', 'Jan 10, 2027 · 11:30 AM', 'Pending'],
    ],
  },
  'placement-offers': {
    title: 'Placement offers', columns: ['Student', 'Company', 'Role', 'Package', 'Status'],
    rows: [
      ['Poorna Sai', 'Aster Digital', 'Graduate Engineer Trainee', '₹12.0 LPA', 'Accepted'],
      ['Kiran Kumar', 'Northstar Systems', 'Associate Software Engineer', '₹8.4 LPA', 'Pending response'],
      ['Ananya Reddy', 'Vertex Manufacturing', 'Graduate Trainee', '₹6.8 LPA', 'Accepted'],
    ],
  },
}

function PlacementSampleScreen({ screen }) {
  const sample = PLACEMENT_PREVIEW_RECORDS[screen]
  const [query, setQuery] = useState('')
  const rows = sample.rows.filter(row => row.join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <main className="sl-root pc-dashboard pc-preview-screen">
    <p className="sp-card" role="status">Sample placement data preview · Read-only records for checking the interface and filters.</p>
    <section className="sp-card pc-preview-screen__panel">
      <header className="pc-preview-screen__heading"><div><p className="sl-eyebrow">TRAINING &amp; PLACEMENT CELL</p><h1>{sample.title}</h1></div><span>{rows.length} records</span></header>
      <label className="pc-preview-screen__search">Search records<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search sample records..." /></label>
      <div className="pc-preview-screen__table-wrap"><table><thead><tr>{sample.columns.map(column => <th key={column}>{column}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={`${screen}-${index}`}>{row.map((value, cellIndex) => <td key={`${screen}-${index}-${cellIndex}`}>{value}</td>)}</tr>)}{rows.length === 0 && <tr><td colSpan={sample.columns.length}>No matching sample records.</td></tr>}</tbody></table></div>
    </section>
  </main>
}

function downloadCsv(filename, columns, rows) {
  const escape = value => {
    const str = value == null ? '' : String(value)
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
  }
  const header = columns.map(c => escape(c.label)).join(',')
  const body = rows.map(row => columns.map(c => escape(row[c.key])).join(',')).join('\n')
  const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function formatPlacementStatus(value) {
  return String(value || '—').replace(/[_-]+/g, ' ').toLowerCase().replace(/\b[a-z]/g, letter => letter.toUpperCase())
}

export default function PlacementCoordinatorPortal({ screen = 'dashboard', identity = {} }) {
  const initialTab = TAB_BY_SCREEN[screen]
  if (initialTab) {
    if (isPortalPreview() && PLACEMENT_PREVIEW_RECORDS[screen]) return <PlacementSampleScreen screen={screen} />
    return <PlacementWorkspace key={screen} embedded initialTab={initialTab} />
  }
  if (screen === 'placement-reports') {
    return <PlacementReportsView />
  }
  if (screen === 'placement-training-resources') return <PlacementTrainingResources />
  if (screen === 'placement-inventory') return <PlacementInventoryScreen identity={identity} />
  return <PlacementDashboardView identity={identity} />
}

function usePlacementAnalytics() {
  const academic = useAcademic()
  const collegeId = academic?.selectedCollegeId
  const campusId = academic?.selectedCampusId
  const academicYearId = academic?.selectedAcademicYearId
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const latestRequest = useRef(0)

  const load = useCallback(async () => {
    const requestId = ++latestRequest.current
    setLoading(true)
    setError('')
    if (isPortalPreview()) {
      setReport({
        summary: { registeredCompanies: 4, activeCompanies: 3, totalDrives: 3, openDrives: 2, completedDrives: 1, totalApplications: 86, shortlistedCount: 24, selectedCount: 12, offersIssued: 10, offersAccepted: 7, joinedCount: 5, placementRatePercent: 38, highestCtc: 1200000, averageCtc: 720000, draftDrives: 1, pendingApplications: 3, pendingOffers: 2 },
        driveWise: [
          { driveId: 3101, driveCode: 'DRV-2026-021', driveName: 'Graduate Engineer Hiring', jobTitle: 'Graduate Engineer Trainee', companyName: 'Aster Technologies', driveStatus: 'OPEN', vacancies: 12, applicationsCount: 42, interviewsCount: 18, selectedCount: 6, offersIssued: 5, joinedCount: 3 },
          { driveId: 3102, driveCode: 'DRV-2026-018', driveName: 'Associate Developer Drive', jobTitle: 'Associate Developer', companyName: 'Northstar Systems', driveStatus: 'IN_PROGRESS', vacancies: 8, applicationsCount: 28, interviewsCount: 12, selectedCount: 4, offersIssued: 3, joinedCount: 2 },
        ],
        companyWise: [
          { companyId: 3201, companyName: 'Aster Technologies', industry: 'Software', drivesCount: 2, applicationsCount: 42, selectedCount: 6, joinedCount: 3, highestCtc: 1200000 },
          { companyId: 3202, companyName: 'Northstar Systems', industry: 'IT Services', drivesCount: 1, applicationsCount: 28, selectedCount: 4, joinedCount: 2, highestCtc: 840000 },
        ],
        branchWise: [
          { branchId: 3301, branchCode: 'CSE', branchName: 'Computer Science', totalStudents: 64, applicationsCount: 46, placedStudents: 8, joinedStudents: 4, averageCtc: 760000 },
          { branchId: 3302, branchCode: 'ECE', branchName: 'Electronics & Communication', totalStudents: 52, applicationsCount: 30, placedStudents: 4, joinedStudents: 1, averageCtc: 640000 },
        ],
        upcomingInterviews: [
          { interviewId: 3401, studentName: 'Poorna Sai', studentCode: '26REC0503', companyName: 'Aster Technologies', driveName: 'Graduate Engineer Hiring', roundName: 'Technical Round', interviewMode: 'Online', scheduledAt: new Date(Date.now() + 86400000 * 3).toISOString() },
          { interviewId: 3402, studentName: 'Bhavana Reddy', studentCode: '26REC0517', companyName: 'Northstar Systems', driveName: 'Associate Developer Drive', roundName: 'HR Round', interviewMode: 'On campus', venue: 'Main Block · Meeting Room 2', scheduledAt: new Date(Date.now() + 86400000 * 5).toISOString() },
        ],
      })
      setLoading(false)
      return
    }
    if (!collegeId) { setReport(null); setLoading(false); return }
    try {
      const response = await api.call('placements/reports', {
        query: { collegeId, academicYearId: academicYearId || undefined },
      })
      if (requestId === latestRequest.current) setReport(response?.data || response || null)
    } catch (err) {
      if (requestId === latestRequest.current) setError(err?.message || 'Unable to load placement analytics.')
    } finally {
      if (requestId === latestRequest.current) setLoading(false)
    }
  }, [collegeId, campusId, academicYearId])

  useEffect(() => {
    load()
  }, [load])

  return { report, loading, error, reload: load, collegeId, academicYearId }
}

function PlacementDashboardView({ identity }) {
  const navigate = useNavigate()
  const { report, loading, error, reload } = usePlacementAnalytics()
  const summary = report?.summary || {}
  const driveWise = Array.isArray(report?.driveWise) ? report.driveWise : []
  const companyWise = Array.isArray(report?.companyWise) ? report.companyWise : []
  const upcomingInterviews = Array.isArray(report?.upcomingInterviews) ? report.upcomingInterviews : []
  const pendingItems = [
    summary.draftDrives > 0 && { label: `Configure and publish ${summary.draftDrives} draft ${summary.draftDrives === 1 ? 'drive' : 'drives'}`, path: '/staff-portal/placement-drives' },
    summary.pendingApplications > 0 && { label: `Review ${summary.pendingApplications} student ${summary.pendingApplications === 1 ? 'application' : 'applications'}`, path: '/staff-portal/placement-applications' },
    summary.pendingOffers > 0 && { label: `Review ${summary.pendingOffers} pending ${summary.pendingOffers === 1 ? 'offer' : 'offers'}`, path: '/staff-portal/placement-offers' },
  ].filter(Boolean)

  const kpis = [
    { label: 'Partner Companies', value: summary.registeredCompanies ?? 0, sub: `${summary.activeCompanies ?? 0} active`, icon: FiBriefcase, path: '/staff-portal/placement-companies' },
    { label: 'Recruitment Drives', value: summary.totalDrives ?? 0, sub: `${summary.openDrives ?? 0} open · ${summary.completedDrives ?? 0} completed`, icon: FiCalendar, path: '/staff-portal/placement-drives' },
    { label: 'Student Applications', value: summary.totalApplications ?? 0, sub: `${summary.shortlistedCount ?? 0} shortlisted`, icon: FiFileText, path: '/staff-portal/placement-applications' },
    { label: 'Selected & Offers', value: summary.selectedCount ?? 0, sub: `${summary.offersIssued ?? 0} offers issued · ${summary.offersAccepted ?? 0} accepted`, icon: FiAward, path: '/staff-portal/placement-offers' },
    { label: 'Confirmed Joined', value: summary.joinedCount ?? 0, sub: `${summary.placementRatePercent ?? 0}% selection rate`, icon: FiCheckCircle, path: '/staff-portal/placement-offers' },
    { label: 'Highest Package', value: summary.highestCtc ? placementMoney(summary.highestCtc) : '—', sub: summary.averageCtc ? `Avg ${placementMoney(summary.averageCtc)} (${placementLpaHint(summary.averageCtc)})` : 'No offers recorded yet', icon: FiTrendingUp, path: '/staff-portal/placement-reports' },
  ]

  return (
    <div className="sl-root pc-dashboard">
      {isPortalPreview() && <p role="status" className="sp-card">Sample placement data preview · This does not represent official student outcomes.</p>}
      <div className="sl-head">
        <div className="sl-heading-copy">
          <p className="sl-eyebrow">DIGITAL CAMPUS / TRAINING &amp; PLACEMENT CELL</p>
          <h1>Placement Dashboard</h1>
          <p className="sl-sub">Welcome back, {identity?.name || 'Placement Coordinator'}. Monitor campus drives, partner companies, interviews, and offers.</p>
        </div>
        <div className="sl-head-actions sl-actions" aria-label="Placement dashboard actions">
          <button type="button" className="sl-primary pc-button pc-button--primary" onClick={() => navigate('/staff-portal/placement-drives')}>
            <NavigationIcon moduleId="faculty_attendance" /> Manage Drives
          </button>
          <button type="button" className="pc-button" onClick={() => navigate('/staff-portal/placement-companies')}>
            <NavigationIcon moduleId="campus" /> Companies
          </button>
          <button type="button" className="pc-button" onClick={() => navigate('/staff-portal/placement-reports')}>
            <NavigationIcon moduleId="results" /> Reports
          </button>
          <button type="button" className="pc-button" onClick={reload} disabled={loading} title="Refresh placement overview">
            <FiRefreshCw aria-hidden="true" /> {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <section className="sp-card" role="alert" style={{ borderColor: '#fecaca', background: '#fef2f2', color: '#991b1b' }}>
          <strong>Unable to load live placement metrics:</strong> {error}
        </section>
      )}

      {pendingItems.length > 0 && (
        <section className="sp-card pc-action-required">
          <strong className="pc-action-required__title">Action Required</strong>
          <div className="pc-action-required__items">
            {pendingItems.map(item => (
              <button key={item.label} type="button" className="pc-button pc-button--primary" onClick={() => navigate(item.path)}>
                {item.label} →
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="pc-kpi-grid">
        {kpis.map(item => {
          const Icon = item.icon
          return (
            <button
              key={item.label}
              type="button"
              className="sp-card pc-kpi-card"
              onClick={() => navigate(item.path)}
              style={{ textAlign: 'left', cursor: 'pointer', display: 'grid', gap: '0.35rem', border: '1px solid var(--border-color, #e2e8f0)' }}
            >
              <div className="pc-kpi-card__label">
                <span>{item.label}</span>
                <Icon aria-hidden="true" />
              </div>
              <strong style={{ fontSize: '1.45rem', lineHeight: 1.2 }}>{loading ? '…' : item.value}</strong>
              <span className="pc-kpi-card__sub">{item.sub}</span>
            </button>
          )
        })}
      </section>

      <div className="pc-dashboard-panels">
        <section className="sp-card pc-dashboard-panel">
          <div className="pc-dashboard-panel__heading">
            <h2>Recent Recruitment Drives</h2>
            <button type="button" className="pc-button" onClick={() => navigate('/staff-portal/placement-drives')}>View all</button>
          </div>
          {driveWise.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted, #64748b)' }}>No placement drives created yet for this selection.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="sp-table pc-dashboard-table">
                <thead>
                  <tr>
                    <th>Drive</th><th>Company</th><th className="is-number">Applications</th><th className="is-number">Selected</th><th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {driveWise.slice(0, 5).map(row => (
                    <tr key={row.driveId}>
                      <td><strong>{row.driveName}</strong><small>{row.jobTitle} · {row.driveCode}</small></td>
                      <td>{row.companyName}</td>
                      <td className="is-number">{row.applicationsCount ?? 0}</td>
                      <td className="is-number">{row.selectedCount ?? 0}</td>
                      <td><span className="pc-status">{formatPlacementStatus(row.driveStatus)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="sp-card pc-dashboard-panel">
          <div className="pc-dashboard-panel__heading">
            <h2>Top Recruiting Partners</h2>
            <button type="button" className="pc-button" onClick={() => navigate('/staff-portal/placement-companies')}>View all</button>
          </div>
          {companyWise.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted, #64748b)' }}>No partner companies registered yet.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="sp-table pc-dashboard-table">
                <thead>
                  <tr>
                    <th>Company</th><th className="is-number">Drives</th><th className="is-number">Selected</th><th className="is-number">Highest CTC</th>
                  </tr>
                </thead>
                <tbody>
                  {companyWise.slice(0, 5).map(row => (
                    <tr key={row.companyId}>
                      <td><strong>{row.companyName}</strong>{row.industry && <small>{row.industry}</small>}</td>
                      <td className="is-number">{row.drivesCount ?? 0}</td>
                      <td className="is-number">{row.selectedCount ?? 0}</td>
                      <td className="is-number">{row.highestCtc ? placementMoney(row.highestCtc) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="sp-card pc-dashboard-panel">
        <div className="pc-dashboard-panel__heading">
          <h2>Upcoming Scheduled Interviews</h2>
          <button type="button" className="pc-button" onClick={() => navigate('/staff-portal/placement-interviews')}>Open schedule</button>
        </div>
        {upcomingInterviews.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted, #64748b)' }}>No upcoming interviews scheduled.</p>
        ) : (
          <PaginatedTableRows rows={upcomingInterviews} recordLabel="interviews"><div style={{ overflowX: 'auto' }}>
            <table className="sp-table pc-dashboard-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Company &amp; Drive</th>
                  <th>Round</th>
                  <th>Mode / Venue</th>
                  <th>Scheduled</th>
                </tr>
              </thead>
              <tbody>
                {upcomingInterviews.map(row => (
                  <tr key={row.interviewId}>
                    <td style={{ padding: '0.55rem 0.4rem' }}><strong>{row.studentName}</strong>{row.studentCode ? <><br /><small>{row.studentCode}</small></> : null}</td>
                    <td style={{ padding: '0.55rem 0.4rem' }}>{row.companyName}<br /><small>{row.driveName}</small></td>
                    <td>{row.roundName}</td>
                    <td style={{ padding: '0.55rem 0.4rem' }}>{[row.interviewMode, row.venue || row.meetingUrl].filter(Boolean).join(' · ') || '—'}</td>
                    <td style={{ padding: '0.55rem 0.4rem' }}>{row.scheduledAt ? new Date(row.scheduledAt).toLocaleString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div></PaginatedTableRows>
        )}
      </section>
    </div>
  )
}

function PlacementReportsView() {
  const { report, loading, error, reload } = usePlacementAnalytics()
  const [reportTab, setReportTab] = useState('drives')
  const summary = report?.summary || {}
  const datasets = {
    drives: {
      title: 'Drive-wise placement summary',
      rows: Array.isArray(report?.driveWise) ? report.driveWise : [],
      columns: [
        { key: 'driveCode', label: 'Drive Code' },
        { key: 'driveName', label: 'Drive Name' },
        { key: 'companyName', label: 'Company' },
        { key: 'jobTitle', label: 'Job Role' },
        { key: 'driveStatus', label: 'Status', format: formatPlacementStatus },
        { key: 'vacancies', label: 'Vacancies' },
        { key: 'applicationsCount', label: 'Applications' },
        { key: 'interviewsCount', label: 'Interviews' },
        { key: 'selectedCount', label: 'Selected' },
        { key: 'offersIssued', label: 'Offers Issued' },
        { key: 'joinedCount', label: 'Joined' },
      ],
    },
    companies: {
      title: 'Company-wise hiring report',
      rows: Array.isArray(report?.companyWise) ? report.companyWise : [],
      columns: [
        { key: 'companyName', label: 'Company' },
        { key: 'industry', label: 'Industry' },
        { key: 'drivesCount', label: 'Drives' },
        { key: 'applicationsCount', label: 'Applications' },
        { key: 'selectedCount', label: 'Selected' },
        { key: 'joinedCount', label: 'Joined' },
        { key: 'highestCtc', label: 'Highest CTC (₹)' },
      ],
    },
    branches: {
      title: 'Branch-wise placement report',
      rows: Array.isArray(report?.branchWise) ? report.branchWise : [],
      columns: [
        { key: 'branchCode', label: 'Branch Code' },
        { key: 'branchName', label: 'Branch Name' },
        { key: 'totalStudents', label: 'Total Students' },
        { key: 'applicationsCount', label: 'Applications' },
        { key: 'placedStudents', label: 'Placed Students' },
        { key: 'joinedStudents', label: 'Joined Students' },
        { key: 'averageCtc', label: 'Average CTC (₹)', format: value => value ? placementMoney(value) : '—' },
      ],
    },
    students: {
      title: 'Placed students register',
      rows: Array.isArray(report?.placedStudents) ? report.placedStudents : [],
      columns: [
        { key: 'studentCode', label: 'Roll / Code' },
        { key: 'studentName', label: 'Student Name' },
        { key: 'branchName', label: 'Branch' },
        { key: 'companyName', label: 'Company' },
        { key: 'jobTitle', label: 'Role' },
        { key: 'offeredCtc', label: 'Offered CTC (₹)', format: value => value ? placementMoney(value) : '—' },
        { key: 'offerStatus', label: 'Offer status', format: formatPlacementStatus },
        { key: 'joinedAt', label: 'Joined At', format: value => value ? new Date(value).toLocaleDateString() : 'Pending' },
      ],
    },
  }
  const active = datasets[reportTab]

  return (
    <div className="sl-root pc-reports">
      {isPortalPreview() && <p role="status" className="sp-card">Sample placement data preview · This does not represent official student outcomes.</p>}
      <div className="sl-head">
        <div className="sl-heading-copy">
          <p className="sl-eyebrow">DIGITAL CAMPUS / TRAINING &amp; PLACEMENT CELL</p>
          <h1>Placement Reports &amp; Outcomes</h1>
          <p className="sl-sub">Drive-wise, company-wise, branch-wise, and placed student analytics with package benchmarks.</p>
        </div>
        <div className="sl-head-actions">
          <button type="button" className="pc-button" onClick={reload} disabled={loading}>
            <FiRefreshCw aria-hidden="true" /> {loading ? 'Loading...' : 'Refresh'}
          </button>
          <button
            type="button"
            className="sl-primary pc-button pc-button--primary"
            disabled={!active.rows.length}
            onClick={() => downloadCsv(`placement-${reportTab}-report.csv`, active.columns, active.rows)}
          >
            <FiDownload aria-hidden="true" /> Export CSV
          </button>
        </div>
      </div>

      {error && (
        <section className="sp-card" role="alert" style={{ borderColor: '#fecaca', background: '#fef2f2', color: '#991b1b' }}>
          {error}
        </section>
      )}

      <section className="sp-card pc-reports-panel">
        <div className="pc-report-tabs">
          {[['drives', 'Drive-wise'], ['companies', 'Company-wise'], ['branches', 'Branch-wise'], ['students', 'Placed Students']].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`pc-button ${reportTab === key ? 'is-selected' : ''}`}
              onClick={() => setReportTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <h2 className="pc-report-title">{active.title}</h2>
        {loading ? (
          <p>Loading placement report...</p>
        ) : active.rows.length === 0 ? (
          <p style={{ color: 'var(--text-muted, #64748b)' }}>No records found for this report view.</p>
        ) : (
          <PaginatedTableRows rows={active.rows} recordLabel="report records"><div className="pc-report-table-wrap">
            <table className="sp-table pc-report-table">
              <thead>
                <tr>
                  {active.columns.map(col => (
                    <th key={col.key}>
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                  {active.rows.map((row, index) => (
                  <tr key={row.driveId || row.companyId || row.branchId || row.selectionId || index}>
                    {active.columns.map(col => (
                      <td key={col.key} className={col.key === 'driveCode' ? 'is-code' : undefined}>
                        {col.format ? col.format(row[col.key]) : (row[col.key] == null || row[col.key] === '' ? '—' : String(row[col.key]))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div></PaginatedTableRows>
        )}
      </section>
    </div>
  )
}
