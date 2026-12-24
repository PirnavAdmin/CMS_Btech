import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bell, BellRing, BookMarked, BookOpenCheck, CalendarCheck, CalendarDays, ChartNoAxesCombined, Check, ClipboardCheck, ClipboardList, FileOutput, GraduationCap, LayoutDashboard, LibraryBig, MessageSquareText, NotebookTabs, Presentation, Send, ShieldCheck, Users, WalletCards } from 'lucide-react'
import { announcementsApi } from '../../api/apiEndpoints.js'
import { getUserCollegeId } from '../../auth/auth.js'
import './hod-workspace.css'

const KEY = 'pirnav-hod-workspace-demo-v1'
const SAMPLE = {
  faculty: [
    { id: 'FAC-014', name: 'Pavan Kumar', title: 'Assistant Professor', subjects: 'Data Structures, C Programming', sections: 'CSE-A, CSE-B', load: '16 / 18', update: 'Marks submitted', status: 'On track' },
    { id: 'FAC-027', name: 'Dr. S. Kavitha', title: 'Associate Professor', subjects: 'Database Systems', sections: 'CSE-A', load: '14 / 18', update: 'Syllabus review due', status: 'Action needed' },
    { id: 'FAC-041', name: 'M. Ramesh', title: 'Assistant Professor', subjects: 'Computer Networks, Lab', sections: 'CSE-B, CSE-C', load: '18 / 18', update: 'Attendance submitted', status: 'On track' },
    { id: 'FAC-052', name: 'A. Priya', title: 'Lecturer', subjects: 'Mathematics III', sections: 'CSE-A, CSE-C', load: '12 / 18', update: 'Assessment plan shared', status: 'On track' },
  ],
  updates: [
    { id: 'UPD-301', faculty: 'Dr. S. Kavitha', topic: 'DBMS syllabus coverage', detail: 'Unit 4 completed; Unit 5 planned by 18 Jan.', date: '2026-12-22', status: 'Needs review' },
    { id: 'UPD-298', faculty: 'Pavan Kumar', topic: 'Internal marks submission', detail: 'CSE-A and CSE-B marks are ready for department review.', date: '2026-12-21', status: 'Needs review' },
    { id: 'UPD-287', faculty: 'M. Ramesh', topic: 'Lab attendance', detail: 'December practical attendance has been submitted.', date: '2026-12-19', status: 'Reviewed' },
  ],
  reports: [
    { id: 'HOD-REP-026', title: 'December department progress', category: 'Monthly report', priority: 'Normal', date: '2026-12-20', status: 'Submitted to Admin', detail: 'Teaching progress, attendance and pending syllabus actions for December.' },
    { id: 'HOD-REP-021', title: 'Computer lab upgrade request', category: 'Resource request', priority: 'High', date: '2026-12-16', status: 'Admin review', detail: 'Request to replace 12 lab workstations before the next practical cycle.' },
  ],
}
const read = () => { try { const value = JSON.parse(localStorage.getItem(KEY)); return value?.faculty && value?.updates && value?.reports ? value : SAMPLE } catch { return SAMPLE } }
const dateText = value => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const id = prefix => `${prefix}-${Date.now().toString().slice(-6)}`
const teacherModuleRecords = {
  'hod-workload': [['FAC-014','Pavan Kumar','Data Structures, C Programming · 2 sections','On track','16 of 18 weekly periods · 2 sections assigned'],['FAC-027','Dr. S. Kavitha','Database Systems · 1 section','Needs review','14 of 18 weekly periods · syllabus follow-up due'],['FAC-041','M. Ramesh','Networks and Lab · 2 sections','Full load','18 of 18 weekly periods · lab coverage assigned'],['FAC-052','A. Priya','Mathematics III · 2 sections','On track','12 of 18 weekly periods · 6 periods available']],
  'hod-approvals': [['APR-031','IA 2 marks · Data Structures','CSE-A · Submitted by Pavan Kumar','Pending review','Review marks before department submission'],['APR-034','Syllabus coverage · Database Systems','Unit 4 complete · Unit 5 plan submitted','Pending review','Review faculty update from Dr. S. Kavitha'],['APR-037','Lab attendance · Computer Networks','CSE-B · Submitted by M. Ramesh','Approved','December practical attendance reviewed']],
  'hod-dept-attendance': [['ATT-121','Data Structures · CSE-A','24 Dec 2026 · Period 1','Submitted','48 present · 2 absent · Pavan Kumar'],['ATT-123','Database Systems · CSE-A','24 Dec 2026 · Period 3','Pending','Attendance submission due · Dr. S. Kavitha'],['ATT-127','Computer Networks · CSE-B','24 Dec 2026 · Period 4','Submitted','42 present · 3 absent · M. Ramesh']],
  'hod-exam-coordination': [['EX-2027-01','Mid-semester examinations','12–18 Jan 2027 · 6 subjects','Ready','Invigilation plan shared with department faculty'],['EX-2027-02','Practical assessments','20–25 Jan 2027 · 4 laboratories','Action needed','Confirm lab availability and examiner allocation'],['EX-2027-03','End-semester examinations','From 17 Feb 2027 · 6 subjects','Upcoming','Draft timetable is available for department review']],
  'hod-subjects': [['SUB-204','Data Structures','CSE-A · Semester 3 · 4 credits','Active','Assigned faculty: Pavan Kumar'],['SUB-218','Database Systems','CSE-A · Semester 4 · 4 credits','Active','Assigned faculty: Dr. S. Kavitha'],['SUB-232','Computer Networks','CSE-B · Semester 5 · 3 credits','Active','Assigned faculty: M. Ramesh']],
  'hod-syllabus': [['SYL-041','Data Structures','Unit 4 · Trees and graphs · 82% covered','In progress','Next review: 12 Jan 2027'],['SYL-052','Database Systems','Unit 4 completed · Unit 5 pending','Needs review','Faculty update from Dr. S. Kavitha'],['SYL-067','Computer Networks','All units mapped to lesson plan','On track','Faculty update from M. Ramesh']],
  'hod-attendance': [['ATT-121','CSE-A · Data Structures','24 Dec 2026 · Period 1','Submitted','Present 48 · Absent 2'],['ATT-123','CSE-A · Database Systems','24 Dec 2026 · Period 3','Pending','Assigned faculty: Dr. S. Kavitha'],['ATT-127','CSE-B · Computer Networks','24 Dec 2026 · Period 4','Submitted','Present 42 · Absent 3']],
  'hod-marks': [['ASM-031','Data Structures · IA 2','CSE-A · 50 students','Ready for review','Submitted by Pavan Kumar'],['ASM-035','Database Systems · IA 2','CSE-A · 48 students','Pending','Due 10 Jan 2027'],['ASM-038','Computer Networks · IA 1','CSE-B · 45 students','Reviewed','Submitted by M. Ramesh']],
  'hod-exams': [['EX-2027-01','Mid-semester examinations','12–18 Jan 2027 · 6 subjects','Scheduled','Department examination window'],['EX-2027-02','Practical assessments','20–25 Jan 2027 · 4 labs','Preparation','Lab allocation review pending'],['EX-2027-03','End-semester examinations','From 17 Feb 2027','Upcoming','Draft timetable under review']],
  'hod-timetable': [['TT-001','Data Structures','Mon · 09:00–10:00 · CSE-A · Room 204','Scheduled','Pavan Kumar'],['TT-002','Database Systems','Mon · 11:00–12:00 · CSE-A · Room 204','Scheduled','Dr. S. Kavitha'],['TT-003','Computer Networks Lab','Tue · 14:00–16:00 · Lab 2','Scheduled','M. Ramesh']],
  'hod-assignments': [['ASG-011','Graph traversal worksheet','CSE-A · Due 08 Jan 2027','Open','Created by Pavan Kumar · 44 submissions'],['ASG-014','Database normalization','CSE-A · Due 10 Jan 2027','Open','Created by Dr. S. Kavitha · 31 submissions'],['ASG-018','Routing protocols lab','CSE-B · Due 12 Jan 2027','Draft','Created by M. Ramesh']],
  'hod-library': [['LIB-101','Introduction to Algorithms','Thomas H. Cormen · 4th edition','Available','Central library · 12 copies'],['LIB-118','Database System Concepts','Silberschatz, Korth · 7th edition','Available','Central library · 8 copies'],['LIB-126','Computer Networks','Andrew S. Tanenbaum · 6th edition','Reference','Department library · 4 copies']],
  'hod-announcements': [['ANN-301','Internal marks submission deadline','Academic office · 05 Jan 2027','New','Department faculty submission reminder'],['ANN-294','Semester examination schedule','Exam cell · 18 Dec 2026','Read','Review and share with department faculty'],['ANN-288','Faculty meeting: course review','HOD office · 15 Dec 2026','Read','Meeting notes and action items']],
  'hod-materials': [['MAT-201','Trees and graph traversal','Data Structures · Unit 4 · PDF','Published','Shared with CSE-A and CSE-B'],['MAT-213','Database normalization notes','Database Systems · Unit 5 · PDF','Review','Uploaded by Dr. S. Kavitha'],['MAT-225','Routing protocols lab guide','Computer Networks · Practical · PDF','Published','Shared with CSE-B']],
  'hod-payslips': [['PAY-2026-11','November 2026','Gross ₹84,600 · Net ₹72,300','Published','Payslip available for download'],['PAY-2026-10','October 2026','Gross ₹84,600 · Net ₹72,300','Published','Payslip available for download'],['PAY-2026-09','September 2026','Gross ₹84,600 · Net ₹72,300','Published','Payslip available for download']],
}
const INITIAL_COMMUNICATIONS = [
  ['COM-021','Internal marks submission reminder','All CSE faculty · Due 05 Jan 2027','Sent','Please submit IA 2 marks for department review.'],
  ['COM-018','Faculty course review meeting','Teaching faculty · 28 Dec 2026','Sent','Bring syllabus progress and student support updates.'],
]

