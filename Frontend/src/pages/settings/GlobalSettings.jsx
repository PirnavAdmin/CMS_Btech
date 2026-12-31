import collegeImage from '../../assets/inter-reference/college-configuration.png'
import yearImage from '../../assets/inter-reference/academic-year-configuration.png'
import attendanceImage from '../../assets/inter-reference/mark-attendance.png'
import examImage from '../../assets/inter-reference/create-exam.png'
import feeImage from '../../assets/inter-reference/fee-management.png'
import certificatesImage from '../../assets/inter-reference/certificates.png'
import studentsImage from '../../assets/inter-reference/total-students.png'
import subjectsImage from '../../assets/inter-reference/subjects.png'
import dashboardImage from '../../assets/inter-reference/dashboard.png'
import timetableImage from '../../assets/inter-reference/timetable.png'
import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { ArrowRight, Image, RotateCcw, Settings2, ClipboardList } from 'lucide-react'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import AcademicContextSelect from '../../components/AcademicContextSelect.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import AsyncState from '../../components/AsyncState.jsx'
import PlatformLogo from '../../components/PlatformLogo.jsx'
import { useAcademic } from '../../context/AcademicContext.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { demoRequestsApi, uploadPlatformLogo } from '../../api/apiEndpoints.js'
import { showSuccess } from '../../utils/toast'
import './GlobalSettings.css'

export default function GlobalSettings() {
  const screenAccess = useScreenAccess()
  if (screenAccess.access?.isSuperAdmin === true) return <PlatformSettings />
  return <DashboardLayout><main className="configuration-workspace">
    <CollegeSettings screenAccess={screenAccess} />
  </main></DashboardLayout>
}

export function PlatformSettings() {
  const [file, setFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)

  const saveLogo = async event => {
    event.preventDefault()
    if (!file || saving) return
    if (!/\.(png|jpe?g)$/i.test(file.name) || !file.size || file.size > 2 * 1024 * 1024) {
      setNotice({ error: true, message: 'Choose a JPG, JPEG, or PNG file up to 2 MB.' })
      return
    }
    const form = event.currentTarget
    setSaving(true)
    setNotice(null)
    try {
      await uploadPlatformLogo(file)
      form.reset()
      setFile(null)
      setNotice({ message: 'Platform logo saved.' })
    } catch (error) {
      setNotice({ error: true, message: error.message || 'The platform logo could not be uploaded.' })
    } finally {
      setSaving(false)
    }
  }

  return <DashboardLayout><main className="configuration-workspace">
    <PageHeader title="Platform Settings" />
    <div className="configuration-grid configuration-grid--platform">
      <section className="configuration-card" aria-labelledby="platform-logo-heading">
        <header><Image aria-hidden="true" /><h2 id="platform-logo-heading">Upload Logo</h2></header>
        <p>Update the logo shown on the public landing page and in the Superadmin sidebar.</p>
        <div className="configuration-logo-preview">
          <div className="configuration-logo-preview__mark"><PlatformLogo alt="Current platform logo" fallback={<Image aria-hidden="true" />} /></div>
          <strong>Current logo</strong>
        </div>
        <form onSubmit={saveLogo} aria-busy={saving}>
          <footer>
            <input type="file" aria-label="Platform logo" aria-describedby="platform-logo-format" accept=".png,.jpg,.jpeg" disabled={saving} onChange={event => { setFile(event.target.files[0] ?? null); setNotice(null) }} />
            <button className="erp-btn erp-btn--primary" type="submit" disabled={!file || saving}>{saving ? 'Uploading…' : 'Upload logo'}</button>
          </footer>
          <small id="platform-logo-format">JPG, JPEG, or PNG up to 2 MB.</small>
          {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.message}</p>}
        </form>
      </section>
      <DemoRequestRecipient />
    </div>
  </main></DashboardLayout>
}

const RECIPIENT_EMAIL_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9._%+-]{0,62}[a-zA-Z0-9])?@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+$/

function validateRecipientEmail(value) {
  const trimmed = String(value || '').trim()
  if (!trimmed) return 'Please enter a recipient email address.'
  if (trimmed.includes('..') || !RECIPIENT_EMAIL_PATTERN.test(trimmed)) {
    return 'Please enter a valid recipient email address (unsupported special characters are not allowed).'
  }
  return ''
}

