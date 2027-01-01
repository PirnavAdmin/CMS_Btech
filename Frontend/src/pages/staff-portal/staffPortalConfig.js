import { getAuthStorage, getUserRoleDisplayName } from '../../auth/auth.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
import { FiActivity, FiBookOpen, FiCalendar, FiClipboard, FiPackage, FiUserCheck, FiUsers } from 'react-icons/fi'
import { isLabAssistantIdentity } from '../../auth/labAssistantRole.js'
import { resolveLocalStaffEmployee } from './staffLocalAttendanceService.js'
import { STAFF_NAVIGATION, LAB_ASSISTANT_NAVIGATION } from './StaffPortalLayout.jsx'
import { Award, BedDouble, BellRing, BookOpenCheck, BookMarked, BriefcaseBusiness, Building2, Bus, CalendarCheck, CalendarDays, ChartNoAxesCombined, ClipboardCheck, ClipboardList, DoorOpen, FileBarChart2, FileOutput, GraduationCap, IndianRupee, LibraryBig, LayoutDashboard, MapPin, MessageSquareText, Navigation, NotebookTabs, Package, Presentation, Send, ShieldCheck, Truck, UsersRound, UtensilsCrossed, WalletCards, Wrench } from 'lucide-react'

const designationGroups = [
  { match: /librarian/i, keys: ['library-management', 'book-inventory', 'book-issue-return', 'maintenance-requests'] },
  { match: /accountant|accounts/i, keys: ['student-accounts', 'staff-accounts', 'payroll', 'staff-claims', 'expenses', 'vendors', 'cashbook', 'reconciliation', 'tax-compliance', 'financial-statements', 'fee-reports', 'attendance-leave'] },
  { match: /system\s*administrator/i, keys: ['duty-roster', 'tasks', 'notices', 'meetings-events', 'system-management', 'network-monitoring', 'it-assets', 'maintenance-requests'] },
  { match: /network\s*(assistant|administrator)/i, keys: ['network-support', 'equipment-inventory', 'maintenance-requests'] },
]

const extraModules = {
  'library-management': ['Library Management', 'Library circulation and daily operations.'],
  'book-inventory': ['Book Inventory', 'Catalog and inventory assigned to your library.'],
  'book-issue-return': ['Book Issue & Return', 'Manage circulation tasks assigned to your account.'],
  'system-management': ['System Management', 'Systems assigned to your IT team.'],
  'network-monitoring': ['Network Monitoring', 'Network status and support activities.'],
  'it-assets': ['IT Asset Management', 'IT assets assigned to your department.'],
  'network-support': ['Network Support', 'Network support requests assigned to your team.'],
}
const icons = STAFF_NAVIGATION
const labAttendanceLeave = { ...STAFF_NAVIGATION[2], key: 'attendance-leave', label: 'Attendance & Leave',
  path: '/staff-portal/attendance-leave', desc: 'Review your attendance, balances and leave requests.' }
const labOperationKeys = new Set(['dashboard', 'duty-roster', ...LAB_ASSISTANT_NAVIGATION.slice(3).map(item => item.key)
  .filter(key => key !== 'documents' && key !== 'notices')])

// The login response may expose the lab role only in the JWT claims. Include
// the saved display role so Lab Assistant/Incharge accounts still get the lab
// workspace when designation fields are absent from the profile response.
export const isLabStaff = (identity = {}) => isLabAssistantIdentity(
  identity.designation,
  identity.assignedRole,
  identity.roleDisplayName,
  getUserRoleDisplayName(),
)
export const isAccountantStaff = identity => /accountant|accounts/i.test(`${identity?.designation || ''} ${identity?.assignedRole || ''} ${identity?.roleDisplayName || getUserRoleDisplayName() || ''}`)
export const isHodStaff = identity => /\bHOD\b|head\s+of\s+department|department\s+head/i.test(`${identity?.designation || ''} ${identity?.assignedRole || ''} ${identity?.roleDisplayName || getUserRoleDisplayName() || ''}`)