export default function HodWorkspace({ screen = 'dashboard', identity = {} }) {
  const [data, setData] = useState(read)
  const [notice, setNotice] = useState('')
  const [report, setReport] = useState({ title: '', category: 'Monthly report', priority: 'Normal', detail: '' })
  const [request, setRequest] = useState({ faculty: '', topic: '', detail: '' })
  const [sampleRevision, setSampleRevision] = useState(0)
  const save = next => { setData(next); localStorage.setItem(KEY, JSON.stringify(next)) }
  const reset = () => { localStorage.removeItem(KEY); Object.keys(localStorage).filter(key => key.startsWith(`${KEY}:`)).forEach(key => localStorage.removeItem(key)); setData(SAMPLE); setSampleRevision(value => value + 1); setNotice('Sample data restored.') }
  const review = updateId => save({ ...data, updates: data.updates.map(row => row.id === updateId ? { ...row, status: 'Reviewed' } : row) })
  const submitReport = event => {
    event.preventDefault()
    if (!report.title.trim() || !report.detail.trim()) return
    save({ ...data, reports: [{ ...report, id: id('HOD-REP'), date: new Date().toISOString().slice(0, 10), status: 'Submitted to Admin' }, ...data.reports] })
    setReport({ title: '', category: 'Monthly report', priority: 'Normal', detail: '' }); setNotice('Sample report submitted to the Admin queue.')
  }
  const sendRequest = event => {
    event.preventDefault()
    if (!request.faculty || !request.topic.trim() || !request.detail.trim()) return
    save({ ...data, updates: [{ id: id('HOD-REQ'), ...request, date: new Date().toISOString().slice(0, 10), status: 'Request sent' }, ...data.updates] })
    setRequest({ faculty: '', topic: '', detail: '' }); setNotice('Sample information request sent to faculty.')
  }
  const pending = data.updates.filter(row => row.status === 'Needs review').length
  const reportPending = data.reports.filter(row => row.status !== 'Submitted to Admin').length
  const department = identity.department || 'Computer Science and Engineering'
  const title = ({ dashboard: 'Department overview', 'hod-faculty': 'Faculty coordination', 'hod-workload': 'Faculty workload', 'hod-approvals': 'Approvals & reviews', 'hod-students': 'Student advising', 'hod-dept-attendance': 'Department attendance', 'hod-exam-coordination': 'Exam coordination', 'hod-communications': 'Faculty communications', 'hod-subjects': 'My subjects', 'hod-syllabus': 'Syllabus library', 'hod-attendance': 'Attendance management', 'hod-marks': 'Marks entry', 'hod-exams': 'Exams', 'hod-timetable': 'My timetable', 'hod-assignments': 'Assignments', 'hod-library': 'Library', 'hod-announcements': 'Announcements', 'hod-materials': 'Study materials', 'hod-payslips': 'My payslips', 'hod-academics': 'Academic review', 'hod-admin': 'Reports to administration' })[screen] || 'Department overview'
  const ScreenIcon = ({ dashboard: LayoutDashboard, 'hod-faculty': Users, 'hod-workload': ChartNoAxesCombined, 'hod-approvals': ShieldCheck, 'hod-students': GraduationCap, 'hod-dept-attendance': CalendarCheck, 'hod-exam-coordination': Presentation, 'hod-communications': MessageSquareText, 'hod-subjects': NotebookTabs, 'hod-syllabus': BookOpenCheck, 'hod-attendance': CalendarCheck, 'hod-marks': ClipboardList, 'hod-exams': Presentation, 'hod-timetable': CalendarDays, 'hod-assignments': ClipboardCheck, 'hod-library': LibraryBig, 'hod-announcements': BellRing, 'hod-materials': BookMarked, 'hod-payslips': WalletCards, 'hod-academics': BookOpenCheck, 'hod-admin': FileOutput })[screen] || LayoutDashboard
  const metrics = useMemo(() => [
    { label: 'Faculty', value: data.faculty.length, icon: Users, to: '/staff-portal/hod-faculty', note: 'Department teaching team' },
    { label: 'Updates to review', value: pending, icon: MessageSquareText, to: '/staff-portal/hod-faculty', note: 'Shared by teaching faculty' },
    { label: 'Academic actions', value: 3, icon: BookOpenCheck, to: '/staff-portal/hod-academics', note: 'Syllabus and assessment' },
    { label: 'Admin follow-ups', value: reportPending, icon: FileOutput, to: '/staff-portal/hod-admin', note: 'Reports and requests' },
  ], [data.faculty.length, pending, reportPending])

  return <main className="hod-page">
    <header className="hod-heading"><div className="hod-title-wrap"><span className="hod-title-icon"><ScreenIcon size={22} /></span><div><p className="hod-eyebrow">HOD WORKSPACE / {department.toUpperCase()}</p><h1>{title}</h1><p>Coordinate department teaching, review updates and send reports to administration.</p></div></div><div className="hod-heading-actions"><span className="hod-demo-tag"><i /> Sample workspace</span><button type="button" className="hod-reset" onClick={reset}>Reset sample data</button></div></header>
    <div className="hod-demo-note" role="note"><Bell size={16} /> These sample records stay in this browser. Actions do not send information to live faculty or Admin systems.</div>

    {screen === 'dashboard' && <>
      <section className="hod-welcome"><div><span className="hod-welcome-label">DEPARTMENT WORKSPACE</span><h2>Welcome back, {identity.name || 'Department Head'}</h2><p>{department} <span>·</span> Academic year 2026–27</p><div className="hod-actions"><Link to="/staff-portal/hod-faculty" className="hod-primary"><Users size={16} /> Coordinate faculty</Link><Link to="/staff-portal/hod-admin" className="hod-secondary"><Send size={16} /> Send report to Admin</Link></div></div><div className="hod-art"><GraduationCap size={55} /><span>Academic leadership</span></div></section>
      <section className="hod-metrics" aria-label="Department summary">{metrics.map(({ label, value, icon: Icon, to, note }) => <Link className="hod-metric" key={label} to={to}><span className="hod-metric-icon"><Icon size={18} /></span><span>{label}</span><strong>{value}</strong><small>{note}</small><ArrowRight className="hod-arrow" size={16} /></Link>)}</section>
      <div className="hod-grid"><section className="hod-card"><CardHead title="Faculty updates" detail="Information shared for HOD review" link="/staff-portal/hod-faculty" linkText="Open coordination" /><Updates rows={data.updates.slice(0, 3)} onReview={review} /></section><section className="hod-card"><CardHead title="Admin reports" detail="Department reports and requests" link="/staff-portal/hod-admin" linkText="View reports" /><Reports rows={data.reports.slice(0, 3)} /></section></div>
    </>}

    {screen === 'hod-faculty' && <div className="hod-grid hod-grid--wide"><section className="hod-card"><CardHead title="Teaching faculty" detail="Department workload and latest shared information" badge={`${data.faculty.length} faculty`} /><div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Faculty member</th><th>Subjects & sections</th><th>Workload</th><th>Latest update</th><th>Status</th></tr></thead><tbody>{data.faculty.map(row => <tr key={row.id}><td><b>{row.name}</b><small>{row.id} · {row.title}</small></td><td>{row.subjects}<small>{row.sections}</small></td><td>{row.load} periods</td><td>{row.update}</td><td><Status value={row.status} /></td></tr>)}</tbody></table></div></section><section className="hod-card"><CardHead title="Information from faculty" detail="Review and acknowledge updates" /><Updates rows={data.updates} onReview={review} /><form className="hod-form" onSubmit={sendRequest}><h3>Request information from faculty</h3><label>Faculty member<select required value={request.faculty} onChange={e => setRequest({ ...request, faculty: e.target.value })}><option value="">Choose faculty</option>{data.faculty.map(row => <option key={row.id}>{row.name}</option>)}</select></label><label>Topic<input required value={request.topic} onChange={e => setRequest({ ...request, topic: e.target.value })} placeholder="e.g. Unit completion update" /></label><label>Message<textarea required rows="3" value={request.detail} onChange={e => setRequest({ ...request, detail: e.target.value })} placeholder="What information should they share?" /></label><button className="hod-primary" type="submit"><Send size={15} /> Send sample request</button></form></section></div>}

    {screen === 'hod-students' && <><section className="hod-metrics hod-metrics--static">{[['Students','126','Across department sections'],['Sections','6','Active cohorts'],['At-risk follow-ups','8','Attendance or marks review'],['Faculty advisories','3','Awaiting student follow-up']].map(([label,value,note]) => <article className="hod-metric" key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>)}</section><section className="hod-card"><CardHead title="Student progress watchlist" detail="Sample department mentoring and follow-up records" badge="Current semester" /><div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Student</th><th>Section</th><th>Attendance</th><th>Internal marks</th><th>Follow-up</th><th>Assigned faculty</th></tr></thead><tbody>{[['26BCSCE001','Naidu Bangaru','CSE-A','76%','24 / 30','Attendance advisory','Pavan Kumar'],['26BCSCE014','Suresh Yanamala','CSE-A','68%','19 / 30','Mentor meeting','Dr. S. Kavitha'],['26BCSCE032','Meena Reddy','CSE-B','82%','17 / 30','Marks review','M. Ramesh'],['26BCSCE048','Arjun Rao','CSE-C','71%','21 / 30','Attendance advisory','A. Priya']].map(([roll,name,section,attendance,marks,followup,faculty]) => <tr key={roll}><td><b>{name}</b><small>{roll}</small></td><td>{section}</td><td><Status value={attendance} /></td><td>{marks}</td><td>{followup}</td><td>{faculty}</td></tr>)}</tbody></table></div></section></>}

    {screen === 'hod-academics' && <div className="hod-grid"><section className="hod-card"><CardHead title="Academic review queue" detail="Teaching plans and assessment readiness" badge="3 actions" /><div className="hod-review-list">{[['Syllabus coverage','Database Systems · Unit 5 coverage due 18 Jan','Dr. S. Kavitha'],['Internal assessment','Computer Networks · marks submitted for HOD review','M. Ramesh'],['Teaching plan','Mathematics III · next month plan shared','A. Priya']].map(([heading,detail,owner]) => <article key={heading}><BookOpenCheck size={18} /><div><b>{heading}</b><p>{detail}</p><small>Submitted by {owner}</small></div><button type="button" onClick={() => setNotice(`${heading} opened for review (sample).`)}>Review</button></article>)}</div></section><section className="hod-card"><CardHead title="Department academic snapshot" detail="Sample teaching delivery indicators" /><Progress rows={[["Syllabus coverage",78],["Assessment submissions",83],["Attendance reporting",92],["Lesson plan completion",71]]} /><p className="hod-help">Request missing updates from faculty in the coordination screen.</p><Link className="hod-secondary" to="/staff-portal/hod-faculty"><MessageSquareText size={15} /> Coordinate with faculty</Link></section></div>}

    {screen === 'hod-admin' && <div className="hod-grid hod-grid--wide"><section className="hod-card"><CardHead title="Prepare a report for Admin" detail="Share department updates, decisions or resource requests" /><form className="hod-form hod-report-form" onSubmit={submitReport}><label>Report title<input required value={report.title} onChange={e => setReport({ ...report, title: e.target.value })} placeholder="e.g. January department progress" /></label><div className="hod-form-row"><label>Category<select value={report.category} onChange={e => setReport({ ...report, category: e.target.value })}>{['Monthly report','Academic update','Resource request','Student support','Other'].map(item => <option key={item}>{item}</option>)}</select></label><label>Priority<select value={report.priority} onChange={e => setReport({ ...report, priority: e.target.value })}>{['Normal','High','Urgent'].map(item => <option key={item}>{item}</option>)}</select></label></div><label>Details<textarea required rows="7" value={report.detail} onChange={e => setReport({ ...report, detail: e.target.value })} placeholder="Summarize the information Admin needs and any action requested." /></label><button className="hod-primary" type="submit"><Send size={15} /> Submit sample report</button><small className="hod-form-help">Saved locally as a sample; this does not contact the Admin portal.</small></form></section><section className="hod-card"><CardHead title="Report history" detail="Sample Admin communication log" badge={`${data.reports.length} reports`} /><Reports rows={data.reports} /></section></div>}
    {teacherModuleRecords[screen] && <TeacherModule key={`${screen}-${sampleRevision}`} screen={screen} title={title} rows={teacherModuleRecords[screen]} />}
    {screen === 'hod-communications' && <FacultyCommunications key={`communications-${sampleRevision}`} identity={identity} />}
    {notice && <div className="hod-toast" role="status"><Check size={16} />{notice}<button type="button" aria-label="Dismiss" onClick={() => setNotice('')}>×</button></div>}
  </main>
}