function DemoRequestRecipient() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let active = true
    demoRequestsApi.getRecipient()
      .then(value => { if (active) setEmail(value) })
      .catch(error => { if (active) setNotice({ error: true, message: error.message || 'The recipient could not be loaded.' }) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const save = async event => {
    event.preventDefault()
    if (loading || saving) return
    const validationError = validateRecipientEmail(email)
    if (validationError) {
      setNotice({ error: true, message: validationError })
      return
    }
    setSaving(true)
    setNotice(null)
    try {
      setEmail(await demoRequestsApi.saveRecipient(email.trim()))
      setNotice({ message: 'Demo request recipient saved.' })
    } catch (error) {
      setNotice({ error: true, message: error.message || 'The recipient could not be saved.' })
    } finally {
      setSaving(false)
    }
  }

  const emailError = notice?.error ? notice.message : ''
  return <section className="configuration-card" aria-labelledby="platform-demo-heading">
    <header><ClipboardList aria-hidden="true" /><h2 id="platform-demo-heading">Demo Request Email</h2></header>
    <p>New demo requests submitted on the landing page will be emailed to this address.</p>
    <form className="configuration-recipient" onSubmit={save} noValidate aria-busy={loading || saving}>
      <label htmlFor="demo-recipient-email">Recipient email</label>
      <input id="demo-recipient-email" type="email" value={email} maxLength={254} required disabled={loading || saving} aria-invalid={Boolean(emailError)} onChange={event => { setEmail(event.target.value); setNotice(null) }} />
      <footer><button className="erp-btn erp-btn--primary" type="submit" disabled={loading || saving || !email.trim()}>{saving ? 'Saving…' : 'Save recipient'}</button></footer>
      {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.message}</p>}
    </form>
  </section>
}