export const HOD_NAVIGATION = [
  { ...STAFF_NAVIGATION[0], label: 'Department Overview', icon: LayoutDashboard, iconModule: 'dashboard', desc: 'Department activity, faculty updates and Admin follow-ups.' },
  { key: 'hod-faculty-hub', label: 'Faculty', path: '/staff-portal/hod-faculty-hub', icon: UsersRound, iconModule: 'faculty_directory', tone: 'teal', desc: 'Faculty coordination, workload, reviews and communications.' },
  { key: 'hod-electives', label: 'Electives', path: '/staff-portal/hod-electives', icon: NotebookTabs, iconModule: 'electives', tone: 'purple', desc: 'Elective proposal, Principal approval, student preferences and allocation.' },
  { key: 'hod-dept-attendance', label: 'Department Attendance', path: '/staff-portal/hod-dept-attendance', icon: CalendarCheck, iconModule: 'student_attendance', tone: 'green', desc: 'Monitor class attendance submissions and student shortages.' },
  { key: 'hod-exam-coordination', label: 'Exam Coordination', path: '/staff-portal/hod-exam-coordination', icon: Presentation, iconModule: 'examinations', tone: 'pink', desc: 'Coordinate department exam readiness, schedules and duties.' },
  { key: 'hod-academics', label: 'Academic Review', path: '/staff-portal/hod-academics', icon: BookOpenCheck, iconModule: 'workspace_academic', tone: 'purple', desc: 'Review syllabus coverage, lesson plans and assessment readiness.' },
  { key: 'hod-admin', label: 'Reports to Admin', path: '/staff-portal/hod-admin', icon: Send, iconModule: 'administration', tone: 'orange', desc: 'Monitor department students across sub-branches, academic progress, credits and backlogs for Admin.' },
  { key: 'hod-inventory', label: 'Department Inventory', path: '/staff-portal/hod-inventory', icon: Package, iconModule: 'inventory', tone: 'orange', desc: 'Department stationery stock, issued supplies, assigned assets and supply requests to Admin.' },
  { key: 'hod-attendance', label: 'Student Attendance', path: '/staff-portal/hod-attendance', icon: CalendarCheck, iconModule: 'student_attendance', tone: 'green', desc: 'Review student attendance by department subject and section.' },
  { ...STAFF_NAVIGATION[2], icon: CalendarCheck, iconModule: 'faculty_attendance', label: 'My Attendance', desc: 'Review your own attendance and monthly records.' },
  { key: 'hod-subjects', label: 'My Subjects', path: '/staff-portal/hod-subjects', icon: NotebookTabs, iconModule: 'subjects', tone: 'purple', desc: 'Review the subjects and sections assigned to your department.' },
  { key: 'hod-syllabus', label: 'Syllabus Library', path: '/staff-portal/hod-syllabus', icon: BookMarked, iconModule: 'syllabus_management', iconName: 'book-open-check', tone: 'blue', desc: 'Track syllabus coverage and teaching materials.' },
  { key: 'hod-marks', label: 'Marks Entry', path: '/staff-portal/hod-marks', icon: ClipboardCheck, iconModule: 'marks', tone: 'orange', desc: 'Review internal assessment submissions from faculty.' },
  { key: 'hod-exams', label: 'Exams', path: '/staff-portal/hod-exams', icon: Presentation, iconModule: 'examinations', tone: 'pink', desc: 'Department examination schedule and readiness.' },
  { key: 'hod-timetable', label: 'My Timetable', path: '/staff-portal/hod-timetable', icon: CalendarDays, iconModule: 'timetable', tone: 'teal', desc: 'Department teaching and class schedule.' },
  { key: 'hod-assignments', label: 'Assignments', path: '/staff-portal/hod-assignments', icon: ClipboardList, iconModule: 'student_admissions', tone: 'orange', desc: 'Assignment activity and faculty submissions.' },
  { key: 'hod-library', label: 'Library', path: '/staff-portal/hod-library', icon: LibraryBig, iconModule: 'library', tone: 'blue', desc: 'Academic books and department references.' },
  { key: 'canteen', label: 'Campus Canteen', path: '/staff-portal/canteen', icon: UtensilsCrossed, iconModule: 'canteen_management', tone: 'green', desc: 'Browse the campus menu, place orders and manage your canteen wallet.' },
  { key: 'hod-announcements', label: 'Announcements', path: '/staff-portal/hod-announcements', icon: BellRing, iconModule: 'announcements', tone: 'gold', desc: 'Department announcements and institutional notices.' },
  { key: 'hod-materials', label: 'Study Materials', path: '/staff-portal/hod-materials', icon: BookOpenCheck, iconModule: 'courses', tone: 'purple', desc: 'Teaching and study materials shared with students.' },
  { ...STAFF_NAVIGATION[3], icon: CalendarDays, iconModule: 'faculty_leaves', desc: 'Review your leave balance and requests.' },
  { key: 'hod-payslips', label: 'My Payslips', path: '/staff-portal/hod-payslips', icon: WalletCards, iconModule: 'faculty_payroll', tone: 'green', desc: 'View your salary records and payslips.' },
  { ...STAFF_NAVIGATION[8], iconModule: 'meetings_events', label: 'Meetings & Events', desc: 'Department meetings, academic events and schedules.' },
  { ...STAFF_NAVIGATION[1], icon: ClipboardCheck, iconModule: 'my_profile', iconName: 'user-round', label: 'My Profile' },
]