function CardHead({ title, detail, link, linkText, badge }) { return <header className="hod-card-head"><div><h2>{title}</h2><p>{detail}</p></div>{link ? <Link to={link}>{linkText} <ArrowRight size={14} /></Link> : badge ? <span className="hod-badge">{badge}</span> : null}</header> }
function Status({ value }) { const tone = /needs|pending|action|68%|high|urgent/i.test(value) ? 'warning' : /submitted|reviewed|approved|ready|published|available|scheduled|on track|sent|82%|76%|71%/i.test(value) ? 'good' : 'neutral'; return <span className={`hod-status hod-status--${tone}`}>{value}</span> }
function Updates({ rows, onReview }) { return <div className="hod-records">{rows.map(row => <article key={row.id}><span className="hod-record-icon"><MessageSquareText size={16} /></span><div><b>{row.topic}</b><p>{row.detail}</p><small>{row.faculty} · {dateText(row.date)}</small></div>{row.status === 'Needs review' ? <button type="button" onClick={() => onReview(row.id)}><Check size={13} /> Review</button> : <Status value={row.status} />}</article>)}{!rows.length && <p className="hod-empty">No faculty updates yet.</p>}</div> }
function Reports({ rows }) { return <div className="hod-records">{rows.map(row => <article key={row.id}><span className="hod-record-icon"><ClipboardList size={16} /></span><div><b>{row.title}</b><p>{row.detail}</p><small>{row.id} · {row.category} · {dateText(row.date)}</small></div><Status value={row.status} /></article>)}{!rows.length && <p className="hod-empty">No reports have been prepared yet.</p>}</div> }
function Progress({ rows }) { return <div className="hod-progress">{rows.map(([label,value]) => <div key={label}><span>{label}</span><b>{value}%</b><i><em style={{ width: `${value}%` }} /></i></div>)}</div> }
function TeacherModule({ screen, title, rows }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(null)
  const statusKey = `${KEY}:${screen}`
  const [statuses, setStatuses] = useState(() => { try { return JSON.parse(localStorage.getItem(statusKey) || '{}') } catch { return {} } })
  const filtered = useMemo(() => rows.filter(row => row.join(' ').toLowerCase().includes(query.toLowerCase())), [rows, query])
  const currentStatus = row => statuses[row[0]] || row[3]
  const done = rows.filter(row => /published|available|scheduled|submitted|reviewed|read|active|approved|on track|sent|ready/i.test(currentStatus(row))).length
  const action = rows.length - done
  const markReviewed = row => {
    const next = { ...statuses, [row[0]]: /pending|action needed/i.test(currentStatus(row)) ? 'Approved' : 'Reviewed' }
    setStatuses(next); localStorage.setItem(statusKey, JSON.stringify(next))
  }
  return <>
    <section className="hod-metrics hod-metrics--static"><article className="hod-metric"><span>Total records</span><strong>{rows.length}</strong><small>Department sample records</small></article><article className="hod-metric"><span>Ready / active</span><strong>{done}</strong><small>Completed or available</small></article><article className="hod-metric"><span>Needs attention</span><strong>{action}</strong><small>Review or follow-up</small></article><article className="hod-metric"><span>Academic year</span><strong>2026–27</strong><small>Current workspace</small></article></section>
    <section className="hod-card"><CardHead title={title} detail={`Department ${title.toLowerCase()} records and faculty activity`} badge={`${filtered.length} records`} /><label className="hod-module-search"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={`Search ${title.toLowerCase()}...`} aria-label={`Search ${title}`} /></label><div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Record</th><th>Class / details</th><th>Status</th><th>Action</th></tr></thead><tbody>{filtered.map(row => <tr key={row[0]}><td><b>{row[1]}</b><small>{row[0]}</small></td><td>{row[2]}<small>{row[4]}</small></td><td><Status value={currentStatus(row)} /></td><td>{screen === 'hod-approvals' ? <button className="hod-row-action" type="button" onClick={() => markReviewed(row)}>{/pending|action needed/i.test(currentStatus(row)) ? 'Approve' : 'Reviewed'}</button> : <button className="hod-row-action" type="button" onClick={() => setSelected(selected === row[0] ? null : row[0])}>{selected === row[0] ? 'Close details' : 'View details'}</button>}{selected === row[0] && <p className="hod-row-detail">{row[4]}</p>}</td></tr>)}</tbody></table>{!filtered.length && <p className="hod-empty">No matching records.</p>}</div></section>
  </>
}

