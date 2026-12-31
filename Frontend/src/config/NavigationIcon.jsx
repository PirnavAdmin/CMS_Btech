import ModuleIcon from './ModuleIcon.jsx'
import dashboard from '../assets/inter-reference/dashboard.png'
import students from '../assets/inter-reference/total-students.png'
import faculty from '../assets/inter-reference/teaching-staff.png'
import attendance from '../assets/inter-reference/mark-attendance.png'
import fees from '../assets/inter-reference/fee-management.png'
import subjects from '../assets/inter-reference/subjects.png'
import timetable from '../assets/inter-reference/timetable.png'
import academicYearConfiguration from '../assets/inter-reference/academic-year-configuration.png'
import examinations from '../assets/inter-reference/create-exam.png'
import certificates from '../assets/inter-reference/certificates.png'
import announcements from '../assets/inter-reference/announcements.svg'
import sprite from '../assets/inter-reference/management-icons-sprite.png'
import libraryProfile from '../assets/inter-reference/library-profile.svg'
import librarySettings from '../assets/inter-reference/library-settings.svg'
import inventory from '../assets/inventory-sidebar-icon.png'
import transport from '../assets/transport-sidebar-icon.png'

// These are the actual active CMS Inter sidebar illustrations, not generated substitutes.
const pictures = { workspace_dashboard: dashboard, dashboard, students, workspace_students: students, student_profiles: students, workspace_faculty: faculty, faculty_directory: faculty, workspace_attendance: attendance, student_attendance: attendance, workspace_fees: fees, fee_management: fees, fee_structures: fees, workspace_subjects: subjects, subjects, timetable, academic_year_configuration: academicYearConfiguration, workspace_exams: examinations, examinations, certificates, workspace_certificates: certificates, announcements, inventory, workspace_inventory: inventory, transport, workspace_transport: transport, librarian_profile: libraryProfile, librarian_settings: librarySettings }

function TeachingFacultyNavIcon() {
  return (
    <svg className="faculty-teaching-nav-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true">
      <g className="faculty-teaching-cap">
        <path d="M3 8.5 12 4.5l9 4-9 4-9-4Z" fill="color-mix(in srgb, currentColor 14%, transparent)" />
        <path d="M7.5 10.6v3.1c0 1.2 2 2.3 4.5 2.3s4.5-1.1 4.5-2.3v-3.1" />
        <path className="faculty-teaching-tassel" d="M20.5 9v4.2" />
      </g>
      <g className="faculty-teaching-book">
        <path d="M4.5 18.5c2.2-.8 4.9-.5 7.5 1 2.6-1.5 5.3-1.8 7.5-1" />
        <path d="M12 19.5v-3.2" />
      </g>
    </svg>
  )
}

function NonTeachingStaffNavIcon() {
  return (
    <svg className="faculty-nonteaching-nav-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true">
      <path className="faculty-staff-handle" d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
      <rect className="faculty-staff-body" x="3.5" y="7" width="17" height="12.5" rx="2.5" fill="color-mix(in srgb, currentColor 12%, transparent)" />
      <path d="M3.5 12.2h17" />
      <rect className="faculty-staff-latch" x="10.4" y="10.6" width="3.2" height="3.2" rx="0.8" fill="currentColor" stroke="none" />
    </svg>
  )
}
const positions = {
  workspace_academic_structure: '100% 100%', academic_structure: '100% 100%',
  workspace_academic: '0% 0%', departments: '0% 0%',
  faculty_attendance: '50% 0%', faculty_leaves: '100% 0%', faculty_payroll: '0% 100%',
  student_admissions: '50% 100%', courses: '100% 100%',
  // Curriculum submodules use the same illustrated sidebar language as the
  // rest of the management navigation instead of falling back to plain icons.
  credits: '0% 100%', electives: '100% 100%',
  marks: '50% 0%', results: '50% 100%',
  administration: '100% 0%', user_access: '100% 0%', roles_permissions: '100% 100%',
  campus: '0% 0%', library: '0% 0%', meetings_events: '50% 0%', placement: '50% 100%',
  settings: '0% 100%', academic_settings: '0% 100%',
  // Admin navigation renders parent workspace IDs, so map those IDs too.
  workspace_administration: '100% 0%', workspace_campus: '0% 0%', workspace_settings: '0% 100%',
  workspace_student_fees: '50% 0%'
}
export default function NavigationIcon({ moduleId, icon }) {
  if (moduleId === 'faculty_teaching') return <TeachingFacultyNavIcon />
  if (moduleId === 'faculty_non_teaching') return <NonTeachingStaffNavIcon />
  if (pictures[moduleId]) return <img className="reference-nav-icon" src={pictures[moduleId]} alt="" aria-hidden="true" />
  if (positions[moduleId]) return <span className="reference-nav-icon reference-nav-icon--sprite" aria-hidden="true" style={{ backgroundImage: `url(${sprite})`, backgroundPosition: positions[moduleId] }} />
  return <ModuleIcon icon={icon} className={moduleId === 'syllabus_management' ? 'syllabus-management-nav-icon' : undefined} />
}