export const isExaminationHead = identity => /examination\s*(head|controller|officer)|controller\s*of\s*examinations/i.test(`${identity?.designation || ''} ${identity?.assignedRole || ''}`)
export const isPlacementStaff = identity => /training\s*(?:and|&)\s*placement|placement\s*(coordinator|officer|head|incharge|cell)|(?:^|[_\s-])t\s*&\s*p(?:[_\s-]|$)|\btpo\b/i.test(
  `${identity?.designation || ''} ${identity?.assignedRole || ''} ${identity?.roleDisplayName || getUserRoleDisplayName() || ''}`,
)

export const PLACEMENT_COORDINATOR_NAVIGATION = [
  { ...STAFF_NAVIGATION[0], label: 'Placement Dashboard', icon: LayoutDashboard, section: 'PLACEMENT CELL', desc: 'Campus recruitment overview, active drives, offers and package insights.' },
  { key: 'placement-drives', label: 'Recruitment Drives', path: '/staff-portal/placement-drives', icon: BriefcaseBusiness, tone: 'teal', section: 'PLACEMENT CELL', desc: 'Create drives, configure eligibility rules and evaluate student eligibility.' },
  { key: 'placement-training-resources', label: 'Training & Resources', path: '/staff-portal/placement-training-resources', icon: BookMarked, tone: 'purple', section: 'PLACEMENT CELL', desc: 'Manage company question papers and student placement materials.' },
  { key: 'placement-companies', label: 'Partner Companies', path: '/staff-portal/placement-companies', icon: Building2, tone: 'blue', section: 'PLACEMENT CELL', desc: 'Manage recruiting companies, HR contacts and hiring status.' },
  { key: 'placement-applications', label: 'Student Applications', path: '/staff-portal/placement-applications', icon: ClipboardList, tone: 'purple', section: 'PLACEMENT CELL', desc: 'Review applications, shortlist candidates and track eligibility.' },
  { key: 'placement-interviews', label: 'Interview Schedule', path: '/staff-portal/placement-interviews', icon: CalendarCheck, tone: 'orange', section: 'PLACEMENT CELL', desc: 'Schedule Aptitude, Technical and HR rounds and record results.' },
  { key: 'placement-offers', label: 'Offers & Selections', path: '/staff-portal/placement-offers', icon: Award, tone: 'green', section: 'PLACEMENT CELL', desc: 'Finalize selections, issue offer letters and confirm joining.' },
  { key: 'placement-reports', label: 'Placement Reports', path: '/staff-portal/placement-reports', icon: FileBarChart2, tone: 'gold', section: 'PLACEMENT CELL', desc: 'Company-wise, branch-wise and drive-wise placement analytics.' },
  { key: 'placement-inventory', label: 'Placement Inventory', path: '/staff-portal/placement-inventory', icon: Package, tone: 'teal', section: 'PLACEMENT CELL', desc: 'Interview kits, stationery, placement cell equipment and supply requests to Admin.' },
  { ...STAFF_NAVIGATION[1], icon: ClipboardCheck, label: 'My Profile', section: 'MY WORKSPACE' },
  { ...STAFF_NAVIGATION[2], icon: CalendarCheck, label: 'My Attendance', section: 'MY WORKSPACE' },
  { ...STAFF_NAVIGATION[3], icon: CalendarDays, section: 'MY WORKSPACE' },
  { ...STAFF_NAVIGATION[6], section: 'MY WORKSPACE' },
  { ...STAFF_NAVIGATION[7], label: 'Meetings & Events', section: 'MY WORKSPACE' },
]
export const isPlacementCoordinator = isPlacementStaff

