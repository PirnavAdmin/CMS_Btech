import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowLeft, ArrowRight, BellRing, BookMarked, BookOpenCheck, CalendarCheck, CalendarDays, ChartNoAxesCombined, Check, ClipboardCheck, ClipboardList, Download, FileOutput, GraduationCap, LayoutDashboard, LibraryBig, MessageSquareText, NotebookTabs, Package, Presentation, Send, ShieldCheck, Users, WalletCards } from 'lucide-react'
import { announcementsApi, branchApi, facultyLeaveApi, hodApi, resultsApi } from '../../api/apiEndpoints.js'
import EmployeeInventoryPortal from '../../components/inventory/EmployeeInventoryPortal.jsx'
import HodElectives from './HodElectives.jsx'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import { HodLibraryCatalog, HodMarksEntry, HodMyPayslips, HodMyTimetable, HodSyllabusLibrary, HodTeachingAssignments, HodTeachingMaterials, HodTeachingSubjects } from './HodTeachingModules.jsx'
import { getUserCollegeId } from '../../auth/auth.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
import NavigationIcon from '../../config/NavigationIcon.jsx'
import hodDashboardImage from '../../assets/hod-dashboard-welcome-v2.png'
import './hod-workspace.css'
import ProposalWorkspace from '../elective-management/ProposalWorkspace'

const dateText = value => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const FACULTY_OPTIONS = [
  { screen: 'hod-faculty', title: 'Faculty Coordination', detail: 'Review faculty updates and request information.', icon: Users, iconModule: 'faculty_directory' },
  { screen: 'hod-workload', title: 'Faculty Workload', detail: 'Review teaching allocations and faculty workload balance.', icon: ChartNoAxesCombined, iconModule: 'faculty_directory' },
  { screen: 'hod-faculty-timetable', title: 'Faculty Timetable', detail: 'Assign published timetable slots to department faculty.', icon: CalendarDays, iconModule: 'timetable' },
  { screen: 'hod-faculty-leaves', title: 'Faculty Leave Requests', detail: 'Review leave requests and manage individual faculty entitlements.', icon: CalendarCheck, iconModule: 'faculty_attendance' },
]
const ELECTIVE_OPTIONS = [
  { screen: 'hod-elective-proposal', title: 'Elective Groups & Subjects', detail: 'Create elective groups, add subjects and prepare the proposal.', icon: NotebookTabs, iconModule: 'electives' },
  { screen: 'hod-elective-capacity', title: 'Faculty & Capacity', detail: 'Assign faculty and set section capacity.', icon: Users, iconModule: 'faculty_directory' },
  { screen: 'hod-elective-submit', title: 'Submit to Admin', detail: 'Submit the completed proposal for approval.', icon: Send, iconModule: 'administration' },
  { screen: 'hod-elective-principal-review', title: 'Admin Review', detail: 'Track approval or returned changes.', icon: ShieldCheck, iconModule: 'administration' },
  { screen: 'hod-elective-publish', title: 'Publish Electives', detail: 'Open approved electives for student preferences.', icon: BookOpenCheck, iconModule: 'electives' },
  { screen: 'hod-elective-preferences', title: 'Student Preferences', detail: 'Monitor student preference submissions.', icon: GraduationCap, iconModule: 'student_profiles' },
  { screen: 'hod-elective-allocation', title: 'Automatic Allocation', detail: 'Review allocation after preferences close.', icon: ChartNoAxesCombined, iconModule: 'electives' },
  { screen: 'hod-elective-results', title: 'Verify & Publish Results', detail: 'Verify allocations and publish results to students.', icon: ClipboardCheck, iconModule: 'results' },
]
export default function HodWorkspace({ screen = 'dashboard', identity = {} }) {
  const [moduleOption, setModuleOption] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)
  useEffect(() => { setModuleOption(''); setLoadFailed(false); window.scrollTo(0, 0) }, [screen])
  const department = identity.department || 'Department'
  const contentScreen = moduleOption || screen
  const electiveDepartment = identity.departmentId || localStorage.getItem('btech-user-department-id')
  const apiScreens = ['dashboard', 'hod-faculty', 'hod-workload', 'hod-students', 'hod-dept-attendance', 'hod-exam-coordination', 'hod-academics', 'hod-approvals', 'hod-admin', 'hod-inventory', 'hod-attendance', 'hod-exams', 'hod-timetable', 'hod-faculty-timetable', 'hod-assigned-timetable', 'hod-faculty-leaves', 'hod-subjects', 'hod-assignments', 'hod-materials', 'hod-syllabus', 'hod-marks', 'hod-library', 'hod-payslips', 'hod-electives', 'hod-announcements', ...ELECTIVE_OPTIONS.map(option => option.screen)]
  const isApiScreen = apiScreens.includes(contentScreen)
  const isModuleHub = screen === 'hod-faculty-hub' || screen === 'hod-electives'
  const hubOptions = screen === 'hod-faculty-hub' ? FACULTY_OPTIONS : ELECTIVE_OPTIONS
  const selectedOption = hubOptions.find(option => option.screen === moduleOption)
  const screenIconModule = ({ dashboard: 'dashboard', 'hod-faculty-hub': 'faculty_directory', 'hod-electives': 'electives', 'hod-faculty': 'faculty_directory', 'hod-workload': 'faculty_directory', 'hod-elective-proposal': 'electives', 'hod-elective-capacity': 'faculty_directory', 'hod-elective-submit': 'administration', 'hod-elective-principal-review': 'administration', 'hod-elective-publish': 'electives', 'hod-elective-preferences': 'student_profiles', 'hod-elective-allocation': 'electives', 'hod-elective-results': 'results', 'hod-approvals': 'marks', 'hod-students': 'student_profiles', 'hod-dept-attendance': 'student_attendance', 'hod-exam-coordination': 'examinations', 'hod-communications': 'announcements', 'hod-faculty-timetable': 'timetable', 'hod-assigned-timetable': 'timetable', 'hod-faculty-leaves': 'faculty_attendance', 'hod-subjects': 'subjects', 'hod-syllabus': 'syllabus_management', 'hod-attendance': 'student_attendance', 'hod-marks': 'marks', 'hod-exams': 'examinations', 'hod-timetable': 'timetable', 'hod-assignments': 'student_admissions', 'hod-library': 'library', 'hod-announcements': 'announcements', 'hod-materials': 'courses', 'hod-payslips': 'faculty_payroll', 'hod-academics': 'workspace_academic', 'hod-admin': 'administration', 'hod-inventory': 'inventory' })[contentScreen]
  const screenIconName = ({ 'hod-syllabus': 'book-open-check' })[contentScreen]
  const title = ({ dashboard: 'Department overview', 'hod-faculty-hub': 'Faculty', 'hod-electives': 'Electives', 'hod-faculty': 'Faculty coordination', 'hod-workload': 'Faculty workload', 'hod-elective-proposal': 'Elective proposal', 'hod-elective-capacity': 'Elective faculty & capacity', 'hod-elective-submit': 'Submit to Admin', 'hod-elective-principal-review': 'Admin review', 'hod-elective-publish': 'Publish electives', 'hod-elective-preferences': 'Student preferences', 'hod-elective-allocation': 'Elective allocation', 'hod-elective-results': 'Verify & publish results', 'hod-approvals': 'Approvals & reviews', 'hod-students': 'Student monitoring', 'hod-dept-attendance': 'Department attendance', 'hod-exam-coordination': 'Exam coordination', 'hod-communications': 'My announcements', 'hod-faculty-timetable': 'Faculty timetable', 'hod-assigned-timetable': 'Assigned timetable', 'hod-faculty-leaves': 'Faculty leave requests', 'hod-subjects': 'My subjects', 'hod-syllabus': 'Syllabus library', 'hod-attendance': 'Student attendance', 'hod-marks': 'Marks entry', 'hod-exams': 'Exams', 'hod-timetable': 'My timetable', 'hod-assignments': 'Assignments', 'hod-library': 'Library', 'hod-announcements': 'Announcements', 'hod-materials': 'Study materials', 'hod-payslips': 'My payslips', 'hod-academics': 'Academic review', 'hod-admin': 'Reports to administration', 'hod-inventory': 'Department inventory' })[contentScreen] || 'Department overview'
  const ScreenIcon = ({ dashboard: LayoutDashboard, 'hod-faculty-hub': Users, 'hod-electives': NotebookTabs, 'hod-faculty': Users, 'hod-workload': ChartNoAxesCombined, 'hod-elective-proposal': NotebookTabs, 'hod-elective-capacity': Users, 'hod-elective-submit': Send, 'hod-elective-principal-review': ShieldCheck, 'hod-elective-publish': Send, 'hod-elective-preferences': GraduationCap, 'hod-elective-allocation': ChartNoAxesCombined, 'hod-elective-results': ClipboardCheck, 'hod-approvals': ShieldCheck, 'hod-students': GraduationCap, 'hod-dept-attendance': CalendarCheck, 'hod-exam-coordination': Presentation, 'hod-communications': MessageSquareText, 'hod-subjects': NotebookTabs, 'hod-syllabus': BookOpenCheck, 'hod-attendance': CalendarCheck, 'hod-marks': ClipboardList, 'hod-exams': Presentation, 'hod-timetable': CalendarDays, 'hod-assigned-timetable': CalendarDays, 'hod-assignments': ClipboardCheck, 'hod-library': LibraryBig, 'hod-announcements': BellRing, 'hod-materials': BookMarked, 'hod-payslips': WalletCards, 'hod-academics': BookOpenCheck, 'hod-admin': FileOutput, 'hod-inventory': Package })[contentScreen] || LayoutDashboard
  const liveLabel = loadFailed ? 'Workspace unavailable' : isApiScreen ? 'College records' : 'Live data needed'
  return <main className={`hod-page${screen === 'dashboard' ? ' hod-page--dashboard' : ''}`}>
    {isPortalPreview() && <p className="hod-help" role="status">Sample data preview · HOD changes do not reach college records.</p>}
    {screen !== 'dashboard' && screen !== 'hod-inventory' && <header className="hod-heading"><div className="hod-title-wrap"><span className="hod-title-icon">{screenIconModule ? <NavigationIcon moduleId={screenIconModule} icon={screenIconName} /> : <ScreenIcon size={22} />}</span><div><p className="hod-eyebrow">HOD WORKSPACE / {department.toUpperCase()}{screen === 'hod-faculty-hub' && moduleOption ? ' / FACULTY' : ''}</p><h1>{title}</h1><p>{selectedOption?.detail || (screen === 'hod-electives' ? 'Manage the elective workflow from proposal through result publication.' : screen === 'hod-faculty-hub' ? 'Coordinate teaching faculty, workload, reviews and department communication.' : 'Coordinate department teaching, review updates and send reports to administration.')}</p></div></div><div className="hod-heading-actions">{screen === 'hod-faculty-hub' && moduleOption && <button type="button" className="hod-module-back" onClick={() => setModuleOption('')}><ArrowLeft size={15} /> Back to Faculty</button>}<span className={`hod-live${loadFailed ? ' is-error' : ''}${!isApiScreen ? ' is-muted' : ''}`} role="status">{liveLabel}</span></div></header>}
    {screen === 'hod-inventory'
      ? <HodDepartmentInventory identity={identity} onErrorChange={setLoadFailed} />
      : screen === 'hod-subjects'
      ? <HodTeachingSubjects />
      : screen === 'hod-timetable'
        ? <HodMyTimetable />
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
      : screen === 'hod-electives' && electiveDepartment
        ? <HodElectives key={electiveDepartment} departmentId={electiveDepartment} departmentName={identity.department} screen={ELECTIVE_OPTIONS.some(option => option.screen === contentScreen) ? contentScreen : ELECTIVE_OPTIONS[0].screen} onOpen={setModuleOption} />
      : ELECTIVE_OPTIONS.some(option => option.screen === contentScreen)
        ? <ProposalWorkspace key={`${getUserCollegeId()}-${contentScreen}`} screen={contentScreen} academicYearId={hodScope(identity).academicYearId} />
      : contentScreen === 'hod-announcements' || contentScreen === 'hod-communications'
        ? <FacultyCommunications identity={identity} />
      : isApiScreen && contentScreen !== 'hod-electives'
        ? <HodLiveModule screen={contentScreen} identity={identity} department={department} onErrorChange={setLoadFailed} onOpen={setModuleOption} />
      : isModuleHub && !moduleOption
        ? <ModuleHub title={title} options={hubOptions} onOpen={setModuleOption} />
        : <section className="hod-card" role="status"><CardHead title="Live data connection needed" detail={`${title} is not connected to a live data source yet.`} /><p className="hod-help">Demo records are hidden here so they are not mistaken for college data.</p></section>}
  </main>
}

