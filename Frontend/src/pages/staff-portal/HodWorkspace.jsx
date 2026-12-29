import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Bell, BellRing, BookMarked, BookOpenCheck, CalendarCheck, CalendarDays, ChartNoAxesCombined, Check, ClipboardCheck, ClipboardList, FileOutput, GraduationCap, LayoutDashboard, LibraryBig, MessageSquareText, NotebookTabs, Presentation, Send, ShieldCheck, Users, WalletCards } from 'lucide-react'
import { announcementsApi, hodApi, timetableEntryApi } from '../../api/apiEndpoints.js'
import HodElectives from './HodElectives.jsx'
import { HodLibraryCatalog, HodMarksEntry, HodMyPayslips, HodSyllabusLibrary, HodTeachingAssignments, HodTeachingMaterials, HodTeachingSubjects } from './HodTeachingModules.jsx'
import { getUserCollegeId } from '../../auth/auth.js'
import NavigationIcon from '../../config/NavigationIcon.jsx'
import hodDashboardImage from '../../assets/hod-dashboard-analytics-hd.png'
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
const DASHBOARD_MODULES = [
  { title: 'Faculty coordination', detail: 'Review updates and coordinate department faculty.', to: '/staff-portal/hod-faculty-hub', icon: Users },
  { title: 'Electives', detail: 'Manage proposals, preferences and allocation.', to: '/staff-portal/hod-electives', icon: NotebookTabs },
  { title: 'My attendance', detail: 'View your attendance records and monthly summary.', to: '/staff-portal/my-attendance', icon: CalendarCheck },
  { title: 'My subjects', detail: 'Open your assigned subjects and teaching sections.', to: '/staff-portal/hod-subjects', icon: BookOpenCheck },
]
const teacherModuleRecords = {
  'hod-elective-proposal': [['ELP-027','Department elective proposal','2026–27 · Semester 5 · CSE','Draft','Select electives from the Admin configured curriculum and prepare the department proposal.'],['ELP-024','Elective proposal · Semester 3','2026–27 · CSE · 3 elective groups','Submitted','Previous department proposal submitted for Principal review.']],
  'hod-elective-capacity': [['CAP-051','Artificial Intelligence','Semester 5 · Elective group CSE-E5','Needs review','Assign a faculty member and set section capacity before proposal submission.'],['CAP-052','Cloud Computing','Semester 5 · Elective group CSE-E5','Ready','Pavan Kumar assigned · Capacity 60 students.'],['CAP-053','Cyber Security','Semester 5 · Elective group CSE-E5','Ready','Dr. S. Kavitha assigned · Capacity 48 students.']],
  'hod-elective-submit': [['SUB-027','Department elective proposal · Semester 5','3 elective groups · 2 faculty assignments','Ready','Check proposal details and submit to the Principal for approval.'],['SUB-024','Department elective proposal · Semester 3','2 elective groups · Returned for changes','Needs changes','Update the returned proposal before resubmitting it to the Principal.']],
  'hod-elective-principal-review': [['PRN-018','Elective proposal · Semester 5','Submitted 26 Dec 2026 · 3 groups','Pending review','Awaiting Principal approval or returned changes.'],['PRN-012','Elective proposal · Semester 3','Returned 18 Dec 2026 · 2 groups','Needs changes','Update the proposed section capacity and resubmit to the Principal.']],
  'hod-elective-publish': [['PUB-009','Semester 5 elective options','Approved 27 Dec 2026 · 3 groups','Ready','Publish approved elective options to open student preference submission.'],['PUB-007','Semester 3 elective options','Published 20 Dec 2026 · Closes 05 Jan 2027','Published','Student preference window is open.']],
  'hod-elective-preferences': [['PREF-051','Semester 5 · CSE-A','48 of 60 students submitted','In progress','Preference window closes 12 Jan 2027.'],['PREF-052','Semester 5 · CSE-B','52 of 55 students submitted','Nearly complete','Follow up with 3 students before the preference deadline.']],
  'hod-elective-allocation': [['ALLOC-051','Semester 5 · CSE-A','48 student preferences · 3 electives','Ready','Allocation can be generated after the preference window closes.'],['ALLOC-042','Semester 3 · CSE-A','54 student preferences · 2 electives','Allocated','Automatic allocation completed; results await HOD verification.']],
  'hod-elective-results': [['RES-042','Semester 3 · CSE-A','54 students · 2 elective groups','Needs review','Verify capacity and student assignments before publishing results.'],['RES-038','Semester 3 · CSE-B','51 students · 2 elective groups','Published','Verified allocation results are visible to students.']],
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
const FACULTY_OPTIONS = [
  { screen: 'hod-faculty', title: 'Faculty Coordination', detail: 'Review faculty updates and request information.', icon: Users, iconModule: 'faculty_directory' },
  { screen: 'hod-workload', title: 'Faculty Workload', detail: 'Review teaching allocations and faculty workload balance.', icon: ChartNoAxesCombined, iconModule: 'faculty_directory' },
  { screen: 'hod-approvals', title: 'Approvals & Reviews', detail: 'Review faculty submissions and department approval items.', icon: ShieldCheck, iconModule: 'marks' },
  { screen: 'hod-communications', title: 'Faculty Communications', detail: 'Share department directions and request teaching updates.', icon: MessageSquareText, iconModule: 'announcements' },
]
const ELECTIVE_OPTIONS = [
  { screen: 'hod-elective-proposal', title: 'Elective Proposal', detail: 'Prepare the proposal from the configured curriculum.', icon: NotebookTabs, iconModule: 'electives' },
  { screen: 'hod-elective-capacity', title: 'Faculty & Capacity', detail: 'Assign faculty and set section capacity.', icon: Users, iconModule: 'faculty_directory' },
  { screen: 'hod-elective-submit', title: 'Submit to Principal', detail: 'Submit the completed proposal for approval.', icon: Send, iconModule: 'administration' },
  { screen: 'hod-elective-principal-review', title: 'Principal Review', detail: 'Track approval or returned changes.', icon: ShieldCheck, iconModule: 'administration' },
  { screen: 'hod-elective-publish', title: 'Publish Electives', detail: 'Open approved electives for student preferences.', icon: BookOpenCheck, iconModule: 'electives' },
  { screen: 'hod-elective-preferences', title: 'Student Preferences', detail: 'Monitor student preference submissions.', icon: GraduationCap, iconModule: 'student_profiles' },
  { screen: 'hod-elective-allocation', title: 'Automatic Allocation', detail: 'Review allocation after preferences close.', icon: ChartNoAxesCombined, iconModule: 'electives' },
  { screen: 'hod-elective-results', title: 'Verify & Publish Results', detail: 'Verify allocations and publish results to students.', icon: ClipboardCheck, iconModule: 'results' },
]
export default function HodWorkspace({ screen = 'dashboard', identity = {} }) {
  const [data, setData] = useState(read)
  const [notice, setNotice] = useState('')
  const [moduleOption, setModuleOption] = useState('')
  useEffect(() => setModuleOption(''), [screen])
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
  const contentScreen = moduleOption || screen
  const apiScreens = ['dashboard', 'hod-faculty', 'hod-workload', 'hod-students', 'hod-dept-attendance', 'hod-exam-coordination', 'hod-academics', 'hod-approvals', 'hod-admin', 'hod-attendance', 'hod-exams', 'hod-timetable', 'hod-subjects', 'hod-assignments', 'hod-materials', 'hod-syllabus', 'hod-marks', 'hod-library', 'hod-payslips', 'hod-electives', 'hod-communications', ...ELECTIVE_OPTIONS.map(option => option.screen)]
  const isApiScreen = apiScreens.includes(contentScreen)
  const isModuleHub = screen === 'hod-faculty-hub' || screen === 'hod-electives'
  const hubOptions = screen === 'hod-faculty-hub' ? FACULTY_OPTIONS : ELECTIVE_OPTIONS
  const selectedOption = hubOptions.find(option => option.screen === moduleOption)
  const screenIconModule = ({ dashboard: 'dashboard', 'hod-faculty-hub': 'faculty_directory', 'hod-electives': 'electives', 'hod-faculty': 'faculty_directory', 'hod-workload': 'faculty_directory', 'hod-elective-proposal': 'electives', 'hod-elective-capacity': 'faculty_directory', 'hod-elective-submit': 'administration', 'hod-elective-principal-review': 'administration', 'hod-elective-publish': 'electives', 'hod-elective-preferences': 'student_profiles', 'hod-elective-allocation': 'electives', 'hod-elective-results': 'results', 'hod-approvals': 'marks', 'hod-students': 'student_profiles', 'hod-dept-attendance': 'student_attendance', 'hod-exam-coordination': 'examinations', 'hod-communications': 'announcements', 'hod-subjects': 'subjects', 'hod-syllabus': 'syllabus_management', 'hod-attendance': 'student_attendance', 'hod-marks': 'marks', 'hod-exams': 'examinations', 'hod-timetable': 'timetable', 'hod-assignments': 'materials', 'hod-library': 'library', 'hod-announcements': 'announcements', 'hod-materials': 'materials', 'hod-payslips': 'faculty_payroll', 'hod-academics': 'workspace_academic', 'hod-admin': 'administration' })[contentScreen]
  const screenIconName = ({ 'hod-syllabus': 'book-open-check', 'hod-assignments': 'clipboard-check', 'hod-materials': 'book-open-check' })[contentScreen]
  const title = ({ dashboard: 'Department overview', 'hod-faculty-hub': 'Faculty', 'hod-electives': 'Electives', 'hod-faculty': 'Faculty coordination', 'hod-workload': 'Faculty workload', 'hod-elective-proposal': 'Elective proposal', 'hod-elective-capacity': 'Elective faculty & capacity', 'hod-elective-submit': 'Submit to Principal', 'hod-elective-principal-review': 'Principal review', 'hod-elective-publish': 'Publish electives', 'hod-elective-preferences': 'Student preferences', 'hod-elective-allocation': 'Elective allocation', 'hod-elective-results': 'Verify & publish results', 'hod-approvals': 'Approvals & reviews', 'hod-students': 'Student advising', 'hod-dept-attendance': 'Department attendance', 'hod-exam-coordination': 'Exam coordination', 'hod-communications': 'Faculty communications', 'hod-subjects': 'My subjects', 'hod-syllabus': 'Syllabus library', 'hod-attendance': 'Student attendance', 'hod-marks': 'Marks entry', 'hod-exams': 'Exams', 'hod-timetable': 'My timetable', 'hod-assignments': 'Assignments', 'hod-library': 'Library', 'hod-announcements': 'Announcements', 'hod-materials': 'Study materials', 'hod-payslips': 'My payslips', 'hod-academics': 'Academic review', 'hod-admin': 'Reports to administration' })[contentScreen] || 'Department overview'
  const ScreenIcon = ({ dashboard: LayoutDashboard, 'hod-faculty-hub': Users, 'hod-electives': NotebookTabs, 'hod-faculty': Users, 'hod-workload': ChartNoAxesCombined, 'hod-elective-proposal': NotebookTabs, 'hod-elective-capacity': Users, 'hod-elective-submit': Send, 'hod-elective-principal-review': ShieldCheck, 'hod-elective-publish': Send, 'hod-elective-preferences': GraduationCap, 'hod-elective-allocation': ChartNoAxesCombined, 'hod-elective-results': ClipboardCheck, 'hod-approvals': ShieldCheck, 'hod-students': GraduationCap, 'hod-dept-attendance': CalendarCheck, 'hod-exam-coordination': Presentation, 'hod-communications': MessageSquareText, 'hod-subjects': NotebookTabs, 'hod-syllabus': BookOpenCheck, 'hod-attendance': CalendarCheck, 'hod-marks': ClipboardList, 'hod-exams': Presentation, 'hod-timetable': CalendarDays, 'hod-assignments': ClipboardCheck, 'hod-library': LibraryBig, 'hod-announcements': BellRing, 'hod-materials': BookMarked, 'hod-payslips': WalletCards, 'hod-academics': BookOpenCheck, 'hod-admin': FileOutput })[contentScreen] || LayoutDashboard
  const metrics = useMemo(() => [
    { label: 'Faculty', value: data.faculty.length, icon: Users, to: '/staff-portal/hod-faculty-hub', note: 'Department teaching team' },
    { label: 'Updates to review', value: pending, icon: MessageSquareText, to: '/staff-portal/hod-faculty-hub', note: 'Shared by teaching faculty' },
    { label: 'Academic actions', value: 3, icon: BookOpenCheck, to: '/staff-portal/hod-academics', note: 'Syllabus and assessment' },
    { label: 'Admin follow-ups', value: reportPending, icon: FileOutput, to: '/staff-portal/hod-admin', note: 'Reports and requests' },
  ], [data.faculty.length, pending, reportPending])
  const dashboardPreviewUpdate = data.updates.find(row => row.status === 'Needs review') || data.updates[0]
  const electiveCapacityPreview = teacherModuleRecords['hod-elective-capacity'].find(([, , , status]) => status === 'Needs review') || teacherModuleRecords['hod-elective-capacity'][0]
  const firstSubjectPreview = teacherModuleRecords['hod-subjects'][0]
  const dashboardModulePreviews = {
    'Faculty coordination': {
      title: dashboardPreviewUpdate?.topic || 'No recent faculty update',
      detail: `${pending} update${pending === 1 ? '' : 's'} waiting for review`,
      status: dashboardPreviewUpdate?.status || 'All reviewed',
    },
    Electives: {
      title: electiveCapacityPreview[1],
      detail: electiveCapacityPreview[2],
      status: electiveCapacityPreview[3],
    },
    'My attendance': {
      title: 'Monthly attendance',
      detail: 'Personal records · check-in history',
      status: 'Personal records',
    },
    'My subjects': {
      title: firstSubjectPreview[1],
      detail: firstSubjectPreview[2],
      status: `${teacherModuleRecords['hod-subjects'].length} assigned`,
    },
  }

  return <main className="hod-page">
    <header className="hod-heading"><div className="hod-title-wrap"><span className="hod-title-icon">{screenIconModule ? <NavigationIcon moduleId={screenIconModule} icon={screenIconName} /> : <ScreenIcon size={22} />}</span><div><p className="hod-eyebrow">HOD WORKSPACE / {department.toUpperCase()}{screen === 'hod-faculty-hub' && moduleOption ? ' / FACULTY' : ''}</p><h1>{title}</h1><p>{selectedOption?.detail || (screen === 'hod-electives' ? 'Manage the elective workflow from proposal through result publication.' : screen === 'hod-faculty-hub' ? 'Coordinate teaching faculty, workload, reviews and department communication.' : 'Coordinate department teaching, review updates and send reports to administration.')}</p></div></div><div className="hod-heading-actions">{screen === 'hod-faculty-hub' && moduleOption && <button type="button" className="hod-module-back" onClick={() => setModuleOption('')}><ArrowLeft size={15} /> Back to Faculty</button>}{isApiScreen ? <span className="hod-demo-tag"><i /> Live HOD data</span> : <span className="hod-demo-tag"><i /> Live data needed</span>}</div></header>
    {screen === 'hod-subjects'
      ? <HodTeachingSubjects />
      : screen === 'hod-assignments'
        ? <HodTeachingAssignments />
        : screen === 'hod-materials'
          ? <HodTeachingMaterials />
          : screen === 'hod-syllabus'
            ? <HodSyllabusLibrary identity={identity} />
            : screen === 'hod-marks'
              ? <HodMarksEntry />
              : screen === 'hod-library'
                ? <HodLibraryCatalog />
                : screen === 'hod-payslips'
                  ? <HodMyPayslips />
      : screen === 'hod-electives' || ELECTIVE_OPTIONS.some(option => option.screen === screen)
        ? <HodElectives departmentId={identity.departmentId || localStorage.getItem('btech-user-department-id')} screen={ELECTIVE_OPTIONS.some(option => option.screen === contentScreen) ? contentScreen : ELECTIVE_OPTIONS[0].screen} onOpen={setModuleOption} />
      : contentScreen === 'hod-communications'
        ? <FacultyCommunications identity={identity} />
      : isApiScreen
        ? <HodLiveModule screen={contentScreen} identity={identity} department={department} />
      : isModuleHub && !moduleOption
        ? <ModuleHub title={title} options={hubOptions} onOpen={setModuleOption} />
        : <section className="hod-card" role="status"><CardHead title="Live data connection needed" detail={`${title} is not connected to a live data source yet.`} /><p className="hod-help">Demo records are hidden here so they are not mistaken for college data.</p></section>}
  </main>
}

const hodRows = value => Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : []
const hodField = (row, ...keys) => keys.map(key => row?.[key]).find(value => value !== undefined && value !== null && value !== '') ?? '—'
const hodDate = value => { const date = new Date(value); return value && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—' }
function hodScope(identity) {
  let context = {}
  try { context = JSON.parse(localStorage.getItem('pirnav_academic_context') || '{}') } catch { context = {} }
  const departmentId = Number(identity.departmentId || localStorage.getItem('btech-user-department-id'))
  const academicYearId = Number(context.academicYearId || localStorage.getItem('pirnav-selected-academic-year-id'))
  return { departmentId: Number.isInteger(departmentId) && departmentId > 0 ? departmentId : 0, academicYearId: Number.isInteger(academicYearId) && academicYearId > 0 ? academicYearId : null }
}
function HodLiveModule({ screen, identity, department }) {
  const scope = hodScope(identity)
  const [mappedDepartmentId, setMappedDepartmentId] = useState(0)
  const departmentId = mappedDepartmentId
  const [state, setState] = useState({ loading: true, error: '', data: null })
  const [form, setForm] = useState({})
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setState(current => ({ ...current, loading: true, error: '' }))
    try {
      // The authenticated HOD mapping in the API is authoritative; browser storage can be empty or stale.
      const mappings = hodRows(await hodApi.myDepartments())
      const storedId = Number(localStorage.getItem('btech-user-department-id') || identity.departmentId || 0)
      const mappedDepartment = mappings.find(row => Number(row.departmentId) === storedId) || (mappings.length === 1 ? mappings[0] : null)
      if (!mappedDepartment) {
        if (!mappings.length) throw new Error('Your HOD account has no department mapping. Ask Admin to assign this account to a department.')
        throw new Error('Your HOD account is mapped to multiple departments. Ask Admin to confirm the department assignment.')
      }
      const resolvedDepartmentId = Number(mappedDepartment.departmentId)
      setMappedDepartmentId(resolvedDepartmentId)
      try { localStorage.setItem('btech-user-department-id', String(resolvedDepartmentId)) } catch { /* storage is optional */ }
      const query = { departmentId: resolvedDepartmentId, academicYearId: scope.academicYearId, pageNumber: 1, pageSize: 100 }
      let data
      if (screen === 'dashboard') {
        const [dashboard, faculty, reports, requests] = await Promise.all([hodApi.dashboard(query), hodApi.faculty({ ...query, status: 1 }), hodApi.reports(query), hodApi.facultyRequests(query)])
        data = { dashboard, faculty: hodRows(faculty), reports: hodRows(reports), requests: hodRows(requests) }
      } else if (screen === 'hod-faculty' || screen === 'hod-workload') {
        const faculty = hodRows(await hodApi.faculty({ ...query, status: 1 }))
        data = screen === 'hod-workload' ? { faculty, workloads: await Promise.all(faculty.map(async member => ({ member, workload: await hodApi.workload(member.facultyId) }))) } : { faculty, requests: hodRows(await hodApi.facultyRequests(query)) }
      } else if (screen === 'hod-admin') data = { reports: hodRows(await hodApi.reports(query)) }
      else if (screen === 'hod-students') data = { students: hodRows(await hodApi.students(query)), followUps: hodRows(await hodApi.followUps(query)) }
      else if (screen === 'hod-dept-attendance' || screen === 'hod-attendance') data = { rows: hodRows(await hodApi.attendance(query)) }
      else if (screen === 'hod-exam-coordination' || screen === 'hod-exams') data = { rows: hodRows(await hodApi.examCoordination(query)) }
      else if (screen === 'hod-academics' || screen === 'hod-approvals') {
        if (!scope.academicYearId) throw new Error('Select an academic year to view HOD academic reviews.')
        const [reviews, snapshot] = await Promise.all([hodApi.academicReviews(query), hodApi.academicSnapshot(query)])
        data = { reviews: hodRows(reviews), snapshot: hodRows(snapshot) }
      } else if (screen === 'hod-timetable') {
        const [rows, faculty] = await Promise.all([hodApi.timetable({ published: 1 }), hodApi.faculty({ ...query, status: 1 })])
        data = { rows: hodRows(rows), faculty: hodRows(faculty) }
      }
      setState({ loading: false, error: '', data })
    } catch (error) { setState({ loading: false, error: error?.backendMessage || error?.message || 'Could not load HOD data.', data: null }) }
  }, [identity.departmentId, scope.academicYearId, screen])
  useEffect(() => { void load() }, [load])
  const mutate = async (event, action) => { event.preventDefault(); setBusy(true); setNotice(''); try { await action(); setNotice('Saved successfully.'); await load() } catch (error) { setNotice(error?.backendMessage || error?.message || 'Could not save this change.') } finally { setBusy(false) } }
  const data = state.data || {}
  if (state.loading) return <section className="hod-card"><p className="hod-help">Loading live HOD data…</p></section>
  if (state.error) return <section className="hod-card" role="alert"><CardHead title="HOD data unavailable" detail={state.error} /><button className="hod-secondary" type="button" onClick={() => void load()}>Retry</button></section>
  const table = (rows, columns, empty) => <div className="hod-table-scroll"><table className="hod-table"><thead><tr>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={row.id ?? row.facultyId ?? row.studentId ?? row.examScheduleId ?? index}>{columns.map(([label, render]) => <td key={label}>{render(row)}</td>)}</tr>)}</tbody></table>{!rows.length && <p className="hod-empty">{empty || 'No records found for this department and academic year.'}</p>}</div>
  const title = ({ dashboard: 'Department overview', 'hod-faculty': 'Faculty coordination', 'hod-workload': 'Faculty workload', 'hod-students': 'Student advising', 'hod-dept-attendance': 'Department attendance', 'hod-attendance': 'Student attendance', 'hod-exam-coordination': 'Exam coordination', 'hod-exams': 'Exams', 'hod-academics': 'Academic review', 'hod-admin': 'Reports to Admin', 'hod-timetable': 'Department timetable' })[screen]
  return <div className="hod-live">
    {screen === 'dashboard' && <><section className="hod-metrics" aria-label="Department summary">{[['Faculty', data.dashboard?.facultyCount ?? data.faculty.length], ['Updates to review', data.dashboard?.pendingUpdates ?? 0], ['Academic actions', data.dashboard?.openRequests ?? 0], ['Admin follow-ups', data.dashboard?.openReports ?? 0]].map(([label, value]) => <article className="hod-metric" key={label}><span>{label}</span><strong>{value}</strong><small>{department}</small></article>)}</section><section className="hod-grid hod-dashboard-panels"><section className="hod-card"><CardHead title="Faculty coordination" detail="Mapped department faculty" badge={`${data.faculty.length} faculty`} />{table(data.faculty.slice(0, 6), [['Faculty', row => <><b>{hodField(row, 'facultyName', 'userFullName')}</b><small>{hodField(row, 'facultyCode')}</small></>], ['Designation', row => hodField(row, 'designation')], ['Email', row => hodField(row, 'officialEmail', 'userEmail')]])}</section><section className="hod-card"><CardHead title="Admin reports" detail="Live reports sent by this department" badge={`${data.reports.length} reports`} />{table(data.reports.slice(0, 6), [['Report', row => hodField(row, 'title')], ['Status', row => <Status value={String(hodField(row, 'status'))} />], ['Date', row => hodDate(row.date)]])}</section></section></>}
    {screen === 'hod-faculty' && <section className="hod-card"><CardHead title="Teaching faculty" detail="Live faculty linked to your mapped department" badge={`${data.faculty.length} faculty`} />{table(data.faculty, [['Faculty member', row => <><b>{hodField(row, 'facultyName', 'userFullName')}</b><small>{hodField(row, 'facultyCode')} · {hodField(row, 'designation')}</small></>], ['Email', row => hodField(row, 'officialEmail', 'userEmail')], ['Specialization', row => hodField(row, 'specialization')], ['Status', row => <Status value={Number(row.status) === 1 ? 'Active' : 'Inactive'} />]])}<form className="hod-form" onSubmit={event => mutate(event, () => hodApi.createFacultyRequest({ departmentId, academicYearId: scope.academicYearId, facultyId: Number(form.facultyId), category: form.category || 'General', topic: form.topic, details: form.details }))}><h3>Request an update from faculty</h3><label>Faculty member<select required value={form.facultyId || ''} onChange={event => setForm({ ...form, facultyId: event.target.value })}><option value="">Choose faculty</option>{data.faculty.map(row => <option key={row.facultyId} value={row.facultyId}>{row.facultyName} · {row.facultyCode}</option>)}</select></label><label>Topic<input required value={form.topic || ''} onChange={event => setForm({ ...form, topic: event.target.value })} /></label><label>Details<textarea required rows="3" value={form.details || ''} onChange={event => setForm({ ...form, details: event.target.value })} /></label><button className="hod-primary" disabled={busy}>Send request</button></form><section className="hod-card hod-nested-card"><CardHead title="Faculty request status" detail="Responses from assigned faculty" />{table(data.requests, [['Faculty', row => hodField(row, 'facultyName')], ['Request', row => hodField(row, 'topic')], ['Response', row => hodField(row, 'response')], ['Status', row => <Status value={String(hodField(row, 'status'))} />]])}</section></section>}
    {screen === 'hod-workload' && <section className="hod-card"><CardHead title={title} detail="Live workload for mapped faculty" />{table(data.workloads, [['Faculty', row => hodField(row.member, 'facultyName', 'userFullName')], ['Subjects', row => row.workload.totalSubjects], ['Sections', row => row.workload.totalSections], ['Periods / week', row => row.workload.totalPeriodsPerWeek], ['Hours / week', row => row.workload.totalHoursPerWeek], ['Allocations', row => row.workload.activeAllocations]])}</section>}
    {screen === 'hod-admin' && <div className="hod-grid hod-grid--wide"><section className="hod-card"><CardHead title="Prepare a report for Admin" detail="Submit to the live college Admin report queue" /><form className="hod-form" onSubmit={event => mutate(event, () => hodApi.createReport({ departmentId, academicYearId: scope.academicYearId, title: form.title, category: form.category || 'Monthly report', priority: form.priority || 'Normal', details: form.details }))}><label>Report title<input required value={form.title || ''} onChange={event => setForm({ ...form, title: event.target.value })} /></label><div className="hod-form-row"><label>Category<input required maxLength="50" value={form.category || 'Monthly report'} onChange={event => setForm({ ...form, category: event.target.value })} /></label><label>Priority<select value={form.priority || 'Normal'} onChange={event => setForm({ ...form, priority: event.target.value })}>{['Normal', 'High', 'Urgent'].map(item => <option key={item}>{item}</option>)}</select></label></div><label>Details<textarea required rows="5" value={form.details || ''} onChange={event => setForm({ ...form, details: event.target.value })} /></label><button className="hod-primary" disabled={busy}>Submit report</button></form></section><section className="hod-card"><CardHead title="Report history" detail="Live HOD/Admin report statuses" badge={`${data.reports.length} reports`} />{table(data.reports, [['Report', row => <><b>{hodField(row, 'title')}</b><small>{hodField(row, 'category')} · {hodField(row, 'priority')}</small></>], ['Status', row => <Status value={String(hodField(row, 'status'))} />], ['Submitted', row => hodDate(row.date)], ['Details', row => hodField(row, 'details')]])}</section></div>}
    {screen === 'hod-students' && <div className="hod-grid hod-grid--wide"><section className="hod-card"><CardHead title="Department students" detail="Student records from your mapped department" badge={`${data.students.length} students`} />{table(data.students, [['Student', row => <><b>{hodField(row, 'studentName')}</b><small>{hodField(row, 'studentCode')}</small></>], ['Branch', row => hodField(row, 'branchName')], ['Open follow-ups', row => row.openFollowUps ?? 0]])}</section><section className="hod-card"><CardHead title="Student follow-ups" detail="Create and close mentoring actions" /><form className="hod-form" onSubmit={event => mutate(event, () => hodApi.createFollowUp({ departmentId, academicYearId: scope.academicYearId, studentId: Number(form.studentId), note: form.note, dueDate: form.dueDate }))}><label>Student<select required value={form.studentId || ''} onChange={event => setForm({ ...form, studentId: event.target.value })}><option value="">Choose student</option>{data.students.map(row => <option key={row.studentId} value={row.studentId}>{row.studentName} · {row.studentCode}</option>)}</select></label><label>Follow-up note<textarea required value={form.note || ''} onChange={event => setForm({ ...form, note: event.target.value })} rows="3" /></label><label>Due date<input required type="date" value={form.dueDate || ''} onChange={event => setForm({ ...form, dueDate: event.target.value })} /></label><button className="hod-primary" disabled={busy}>Create follow-up</button></form>{table(data.followUps, [['Student ID', row => row.studentId], ['Note', row => row.note], ['Due', row => hodDate(row.dueDate)], ['Status', row => row.closedAt ? 'Closed' : 'Open'], ['Action', row => !row.closedAt && <button className="hod-row-action" disabled={busy} type="button" onClick={event => mutate(event, () => hodApi.closeFollowUp(row.id, 'Follow-up completed by HOD.'))}>Close</button>]])}</section></div>}
    {(screen === 'hod-dept-attendance' || screen === 'hod-attendance') && <section className="hod-card"><CardHead title={title} detail="Attendance aggregates scoped to your department" />{table(data.rows, [['Section', row => hodField(row, 'sectionName', 'sectionId')], ['Subject', row => hodField(row, 'subjectName')], ['Sessions', row => hodField(row, 'sessions')], ['Marked', row => hodField(row, 'marked')], ['Present', row => hodField(row, 'present')], ['Absent', row => hodField(row, 'absent')], ['Present %', row => hodField(row, 'presentPercent')]])}</section>}
    {(screen === 'hod-exam-coordination' || screen === 'hod-exams') && <section className="hod-card"><CardHead title={title} detail="Exam schedules scoped to your department" />{table(data.rows, [['Exam', row => hodField(row, 'examName')], ['Date', row => hodDate(row.examDate)], ['Time', row => `${hodField(row, 'startTime')} – ${hodField(row, 'endTime')}`], ['Subject / section', row => `${hodField(row, 'subjectId')} · ${hodField(row, 'sectionId')}`], ['Status', row => <Status value={String(hodField(row, 'status'))} />]])}</section>}
    {(screen === 'hod-academics' || screen === 'hod-approvals') && <div className="hod-grid hod-grid--wide"><section className="hod-card"><CardHead title="Academic review queue" detail="Review faculty responses and return them for changes" />{table(data.reviews, [['Faculty', row => hodField(row, 'facultyName')], ['Topic', row => hodField(row, 'topic')], ['Category', row => hodField(row, 'category')], ['Status', row => <Status value={String(hodField(row, 'status'))} />], ['Response', row => hodField(row, 'response')], ['Action', row => String(row.status).toUpperCase() === 'SUBMITTED' ? <div className="hod-inline-actions"><button className="hod-row-action" type="button" disabled={busy} onClick={event => mutate(event, () => hodApi.reviewFacultyRequest(row.id, { status: 'APPROVED', remarks: 'Reviewed by HOD.' }))}>Approve</button><button className="hod-row-action" type="button" disabled={busy} onClick={event => mutate(event, () => hodApi.reviewFacultyRequest(row.id, { status: 'RETURNED', remarks: 'Please review and update this submission.' }))}>Return</button></div> : '—']])}</section><section className="hod-card"><CardHead title="Academic snapshot" detail="Review counts by category" />{table(data.snapshot, [['Category', row => hodField(row, 'category')], ['Total', row => row.total ?? 0], ['Pending', row => row.pending ?? 0], ['Awaiting review', row => row.awaitingReview ?? 0], ['Returned', row => row.returned ?? 0], ['Approved', row => row.approved ?? 0]])}</section></div>}
    {screen === 'hod-timetable' && <section className="hod-card"><CardHead title="Department timetable" detail="Assign a mapped faculty member to an existing published section, subject and time slot" /><form className="hod-form hod-form-row" onSubmit={event => mutate(event, async () => { const source = data.rows[Number(form.sourceIndex || 0)]; if (!source) throw new Error('There is no published timetable slot to assign. Create the department timetable in Timetable Management first.'); await timetableEntryApi.create({ timetableId: Number(source.timetableId), timetableSlotId: Number(source.timetableSlotId), facultyId: Number(form.facultyId), subjectId: Number(source.subjectId), sectionId: Number(source.sectionId), dayOfWeek: form.dayOfWeek || source.dayOfWeek, classroom: form.classroom || source.classroomName || '', entryType: source.entryType || 'LECTURE' }) })}><label>Timetable slot<select required value={form.sourceIndex || ''} onChange={event => setForm({ ...form, sourceIndex: event.target.value })}><option value="">Choose a published slot</option>{data.rows.map((row, index) => <option key={`${row.timetableId}-${row.timetableSlotId}-${index}`} value={index}>{row.sectionName} · {row.subjectName} · {row.dayOfWeek} · {row.startTime}</option>)}</select></label><label>Faculty<select required value={form.facultyId || ''} onChange={event => setForm({ ...form, facultyId: event.target.value })}><option value="">Choose department faculty</option>{data.faculty.map(row => <option key={row.facultyId} value={row.facultyId}>{row.facultyName} · {row.facultyCode}</option>)}</select></label><label>Day<select value={form.dayOfWeek || ''} onChange={event => setForm({ ...form, dayOfWeek: event.target.value })}><option value="">Keep existing day</option>{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(day => <option key={day}>{day}</option>)}</select></label><label>Room<input value={form.classroom || ''} onChange={event => setForm({ ...form, classroom: event.target.value })} placeholder="Room or lab" /></label><button className="hod-primary" disabled={busy || !data.rows.length}>Assign class</button></form>{table(data.rows, [['Day', row => hodField(row, 'dayOfWeek')], ['Time', row => `${hodField(row, 'startTime')} – ${hodField(row, 'endTime')}`], ['Subject', row => hodField(row, 'subjectName')], ['Section', row => hodField(row, 'sectionName')], ['Faculty', row => hodField(row, 'facultyName')], ['Room', row => hodField(row, 'classroomName', 'classroom')]], 'No published timetable entries are available. Create the timetable structure in Timetable Management first.')}</section>}
    {notice && <div className="hod-toast" role="status">{notice}<button type="button" aria-label="Dismiss" onClick={() => setNotice('')}>×</button></div>}
  </div>
}