export const isHostelHead = identity => /hostel\s*(?:management\s*)?(?:head|chief|warden|superintendent|manager|incharge|officer|admin|coordinator)|chief\s*warden|\bwarden\b/i.test(
  `${identity?.designation || ''} ${identity?.assignedRole || ''} ${identity?.roleDisplayName || getUserRoleDisplayName() || ''}`,
)

export const HOSTEL_HEAD_NAVIGATION = [
  { ...STAFF_NAVIGATION[0], label: 'Dashboard', icon: LayoutDashboard, tone: 'blue', section: 'OVERVIEW', desc: 'Hostel occupancy, fee recovery, outpasses, complaints and daily operations.' },
  { key: 'hostel-blocks', label: 'Hostel Blocks', path: '/staff-portal/hostel-blocks', icon: Building2, tone: 'blue', section: 'HOSTELS & ROOMS', desc: 'Manage boys and girls hostel buildings, wardens, tariffs and facilities.' },
  { key: 'hostel-rooms', label: 'Rooms & Bed Matrix', path: '/staff-portal/hostel-rooms', icon: BedDouble, tone: 'teal', section: 'HOSTELS & ROOMS', desc: 'Visual bed-level availability across every hostel block and floor.' },
  { key: 'hostel-residents', label: 'Residents Directory', path: '/staff-portal/hostel-residents', icon: UsersRound, tone: 'purple', section: 'RESIDENTS', desc: 'Resident profiles, guardians, mess plans, fees and check-out.' },
  { key: 'hostel-allocations', label: 'Room Allocations', path: '/staff-portal/hostel-allocations', icon: ClipboardCheck, tone: 'blue', section: 'RESIDENTS', desc: 'Approve room applications and assign vacant beds live.' },
  { key: 'hostel-attendance', label: 'Night Roll Call', path: '/staff-portal/hostel-attendance', icon: CalendarCheck, tone: 'green', section: 'DAILY OPERATIONS', desc: 'Daily hostel attendance register by block and date.' },
  { key: 'hostel-outpasses', label: 'Outpass & Gate Log', path: '/staff-portal/hostel-outpasses', icon: DoorOpen, tone: 'orange', section: 'DAILY OPERATIONS', desc: 'Approve day-out and home outpasses with live gate exit/return times.' },
  { key: 'hostel-visitors', label: 'Visitors Log', path: '/staff-portal/hostel-visitors', icon: ShieldCheck, tone: 'teal', section: 'DAILY OPERATIONS', desc: 'Parent and authorized guest check-in/check-out register.' },
  { key: 'hostel-mess', label: 'Mess Management', path: '/staff-portal/hostel-mess', icon: UtensilsCrossed, tone: 'purple', section: 'MESS & FACILITIES', desc: 'Weekly dining menu planner, meal counts and mess rebate claims.' },
  { key: 'hostel-complaints', label: 'Maintenance & Issues', path: '/staff-portal/hostel-complaints', icon: Wrench, tone: 'pink', section: 'MESS & FACILITIES', desc: 'Track electrical, plumbing, Wi-Fi and housekeeping complaints.' },
  { key: 'hostel-fees', label: 'Hostel & Mess Fees', path: '/staff-portal/hostel-fees', icon: IndianRupee, tone: 'green', section: 'FEES & SAFETY', desc: 'Semester hostel fee ledger, dues tracking and payment receipts.' },
  { key: 'hostel-notices', label: 'Notices & Rules', path: '/staff-portal/hostel-notices', icon: BellRing, tone: 'gold', section: 'FEES & SAFETY', desc: 'Hostel circulars, curfew timings and emergency helplines.' },
  { key: 'hostel-reports', label: 'Reports & Analytics', path: '/staff-portal/hostel-reports', icon: FileBarChart2, tone: 'blue', section: 'REPORTS', desc: 'Block occupancy, fee collection, SLA summaries and CSV exports.' },
  { ...STAFF_NAVIGATION[1], icon: ClipboardList, tone: 'purple', label: 'My Profile', section: 'MY ACCOUNT' },
  { ...STAFF_NAVIGATION[2], icon: CalendarCheck, tone: 'green', label: 'My Attendance', section: 'MY ACCOUNT' },
  { ...STAFF_NAVIGATION[3], icon: CalendarDays, tone: 'orange', label: 'Leave Management', section: 'MY ACCOUNT' },
]