const hodRows = value => Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : []
const earnedCreditTotal = results => {
  const passed = new Map()
  for (const result of results || []) for (const subject of result.subjects || []) {
    if (!subject.isBacklog && String(subject.resultStatus || '').toUpperCase() === 'PASS') passed.set(String(subject.subjectId), Number(subject.credits || 0))
  }
  return [...passed.values()].reduce((total, credits) => total + credits, 0)
}
async function attachStudentCredits(students) {
  const enriched = await Promise.allSettled(students.map(async row => {
    const existing = row.credits ?? row.earnedCredits
    if (existing !== undefined && existing !== null && existing !== '' && Number.isFinite(Number(existing))) {
      return { ...row, credits: Number(existing) }
    }
    const results = hodRows(await resultsApi.getStudentResults(row.studentId))
    return { ...row, credits: earnedCreditTotal(results) }
  }))
  return students.map((row, index) => enriched[index].status === 'fulfilled' ? enriched[index].value : { ...row, credits: null })
}
async function allHodStudents(query) {
  const rows = []
  for (let pageNumber = 1; ; pageNumber += 1) {
    const page = hodRows(await hodApi.students({ ...query, pageNumber, pageSize: 100 }))
    rows.push(...page)
    if (page.length < 100) return rows
  }
}
const hodField = (row, ...keys) => keys.map(key => row?.[key]).find(value => value !== undefined && value !== null && value !== '') ?? '—'
const hodDate = value => { const date = new Date(value); return value && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—' }
function downloadStudentCsv(students, department) {
  const columns = [['Student code', 'studentCode'], ['Student name', 'studentName'], ['Sub-branch', 'branchName'], ['Academic year', 'academicYearName'], ['Email', 'email'], ['Mobile', 'mobile'], ['Active backlogs', 'backlogCount'], ['Credits', 'credits']]
  const escape = value => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csv = [columns.map(([label]) => escape(label)).join(','), ...students.map(student => columns.map(([, key]) => escape(student[key])).join(','))].join('\r\n')
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${String(department || 'department').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-student-monitoring.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function hodScope(identity) {
  let context = {}
  try { context = JSON.parse(localStorage.getItem('pirnav_academic_context') || '{}') } catch { context = {} }
  const departmentId = Number(identity.departmentId || localStorage.getItem('btech-user-department-id'))
  const academicYearId = Number(context.academicYearId || localStorage.getItem('pirnav-selected-academic-year-id'))
  return { departmentId: Number.isInteger(departmentId) && departmentId > 0 ? departmentId : 0, academicYearId: Number.isInteger(academicYearId) && academicYearId > 0 ? academicYearId : null }
}
function HodLiveModule({ screen, identity, department, onErrorChange, onOpen }) {
  const scope = hodScope(identity)
  const [mappedDepartmentId, setMappedDepartmentId] = useState(0)
  const departmentId = mappedDepartmentId
  const [state, setState] = useState({ loading: true, error: '', data: null })
  const [form, setForm] = useState({})
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [studentBranchIds, setStudentBranchIds] = useState(null)
  const [branchMenuOpen, setBranchMenuOpen] = useState(false)
  const [assignedFacultyId, setAssignedFacultyId] = useState('')
  const [showRoomForm, setShowRoomForm] = useState(false)
  const [roomForm, setRoomForm] = useState({ roomNumber: '', roomName: '', buildingBlock: '', floor: 'Ground Floor', roomType: 'Classroom', capacity: '60' })
  const load = useCallback(async () => {
    setState(current => ({ ...current, loading: true, error: '' }))
    onErrorChange?.(false)
    if (isPortalPreview()) {
      const faculty = [
        { facultyId: 301, facultyName: 'Dr. Ananya Rao', facultyCode: 'FAC-0301', designation: 'Associate Professor', officialEmail: 'ananya.rao@example.edu', specialization: 'Data Systems', status: 1 },
        { facultyId: 302, facultyName: 'Prof. Kiran Das', facultyCode: 'FAC-0302', designation: 'Assistant Professor', officialEmail: 'kiran.das@example.edu', specialization: 'Computer Networks', status: 1 },
      ]
      const students = [
        { studentId: 501, studentName: 'Poorna Sai', studentCode: '26REC0503', courseName: 'B.Tech', branchName: 'Computer Science', branchId: 1, academicYearId: 1, academicYearName: '2026-27', email: 'poorna.sai@example.edu', mobile: '9876543210', backlogCount: 0, credits: 20, status: 'Active' },
        { studentId: 502, studentName: 'Bhavana Reddy', studentCode: '26REC0517', courseName: 'B.Tech', branchName: 'Electronics', branchId: 2, academicYearId: 1, academicYearName: '2026-27', email: 'bhavana.reddy@example.edu', mobile: '9876543211', backlogCount: 1, credits: 18, status: 'Active' },
      ]
      const rows = screen === 'hod-dept-attendance' || screen === 'hod-attendance'
        ? students.map((student, index) => ({ ...student, attendanceDate: new Date().toISOString().slice(0, 10), status: index ? 'Present' : 'Late', checkIn: index ? '08:42' : '09:06' }))
        : screen === 'hod-exam-coordination' || screen === 'hod-exams'
          ? [{ examId: 6201, examName: 'Mid Semester Examination', subjectName: 'Database Management Systems', sectionName: 'CSE-A', examDate: '2027-01-12', status: 'Scheduled' }, { examId: 6202, examName: 'Mid Semester Examination', subjectName: 'Computer Networks', sectionName: 'CSE-B', examDate: '2027-01-14', status: 'Scheduled' }]
          : screen === 'hod-timetable' || screen === 'hod-faculty-timetable'
            ? [{ id: 6301, facultyName: faculty[0].facultyName, subjectName: 'Database Management Systems', sectionName: 'CSE-A', day: 'Monday', startTime: '09:00', endTime: '10:00' }, { id: 6302, facultyName: faculty[1].facultyName, subjectName: 'Computer Networks', sectionName: 'CSE-B', day: 'Tuesday', startTime: '10:00', endTime: '11:00' }]
            : []
      const sample = screen === 'dashboard'
        ? { dashboard: { facultyCount: 2, openRequests: 3, openReports: 1 }, faculty, reports: [{ id: 6401, reportCode: 'RPT-2026-004', title: 'Laboratory equipment review', status: 'In progress' }], requests: [{ id: 6402, topic: 'Update course materials', category: 'Academic', status: 'SUBMITTED' }] }
        : screen === 'hod-faculty' || screen === 'hod-workload'
          ? { faculty, requests: [{ id: 6402, topic: 'Update course materials', category: 'Academic', status: 'SUBMITTED' }], workloads: faculty.map(member => ({ member, workload: { assignedPeriods: 16, weeklyTarget: 18 } })) }
          : screen === 'hod-assigned-timetable' ? { faculty, rows: [{ dayOfWeek: 'Monday', startTime: '09:00', endTime: '10:00', subjectName: 'Database Management Systems', sectionName: 'CSE-A', facultyId: 301, facultyName: faculty[0].facultyName, classroomName: 'Lab 1' }, { dayOfWeek: 'Wednesday', startTime: '11:00', endTime: '12:00', subjectName: 'Computer Networks', sectionName: 'CSE-B', facultyId: 302, facultyName: faculty[1].facultyName, classroomName: 'Room 204' }] }
          : screen === 'hod-admin' ? { reports: [{ id: 6401, reportCode: 'RPT-2026-004', title: 'Laboratory equipment review', status: 'In progress' }], students, branches: [{ branchId: 1, branchName: 'Computer Science' }, { branchId: 2, branchName: 'Electronics' }] }
            : screen === 'hod-students' ? { students, branches: [{ branchId: 1, branchName: 'Computer Science' }, { branchId: 2, branchName: 'Electronics' }], followUps: [{ id: 6501, studentId: 501, studentName: 'Poorna Sai', note: 'Review attendance and discuss support options', dueDate: new Date().toISOString().slice(0, 10), closedAt: null }] }
              : screen === 'hod-academics' || screen === 'hod-approvals' ? { reviews: [{ id: 6601, facultyName: faculty[0].facultyName, topic: 'Semester course plan', category: 'Teaching plan', status: 'SUBMITTED', response: 'Course plan and assessment dates are ready for review.' }], snapshot: [{ category: 'Teaching plan', total: 2, pending: 1, awaitingReview: 1, returned: 0, approved: 1 }] }
                : screen === 'hod-faculty-leaves' ? { faculty, requests: [{ id: 6701, facultyId: 301, fullName: faculty[0].facultyName, employeeId: faculty[0].facultyCode, leaveTypeName: 'Casual Leave', from: new Date().toISOString().slice(0, 10), to: new Date().toISOString().slice(0, 10), days: 1, reason: 'Personal leave', status: 'PENDING' }], types: [{ id: 1, name: 'Casual Leave' }] }
                  : { rows, faculty, rooms: screen === 'hod-timetable' || screen === 'hod-faculty-timetable' ? [{ id: 8101, classroomId: 8101, roomNumber: 'CSE-204', roomName: 'Computer Lab 2', buildingBlock: 'CSE Block', status: 'Available' }, { id: 8102, classroomId: 8102, roomNumber: 'CSE-105', roomName: 'Lecture Room 1', buildingBlock: 'CSE Block', status: 'Available' }] : [] }
      setMappedDepartmentId(scope.departmentId || 1)
      setState({ loading: false, error: '', data: sample })
      return
    }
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
      } else if (screen === 'hod-assigned-timetable') {
        const [faculty, rows] = await Promise.all([hodApi.faculty({ ...query, status: 1 }), hodApi.timetable({ published: 1 })])
        data = { faculty: hodRows(faculty), rows: hodRows(rows) }
      } else if (screen === 'hod-admin') {
        const [reports, students, branches] = await Promise.all([hodApi.reports(query), allHodStudents(query), branchApi.getAll()])
        data = { reports: hodRows(reports), students: hodRows(students), branches: hodRows(branches).filter(row => Number(row.departmentId) === resolvedDepartmentId) }
      }
      else if (screen === 'hod-students') {
        const [rawStudents, branches, followUps] = await Promise.all([allHodStudents(query), branchApi.getAll(), hodApi.followUps(query)])
        const students = await attachStudentCredits(hodRows(rawStudents))
        data = { students, branches: hodRows(branches).filter(row => Number(row.departmentId) === resolvedDepartmentId), followUps: hodRows(followUps) }
      }
      else if (screen === 'hod-dept-attendance' || screen === 'hod-attendance') data = { rows: hodRows(await hodApi.attendance(query)) }
      else if (screen === 'hod-exam-coordination' || screen === 'hod-exams') data = { rows: hodRows(await hodApi.examCoordination(query)) }
      else if (screen === 'hod-academics' || screen === 'hod-approvals') {
        if (!scope.academicYearId) throw new Error('Select an academic year to view HOD academic reviews.')
        const [reviews, snapshot] = await Promise.all([hodApi.academicReviews(query), hodApi.academicSnapshot(query)])
        data = { reviews: hodRows(reviews), snapshot: hodRows(snapshot) }
      } else if (screen === 'hod-timetable' || screen === 'hod-faculty-timetable') {
        const [rows, faculty] = await Promise.all([hodApi.timetable({ published: 1 }), hodApi.faculty({ ...query, status: 1 })])
        const roomResult = await hodApi.rooms().then(rooms => ({ rooms: hodRows(rooms) }), error => ({ error }))
        data = { rows: hodRows(rows), faculty: hodRows(faculty), rooms: roomResult.rooms || [], roomServiceUnavailable: Boolean(roomResult.error) }
      } else if (screen === 'hod-faculty-leaves') {
        const [faculty, requests, types] = await Promise.all([
          hodApi.faculty({ ...query, status: 1 }),
          facultyLeaveApi.getRequests({ department }),
          facultyLeaveApi.getTypes({ status: 'Active' }),
        ])
        const people = hodRows(faculty)
        const deptFacultyIds = new Set(people.map(person => Number(person.facultyId)))
        data = { faculty: people, requests: hodRows(requests).filter(row => deptFacultyIds.has(Number(row.facultyId))), types: hodRows(types) }
      }
      setState({ loading: false, error: '', data: screen === 'hod-admin' ? { ...data, departmentName: mappedDepartment.departmentName || mappedDepartment.name || department } : data })
      onErrorChange?.(false)
    } catch (error) {
      const errorMessage = Number(error?.status) === 530
        ? 'The college API tunnel returned HTTP 530. Check that the backend tunnel is running and VITE_API_BASE_URL points to its current address.'
        : error?.backendMessage || error?.message || 'Could not load HOD data.'
      setState({ loading: false, error: errorMessage, data: null })
      onErrorChange?.(true)
    }
  }, [department, identity.departmentId, onErrorChange, scope.academicYearId, screen])
  useEffect(() => { void load() }, [load])
  const mutate = async (event, action) => { event.preventDefault(); if (isPortalPreview()) { setNotice('Preview only. This action does not update college records.'); return } setBusy(true); setNotice(''); try { await action(); setNotice('Saved successfully.'); await load() } catch (error) { setNotice(error?.backendMessage || error?.message || 'Could not save this change.') } finally { setBusy(false) } }
  const data = state.data || {}
  const assignedTimetableRows = (data.rows || []).filter(row => String(row.facultyId) === String(assignedFacultyId))
  const assignedFaculty = (data.faculty || []).find(row => String(row.facultyId) === String(assignedFacultyId))
  const reportDepartment = data.departmentName || department
  const reportBranches = data.branches || []
  const selectedReportBranchIds = studentBranchIds ?? reportBranches.map(branch => String(branch.branchId))
  const filteredReportStudents = (data.students || []).filter(row => {
    const branchId = row.branchId ?? reportBranches.find(branch => String(branch.branchName || branch.name || '').trim().toLowerCase() === String(row.branchName || '').trim().toLowerCase())?.branchId
    return branchId != null && selectedReportBranchIds.includes(String(branchId))
  })
  const allReportBranchesSelected = reportBranches.length > 0 && selectedReportBranchIds.length === reportBranches.length
  const selectedReportBranchNames = reportBranches.filter(branch => selectedReportBranchIds.includes(String(branch.branchId))).map(branch => branch.branchName || branch.name)
  const reportBranchSummary = allReportBranchesSelected ? 'All sub-branches' : selectedReportBranchNames.length === 0 ? 'No sub-branches selected' : selectedReportBranchNames.length <= 2 ? selectedReportBranchNames.join(', ') : `${selectedReportBranchNames.slice(0, 2).join(', ')} + ${selectedReportBranchNames.length - 2} more`
  const title = ({ dashboard: 'Department overview', 'hod-faculty': 'Faculty coordination', 'hod-workload': 'Faculty workload', 'hod-students': 'Student advising', 'hod-dept-attendance': 'Department attendance', 'hod-attendance': 'Student attendance', 'hod-exam-coordination': 'Exam coordination', 'hod-exams': 'Exams', 'hod-academics': 'Academic review', 'hod-admin': 'Reports to Admin', 'hod-timetable': 'Department timetable', 'hod-faculty-timetable': 'Faculty timetable', 'hod-faculty-leaves': 'Faculty leave requests' })[screen]
  const dashboardMetrics = [
    ['Faculty', data.dashboard?.facultyCount ?? data.faculty?.length ?? 0, 'Mapped faculty', '/staff-portal/hod-faculty-hub', Users],
    ['Updates to review', data.dashboard?.pendingUpdates ?? 0, 'Faculty responses', '/staff-portal/hod-academics', BookOpenCheck],
    ['Academic actions', data.dashboard?.openRequests ?? 0, 'Open items', '/staff-portal/hod-students', ClipboardCheck],
    ['Admin follow-ups', data.dashboard?.openReports ?? 0, 'Reports in progress', '/staff-portal/hod-admin', FileOutput],
  ]
  const dashboardHeader = screen === 'dashboard' && <header className="hod-faculty-heading">
    <div className="hod-faculty-heading-copy">
      <h1>Department overview</h1>
      <p>Welcome back, {identity.name || 'HOD'}. Review your department activity, pending actions and academic schedule.</p>
    </div>
    <div className="hod-faculty-heading-aside">
      <section className="hod-faculty-metrics" aria-label="Department summary">
        {dashboardMetrics.map(([label, value, detail, path, Icon]) => <Link className="hod-faculty-metric" to={path} key={label}>
          <span className="hod-faculty-metric-icon"><Icon size={19} aria-hidden="true" /></span>
          <span className="hod-faculty-metric-copy">
            <span className="hod-faculty-metric-label">{label}</span>
            <strong>{state.loading ? '—' : value}</strong>
            <small>{detail}</small>
          </span>
          <ArrowRight className="hod-faculty-metric-arrow" size={14} aria-hidden="true" />
        </Link>)}
      </section>
    </div>
  </header>
  if (state.loading) return <>{dashboardHeader}<div className="hod-faculty-dashboard" aria-label="Loading HOD dashboard" aria-busy="true"><div className="hod-welcome-skeleton"><span /><span /><span /></div>{screen !== 'dashboard' && <div className="hod-skeleton-grid">{[0, 1, 2, 3].map(i => <div className="hod-card-skeleton" key={i}><span className="hod-skeleton-line short" /><span className="hod-skeleton-line number" /><span className="hod-skeleton-line subtitle" /><i className="hod-skeleton-shimmer" /></div>)}</div>}<div className="hod-content-skeleton"><span /><span /><span /></div></div></>
  if (state.error) return <>{dashboardHeader}<section className="hod-card hod-loading has-error" role="alert" aria-labelledby="hod-load-title"><span className="hod-load-icon"><AlertCircle size={24} aria-hidden="true" /></span><div className="hod-load-copy"><p className="hod-eyebrow">{screen === 'dashboard' ? 'DASHBOARD UNAVAILABLE' : 'DATA UNAVAILABLE'}</p><h2 id="hod-load-title">{screen === 'dashboard' ? 'Your department workspace is unavailable' : `We couldn’t load ${title.toLowerCase()}`}</h2><p>{state.error}</p><button className="hod-retry-button" type="button" onClick={() => void load()}>Try again</button></div><aside className="hod-load-help"><strong>What to check</strong><span>Confirm your HOD account is mapped to an active department, an academic year is selected, and the college service is reachable.</span></aside></section></>
  const table = (rows, columns, empty) => <PaginatedTableRows rows={rows}><div className="hod-table-scroll"><table className="hod-table"><thead><tr>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={row.id ?? row.facultyId ?? row.studentId ?? row.examScheduleId ?? index}>{columns.map(([label, render]) => <td key={label}>{render(row)}</td>)}</tr>)}</tbody></table>{!rows.length && <p className="hod-empty">{empty || 'No records found for this department and academic year.'}</p>}</div></PaginatedTableRows>
  const quickActions = [
    ['/staff-portal/hod-faculty-hub', 'Faculty workspace', 'Coordinate faculty & workload', Users],
    ['/staff-portal/hod-dept-attendance', 'Attendance', 'Review department attendance', CalendarCheck],
    ['/staff-portal/hod-electives', 'Electives', 'Manage proposal & allocation', NotebookTabs],
    ['/staff-portal/hod-academics', 'Academic review', 'Review syllabus & faculty updates', BookOpenCheck],
    ['/staff-portal/hod-inventory', 'Department inventory', 'Stationery, issued stock & supply requests', Package],
    ['/staff-portal/hod-admin', 'Admin reports', 'Submit updates to administration', Send],
  ]
  return <div className="hod-live">
    {dashboardHeader}
    {screen === 'dashboard' && <div className="hod-faculty-dashboard">
      <section className="hod-welcome hod-faculty-welcome">
        <div className="hod-welcome-copy">
          <p className="hod-faculty-eyebrow">HEAD OF DEPARTMENT WORKSPACE</p>
          <div className="hod-welcome-title">
            <h1>Welcome back, {identity.name || 'HOD'}</h1>
            <span className="hod-welcome-role">{identity.designation || 'Head of Department'}</span>
          </div>
          <p className="hod-welcome-description">Your department at a glance. Review faculty activity, academic progress and reports from one place.</p>
          <div className="hod-welcome-meta"><span>{department}</span><span>{data.faculty.length} mapped faculty</span></div>
          <nav className="hod-faculty-quick-links" aria-label="HOD quick actions">
            <Link className="hod-faculty-btn-primary" to="/staff-portal/hod-faculty-hub"><Users size={15} aria-hidden="true" /> Open faculty workspace</Link>
            <Link className="hod-faculty-btn-secondary" to="/staff-portal/hod-admin"><FileOutput size={15} aria-hidden="true" /> Admin reports</Link>
            <Link className="hod-faculty-btn-text" to="/staff-portal/hod-timetable">View timetable <ArrowRight size={15} aria-hidden="true" /></Link>
          </nav>
        </div>
        <div className="hod-welcome-art" aria-hidden="true">
          <img className="hod-welcome-photo" src={hodDashboardImage} alt="" />
        </div>
      </section>
      <section className="hod-faculty-panel">
        <header className="hod-faculty-panel-head">
          <div><p className="hod-faculty-eyebrow">DEPARTMENT</p><h2>Faculty coordination</h2></div>
          <Link to="/staff-portal/hod-faculty-hub">All faculty <ArrowRight size={14} aria-hidden="true" /></Link>
        </header>
        {table(data.faculty.slice(0, 6), [['Faculty', row => <><b>{hodField(row, 'facultyName', 'userFullName')}</b><small>{hodField(row, 'facultyCode')}</small></>], ['Designation', row => hodField(row, 'designation')], ['Email', row => hodField(row, 'officialEmail', 'userEmail')]])}
      </section>
      <div className="hod-faculty-lower">
        <section className="hod-faculty-panel">
          <header className="hod-faculty-panel-head">
            <div><p className="hod-faculty-eyebrow">ADMINISTRATION</p><h2>Admin reports</h2></div>
            <Link to="/staff-portal/hod-admin">All reports <ArrowRight size={14} aria-hidden="true" /></Link>
          </header>
          {table(data.reports.slice(0, 6), [['Report', row => hodField(row, 'title')], ['Status', row => <Status value={String(hodField(row, 'status'))} />], ['Date', row => hodDate(row.date)]])}
        </section>
        <section className="hod-faculty-panel">
          <header className="hod-faculty-panel-head">
            <div><p className="hod-faculty-eyebrow">QUICK ACCESS</p><h2>Department actions</h2></div>
            <Link to="/staff-portal/hod-subjects">My subjects <ArrowRight size={14} aria-hidden="true" /></Link>
          </header>
          <div className="hod-quick-actions">{quickActions.map(([path, actionTitle, description, Icon]) => <Link key={path} to={path}><span><Icon size={17} /></span><div><strong>{actionTitle}</strong><small>{description}</small></div><ArrowRight size={13} /></Link>)}</div>
          <dl className="hod-summary-list hod-summary-list--spaced"><div><dt>Mapped faculty</dt><dd>{data.faculty.length}</dd></div><div><dt>Open faculty requests</dt><dd>{data.requests.length}</dd></div><div><dt>Submitted admin reports</dt><dd>{data.reports.length}</dd></div></dl>
        </section>
      </div>
    </div>}
    {screen === 'hod-faculty' && <section className="hod-card"><CardHead title="Teaching faculty" detail="Live faculty linked to your mapped department" badge={`${data.faculty.length} faculty`} />{table(data.faculty, [['Faculty member', row => <><b>{hodField(row, 'facultyName', 'userFullName')}</b><small>{hodField(row, 'facultyCode')} · {hodField(row, 'designation')}</small></>], ['Email', row => hodField(row, 'officialEmail', 'userEmail')], ['Specialization', row => hodField(row, 'specialization')], ['Status', row => <Status value={Number(row.status) === 1 ? 'Active' : 'Inactive'} />]])}<form className="hod-form" onSubmit={event => mutate(event, () => hodApi.createFacultyRequest({ departmentId, academicYearId: scope.academicYearId, facultyId: Number(form.facultyId), category: form.category || 'General', topic: form.topic, details: form.details }))}><h3>Request an update from faculty</h3><label>Faculty member<select required value={form.facultyId || ''} onChange={event => setForm({ ...form, facultyId: event.target.value })}><option value="">Choose faculty</option>{data.faculty.map(row => <option key={row.facultyId} value={row.facultyId}>{row.facultyName} · {row.facultyCode}</option>)}</select></label><label>Topic<input required value={form.topic || ''} onChange={event => setForm({ ...form, topic: event.target.value })} /></label><label>Details<textarea required rows="3" value={form.details || ''} onChange={event => setForm({ ...form, details: event.target.value })} /></label><button className="hod-primary" disabled={busy}>Send request</button></form><section className="hod-card hod-nested-card"><CardHead title="Faculty request status" detail="Responses from assigned faculty" />{table(data.requests, [['Faculty', row => hodField(row, 'facultyName')], ['Request', row => hodField(row, 'topic')], ['Response', row => hodField(row, 'response')], ['Status', row => <Status value={String(hodField(row, 'status'))} />]])}</section></section>}
    {screen === 'hod-workload' && <section className="hod-card"><CardHead title={title} detail="Live workload for mapped faculty" />{table(data.workloads, [['Faculty', row => hodField(row.member, 'facultyName', 'userFullName')], ['Subjects', row => row.workload.totalSubjects], ['Sections', row => row.workload.totalSections], ['Periods / week', row => row.workload.totalPeriodsPerWeek], ['Hours / week', row => row.workload.totalHoursPerWeek], ['Allocations', row => row.workload.activeAllocations]])}</section>}
    {screen === 'hod-admin' && <div className="hod-grid hod-grid--wide">
      <section className="hod-card">
        <CardHead title="Prepare a report for Admin" detail="Submit to the live college Admin report queue" />
        <form className="hod-form" onSubmit={event => mutate(event, () => hodApi.createReport({ departmentId, academicYearId: scope.academicYearId, title: form.title, category: form.category || 'Monthly report', priority: form.priority || 'Normal', details: form.details }))}>
          <label>Report title<input required value={form.title || ''} onChange={event => setForm({ ...form, title: event.target.value })} /></label>
          <div className="hod-form-row"><label>Category<input required maxLength="50" value={form.category || 'Monthly report'} onChange={event => setForm({ ...form, category: event.target.value })} /></label><label>Priority<select value={form.priority || 'Normal'} onChange={event => setForm({ ...form, priority: event.target.value })}>{['Normal', 'High', 'Urgent'].map(item => <option key={item}>{item}</option>)}</select></label></div>
          <label>Details<textarea required rows="5" value={form.details || ''} onChange={event => setForm({ ...form, details: event.target.value })} /></label>
          <button className="hod-primary" disabled={busy}>Submit report</button>
        </form>
      </section>
      <section className="hod-card hod-admin-student-card">
        <CardHead title="Student list for Admin" detail={`${reportDepartment} department · Select sub-branches and export a CSV for Admin`} badge={`${filteredReportStudents.length} students`} />
        <div className="hod-admin-student-controls">
          <div className="hod-admin-branch-picker"><span>Sub-branches</span><button type="button" className="hod-admin-branch-trigger" aria-expanded={branchMenuOpen} aria-haspopup="listbox" onClick={() => setBranchMenuOpen(open => !open)}>{reportBranchSummary}<span aria-hidden="true">▾</span></button>{branchMenuOpen && <div className="hod-admin-branch-menu" role="listbox" aria-multiselectable="true"><button type="button" className="hod-admin-branch-option hod-admin-branch-option--all" aria-pressed={allReportBranchesSelected} onClick={() => { setStudentBranchIds(null); setBranchMenuOpen(false) }}><span className="hod-admin-branch-check">{allReportBranchesSelected && <Check size={12} strokeWidth={3} />}</span><span>Select all</span></button>{reportBranches.map(branch => { const id = String(branch.branchId); const selected = selectedReportBranchIds.includes(id); return <button type="button" className="hod-admin-branch-option" key={id} aria-pressed={selected} onClick={() => { setStudentBranchIds(current => { const ids = current ?? reportBranches.map(item => String(item.branchId)); return selected ? ids.filter(item => item !== id) : [...new Set([...ids, id])] }); setBranchMenuOpen(false) }}><span className="hod-admin-branch-check">{selected && <Check size={12} strokeWidth={3} />}</span><span>{branch.branchName || branch.name}</span></button> })}</div>}</div>
          <button className="hod-primary" type="button" disabled={!filteredReportStudents.length} onClick={() => downloadStudentCsv(filteredReportStudents, reportDepartment)}>Export student list (CSV)</button>
        </div>
        {table(filteredReportStudents, [['Student', row => <><b>{hodField(row, 'studentName', 'fullName')}</b><small>{hodField(row, 'studentCode', 'rollNumber')}</small></>], ['Branch', row => hodField(row, 'branchName')], ['Open follow-ups', row => hodField(row, 'openFollowUps')]])}
      </section>
      <section className="hod-card"><CardHead title="Report history" detail="Live HOD/Admin report statuses" badge={`${data.reports.length} reports`} />{table(data.reports, [['Report', row => <><b>{hodField(row, 'title')}</b><small>{hodField(row, 'category')} · {hodField(row, 'priority')}</small></>], ['Status', row => <Status value={String(hodField(row, 'status'))} />], ['Submitted', row => hodDate(row.date)], ['Details', row => hodField(row, 'details')]])}</section>
    </div>}
    {screen === 'hod-students' && <HodStudentMonitoring data={data} department={department} departmentId={departmentId} academicYearId={scope.academicYearId} busy={busy} mutate={mutate} table={table} />}
    {(screen === 'hod-dept-attendance' || screen === 'hod-attendance') && <section className="hod-card"><CardHead title={title} detail="Attendance aggregates scoped to your department" />{table(data.rows, [['Section', row => hodField(row, 'sectionName', 'sectionId')], ['Subject', row => hodField(row, 'subjectName')], ['Sessions', row => hodField(row, 'sessions')], ['Marked', row => hodField(row, 'marked')], ['Present', row => hodField(row, 'present')], ['Absent', row => hodField(row, 'absent')], ['Present %', row => hodField(row, 'presentPercent')]])}</section>}
    {(screen === 'hod-exam-coordination' || screen === 'hod-exams') && <section className="hod-card"><CardHead title={title} detail="Exam schedules scoped to your department" />{table(data.rows, [['Exam', row => hodField(row, 'examName')], ['Date', row => hodDate(row.examDate)], ['Time', row => `${hodField(row, 'startTime')} – ${hodField(row, 'endTime')}`], ['Subject / section', row => `${hodField(row, 'subjectId')} · ${hodField(row, 'sectionId')}`], ['Status', row => <Status value={String(hodField(row, 'status'))} />]])}</section>}
    {(screen === 'hod-academics' || screen === 'hod-approvals') && <div className="hod-grid hod-grid--wide"><section className="hod-card"><CardHead title="Academic review queue" detail="Review faculty responses and return them for changes" />{table(data.reviews, [['Faculty', row => hodField(row, 'facultyName')], ['Topic', row => hodField(row, 'topic')], ['Category', row => hodField(row, 'category')], ['Status', row => <Status value={String(hodField(row, 'status'))} />], ['Response', row => hodField(row, 'response')], ['Action', row => String(row.status).toUpperCase() === 'SUBMITTED' ? <div className="hod-inline-actions"><button className="hod-row-action" type="button" disabled={busy} onClick={event => mutate(event, () => hodApi.reviewFacultyRequest(row.id, { status: 'APPROVED', remarks: 'Reviewed by HOD.' }))}>Approve</button><button className="hod-row-action" type="button" disabled={busy} onClick={event => mutate(event, () => hodApi.reviewFacultyRequest(row.id, { status: 'RETURNED', remarks: 'Please review and update this submission.' }))}>Return</button></div> : '—']])}</section><section className="hod-card"><CardHead title="Academic snapshot" detail="Review counts by category" />{table(data.snapshot, [['Category', row => hodField(row, 'category')], ['Total', row => row.total ?? 0], ['Pending', row => row.pending ?? 0], ['Awaiting review', row => row.awaitingReview ?? 0], ['Returned', row => row.returned ?? 0], ['Approved', row => row.approved ?? 0]])}</section></div>}
    {screen === 'hod-assigned-timetable' && <section className="hod-card hod-assigned-timetable"><CardHead title="Assigned faculty timetable" detail="Select a department faculty member to view their weekly classes" /><div className="hod-assigned-timetable-toolbar"><label>Faculty member<select value={assignedFacultyId} onChange={event => setAssignedFacultyId(event.target.value)}><option value="">Choose faculty</option>{(data.faculty || []).map(row => <option key={row.facultyId} value={row.facultyId}>{row.facultyName} · {row.facultyCode}</option>)}</select></label>{assignedFaculty && <div className="hod-assigned-timetable-summary"><span>Assigned classes</span><strong>{assignedTimetableRows.length}</strong></div>}</div>{assignedFaculty ? table(assignedTimetableRows, [['Day', row => hodField(row, 'dayOfWeek', 'day')], ['Time', row => `${hodField(row, 'startTime')} – ${hodField(row, 'endTime')}`], ['Subject', row => <><b>{hodField(row, 'subjectName')}</b><small>{hodField(row, 'subjectCode')}</small></>], ['Section', row => hodField(row, 'sectionName', 'sectionCode')], ['Room', row => hodField(row, 'classroomName', 'classroomCode')]], 'No timetable classes are assigned to this faculty member.') : <p className="hod-empty">Choose a faculty member to view their assigned timetable.</p>}</section>}
    {(screen === 'hod-timetable' || screen === 'hod-faculty-timetable') && <section className="hod-card">
      <CardHead title="Department timetable" detail="Assign published class slots to department faculty and rooms" />
      <div className="hod-room-create-bar"><div><b>Rooms and blocks</b><span>Create rooms here, then select them for class assignments.</span></div><button className="hod-secondary" type="button" disabled={data.roomServiceUnavailable} onClick={() => setShowRoomForm(open => !open)}>{showRoomForm ? 'Close room form' : 'Create room / block'}</button></div>
      {data.roomServiceUnavailable && <p className="hod-room-service-note" role="status">Room management is not available on the current backend. The timetable remains available; deploy the HOD room endpoints to create rooms and load the room list.</p>}
      {showRoomForm && <form className="hod-form hod-room-create-form" onSubmit={event => mutate(event, async () => {
        const saved = await hodApi.createRoom({ roomNumber: roomForm.roomNumber.trim(), roomName: roomForm.roomName.trim(), buildingBlock: roomForm.buildingBlock.trim(), floor: roomForm.floor, roomType: roomForm.roomType, capacity: Number(roomForm.capacity), status: 'Available' })
        if (!saved) throw new Error('The server did not confirm room creation.')
        setRoomForm({ roomNumber: '', roomName: '', buildingBlock: '', floor: 'Ground Floor', roomType: 'Classroom', capacity: '60' })
        setShowRoomForm(false)
      })}>
        <label>Room number<input required maxLength="50" value={roomForm.roomNumber} onChange={event => setRoomForm({ ...roomForm, roomNumber: event.target.value })} placeholder="e.g. CSE-204" /></label>
        <label>Room name<input required maxLength="100" value={roomForm.roomName} onChange={event => setRoomForm({ ...roomForm, roomName: event.target.value })} placeholder="e.g. Computer Lab 2" /></label>
        <label>Building block<input required maxLength="100" value={roomForm.buildingBlock} onChange={event => setRoomForm({ ...roomForm, buildingBlock: event.target.value })} placeholder="e.g. CSE Block" /></label>
        <label>Floor<select value={roomForm.floor} onChange={event => setRoomForm({ ...roomForm, floor: event.target.value })}>{['Ground Floor', '1st Floor', '2nd Floor', '3rd Floor', '4th Floor', '5th Floor'].map(floor => <option key={floor}>{floor}</option>)}</select></label>
        <label>Room type<select value={roomForm.roomType} onChange={event => setRoomForm({ ...roomForm, roomType: event.target.value })}>{['Classroom', 'Lecture Hall', 'Computer Lab', 'Electronics Lab', 'Seminar Hall', 'Tutorial Room'].map(type => <option key={type}>{type}</option>)}</select></label>
        <label>Capacity<input required type="number" min="1" max="1000" value={roomForm.capacity} onChange={event => setRoomForm({ ...roomForm, capacity: event.target.value })} /></label>
        <button className="hod-primary" disabled={busy || data.roomServiceUnavailable}>Save room</button>
      </form>}
      <form className="hod-form hod-form-row" onSubmit={event => mutate(event, async () => { const source = data.rows[Number(form.sourceIndex || 0)]; if (!source) throw new Error('There is no published timetable slot to assign. Create the timetable structure in Timetable Management first.'); const room = (data.rooms || []).find(item => String(item.classroomId ?? item.id) === String(form.classroom)); await hodApi.assignTimetableEntry({ timetableId: Number(source.timetableId), timetableSlotId: Number(source.timetableSlotId), facultyId: Number(form.facultyId), subjectId: Number(source.subjectId), sectionId: Number(source.sectionId), dayOfWeek: form.dayOfWeek || source.dayOfWeek, classroom: room ? `${room.roomName || room.roomNumber} (${room.roomNumber}) · ${room.buildingBlock}` : source.classroomName || '', entryType: source.entryType || 'LECTURE' }) })}>
        <label>Class and time<select required value={form.sourceIndex || ''} onChange={event => setForm({ ...form, sourceIndex: event.target.value })}><option value="">Choose a published class slot</option>{data.rows.map((row, index) => <option key={`${row.timetableId}-${row.timetableSlotId}-${index}`} value={index}>{row.dayOfWeek} · {row.startTime}–{row.endTime} · {row.sectionName} · {row.subjectName}</option>)}</select></label>
        <label>Faculty<select required value={form.facultyId || ''} onChange={event => setForm({ ...form, facultyId: event.target.value })}><option value="">Choose department faculty</option>{(data.faculty || []).map(row => <option key={row.facultyId} value={row.facultyId}>{row.facultyName} · {row.facultyCode}</option>)}</select></label>
        <label>Class day<select value={form.dayOfWeek || ''} onChange={event => setForm({ ...form, dayOfWeek: event.target.value })}><option value="">Keep published day</option>{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(day => <option key={day}>{day}</option>)}</select></label>
        <label>Allocated room<select required disabled={data.roomServiceUnavailable} value={form.classroom || ''} onChange={event => setForm({ ...form, classroom: event.target.value })}><option value="">{data.roomServiceUnavailable ? 'Room service unavailable' : 'Choose a room'}</option>{(data.rooms || []).filter(room => String(room.status || '').toLowerCase() !== 'inactive').map(room => <option key={room.classroomId ?? room.id} value={room.classroomId ?? room.id}>{room.roomName || room.roomNumber} · {room.roomNumber} · {room.buildingBlock}</option>)}</select></label>
        <button className="hod-primary" disabled={busy || !data.rows.length || data.roomServiceUnavailable}>Assign class</button>
      </form>
      {table(data.rows, [['Day', row => hodField(row, 'dayOfWeek')], ['Time', row => `${hodField(row, 'startTime')} – ${hodField(row, 'endTime')}`], ['Subject', row => hodField(row, 'subjectName')], ['Section', row => hodField(row, 'sectionName')], ['Faculty', row => hodField(row, 'facultyName')], ['Room', row => hodField(row, 'classroomName', 'classroom')]], 'No published timetable entries are available. Create the timetable structure in Timetable Management first.')}
      <p className="hod-help"><Link className="hod-secondary" to="/timetable">Open full timetable setup</Link>{screen === 'hod-faculty-timetable' && <button className="hod-secondary hod-assigned-timetable-link" type="button" onClick={() => onOpen?.('hod-assigned-timetable')}>View assigned timetable</button>}</p>
    </section>}
    {screen === 'hod-faculty-leaves' && <FacultyLeaveRequests data={data} identity={identity} departmentId={departmentId} busy={busy} mutate={mutate} />}
    {notice && <div className="hod-toast" role="status">{notice}<button type="button" aria-label="Dismiss" onClick={() => setNotice('')}>×</button></div>}
  </div>
}