function ModuleHub({ title, options, onOpen }) { return <section className="hod-card hod-module-hub"><CardHead title={`${title} workspace`} detail={title === 'Electives' ? 'Follow each stage to prepare, approve, allocate and publish department electives.' : 'Choose a faculty responsibility to review and coordinate.'} badge={`${options.length} options`} /><div className="hod-module-options">{options.map((option, index) => <button type="button" className="hod-module-option" key={option.screen} onClick={() => onOpen(option.screen)}><span className="hod-module-option__icon"><NavigationIcon moduleId={option.iconModule} icon={option.iconModule} /></span><span className="hod-module-option__copy"><small className="hod-module-option__step">{title === 'Electives' ? `WORKFLOW STEP ${String(index + 1).padStart(2, '0')}` : 'FACULTY WORKSPACE'}</small><b>{option.title}</b><small>{option.detail}</small></span><ArrowRight size={17} /></button>)}</div></section> }
function CardHead({ title, detail, link, linkText, badge }) { return <header className="hod-card-head"><div><h2>{title}</h2><p>{detail}</p></div>{link ? <Link to={link}>{linkText} <ArrowRight size={14} /></Link> : badge ? <span className="hod-badge">{badge}</span> : null}</header> }
function Status({ value }) { const tone = /needs|pending|action|capacity exceeded|68%|high|urgent/i.test(value) ? 'warning' : /submitted|reviewed|approved|ready|published|available|scheduled|on track|sent|within capacity|82%|76%|71%/i.test(value) ? 'good' : 'neutral'; return <span className={`hod-status hod-status--${tone}`}>{value}</span> }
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
  const departmentId = Number(identity.departmentId) || 0
  const collegeId = getUserCollegeId()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ title: '', detail: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const items = await announcementsApi.list({ collegeId: collegeId ? Number(collegeId) : undefined, audience: 'FACULTY', page: 1, pageSize: 100 })
      setRows(items.filter(row => String(row.targetAudience || '').toUpperCase() === 'FACULTY' &&
        (!row.departmentId || !departmentId || Number(row.departmentId) === departmentId)))
    } catch (reason) {
      setError(reason?.backendMessage || reason?.message || 'Unable to load faculty communications.')
      setRows([])
    } finally { setLoading(false) }
  }, [collegeId, departmentId])
  useEffect(() => { void load() }, [load])
  const send = async event => {
    event.preventDefault()
    if (!collegeId) { setError('A college is not assigned to this account. The announcement was not sent.'); return }
    if (!departmentId) { setError('HOD department mapping is missing. The department announcement was not sent.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const payload = {
        collegeId: Number(collegeId), academicYearId: null,
        title: form.title.trim(), description: form.detail.trim(), category: 'Academic', priority: 'Medium',
        isImportant: false, isHoliday: false, holidayDate: null, holidayEndDate: null,
        targetAudience: 'FACULTY', departmentId,
        courseId: null, branchId: null, semesterId: null, referenceNo: null, examScheduleId: null,
        publishedOn: new Date().toISOString(), validTill: null, status: 'ACTIVE',
      }
      await announcementsApi.create(payload, { collegeId: Number(collegeId) })
      await load()
      setForm({ title: '', detail: '' })
      setNotice('Published to the Faculty & HOD audience. The announcement is now available in the faculty portal.')
    } catch (reason) {
      setError(reason?.backendMessage || reason?.message || 'Unable to publish the faculty announcement. Check this account’s announcement permission.')
    } finally { setBusy(false) }
  }
  return <div className="hod-grid hod-grid--wide"><section className="hod-card"><CardHead title="Send a department message" detail="Publish a department scoped announcement to the Faculty & HOD portal audience" /><form className="hod-form hod-report-form" onSubmit={send}><label>Subject<input required maxLength={220} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} placeholder="e.g. Internal marks submission reminder" /></label><label>Department audience<input readOnly value={identity.department || 'Current department'} /></label><label>Message<textarea required rows="6" maxLength={16000} value={form.detail} onChange={event => setForm({ ...form, detail: event.target.value })} placeholder="Enter the information you want department faculty to receive." /></label>{error && <p className="hod-form-error" role="alert">{error}</p>}{notice && <p className="hod-form-success" role="status">{notice}</p>}<button className="hod-primary" type="submit" disabled={busy || loading}>{busy ? 'Publishing…' : <><Send size={15} /> Publish to faculty</>}</button><small className="hod-form-help">Uses the college announcements service; only the signed-in college and assigned department are included.</small></form></section><section className="hod-card"><CardHead title="Department communications" detail="Published notices loaded from the college announcements service" badge={loading ? 'Loading…' : `${rows.length} messages`} /><div className="hod-elective-actions"><button className="hod-secondary" type="button" onClick={() => void load()} disabled={loading}>Refresh communications</button></div>{loading ? <p className="hod-empty">Loading department communications…</p> : <Reports rows={rows.map(row => ({ id: row.announcementId ?? row.id, title: row.title, category: row.audienceLabel || 'Faculty', date: row.publishedOn?.slice(0, 10), status: row.status || row.rawStatus || 'Published', detail: row.description || row.message || '' }))} />}</section></div>
}
