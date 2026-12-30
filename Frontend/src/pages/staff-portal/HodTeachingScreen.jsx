import { useState } from 'react'
import { FacultyEmbeddedScreen } from '../../features/faculty/FacultyWorkspacePage.jsx'
import FacultyAttendance from '../portals/FacultyAttendance.jsx'
import FacultySelfAttendance from '../portals/FacultySelfAttendance.jsx'
import TeachingMarks from '../portals/TeachingMarks.jsx'
import TeachingLeave from '../portals/TeachingLeave.jsx'
import { FacultyLibraryDashboard } from '../portals/FacultyLibrary.jsx'
import { usePortalData } from '../../hooks/usePortalData.js'
import { teachingService } from '../../services/portals/teachingService.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
import '../portals/teaching-portal.css'
import '../portals/faculty-restored.css'

export const HOD_TEACHING_SCREEN_MAP = Object.freeze({
  'hod-attendance': 'attendance',
  'my-attendance': 'my-attendance',
  'hod-subjects': 'subjects',
  'hod-syllabus': 'syllabus',
  'hod-marks': 'marks',
  'hod-exams': 'exams',
  'hod-timetable': 'timetable',
  'hod-assignments': 'assignments',
  'hod-library': 'library',
  'hod-announcements': 'announcements',
  'hod-materials': 'materials',
  leave: 'leave',
  'hod-payslips': 'payslips',
  'meetings-events': 'meetings',
})

export const HOD_TEACHING_KEYS = new Set(Object.keys(HOD_TEACHING_SCREEN_MAP))

const HOD_PREVIEW_STYLE = `
.hod-preview-page .portal-card { padding: 20px; }
.hod-preview-table { overflow-x: auto; margin-top: 16px; }
.hod-preview-table table { width: 100%; border-collapse: collapse; }
.hod-preview-table th, .hod-preview-table td { padding: 12px 14px; border-bottom: 1px solid #dbe3ec; text-align: left; white-space: nowrap; }
.hod-preview-table th { background: #f1f5f9; color: #334155; font-size: .82rem; text-transform: uppercase; }
`

const HOD_PREVIEW = {
  attendance: ['Student attendance', ['Student', 'Student ID', 'Section', 'Attendance', 'Date'], [['Poorna Sai', '26REC0503', 'CSE-A', 'Present', 'Dec 30, 2026'], ['Kiran Kumar', '26REC0524', 'CSE-A', 'Present', 'Dec 30, 2026'], ['Ananya Reddy', '26REC0541', 'CSE-B', 'Absent', 'Dec 30, 2026']]],
  'my-attendance': ['Staff attendance', ['Date', 'Check in', 'Check out', 'Hours', 'Status'], [['Dec 30, 2026', '09:02 AM', '05:14 PM', '8h 12m', 'Present'], ['Dec 29, 2026', '08:55 AM', '05:08 PM', '8h 13m', 'Present']]],
  subjects: ['Assigned subjects', ['Subject code', 'Subject', 'Section', 'Semester', 'Students'], [['CS301', 'Database Management Systems', 'CSE-A', 'V', '42'], ['CS305', 'Operating Systems', 'CSE-B', 'V', '38']]],
  syllabus: ['Syllabus progress', ['Subject', 'Units planned', 'Units completed', 'Progress'], [['Database Management Systems', '5', '4', '80%'], ['Operating Systems', '5', '3', '60%']]],
  marks: ['Assessment marks', ['Assessment', 'Subject', 'Section', 'Students evaluated', 'Status'], [['Mid Semester 2', 'Database Management Systems', 'CSE-A', '40 / 42', 'In progress'], ['Quiz 4', 'Operating Systems', 'CSE-B', '38 / 38', 'Completed']]],
  exams: ['Examinations', ['Exam', 'Subject', 'Date', 'Section', 'Status'], [['Mid Semester 2', 'Database Management Systems', 'Jan 12, 2027', 'CSE-A', 'Scheduled'], ['Lab Practical', 'Operating Systems', 'Jan 15, 2027', 'CSE-B', 'Draft']]],
  timetable: ['Teaching timetable', ['Day', 'Time', 'Subject', 'Section', 'Room'], [['Wednesday', '09:00–10:00', 'Database Management Systems', 'CSE-A', 'Block B · 204'], ['Wednesday', '11:00–12:00', 'Operating Systems', 'CSE-B', 'Block B · 108']]],
  assignments: ['Assignments', ['Title', 'Subject', 'Due date', 'Submissions', 'Status'], [['SQL query practice', 'Database Management Systems', 'Jan 05, 2027', '36 / 42', 'Open'], ['Process scheduling exercise', 'Operating Systems', 'Jan 08, 2027', '38 / 38', 'Closed']]],
  library: ['Library activity', ['Item', 'Type', 'Activity date', 'Status'], [['Database System Concepts', 'Book issue', 'Dec 22, 2026', 'Issued'], ['Operating Systems: Three Easy Pieces', 'Book return', 'Dec 18, 2026', 'Returned']]],
  announcements: ['Department announcements', ['Announcement', 'Audience', 'Published', 'Status'], [['Mid semester assessment schedule', 'CSE students', 'Dec 27, 2026', 'Published'], ['Project review submission window', 'Final year CSE', 'Dec 20, 2026', 'Published']]],
  materials: ['Course materials', ['Title', 'Subject', 'Type', 'Updated'], [['Normalization and SQL joins', 'Database Management Systems', 'Lecture notes', 'Dec 28, 2026'], ['CPU scheduling overview', 'Operating Systems', 'Presentation', 'Dec 26, 2026']]],
  leave: ['Leave requests', ['Request', 'From', 'To', 'Days', 'Status'], [['CL-2026-014', 'Jan 06, 2027', 'Jan 06, 2027', '1', 'Pending'], ['CL-2026-011', 'Dec 16, 2026', 'Dec 16, 2026', '1', 'Approved']]],
  payslips: ['Payroll records', ['Pay period', 'Gross', 'Deductions', 'Net pay', 'Status'], [['December 2026', '₹68,500', '₹5,200', '₹63,300', 'Processing'], ['November 2026', '₹68,500', '₹5,200', '₹63,300', 'Paid']]],
  meetings: ['Meetings & events', ['Event', 'Date', 'Time', 'Location', 'Status'], [['Department review meeting', 'Jan 04, 2027', '02:00 PM', 'CSE Conference Room', 'Scheduled'], ['Academic council briefing', 'Jan 08, 2027', '11:00 AM', 'Main Board Room', 'Scheduled']]],
}