function HodStudentMonitoring({ data, department, departmentId, academicYearId, busy, mutate, table }) {
  const [branchId, setBranchId] = useState('all')
  const [yearId, setYearId] = useState('all')
  const [search, setSearch] = useState('')
  const [importedCodes, setImportedCodes] = useState(null)
  const [studentId, setStudentId] = useState('')
  const [academic, setAcademic] = useState(null)
  const [followUpForm, setFollowUpForm] = useState({ studentId: '', note: '', dueDate: '' })
  const allStudents = data.students || []
  const students = allStudents.filter(row => (branchId === 'all' || String(row.branchId) === branchId)
    && (yearId === 'all' || String(row.academicYearId) === yearId)
    && (!search.trim() || `${row.studentName || ''} ${row.studentCode || ''}`.toLowerCase().includes(search.trim().toLowerCase()))
    && (!importedCodes || importedCodes.has(String(row.studentCode || '').trim().toLowerCase())))
  const selected = allStudents.find(row => String(row.studentId) === String(studentId))
  const openStudent = async row => {
    setStudentId(String(row.studentId))
    setFollowUpForm(current => ({ ...current, studentId: String(row.studentId) }))
    setAcademic({ loading: true, results: [], backlogs: [], error: '' })
    try {
      const [resultRows, backlogRows] = await Promise.all([resultsApi.getStudentResults(row.studentId), resultsApi.getBacklogs(row.studentId)])
      setAcademic({
        loading: false,
        results: hodRows(resultRows),
        backlogs: hodRows(backlogRows).filter(item => ['PENDING', 'REGISTERED', 'REAPPEARED'].includes(String(item.backlogStatus || '').toUpperCase())),
        error: '',
      })
    } catch (error) {
      setAcademic({ loading: false, results: [], backlogs: [], error: error?.backendMessage || error?.message || 'Could not load this student academic record.' })
    }
  }
  const importCsv = async file => {
    if (!file) return
    try {
      const records = file.text ? await file.text() : await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result || ''))
        reader.onerror = () => reject(new Error('Could not read this CSV file.'))
        reader.readAsText(file)
      })
      const rows = records.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
      const headers = rows.shift()?.split(',').map(value => value.trim().replace(/^"|"$/g, '').toLowerCase()) || []
      const codeColumn = headers.findIndex(value => ['student code', 'studentcode', 'roll number'].includes(value))
      if (codeColumn < 0) throw new Error('CSV needs a Student code column.')
      const codes = rows.map(value => {
        const cells = value.match(/("(?:[^"]|"")*"|[^,]*)(,|$)/g) || []
        return (cells[codeColumn] || '').replace(/,$/, '').trim().replace(/^"|"$/g, '').replaceAll('""', '"').toLowerCase()
      }).filter(Boolean)
      if (!codes.length) throw new Error('No student codes were found in this CSV.')
      setImportedCodes(new Set(codes))
    } catch (error) {
      window.alert(error.message || 'Could not read this CSV file.')
    }
  }
  const results = academic?.results || []
  const earnedCredits = earnedCreditTotal(results)
  return <div className="hod-student-monitor-workspace">
    <section className="hod-card hod-monitor-card">
      <CardHead title={`${department || 'Department'} student monitoring`} detail="Review every department sub-branch and accessible academic-year cohort." badge={`${students.length} ${students.length === 1 ? 'student' : 'students'}`} />
      <div className="hod-monitor-toolbar">
        <label>Sub-branch<select value={branchId} onChange={event => setBranchId(event.target.value)}><option value="all">All sub-branches</option>{(data.branches || []).map(branch => <option key={branch.branchId} value={branch.branchId}>{branch.branchName || branch.name}</option>)}</select></label>
        <label>Academic year<select value={yearId} onChange={event => setYearId(event.target.value)}><option value="all">All academic years</option>{[...new Map(allStudents.map(row => [String(row.academicYearId), row.academicYearName]).filter(([id, name]) => id && name))].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Search student<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name or student code" /></label>
        <div className="hod-inline-actions"><button className="hod-primary hod-monitor-export" type="button" disabled={!students.length} onClick={() => downloadStudentCsv(students, department)}><Download size={14} aria-hidden="true" /> Export CSV</button><label className="hod-secondary hod-monitor-import">Import CSV for review<input type="file" accept=".csv,text/csv" onChange={event => void importCsv(event.target.files?.[0])} /></label>{importedCodes && <button className="hod-secondary" type="button" onClick={() => setImportedCodes(null)}>Clear import</button>}</div>
      </div>
      {table(students, [['Student', row => <button type="button" className="hod-monitor-student-link" onClick={() => void openStudent(row)} aria-label={`Open academic details for ${row.studentName}`}><b>{row.studentName}</b><small>{row.studentCode}</small></button>], ['Sub-branch', row => hodField(row, 'branchName')], ['Academic year', row => hodField(row, 'academicYearName')], ['Email / phone', row => <>{hodField(row, 'email')}<small>{hodField(row, 'mobile')}</small></>], ['Active backlogs', row => row.backlogCount ?? 0], ['Earned credits', row => row.credits ?? '—']], 'No students match the selected filters.')}
    </section>
    {selected && <section className="hod-card">
      <CardHead title={`${selected.studentName} academic record`} detail={`${selected.studentCode} · ${selected.branchName || department} · ${selected.academicYearName || 'Academic year unavailable'}`} badge={academic?.loading ? 'Loading' : `${earnedCredits} earned credits`} />
      {academic?.loading ? <p className="hod-empty" role="status">Loading results and backlog subjects...</p> : academic?.error ? <p className="hod-form-error" role="alert">{academic.error}</p> : <>
        <dl className="hod-summary-list hod-summary-list--spaced"><div><dt>Latest semester</dt><dd>{results[0]?.exam?.semesterName || results[0]?.exam?.semesterNumber || 'No published results'}</dd></div><div><dt>Active backlogs</dt><dd>{academic.backlogs.length}</dd></div><div><dt>Earned credits</dt><dd>{earnedCredits}</dd></div></dl>
        <h3>Backlog subjects</h3>{table(academic.backlogs, [['Subject code', row => hodField(row, 'subjectCode')], ['Subject', row => hodField(row, 'subjectName')], ['Attempts', row => hodField(row, 'attemptCount')], ['Status', row => hodField(row, 'backlogStatus')]], 'No active backlog subjects.')}
        <h3>Result history</h3>{table(results, [['Exam', row => hodField(row.exam || {}, 'examName')], ['Semester', row => hodField(row.exam || {}, 'semesterName', 'semesterNumber')], ['SGPA', row => row.sgpa ?? '—'], ['CGPA', row => row.cgpa ?? '—'], ['Backlogs', row => row.backlogCount ?? 0], ['Credits', row => (row.subjects || []).reduce((sum, subject) => sum + Number(subject.credits || 0), 0)]], 'No published result history.')}
      </>}
    </section>}
    <section className="hod-card">
      <CardHead title="Student follow-ups" detail="Existing follow-ups across the academic years you can access" badge={`${(data.followUps || []).length} records`} />
      <form className="hod-form hod-form-row" onSubmit={event => mutate(event, () => {
        const student = allStudents.find(row => String(row.studentId) === String(followUpForm.studentId))
        if (!student?.academicYearId) throw new Error('The selected student has no academic-year mapping.')
        return hodApi.createFollowUp({ departmentId, academicYearId: Number(student.academicYearId), studentId: Number(student.studentId), note: followUpForm.note, dueDate: followUpForm.dueDate })
      })}>
        <label>Student<select required value={followUpForm.studentId} onChange={event => setFollowUpForm({ ...followUpForm, studentId: event.target.value })}><option value="">Choose student</option>{allStudents.map(row => <option key={row.studentId} value={row.studentId}>{row.studentName} · {row.studentCode}</option>)}</select></label>
        <label>Follow-up note<textarea required maxLength={4000} rows="3" value={followUpForm.note} onChange={event => setFollowUpForm({ ...followUpForm, note: event.target.value })} /></label>
        <label>Due date<input required type="date" value={followUpForm.dueDate} onChange={event => setFollowUpForm({ ...followUpForm, dueDate: event.target.value })} /></label>
        <button className="hod-primary" disabled={busy}>Create follow-up</button>
      </form>
      {table(data.followUps || [], [['Student', row => <>{row.studentName}<small>{row.studentCode} · {row.branchName} · {row.academicYearName}</small></>], ['Note', row => row.note], ['Due', row => hodDate(row.dueDate)], ['Status', row => row.closedAt ? 'Closed' : 'Open'], ['Action', row => !row.closedAt && <button className="hod-row-action" type="button" disabled={busy} onClick={event => mutate(event, () => hodApi.closeFollowUp(row.id, 'Follow-up completed by HOD.'))}>Close</button>]], 'No follow-ups found for accessible department students.')}
    </section>
  </div>
}