function FacultyCommunications({ identity }) {
  const storageKey = `${KEY}:communications`
  const [rows, setRows] = useState(() => { try { return JSON.parse(localStorage.getItem(storageKey)) || INITIAL_COMMUNICATIONS } catch { return INITIAL_COMMUNICATIONS } })
  const [form, setForm] = useState({ title: '', detail: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const send = async event => {
    event.preventDefault()
    const collegeId = getUserCollegeId()
    if (!collegeId) { setError('A college is not assigned to this account. The announcement was not sent.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const payload = {
        collegeId: Number(collegeId), academicYearId: null,
        title: form.title.trim(), description: form.detail.trim(), category: 'Academic', priority: 'Medium',
        isImportant: false, isHoliday: false, holidayDate: null, holidayEndDate: null,
        targetAudience: 'FACULTY', departmentId: identity.departmentId ? Number(identity.departmentId) : null,
        courseId: null, branchId: null, semesterId: null, referenceNo: null, examScheduleId: null,
        publishedOn: new Date().toISOString(), validTill: null, status: 'ACTIVE',
      }
      const saved = await announcementsApi.create(payload, { collegeId })
      const savedId = saved?.announcementId ?? saved?.id ?? id('COM')
      const next = [[savedId, saved?.title || payload.title, `${identity.department || 'Department'} faculty · ${dateText(new Date().toISOString().slice(0, 10))}`, 'Published', saved?.description || payload.description], ...rows]
      setRows(next); localStorage.setItem(storageKey, JSON.stringify(next)); setForm({ title: '', detail: '' })
      setNotice('Published to the Faculty & HOD audience. The announcement is now available in the faculty portal.')
    } catch (reason) {
      setError(reason?.message || 'Unable to publish the faculty announcement. Check this account’s announcement permission.')
    } finally { setBusy(false) }
  }
  return <div className="hod-grid hod-grid--wide"><section className="hod-card"><CardHead title="Send a department message" detail="Publish a department scoped announcement to the Faculty & HOD portal audience" /><form className="hod-form hod-report-form" onSubmit={send}><label>Subject<input required maxLength={220} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} placeholder="e.g. Internal marks submission reminder" /></label><label>Department audience<input readOnly value={identity.department || 'Current department'} /></label><label>Message<textarea required rows="6" maxLength={16000} value={form.detail} onChange={event => setForm({ ...form, detail: event.target.value })} placeholder="Enter the information you want department faculty to receive." /></label>{error && <p className="hod-form-error" role="alert">{error}</p>}{notice && <p className="hod-form-success" role="status">{notice}</p>}<button className="hod-primary" type="submit" disabled={busy}>{busy ? 'Publishing…' : <><Send size={15} /> Publish to faculty</>}</button><small className="hod-form-help">Uses the college announcements service; only the signed-in college and assigned department are included.</small></form></section><section className="hod-card"><CardHead title="Department communications" detail="Published notices and sample message history" badge={`${rows.length} messages`} /><Reports rows={rows.map(([recordId, title, audience, status, detail]) => ({ id: recordId, title, category: audience, date: new Date().toISOString().slice(0, 10), status, detail }))} /></section></div>
}