export const isTransportManager = identity => /transport\s*(?:management\s*)?(?:manager|head|incharge|officer|coordinator|supervisor|admin)/i.test(
  `${identity?.designation || ''} ${identity?.assignedRole || ''} ${identity?.roleDisplayName || getUserRoleDisplayName() || ''}`,
)

export const TRANSPORT_MANAGER_NAVIGATION = [
  { ...STAFF_NAVIGATION[0], label: 'Transport Dashboard', icon: LayoutDashboard, tone: 'blue', section: 'OVERVIEW', desc: 'Fleet KPIs, active vehicle deployments, and transport fee summary.' },
  { key: 'transport-routes', label: 'Routes & Stops', path: '/staff-portal/transport-routes', icon: MapPin, tone: 'teal', section: 'TRANSPORT SETUP', desc: 'Manage bus routes, distance slabs, and pickup/drop stops.' },
  { key: 'transport-vehicles', label: 'Vehicles', path: '/staff-portal/transport-vehicles', icon: Bus, tone: 'blue', section: 'TRANSPORT SETUP', desc: 'Manage campus buses, seating capacity, and compliance dates.' },
  { key: 'transport-drivers', label: 'Drivers & Attendants', path: '/staff-portal/transport-drivers', icon: UsersRound, tone: 'purple', section: 'TRANSPORT SETUP', desc: 'Sync drivers and bus attendants from the staff directory.' },
  { key: 'transport-assignments', label: 'Vehicle Assignments', path: '/staff-portal/transport-assignments', icon: Truck, tone: 'orange', section: 'TRANSPORT OPERATIONS', desc: 'Deploy vehicles, drivers, and attendants onto active routes.' },
  { key: 'transport-students', label: 'Student Pass & Fees', path: '/staff-portal/transport-students', icon: IndianRupee, tone: 'green', section: 'TRANSPORT OPERATIONS', desc: 'Allocate student passes, generate period fees, and print bus passes.' },
  { key: 'transport-trips', label: 'Daily Trips & Attendance', path: '/staff-portal/transport-trips', icon: CalendarCheck, tone: 'teal', section: 'TRANSPORT OPERATIONS', desc: 'Schedule morning/evening trips and track student boarding attendance.' },
  { key: 'transport-maintenance', label: 'Maintenance Logs', path: '/staff-portal/transport-maintenance', icon: Wrench, tone: 'pink', section: 'TRANSPORT OPERATIONS', desc: 'Track bus servicing, repair costs, and service due alerts.' },
  { key: 'transport-reports', label: 'Reports & Live GPS', path: '/staff-portal/transport-reports', icon: Navigation, tone: 'gold', section: 'REPORTS & TRACKING', desc: 'Seat occupancy, cost reports, live GPS map, and SignalR alerts.' },
  { ...STAFF_NAVIGATION[1], icon: ClipboardList, tone: 'purple', label: 'My Profile', section: 'MY ACCOUNT' },
  { ...STAFF_NAVIGATION[2], icon: CalendarCheck, tone: 'green', label: 'My Attendance', section: 'MY ACCOUNT' },
  { ...STAFF_NAVIGATION[3], icon: CalendarDays, tone: 'orange', label: 'Leave Management', section: 'MY ACCOUNT' },
  { ...STAFF_NAVIGATION[9], label: 'My Documents', section: 'MY ACCOUNT' },
]