function HodDepartmentInventory({ identity, onErrorChange }) {
  const [state, setState] = useState({ loading: true, error: '', deptName: '', deptCode: '' })
  const loadDepartment = useCallback(async () => {
    setState(current => ({ ...current, loading: true, error: '' }))
    onErrorChange?.(false)
    try {
      const mappings = hodRows(await hodApi.myDepartments())
      const storedId = Number(localStorage.getItem('btech-user-department-id') || identity.departmentId || 0)
      const mapped = mappings.find(row => Number(row.departmentId) === storedId) || (mappings.length === 1 ? mappings[0] : null)
      if (!mapped) {
        if (!mappings.length) throw new Error('Your HOD account has no department mapping. Ask Admin to assign this account to a department.')
        throw new Error('Your HOD account is mapped to multiple departments. Ask Admin to confirm the department assignment.')
      }
      const deptName = mapped.departmentName || identity.department || 'Department'
      const deptCode = mapped.departmentCode || ''
      setState({ loading: false, error: '', deptName, deptCode })
    } catch (error) {
      setState({ loading: false, error: error?.backendMessage || error?.message || 'Could not resolve your department.', deptName: '', deptCode: '' })
      onErrorChange?.(true)
    }
  }, [identity.department, identity.departmentId, onErrorChange])

  useEffect(() => { void loadDepartment() }, [loadDepartment])

  if (state.loading) return <section className="hod-card" role="status"><CardHead title="Department inventory" detail="Loading your department workspace…" /></section>
  if (state.error) return <section className="hod-card hod-loading has-error" role="alert">
    <span className="hod-load-icon"><AlertCircle size={24} aria-hidden="true" /></span>
    <div className="hod-load-copy">
      <p className="hod-eyebrow">INVENTORY UNAVAILABLE</p>
      <h2>We couldn’t load department inventory</h2>
      <p>{state.error}</p>
      <button className="hod-retry-button" type="button" onClick={() => void loadDepartment()}>Try again</button>
    </div>
  </section>

  const locationKey = state.deptCode || state.deptName
  const prefix = state.deptCode ? `${state.deptCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}-PR` : 'HOD-PR'
  return <div className="hod-inventory-wrap">
    <p className="hod-eyebrow hod-inventory-eyebrow">HOD WORKSPACE / {state.deptName.toUpperCase()}{state.deptCode ? ` (${state.deptCode})` : ''}</p>
    <EmployeeInventoryPortal
      key={`hod-inv-${locationKey}`}
      defaultTab="issued"
      visibleTabs={['issued', 'assets', 'requests', 'supplies']}
      title="Department Inventory"
      subtitle={`Track ${state.deptName} stationery, issued consumables, assigned Central Store assets, repairs, and supply requests to Admin.`}
      assetsTabLabel="Department Assets"
      issuedBannerNote={`Consumables issued by Admin (A4 paper, pens, markers, folders, printer toner) appear here with live location stock and transfer history. Fixed assets (PCs, projectors, printers, furniture) appear under Department Assets.`}
      defaultDepartment={state.deptName}
      defaultLocation={locationKey}
      locationGroupLabel={`${locationKey} locations`}
      requestPrefix={prefix}
      suppliesNote="Request department stationery and consumables (A4 paper, pens, whiteboard markers, folders, printer toner) from the Central Store. Admin reviews your request and either issues stock from the Central Store or raises a Purchase Order."
      requestModalSubtitle={`Submit a supply or purchase request for ${state.deptName}.`}
      purposePlaceholder={`e.g. Monthly A4 paper reams, whiteboard markers, pens, and exam folders for ${state.deptCode || 'department'} office.`}
      issuePlaceholder="e.g. Department printer paper jam sensor faulty, needs servicing."
      returnPlaceholder="e.g. Reallocated to another room or replaced."
      emptySuppliesHint="Click Request supplies at the top right to ask Admin Inventory for stationery, paper, markers, or equipment."
    />
  </div>
}