function HodTeachingPreview({ screen }) {
  const [title, columns, sampleRows] = HOD_PREVIEW[screen]
  return <main className="portal-page tf-page hod-preview-page"><style>{HOD_PREVIEW_STYLE}</style>
    <p role="status" className="portal-card">Sample data preview · Read-only examples for checking this screen.</p>
    <section className="portal-card"><p className="portal-eyebrow">DIGITAL CAMPUS / HEAD OF DEPARTMENT</p><h1>{title}</h1><div className="hod-preview-table"><table><thead><tr>{columns.map(column => <th key={column}>{column}</th>)}</tr></thead><tbody>{sampleRows.map((row, index) => <tr key={`${screen}-${index}`}>{row.map((value, cellIndex) => <td key={`${screen}-${index}-${cellIndex}`}>{value}</td>)}</tr>)}</tbody></table></div></section>
  </main>
}

const HOD_TEACHING_LINKS = Object.freeze({
  dashboard: '/staff-portal/dashboard',
  attendance: '/staff-portal/hod-attendance',
  marks: '/staff-portal/hod-marks',
})

function HodEmbeddedAttendance() {
  const [summaryTarget, setSummaryTarget] = useState(null)
  return (
    <main className="portal-page tf-page fa-attendance-page">
      <header className="tf-heading">
        <div>
          <p className="portal-eyebrow">DIGITAL CAMPUS / HEAD OF DEPARTMENT</p>
          <h1>Student Attendance</h1>
          <p>Record, manage and review daily classroom attendance for your assigned sections.</p>
        </div>
        <div className="fa-summary-anchor" ref={setSummaryTarget} />
      </header>
      <FacultyAttendance summaryTarget={summaryTarget} />
    </main>
  )
}

function HodEmbeddedMarks() {
  const { data, error, loading } = usePortalData(teachingService, 'getMarksWorkspace')
  return (
    <main className="portal-page tf-page restored-faculty-page">
      <header className="tf-heading">
        <div>
          <h1>Marks Entry</h1>
          <p>Select your subject and assessment, enter marks and review your class roster.</p>
        </div>
      </header>
      <TeachingMarks data={data || { assignments: [], students: [] }} loadError={error} loading={loading} />
    </main>
  )
}

function HodEmbeddedLeave() {
  const [summaryTarget, setSummaryTarget] = useState(null)
  return (
    <main className="portal-page tf-page restored-faculty-page tl-page">
      <header className="tf-heading">
        <div>
          <h1>Leave Management</h1>
          <p>Review your balance, apply for leave and track requests.</p>
        </div>
        <div className="tl-summary-anchor" ref={setSummaryTarget} />
      </header>
      <TeachingLeave summaryTarget={summaryTarget} />
    </main>
  )
}

export default function HodTeachingScreen({ screen }) {
  const facultyScreen = HOD_TEACHING_SCREEN_MAP[screen]
  if (!facultyScreen) return null
  if (isPortalPreview()) return <HodTeachingPreview screen={facultyScreen} />

  return (
    <div className="hod-teaching-mirror faculty-portal-shell" data-hod-teaching-screen={facultyScreen}>
      {facultyScreen === 'attendance' && <HodEmbeddedAttendance />}
      {facultyScreen === 'my-attendance' && <FacultySelfAttendance />}
      {facultyScreen === 'marks' && <HodEmbeddedMarks />}
      {facultyScreen === 'leave' && <HodEmbeddedLeave />}
      {facultyScreen === 'library' && <FacultyLibraryDashboard />}
      {!['attendance', 'my-attendance', 'marks', 'leave', 'library'].includes(facultyScreen) && (
        <FacultyEmbeddedScreen key={facultyScreen} screen={facultyScreen} portalLinks={HOD_TEACHING_LINKS} />
      )}
    </div>
  )
}
