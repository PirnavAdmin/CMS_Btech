import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ExaminationCalendar, TimetableManagement } from './ExaminationScheduleScreens.jsx'
import {
  ExamAttendanceScreen,
  ExamEvaluationScreen,
  ExamIncidentsScreen,
  ExamMonitoringScreen,
  ExamRegistrationScreen,
  ExamReportsScreen,
  ExamResultsScreen,
  ExamStaffDirectoryScreen,
  ExaminationDutyScheduleScreen,
  InvigilationAssignmentScreen,
  StudentExamRecordsScreen,
  SubjectCourseMappingScreen,
} from './ExaminationDedicatedScreens.jsx'
import UnifiedExamManagement from '../examinations/UnifiedExamManagement.jsx'
import './examination-workspaces.css'

const routeTabs = {
  'exam-management': ['exam-management', 'overview'],
  'exam-examinations': ['exam-management', 'examinations'],
  'exam-halls': ['exam-management', 'halls'],
  'exam-seating': ['exam-management', 'seating'],
  'exam-scheduling': ['exam-scheduling', 'calendar'],
  'exam-calendar': ['exam-scheduling', 'calendar'],
  'exam-timetable': ['exam-scheduling', 'timetable'],
  'exam-student-administration': ['exam-student-administration', 'mapping'],
  'exam-subject-mapping': ['exam-student-administration', 'mapping'],
  'exam-registration': ['exam-student-administration', 'registration'],
  'exam-student-records': ['exam-student-administration', 'records'],
  'exam-staff-invigilation': ['exam-staff-invigilation', 'directory'],
  'exam-staff-directory': ['exam-staff-invigilation', 'directory'],
  'exam-invigilation': ['exam-staff-invigilation', 'invigilation'],
  'exam-duty-schedule': ['exam-staff-invigilation', 'duties'],
  'exam-day-operations': ['exam-day-operations', 'attendance'],
  'exam-attendance': ['exam-day-operations', 'attendance'],
  'exam-monitoring': ['exam-day-operations', 'monitoring'],
  'exam-incidents': ['exam-day-operations', 'incidents'],
  'exam-evaluation-results': ['exam-evaluation-results', 'evaluation'],
  'exam-evaluation': ['exam-evaluation-results', 'evaluation'],
  'exam-results': ['exam-evaluation-results', 'results'],
  'exam-reports': ['exam-evaluation-results', 'reports'],
}

const workspaces = {
  'exam-management': {
    title: 'Exam Management',
    description: 'Review examination activity and manage examinations, halls and seating.',
    tabs: [
      { id: 'overview', label: 'Overview', path: 'exam-management' },
      { id: 'examinations', label: 'Examinations', path: 'exam-examinations' },
      { id: 'halls', label: 'Hall Management', path: 'exam-halls' },
      { id: 'seating', label: 'Seating Plans', path: 'exam-seating' },
    ],
  },
  'exam-scheduling': {
    title: 'Exam Scheduling',
    description: 'Browse examination dates and review saved subject timetables.',
    tabs: [
      { id: 'calendar', label: 'Calendar View', path: 'exam-calendar' },
      { id: 'timetable', label: 'Timetable View', path: 'exam-timetable' },
    ],
  },
  'exam-student-administration': {
    title: 'Student Exam Administration',
    description: 'Manage subject mappings, registration eligibility and student examination records.',
    tabs: [
      { id: 'mapping', label: 'Subject & Course Mapping', path: 'exam-subject-mapping' },
      { id: 'registration', label: 'Registration & Eligibility', path: 'exam-registration' },
      { id: 'records', label: 'Student Records', path: 'exam-student-records' },
    ],
  },
  'exam-staff-invigilation': {
    title: 'Staff & Invigilation',
    description: 'Review faculty availability, invigilator assignments and examination duties.',
    tabs: [
      { id: 'directory', label: 'Faculty Directory', path: 'exam-staff-directory' },
      { id: 'invigilation', label: 'Invigilator Assignment', path: 'exam-invigilation' },
      { id: 'duties', label: 'Duty Schedule', path: 'exam-duty-schedule' },
    ],
  },
  'exam-day-operations': {
    title: 'Exam Day Operations',
    description: 'Coordinate attendance, session monitoring and incident records.',
    tabs: [
      { id: 'attendance', label: 'Attendance & Absentees', path: 'exam-attendance' },
      { id: 'monitoring', label: 'Exam Monitoring', path: 'exam-monitoring' },
      { id: 'incidents', label: 'Incidents & Malpractice', path: 'exam-incidents' },
    ],
  },
  'exam-evaluation-results': {
    title: 'Evaluation & Results',
    description: 'Review marks, examination results and available reports.',
    tabs: [
      { id: 'evaluation', label: 'Marks & Evaluation', path: 'exam-evaluation' },
      { id: 'results', label: 'Results Management', path: 'exam-results' },
      { id: 'reports', label: 'Reports & Export', path: 'exam-reports' },
    ],
  },
}