function ModuleHub({ title, options, onOpen }) { return <section className="hod-card hod-module-hub"><CardHead title={`${title} workspace`} detail={title === 'Electives' ? 'Follow each stage to prepare, approve, allocate and publish department electives.' : 'Choose a faculty responsibility to review and coordinate.'} badge={`${options.length} options`} /><div className="hod-module-options">{options.map((option, index) => <button type="button" className="hod-module-option" key={option.screen} onClick={() => onOpen(option.screen)}><span className="hod-module-option__icon"><NavigationIcon moduleId={option.iconModule} icon={option.iconModule} /></span><span className="hod-module-option__copy"><small className="hod-module-option__step">{title === 'Electives' ? `WORKFLOW STEP ${String(index + 1).padStart(2, '0')}` : 'FACULTY WORKSPACE'}</small><b>{option.title}</b><small>{option.detail}</small></span><ArrowRight size={17} /></button>)}</div></section> }
function CardHead({ title, detail, link, linkText, badge }) { return <header className="hod-card-head"><div><h2>{title}</h2><p>{detail}</p></div>{link ? <Link to={link}>{linkText} <ArrowRight size={14} /></Link> : badge ? <span className="hod-badge">{badge}</span> : null}</header> }
function Status({ value }) { const tone = /needs|pending|action|capacity exceeded|68%|high|urgent/i.test(value) ? 'warning' : /submitted|reviewed|approved|ready|published|available|scheduled|on track|sent|within capacity|82%|76%|71%/i.test(value) ? 'good' : 'neutral'; return <span className={`hod-status hod-status--${tone}`}>{value}</span> }
function Reports({ rows }) { return <div className="hod-records">{rows.map(row => <article key={row.id}><span className="hod-record-icon"><ClipboardList size={16} /></span><div><b>{row.title}</b><p>{row.detail}</p><small>{row.id} · {row.category} · {dateText(row.date)}</small></div><Status value={row.status} /></article>)}{!rows.length && <p className="hod-empty">No reports have been prepared yet.</p>}</div> }
function FacultyLeaveRequests({ data, identity, departmentId, busy, mutate }) {
  const [policy, setPolicy] = useState({ facultyId: '', typeId: '', days: '', academicYear: '', fromDate: '', toDate: '', name: '' })
  const run = action => mutate({ preventDefault() {} }, action)
  const allocate = async () => {
    const collegeId = getUserCollegeId()
    const type = data.types.find(item => String(item.leaveTypeId ?? item.id) === String(policy.typeId))
    if (!collegeId || !type) throw new Error('Select an active leave type and make sure this HOD account has a college.')
    const created = await facultyLeaveApi.createPolicy({ collegeId: Number(collegeId), departmentId, facultyId: Number(policy.facultyId), branchId: null, name: policy.name, academicYear: policy.academicYear, applicableTo: 'Both', fromDate: policy.fromDate, toDate: policy.toDate, entitlements: [{ leaveTypeId: String(type.leaveTypeId ?? type.id), entitlement: Number(policy.days), maxDays: Number(policy.days), carryForward: false, maxCarryForward: 0, documentRequired: false }] })
    const policyId = created?.id ?? created?.policyId
    if (!policyId) throw new Error('Policy saved, but its ID was missing from the response, so it could not be activated.')
    await facultyLeaveApi.activatePolicy(policyId)
    setPolicy(current => ({ ...current, facultyId: '', typeId: '' }))
  }
  const reject = row => {
    const reason = window.prompt(`Reason for rejecting ${row.requestId || 'this leave request'}:`)?.trim()
    if (reason) void run(() => facultyLeaveApi.reject(row.id, reason))
  }
  return <div className="hod-grid hod-grid--wide">
    <section className="hod-card"><CardHead title="Faculty leave requests" detail="Requests submitted by faculty in your department" badge={`${data.requests.filter(row => String(row.status).toLowerCase() === 'pending').length} pending`} />{data.requests.length ? <PaginatedTableRows rows={data.requests} recordLabel="leave requests"><div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Faculty</th><th>Leave</th><th>Dates</th><th>Days</th><th>Reason</th><th>Decision</th></tr></thead><tbody>{data.requests.map(row => <tr key={row.id}><td><b>{row.fullName}</b><small>{row.employeeId}</small></td><td>{row.leaveTypeName}</td><td>{hodDate(row.from)} – {hodDate(row.to)}</td><td>{row.days}</td><td>{row.reason || '—'}</td><td>{String(row.status).toLowerCase() === 'pending' ? <div className="hod-inline-actions"><button className="hod-row-action" type="button" disabled={busy} onClick={() => void run(() => facultyLeaveApi.approve(row.id))}>Approve</button><button className="hod-row-action" type="button" disabled={busy} onClick={() => reject(row)}>Reject</button></div> : <Status value={row.status} />}</td></tr>)}</tbody></table></div></PaginatedTableRows> : <p className="hod-empty">No leave requests found for this department.</p>}</section>
    <section className="hod-card"><CardHead title="Set an individual leave entitlement" detail="Create and activate a leave policy for one selected faculty member" /><form className="hod-form hod-form-row" onSubmit={event => { event.preventDefault(); void run(allocate) }}><label>Faculty<select required value={policy.facultyId} onChange={event => setPolicy({ ...policy, facultyId: event.target.value })}><option value="">Choose faculty</option>{data.faculty.map(person => <option key={person.facultyId} value={person.facultyId}>{person.facultyName} · {person.facultyCode}</option>)}</select></label><label>Leave type<select required value={policy.typeId} onChange={event => setPolicy({ ...policy, typeId: event.target.value })}><option value="">Choose leave type</option>{data.types.map(type => <option key={type.leaveTypeId ?? type.id} value={type.leaveTypeId ?? type.id}>{type.name}</option>)}</select></label><label>Entitlement (days)<input required type="number" min="0" step="0.5" value={policy.days} onChange={event => setPolicy({ ...policy, days: event.target.value })} /></label><label>Academic year<input required value={policy.academicYear} onChange={event => setPolicy({ ...policy, academicYear: event.target.value })} placeholder="2026-27" /></label><label>Effective from<input required type="date" value={policy.fromDate} onChange={event => setPolicy({ ...policy, fromDate: event.target.value })} /></label><label>Effective to<input required type="date" value={policy.toDate} onChange={event => setPolicy({ ...policy, toDate: event.target.value })} /></label><label>Policy name<input required maxLength="200" value={policy.name} onChange={event => setPolicy({ ...policy, name: event.target.value })} /></label><button className="hod-primary" disabled={busy || !data.types.length}>Create and activate</button></form></section>
  </div>
}