function CollegeSettings({ screenAccess }) {
  const {
    selectedCollegeId,
    selectedCollege,
    selectedAcademicYearId,
    selectedAcademicYear,
    academicYears = [],
    applyAcademicContext,
    loading,
    error,
    refreshHierarchy,
  } = useAcademic()
  const { canView, canAction, loading: accessLoading, error: accessError } = screenAccess
  const defaultActiveYear = academicYears.find(year =>
    year?.isCurrent === true || String(year?.status ?? '').trim().toLowerCase() === 'active',
  )
  const defaultActiveYearId = String(defaultActiveYear?.id ?? defaultActiveYear?.academicYearId ?? '')
  const currentYearId = String(selectedAcademicYearId || selectedAcademicYear?.id || selectedAcademicYear?.academicYearId || '')
  const showResetYear = Boolean(selectedCollegeId && defaultActiveYearId && defaultActiveYearId !== currentYearId && applyAcademicContext)
  return <>
    <PageHeader title="Global Settings" subtitle="College configuration and the working academic context." />
    <section className="configuration-context-card" aria-labelledby="working-context-heading">
      <header className="configuration-context-header">
        <div><Settings2 aria-hidden="true" /><h2 id="working-context-heading">Working Context</h2></div>
        {!loading && <div className="configuration-context-actions">
          {showResetYear && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => applyAcademicContext(selectedCollegeId, defaultActiveYearId)}><RotateCcw size={14} aria-hidden="true" /> Reset to Active Year</button>}
          {refreshHierarchy && <button type="button" className="erp-btn erp-btn--secondary" onClick={async () => { await refreshHierarchy(); showSuccess('Working context refreshed.') }}><RotateCcw size={14} aria-hidden="true" /> Refresh Context</button>}
        </div>}
      </header>
      {loading ? <AsyncState status="loading" title="Loading authorized academic context…" /> : error ? <AsyncState status="error" message={error} onRetry={refreshHierarchy} /> : <>
        <div className="configuration-context"><AcademicContextSelect kind="college" /><AcademicContextSelect kind="academicYear" activeOnly /></div>
        <p>Selected: {selectedCollege?.name || selectedCollege?.collegeName || 'No college'} · {selectedAcademicYear?.name || selectedAcademicYear?.academicYearName || 'No academic year'}</p>
        <small>Your working selection is saved in this browser. Changing it does not activate or deactivate an academic year.</small>
      </>}
    </section>
    {!loading && !error && !accessLoading && !accessError && !canView('/college-institution-management') && !canView('/academic-year-management') && !canView('/settings') && <AsyncState status="empty" title="No configuration access" message="Your current permissions allow working-context selection only." />}
    <div className="configuration-grid">
      {canView('/college-institution-management') && <section className="configuration-card" aria-labelledby="college-configuration-heading"><header><img src={collegeImage} alt="" /><h2 id="college-configuration-heading">College Profile</h2></header><p>View and edit college details, affiliation, contact information, branding and status.</p><footer><Link className="erp-btn erp-btn--primary" to="/college-profile">View college profile <ArrowRight aria-hidden="true" /></Link></footer></section>}
      {canView('/college-institution-management') && <section className="configuration-card"><header><img src={dashboardImage} alt="" /><h2>Campus Management</h2></header><p>View campus availability for your assigned college.</p><footer><Link className="erp-btn erp-btn--primary" to="/campus-management">Manage campuses <ArrowRight aria-hidden="true" /></Link></footer></section>}
      {canView('/academic-year-management') && <section className="configuration-card" aria-labelledby="year-configuration-heading"><header><img src={yearImage} alt="" /><h2 id="year-configuration-heading">Academic Year Configuration</h2></header><p>View, edit and manage dates and activation for the selected college’s academic years.</p>{!loading && !selectedCollegeId && <small>Select a working college to configure academic years.</small>}<footer><Link className="erp-btn erp-btn--primary" to="/academic-year-management">Configure academic years <ArrowRight aria-hidden="true" /></Link>{selectedCollegeId && !loading && !error && canAction('/academic-year-management', 'create') && <Link className="erp-btn erp-btn--secondary" to="/academic-year-management?action=add">Add academic year</Link>}</footer></section>}
      {canView('/settings') && <section className="configuration-card" aria-labelledby="number-series-heading"><header><img src={subjectsImage} alt="" /><h2 id="number-series-heading">ID &amp; Number Series</h2></header><p>Configure automatic student admission numbers, teaching staff IDs, non-teaching staff IDs, examination codes, and fee receipt formats.</p><footer><Link className="erp-btn erp-btn--primary" to="/settings/number-series">Manage Number Series <ArrowRight aria-hidden="true" /></Link></footer></section>}
      {canView('/settings') && <section className="configuration-card" aria-labelledby="attendance-policy-heading"><header><img src={attendanceImage} alt="" /><h2 id="attendance-policy-heading">Attendance Policy</h2></header><p>Set institution-wide minimum attendance eligibility percentage, critical shortage threshold, and faculty edit lock window.</p><footer><Link className="erp-btn erp-btn--primary" to="/settings/attendance-policy">Configure Attendance Policy <ArrowRight aria-hidden="true" /></Link></footer></section>}
      {canView('/settings') && <section className="configuration-card" aria-labelledby="exam-policy-heading"><header><img src={examImage} alt="" /><h2 id="exam-policy-heading">Examination &amp; Grading Policy</h2></header><p>Configure internal/external pass percentages, CGPA/percentage grading scale, grace marks, and supplementary backlog rules.</p><footer><Link className="erp-btn erp-btn--primary" to="/settings/exam-policy">Configure Exam Policy <ArrowRight aria-hidden="true" /></Link></footer></section>}
      {canView('/settings') && <section className="configuration-card" aria-labelledby="fee-policy-heading"><header><img src={feeImage} alt="" /><h2 id="fee-policy-heading">Fee &amp; Receipt Policy</h2></header><p>Configure late-fee grace days, daily overdue penalty, partial payment rules, and official fee receipt footer text.</p><footer><Link className="erp-btn erp-btn--primary" to="/settings/fee-policy">Configure Fee Policy <ArrowRight aria-hidden="true" /></Link></footer></section>}
      {canView('/settings') && <section className="configuration-card" aria-labelledby="promotion-policy-heading"><header><img src={studentsImage} alt="" /><h2 id="promotion-policy-heading">Promotion, Detention &amp; Condonation</h2></header><p>Set B.Tech condonation attendance range, condonation fee, max active backlogs, and credit promotion rules.</p><footer><Link className="erp-btn erp-btn--primary" to="/settings/promotion-policy">Configure Promotion Policy <ArrowRight aria-hidden="true" /></Link></footer></section>}
      {canView('/settings') && <section className="configuration-card" aria-labelledby="hall-ticket-policy-heading"><header><img src={certificatesImage} alt="" /><h2 id="hall-ticket-policy-heading">Hall Ticket &amp; Certificate Clearance</h2></header><p>Control fee-due and attendance gates for hall ticket downloads and default signatory titles on certificates.</p><footer><Link className="erp-btn erp-btn--primary" to="/settings/hall-ticket-policy">Configure Clearance Rules <ArrowRight aria-hidden="true" /></Link></footer></section>}
      {canView('/settings') && <section className="configuration-card" aria-labelledby="notification-policy-heading"><header><img src={timetableImage} alt="" /><h2 id="notification-policy-heading">Notification &amp; Parent Alerts</h2></header><p>Configure automated attendance shortage, fee reminder, exam result alerts, and parent notification channels.</p><footer><Link className="erp-btn erp-btn--primary" to="/settings/notification-policy">Configure Alerts <ArrowRight aria-hidden="true" /></Link></footer></section>}
      {canView('/settings') && <section className="configuration-card" aria-labelledby="branding-settings-heading"><header><img src={dashboardImage} alt="" /><h2 id="branding-settings-heading">Portal &amp; Sidebar Branding</h2></header><p>Customize top-left sidebar logo, logo size, college title lines, subtitle, tagline, and text colors.</p><footer><Link className="erp-btn erp-btn--primary" to="/settings/branding">Configure Branding <ArrowRight aria-hidden="true" /></Link></footer></section>}
      {canView('/settings') && <section className="configuration-card" aria-labelledby="regulations-settings-heading"><header><img src={subjectsImage} alt="" /><h2 id="regulations-settings-heading">Academic Regulations</h2></header><p>Configure B.Tech regulations (R20, R22, R24), batch applicability, total credits, attendance, grading, and promotion rules.</p><footer><Link className="erp-btn erp-btn--primary" to="/settings/regulations">Configure Regulations <ArrowRight aria-hidden="true" /></Link></footer></section>}
    </div>
  </>
}