export function resolveExaminationWorkspace(screen) {
  const [workspaceKey, tabId] = routeTabs[screen] || []
  return workspaceKey ? { workspaceKey, tabId } : null
}

export default function ExaminationWorkspace({ workspaceKey, routeScreen }) {
  const workspace = workspaces[workspaceKey]
  const route = resolveExaminationWorkspace(routeScreen)
  const activeTab = workspace?.tabs.find(tab => tab.id === route?.tabId)?.id || workspace?.tabs[0]?.id
  const [calendarView, setCalendarView] = useState('calendar')
  if (!workspace) return null

  const renderTab = () => {
    if (workspaceKey === 'exam-management') return <UnifiedExamManagement key={`${workspaceKey}:${activeTab}`} embedded initialTab={activeTab} hideWorkspaceTabs hidePageHeader pageTitle={workspace.title} pageSubtitle={workspace.description} />
    if (workspaceKey === 'exam-scheduling') {
      if (activeTab === 'timetable') return <TimetableManagement />
      return <>
        <div className="exam-workspace__view-switch" role="group" aria-label="Calendar presentation">
          <button type="button" aria-pressed={calendarView === 'calendar'} onClick={() => setCalendarView('calendar')}>Calendar</button>
          <button type="button" aria-pressed={calendarView === 'schedule'} onClick={() => setCalendarView('schedule')}>Schedule Board</button>
        </div>
        {calendarView === 'calendar' ? <ExaminationCalendar /> : <UnifiedExamManagement key="schedule-board" embedded initialTab="schedule" hideWorkspaceTabs hidePageHeader pageTitle={workspace.title} pageSubtitle={workspace.description} />}
      </>
    }
    if (workspaceKey === 'exam-student-administration') return activeTab === 'mapping' ? <SubjectCourseMappingScreen /> : activeTab === 'registration' ? <ExamRegistrationScreen /> : <StudentExamRecordsScreen />
    if (workspaceKey === 'exam-staff-invigilation') return activeTab === 'directory' ? <ExamStaffDirectoryScreen /> : activeTab === 'invigilation' ? <InvigilationAssignmentScreen /> : <ExaminationDutyScheduleScreen />
    if (workspaceKey === 'exam-day-operations') return activeTab === 'attendance' ? <ExamAttendanceScreen /> : activeTab === 'monitoring' ? <ExamMonitoringScreen /> : <ExamIncidentsScreen />
    return activeTab === 'evaluation' ? <ExamEvaluationScreen /> : activeTab === 'results' ? <ExamResultsScreen /> : <ExamReportsScreen />
  }

  return <main className="exam-workspace">
    <header className="exam-workspace__heading">
      <div><p className="exam-dedicated__eyebrow">EXAMINATION MANAGEMENT</p><h1>{workspace.title}</h1><p>{workspace.description}</p></div>
    </header>
    <nav className="exam-workspace__tabs" role="tablist" aria-label={`${workspace.title} views`}>
      {workspace.tabs.map(tab => <Link key={tab.id} role="tab" aria-selected={activeTab === tab.id} to={`/staff-portal/${tab.path}`} className={activeTab === tab.id ? 'is-active' : ''}>{tab.label}</Link>)}
    </nav>
    <section className="exam-workspace__panel" role="tabpanel" aria-label={workspace.tabs.find(tab => tab.id === activeTab)?.label}>{renderTab()}</section>
  </main>
}