function FacultyCommunications({ identity }) {
  const collegeId = getUserCollegeId()
  const [department, setDepartment] = useState(null)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({ title: '', detail: '', audience: 'FACULTY' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const mappings = hodRows(await hodApi.myDepartments())
      const storedId = Number(localStorage.getItem('btech-user-department-id') || identity.departmentId || 0)
      const mapped = mappings.find(row => Number(row.departmentId) === storedId) || (mappings.length === 1 ? mappings[0] : null)
      if (!mapped) throw new Error(mappings.length ? 'Your HOD account has multiple department mappings. Confirm the department assignment with Admin.' : 'Your HOD account has no active department mapping.')
      setDepartment(mapped)
      const items = await announcementsApi.list({ collegeId: collegeId ? Number(collegeId) : undefined, page: 1, pageSize: 100 })
      setRows(items.filter(row => ['FACULTY', 'STUDENTS', 'FACULTY_AND_STUDENTS'].includes(String(row.targetAudience || '').toUpperCase())
        && Number(row.departmentId) === Number(mapped.departmentId)))
    } catch (reason) {
      setError(reason?.backendMessage || reason?.message || 'Unable to load department communications.')
      setRows([])
    } finally { setLoading(false) }
  }, [collegeId, identity.departmentId])
  useEffect(() => { void load() }, [load])
  const send = async event => {
    event.preventDefault()
    if (!collegeId) { setError('A college is not assigned to this account. The announcement was not sent.'); return }
    if (!department?.departmentId) { setError('HOD department mapping is missing. The announcement was not sent.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      await announcementsApi.create({
        collegeId: Number(collegeId), academicYearId: null,
        title: form.title.trim(), description: form.detail.trim(), category: 'Academic', priority: 'Medium',
        isImportant: false, isHoliday: false, holidayDate: null, holidayEndDate: null,
        targetAudience: form.audience, departmentId: Number(department.departmentId),
        courseId: null, branchId: null, semesterId: null, referenceNo: null, examScheduleId: null,
        publishedOn: new Date().toISOString(), validTill: null, status: 'ACTIVE',
      }, { collegeId: Number(collegeId) })
      await load()
      setForm({ title: '', detail: '', audience: 'FACULTY' })
      setNotice('Announcement published to the selected department audience.')
    } catch (reason) {
      setError(reason?.backendMessage || reason?.message || 'Unable to publish this department announcement.')
    } finally { setBusy(false) }
  }
  return <div className="hod-grid hod-grid--wide"><section className="hod-card"><CardHead title="Send a department announcement" detail="Choose who in this department receives the announcement" /><form className="hod-form hod-report-form" onSubmit={send}><label>Subject<input required maxLength={220} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} placeholder="e.g. Internal marks submission reminder" /></label><label>Audience<select value={form.audience} onChange={event => setForm({ ...form, audience: event.target.value })}><option value="FACULTY">Faculty</option><option value="STUDENTS">Students</option><option value="FACULTY_AND_STUDENTS">Faculty and students</option></select></label><label>Department<input readOnly value={department?.departmentName || 'Loading mapped department...'} /></label><label>Message<textarea required rows="6" maxLength={10000} value={form.detail} onChange={event => setForm({ ...form, detail: event.target.value })} placeholder="Enter the information you want this department audience to receive." /></label>{error && <p className="hod-form-error" role="alert">{error}</p>}{notice && <p className="hod-form-success" role="status">{notice}</p>}<button className="hod-primary" type="submit" disabled={busy || loading}>{busy ? 'Publishing...' : <><Send size={15} /> Publish announcement</>}</button><small className="hod-form-help">Announcements are saved through the college announcement service and scoped to the mapped department.</small></form></section><section className="hod-card"><CardHead title="Department announcements" detail="Announcements loaded from the college service" badge={loading ? 'Loading...' : `${rows.length} messages`} /><div className="hod-elective-actions"><button className="hod-secondary" type="button" onClick={() => void load()} disabled={loading}>Refresh announcements</button></div>{loading ? <p className="hod-empty">Loading department announcements...</p> : error ? <p className="hod-form-error" role="alert">{error}</p> : <Reports rows={rows.map(row => ({ id: row.announcementId ?? row.id, title: row.title, category: row.audienceLabel || row.targetAudience || 'Faculty', date: row.publishedOn?.slice(0, 10), status: row.status || row.rawStatus || 'Published', detail: row.description || row.message || '' }))} />}</section></div>
}
