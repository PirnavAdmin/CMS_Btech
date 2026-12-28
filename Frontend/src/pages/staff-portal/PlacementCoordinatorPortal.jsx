import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FiAward, FiBriefcase, FiCalendar, FiCheckCircle, FiDownload, FiFileText, FiRefreshCw, FiTrendingUp } from 'react-icons/fi'
import NavigationIcon from '../../config/NavigationIcon.jsx'
import { useAcademic } from '../../context/AcademicContext'
import * as api from '../../services/scopedModulesService'
import { placementLpaHint, placementMoney } from '../../utils/placementWorkflow'
import PlacementWorkspace from '../campus/PlacementWorkspace.jsx'
import './staff-leave.css'

const TAB_BY_SCREEN = {
  'placement-drives': 'drives',
  'placement-companies': 'companies',
  'placement-applications': 'applications',
  'placement-interviews': 'interviews',
  'placement-offers': 'offers',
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

export default function PlacementCoordinatorPortal({ screen = 'dashboard', identity = {} }) {
  const initialTab = TAB_BY_SCREEN[screen]
  if (initialTab) {
    return <PlacementWorkspace key={screen} embedded initialTab={initialTab} />
  }
  if (screen === 'placement-reports') {
    return <PlacementReportsView />
  }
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
    if (!collegeId) return
    const requestId = ++latestRequest.current
    setLoading(true)
    setError('')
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
    summary.draftDrives > 0 && { label: `${summary.draftDrives} draft drive(s) to configure & publish`, path: '/staff-portal/placement-drives' },
    summary.pendingApplications > 0 && { label: `${summary.pendingApplications} application(s) awaiting review / shortlisting`, path: '/staff-portal/placement-applications' },
    summary.pendingOffers > 0 && { label: `${summary.pendingOffers} issued offer(s) awaiting acceptance / joining`, path: '/staff-portal/placement-offers' },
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
    <div className="sl-root" style={{ display: 'grid', gap: '1rem' }}>
      <div className="sl-head">
        <div className="sl-heading-copy">
          <p className="sl-eyebrow">DIGITAL CAMPUS / TRAINING &amp; PLACEMENT CELL</p>
          <h1>Placement Dashboard</h1>
          <p className="sl-sub">Welcome back, {identity?.name || 'Placement Coordinator'}. Monitor campus drives, partner companies, interviews, and offers.</p>
        </div>
        <div className="sl-head-actions sl-actions" aria-label="Placement dashboard actions">
          <button type="button" className="sl-primary" onClick={() => navigate('/staff-portal/placement-drives')}>
            <NavigationIcon moduleId="faculty_attendance" /> Manage Drives
          </button>
          <button type="button" className="sp-btn" onClick={() => navigate('/staff-portal/placement-companies')}>
            <NavigationIcon moduleId="campus" /> Companies
          </button>
          <button type="button" className="sp-btn" onClick={() => navigate('/staff-portal/placement-reports')}>
            <NavigationIcon moduleId="results" /> Reports
          </button>
          <button type="button" className="sp-btn" onClick={reload} disabled={loading} title="Refresh placement overview">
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
        <section className="sp-card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem', background: '#f8fafc' }}>
          <strong>Action Required</strong>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {pendingItems.map(item => (
              <button key={item.label} type="button" className="sp-btn" onClick={() => navigate(item.path)}>
                {item.label} →
              </button>
            ))}
          </div>
        </section>
      )}

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.85rem' }}>
        {kpis.map(item => {
          const Icon = item.icon
          return (
            <button
              key={item.label}
              type="button"
              className="sp-card"
              onClick={() => navigate(item.path)}
              style={{ textAlign: 'left', cursor: 'pointer', display: 'grid', gap: '0.35rem', border: '1px solid var(--border-color, #e2e8f0)' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-muted, #64748b)', fontSize: '0.82rem', fontWeight: 600 }}>
                <span>{item.label}</span>
                <Icon aria-hidden="true" />
              </div>
              <strong style={{ fontSize: '1.45rem', lineHeight: 1.2 }}>{loading ? '…' : item.value}</strong>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted, #64748b)' }}>{item.sub}</span>
            </button>
          )
        })}
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <section className="sp-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 style={{ margin: 0 }}>Recent Recruitment Drives</h3>
            <button type="button" className="sp-btn" onClick={() => navigate('/staff-portal/placement-drives')}>View All</button>
          </div>
          {driveWise.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted, #64748b)' }}>No placement drives created yet for this selection.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="sp-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '0.5rem 0.4rem' }}>Drive</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem 0.4rem' }}>Company</th>
                    <th style={{ textAlign: 'right', padding: '0.5rem 0.4rem' }}>Apps</th>
                    <th style={{ textAlign: 'right', padding: '0.5rem 0.4rem' }}>Selected</th>
                    <th style={{ textAlign: 'left', padding: '0.5rem 0.4rem' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {driveWise.slice(0, 5).map(row => (
                    <tr key={row.driveId} style={{ borderTop: '1px solid var(--border-color, #e2e8f0)' }}>
                      <td style={{ padding: '0.55rem 0.4rem' }}><strong>{row.driveName}</strong><br /><small>{row.jobTitle} · {row.driveCode}</small></td>
                      <td style={{ padding: '0.55rem 0.4rem' }}>{row.companyName}</td>
                      <td style={{ padding: '0.55rem 0.4rem', textAlign: 'right' }}>{row.applicationsCount ?? 0}</td>
                      <td style={{ padding: '0.55rem 0.4rem', textAlign: 'right' }}>{row.selectedCount ?? 0}</td>
                      <td style={{ padding: '0.55rem 0.4rem' }}>{row.driveStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="sp-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 style={{ margin: 0 }}>Top Recruiting Partners</h3>
            <button type="button" className="sp-btn" onClick={() => navigate('/staff-portal/placement-companies')}>View All</button>
          </div>
          {companyWise.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted, #64748b)' }}>No partner companies registered yet.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="sp-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '0.5rem 0.4rem' }}>Company</th>
                    <th style={{ textAlign: 'right', padding: '0.5rem 0.4rem' }}>Drives</th>
                    <th style={{ textAlign: 'right', padding: '0.5rem 0.4rem' }}>Selected</th>
                    <th style={{ textAlign: 'right', padding: '0.5rem 0.4rem' }}>Highest CTC</th>
                  </tr>
                </thead>
                <tbody>
                  {companyWise.slice(0, 5).map(row => (
                    <tr key={row.companyId} style={{ borderTop: '1px solid var(--border-color, #e2e8f0)' }}>
                      <td style={{ padding: '0.55rem 0.4rem' }}><strong>{row.companyName}</strong>{row.industry ? <><br /><small>{row.industry}</small></> : null}</td>
                      <td style={{ padding: '0.55rem 0.4rem', textAlign: 'right' }}>{row.drivesCount ?? 0}</td>
                      <td style={{ padding: '0.55rem 0.4rem', textAlign: 'right' }}>{row.selectedCount ?? 0}</td>
                      <td style={{ padding: '0.55rem 0.4rem', textAlign: 'right' }}>{row.highestCtc ? placementMoney(row.highestCtc) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="sp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <h3 style={{ margin: 0 }}>Upcoming Scheduled Interviews</h3>
          <button type="button" className="sp-btn" onClick={() => navigate('/staff-portal/placement-interviews')}>Open Schedule</button>
        </div>
        {upcomingInterviews.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted, #64748b)' }}>No upcoming interviews scheduled.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="sp-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: '0.5rem 0.4rem' }}>Student</th>
                  <th style={{ textAlign: 'left', padding: '0.5rem 0.4rem' }}>Company &amp; Drive</th>
                  <th style={{ textAlign: 'left', padding: '0.5rem 0.4rem' }}>Round</th>
                  <th style={{ textAlign: 'left', padding: '0.5rem 0.4rem' }}>Mode / Venue</th>
                  <th style={{ textAlign: 'left', padding: '0.5rem 0.4rem' }}>Scheduled</th>
                </tr>
              </thead>
              <tbody>
                {upcomingInterviews.map(row => (
                  <tr key={row.interviewId} style={{ borderTop: '1px solid var(--border-color, #e2e8f0)' }}>
                    <td style={{ padding: '0.55rem 0.4rem' }}><strong>{row.studentName}</strong>{row.studentCode ? <><br /><small>{row.studentCode}</small></> : null}</td>
                    <td style={{ padding: '0.55rem 0.4rem' }}>{row.companyName}<br /><small>{row.driveName}</small></td>
                    <td style={{ padding: '0.55rem 0.4rem' }}>{row.roundName}</td>
                    <td style={{ padding: '0.55rem 0.4rem' }}>{[row.interviewMode, row.venue || row.meetingUrl].filter(Boolean).join(' · ') || '—'}</td>
                    <td style={{ padding: '0.55rem 0.4rem' }}>{row.scheduledAt ? new Date(row.scheduledAt).toLocaleString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
      title: 'Drive-wise Placement Summary',
      rows: Array.isArray(report?.driveWise) ? report.driveWise : [],
      columns: [
        { key: 'driveCode', label: 'Drive Code' },
        { key: 'driveName', label: 'Drive Name' },
        { key: 'companyName', label: 'Company' },
        { key: 'jobTitle', label: 'Job Role' },
        { key: 'driveStatus', label: 'Status' },
        { key: 'vacancies', label: 'Vacancies' },
        { key: 'applicationsCount', label: 'Applications' },
        { key: 'interviewsCount', label: 'Interviews' },
        { key: 'selectedCount', label: 'Selected' },
        { key: 'offersIssued', label: 'Offers Issued' },
        { key: 'joinedCount', label: 'Joined' },
      ],
    },
    companies: {
      title: 'Company-wise Hiring Report',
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
      title: 'Branch-wise Placement Report',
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
      title: 'Placed Students Register',
      rows: Array.isArray(report?.placedStudents) ? report.placedStudents : [],
      columns: [
        { key: 'studentCode', label: 'Roll / Code' },
        { key: 'studentName', label: 'Student Name' },
        { key: 'branchName', label: 'Branch' },
        { key: 'companyName', label: 'Company' },
        { key: 'jobTitle', label: 'Role' },
        { key: 'offeredCtc', label: 'Offered CTC (₹)', format: value => value ? placementMoney(value) : '—' },
        { key: 'offerStatus', label: 'Offer Status' },
        { key: 'joinedAt', label: 'Joined At', format: value => value ? new Date(value).toLocaleDateString() : 'Pending' },
      ],
    },
  }
  const active = datasets[reportTab]

  return (
    <div className="sl-root" style={{ display: 'grid', gap: '1rem' }}>
      <div className="sl-head">
        <div className="sl-heading-copy">
          <p className="sl-eyebrow">DIGITAL CAMPUS / TRAINING &amp; PLACEMENT CELL</p>
          <h1>Placement Reports &amp; Outcomes</h1>
          <p className="sl-sub">Drive-wise, company-wise, branch-wise, and placed student analytics with package benchmarks.</p>
        </div>
        <div className="sl-head-actions">
          <button type="button" className="sp-btn" onClick={reload} disabled={loading}>
            <FiRefreshCw aria-hidden="true" /> {loading ? 'Loading...' : 'Refresh'}
          </button>
          <button
            type="button"
            className="sl-primary"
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

      <section className="sp-card">
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
          {[['drives', 'Drive-wise'], ['companies', 'Company-wise'], ['branches', 'Branch-wise'], ['students', 'Placed Students']].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`sp-btn ${reportTab === key ? 'sp-btn--primary' : ''}`}
              onClick={() => setReportTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <h3 style={{ marginTop: 0 }}>{active.title}</h3>
        {loading ? (
          <p>Loading placement report...</p>
        ) : active.rows.length === 0 ? (
          <p style={{ color: 'var(--text-muted, #64748b)' }}>No records found for this report view.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="sp-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {active.columns.map(col => (
                    <th key={col.key} style={{ textAlign: 'left', padding: '0.55rem 0.5rem', borderBottom: '1px solid var(--border-color, #e2e8f0)' }}>
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                  {active.rows.map((row, index) => (
                  <tr key={row.driveId || row.companyId || row.branchId || row.selectionId || index} style={{ borderBottom: '1px solid var(--border-color, #e2e8f0)' }}>
                    {active.columns.map(col => (
                      <td key={col.key} style={{ padding: '0.55rem 0.5rem', whiteSpace: col.key === 'driveCode' ? 'nowrap' : undefined }}>
                        {col.format ? col.format(row[col.key]) : (row[col.key] == null || row[col.key] === '' ? '—' : String(row[col.key]))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