export function getStaffEmployeeIdentity() {
  const storage = getAuthStorage()
  const read = key => storage?.getItem(key)?.trim() || ''
  const departmentId = read('btech-user-department-id')
  const designationId = read('btech-user-designation-id')
  const catalog = (key, parse) => { try { return parse(JSON.parse(storage?.getItem(key) || '[]')) } catch { return [] } }
  const departments = catalog('pirnav_staff_departments_cache_v1', value => Array.isArray(value) ? value : [])
  const designations = catalog('pirnav_erp_rbac_designations_clean_v1', value => Array.isArray(value) ? value : [])
  const departmentRecord = departments.find(row => String(row.id ?? row.departmentId) === departmentId)
  const designationRecord = designations.find(row => String(row.id ?? row.designationId) === designationId)
  const departmentName = read('btech-user-department') || departmentRecord?.name || departmentRecord?.departmentName || ''
  const designationName = read('btech-user-designation') || designationRecord?.title || designationRecord?.name || read('btech-user-assigned-role')
  let permissions = null
  if (!isPortalPreview()) {
    try { permissions = JSON.parse(read('btech-user-permissions') || 'null') } catch { permissions = null }
  }
  const resolved = resolveLocalStaffEmployee({
    employeeId: read('btech-employee-id') || read('btech-employee-user-id'), userId: read('btech-user-id'), email: read('btech-user-email'),
    name: read('btech-user-name'), designation: designationName,
    departmentId, department: departmentName, designationId,
    joiningDate: read('btech-user-joining-date'),
  })
  return {
    ...resolved,
    employeeId: read('btech-employee-id') || read('btech-employee-user-id'),
    userId: read('btech-user-id'), email: read('btech-user-email'), name: read('btech-user-name'),
    departmentId, department: departmentName || resolved.department || '',
    designationId: designationId || resolved.designationId || '', designation: designationName || resolved.designation || '',
    assignedRole: read('btech-user-assigned-role'),
    joiningDate: read('btech-user-joining-date') || resolved.joiningDate || '', permissions,
  }
}

