export const facultyNavigation = [
  ['dashboard', 'Dashboard'],
  ['students', 'My Students'],
  ['subjects', 'My Subjects'],
  ['syllabus', 'Syllabus Library'],
  ['attendance', 'Student Attendance'],
  ['my-attendance', 'My Attendance'],
  ['marks', 'Marks Entry'],
  ['timetable', 'My Timetable'],
  ['assignments', 'Assignments'],
  ['library', 'Library'],
  ['announcements', 'Announcements'],
  ['materials', 'Study Materials'],
  ['leave', 'Leave Management'],
  ['meetings', 'Meetings & Events'],
  ['placements', 'Placement Coordination'],
  ['exams', 'Exams'],
  ['electives', 'Elective Approvals'],
  ['documents', 'Documents'],
  ['notifications', 'Notifications'],
  ['profile', 'My Profile'],
]

export const studentNavigation = [
  ['dashboard', 'Dashboard'],
  ['subjects', 'My Academics'],
  ['syllabus', 'Syllabus'],
  ['timetable', 'My Timetable'],
  ['assignments', 'Assignments'],
  ['exams', 'Examinations'],
  ['materials', 'Study Materials'],
  ['attendance', 'Attendance'],
  ['results', 'Grades & Reports'],
  ['notifications', 'Announcements'],
  ['fees', 'Fee Management'],
  ['library', 'Library'],
  ['profile', 'My Profile'],
  ['settings', 'Settings'],
]

export const portalHome = (role, isNonTeaching = false) => {
  if (isNonTeaching || role === 'staff') return '/staff-portal/dashboard'
  return role === 'faculty' ? '/faculty-portal/dashboard' : role === 'student' ? '/student-portal/dashboard' : '/dashboard'
}
// Visible teaching workspace entries; account actions remain in the navbar.
export const facultySidebarKeys = new Set(['dashboard', 'students', 'subjects', 'syllabus', 'attendance', 'my-attendance', 'assignments', 'marks', 'timetable', 'library', 'announcements', 'materials', 'leave', 'meetings', 'placements'])

export const facultySidebarIcons = Object.freeze({
  dashboard: { type: 'illustration', moduleId: 'dashboard' },
  students: { type: 'illustration', moduleId: 'students' },
  subjects: { type: 'illustration', moduleId: 'subjects' },
  syllabus: { type: 'illustration', moduleId: 'certificates' },
  attendance: { type: 'illustration', moduleId: 'workspace_attendance' },
  'my-attendance': { type: 'illustration', moduleId: 'faculty_attendance' },
  assignments: { type: 'illustration', moduleId: 'student_admissions' },
  marks: { type: 'illustration', moduleId: 'examinations' },
  timetable: { type: 'illustration', moduleId: 'academic_year_configuration' },
  library: { type: 'illustration', moduleId: 'library' },
  announcements: { type: 'illustration', moduleId: 'announcements' },
  materials: { type: 'illustration', moduleId: 'courses' },
  leave: { type: 'illustration', moduleId: 'timetable' },
  meetings: { type: 'illustration', moduleId: 'faculty_leaves' },
  placements: { type: 'illustration', moduleId: 'workspace_faculty' },
  exams: { type: 'icon', icon: 'file-pen-line', color: '#4f79bf' },
  electives: { type: 'icon', icon: 'medal', color: '#9265b4' },
  documents: { type: 'illustration', moduleId: 'workspace_academic_structure' },
  notifications: { type: 'icon', icon: 'bell', color: '#bf8037' },
  profile: { type: 'icon', icon: 'user-round', color: '#7c67b3' },
  fees: { type: 'illustration', moduleId: 'workspace_fees' },
  users: { type: 'icon', icon: 'contact-round', color: '#348db0' },
  messages: { type: 'icon', icon: 'message-square', color: '#4582b8' },
  settings: { type: 'icon', icon: 'settings', color: '#66758a' },
})