export function getStaffPortalNavigation(identity = getStaffEmployeeIdentity(), canViewExamManagement = false, canViewPlacement = false) {
  canViewPlacement = canViewPlacement || isPlacementCoordinator(identity)
  const labStaff = isLabStaff(identity)
  if (labStaff) {
    const permissions = identity.permissions
    if (!Array.isArray(permissions) || !permissions.length) return LAB_ASSISTANT_NAVIGATION
    const allowed = new Set(permissions
      .filter(item => item?.view !== false && item?.canView !== false)
      .map(item => typeof item === 'string' ? item : item?.moduleKey || item?.module || item?.key).filter(Boolean))
    const filtered = LAB_ASSISTANT_NAVIGATION.filter(item => item.key === 'dashboard'
      || allowed.has(item.key) || allowed.has(item.permissionKey) || allowed.has(item.path) || allowed.has(item.label)
      || item.key === 'laboratory-operations' && (allowed.has('practical-support') || allowed.has('safety-inspection')
        || allowed.has('/staff-portal/practical-support') || allowed.has('/staff-portal/safety-inspection'))
      || item.key === 'attendance-leave' && (allowed.has('my-attendance') || allowed.has('leave') || allowed.has('faculty_attendance') || allowed.has('faculty_leaves'))
      || allowed.has('lab_operations') && labOperationKeys.has(item.key))
    const legacySections = ['practical-support', 'safety-inspection'].filter(key => allowed.has(key)
      || allowed.has(`/staff-portal/${key}`))
    const hasUnifiedGrant = allowed.has('laboratory-operations') || allowed.has('/staff-portal/laboratory-operations') || allowed.has('lab_operations')
    return filtered.map(item => item.key === 'laboratory-operations' && legacySections.length && !hasUnifiedGrant
      ? { ...item, availableSections: legacySections }
      : item)
  }
  if (isHodStaff(identity)) return HOD_NAVIGATION
  if (isHostelHead(identity)) return HOSTEL_HEAD_NAVIGATION
  if (isPlacementStaff(identity)) return PLACEMENT_COORDINATOR_NAVIGATION
  if (isTransportManager(identity)) return TRANSPORT_MANAGER_NAVIGATION
  // Identity determines navigation presentation for the role; route boundaries
  // continue to enforce the backend effective-access response.
  const examinationHead = isExaminationHead(identity) || canViewExamManagement
  const group = labStaff
    ? { keys: LAB_ASSISTANT_NAVIGATION.slice(3).map(item => item.key) }
    : isAccountantStaff(identity)
      ? designationGroups.find(item => item.match.test('Accountant'))
      : designationGroups.find(item => item.match.test(`${identity.designation || ''} ${identity.assignedRole || ''}`))
  const common = labStaff ? [STAFF_NAVIGATION[0], STAFF_NAVIGATION[1], labAttendanceLeave]
    : isAccountantStaff(identity) ? STAFF_NAVIGATION.slice(0, 2)
      : group?.keys?.includes('attendance-leave') ? STAFF_NAVIGATION.slice(0, 2) : STAFF_NAVIGATION.slice(0, 4)
  const keys = new Set(group?.keys || ['tasks', 'notices', 'meetings-events', 'documents'])
  let items = [...common, ...STAFF_NAVIGATION.filter(item => keys.has(item.key))]
  if (examinationHead) {
    items = [
      { ...STAFF_NAVIGATION.find(item => item.key === 'dashboard'), section: 'OVERVIEW' },
      { key: 'exam-management', label: 'Exam Management', path: '/staff-portal/exam-management', icon: FiBookOpen, tone: 'blue', section: 'EXAMINATION WORKSPACES', desc: 'Examination overview, records, halls and seating.' },
      { key: 'exam-scheduling', label: 'Exam Scheduling', path: '/staff-portal/exam-scheduling', icon: FiCalendar, tone: 'teal', section: 'EXAMINATION WORKSPACES', desc: 'Examination calendar and timetable.' },
      { key: 'exam-student-administration', label: 'Student Exam Administration', path: '/staff-portal/exam-student-administration', icon: FiClipboard, tone: 'purple', section: 'EXAMINATION WORKSPACES', desc: 'Subject mapping, eligibility and student records.' },
      { key: 'exam-staff-invigilation', label: 'Staff & Invigilation', path: '/staff-portal/exam-staff-invigilation', icon: FiUsers, tone: 'orange', section: 'EXAMINATION WORKSPACES', desc: 'Staff directory, invigilators and duty schedule.' },
      { key: 'exam-day-operations', label: 'Exam Day Operations', path: '/staff-portal/exam-day-operations', icon: FiActivity, tone: 'green', section: 'EXAMINATION WORKSPACES', desc: 'Attendance, monitoring and incident records.' },
      { key: 'exam-evaluation-results', label: 'Evaluation & Results', path: '/staff-portal/exam-evaluation-results', icon: FiUserCheck, tone: 'gold', section: 'EXAMINATION WORKSPACES', desc: 'Marks, results and examination reports.' },
      { key: 'examination-inventory', label: 'Exam Inventory & Supplies', path: '/staff-portal/examination-inventory', icon: FiPackage, tone: 'teal', section: 'EXAMINATION WORKSPACES', desc: 'Answer booklets, OMR sheets, envelopes, exam equipment and supply requests to Admin.' },
      ...STAFF_NAVIGATION
        .filter(item => ['my-profile', 'my-attendance', 'leave', 'duty-roster', 'tasks', 'notices', 'meetings-events', 'documents'].includes(item.key))
        .map(item => ({ ...item, section: 'STAFF WORKSPACE' })),
    ].filter(Boolean)
  }
  if (!examinationHead) {
    for (const key of keys) {
      if (items.some(item => item.key === key)) continue
      const [label, desc] = extraModules[key] || [key.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), 'Department workspace and assigned responsibilities.']
      const base = icons.find(item => item.key === (key.includes('maintenance') ? 'tasks' : key.includes('inventory') || key.includes('assets') ? 'documents' : 'tasks'))
      items.push({ ...base, key, label, desc, path: `/staff-portal/${key}` })
    }
  }
  items = [...new Map(items.map(item => [item.key, item])).values()]
  if (canViewPlacement) items.push({
    key: 'placement-coordinator', label: 'Placement Coordinator', path: '/placement-coordinator/dashboard',
    icon: icons.find(item => item.key === 'tasks')?.icon, tone: 'blue',
    desc: 'Students, companies, placement drives and outcomes.', section: 'PLACEMENT',
  })
  const permissions = identity.permissions
  if (Array.isArray(permissions) && permissions.length) {
    const allowed = new Set(permissions
      .filter(item => item?.view !== false && item?.canView !== false)
      .map(item => typeof item === 'string' ? item : item?.moduleKey || item?.module || item?.key).filter(Boolean))
    items = items.filter(item => item.key === 'dashboard' || item.key === 'my-payroll' && allowed.has(item.key) || allowed.has(item.key) || allowed.has(item.permissionKey) || allowed.has(item.path) || allowed.has(item.label)
      || (isAccountantStaff(identity) && keys.includes(item.key) && (
        item.key === 'attendance-leave' ? allowed.has('faculty_attendance') || allowed.has('faculty_leaves') :
        item.key === 'payroll' ? allowed.has('faculty_payroll') :
        allowed.has('fees') || (item.key === 'staff-accounts' && allowed.has('faculty_payroll'))))
      || (item.key === 'my-attendance' && allowed.has('faculty_attendance'))
      || (item.key === 'leave' && allowed.has('faculty_leaves'))
      || (labStaff && allowed.has('lab_operations') && labOperationKeys.has(item.key))
      || (item.key === 'exam-management' && canViewExamManagement)
      || (item.key === 'placement-coordinator' && canViewPlacement)
      || (examinationHead && ['my-profile', 'my-attendance', 'leave', 'duty-roster', 'tasks', 'notices', 'meetings-events', 'documents', 'examination-inventory'].includes(item.key))
      || (examinationHead && item.key.startsWith('exam-')))
  }
  if (isAccountantStaff(identity)) {
    const sections = { dashboard: 'Overview', 'my-profile': 'Overview', 'student-accounts': 'Student finance', 'staff-accounts': 'Staff finance', payroll: 'Staff finance', 'staff-claims': 'Staff finance', expenses: 'Accounts & payables', vendors: 'Accounts & payables', cashbook: 'Funds & treasury', reconciliation: 'Funds & treasury', 'tax-compliance': 'Compliance & reporting', 'financial-statements': 'Compliance & reporting', 'fee-reports': 'Compliance & reporting', 'attendance-leave': 'Staff & administration' }
    return items.map(item => ({ ...item, group: sections[item.key] || 'Reports & records' }))
  }
  return items
}
