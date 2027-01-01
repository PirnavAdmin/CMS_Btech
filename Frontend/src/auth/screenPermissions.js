import { findModuleForPath } from '../config/moduleRegistry.js'
import { hasModuleAction } from './collegeAuthorization.js'
const key = value => String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
const granted = value => value === true || value === 1 || value === 'true' || value === '1'

// Staff keep their employee shell. Faculty and student portal screens follow
// their assigned module permissions.
const workspaceScreens = {
  faculty: ['dashboard', 'students', 'subjects', 'syllabus', 'attendance', 'my-attendance', 'assignments', 'marks', 'timetable', 'library', 'announcements', 'materials', 'leave', 'payslips', 'events', 'meetings', 'exams', 'notifications', 'profile'],
  student: ['dashboard', 'profile', 'subjects', 'electives', 'syllabus', 'attendance', 'results', 'timetable', 'materials', 'fees', 'notifications', 'assignments', 'exams', 'library', 'messages', 'settings', 'placements', 'placement-training-resources', 'transport'],
  staff: ['dashboard', 'profile', 'my-profile', 'attendance', 'my-attendance', 'leave', 'duty-roster', 'tasks', 'notices', 'notifications', 'meetings-events', 'documents', 'payroll', 'my-payroll', 'my-laboratories', 'lab-timetable', 'equipment-inventory', 'maintenance-requests', 'stock-management', 'practical-support', 'safety-inspection', 'laboratory-operations', 'hod-inventory', 'examination-inventory', 'placement-inventory', 'hostel-blocks', 'hostel-rooms', 'hostel-residents', 'hostel-allocations', 'hostel-attendance', 'hostel-outpasses', 'hostel-visitors', 'hostel-mess', 'hostel-complaints', 'hostel-fees', 'hostel-notices', 'hostel-reports', 'student-accounts', 'staff-accounts', 'fee-collection', 'pending-fees', 'payment-receipts', 'student-ledger', 'fee-structures', 'payment-plans', 'scholarships', 'refunds', 'expenses', 'procurement', 'vendors', 'staff-claims', 'budgets', 'general-ledger', 'trial-balance', 'funds-grants', 'utilization-certificates', 'cashbook', 'investments', 'reconciliation', 'tax-compliance', 'financial-statements', 'income-expenditure', 'balance-sheet', 'cash-flow', 'audit-findings', 'asset-register', 'fee-reports', 'attendance-leave', 'transport-duty'],
}

export function isPersonalWorkspace(path, role) {
  if (role !== 'faculty' && role !== 'staff') return false
  const match = path.match(/^\/(faculty|student|staff)-portal(?:\/([^/]+))?\/?$/)
  return Boolean(match && match[1] === role && workspaceScreens[role]?.includes(match[2] || 'dashboard'))
}

export function requireAssignedPermissions(rows, roles) {
  const assigned = new Set(roles.map(key))
  const matches = rows.filter(row => [row.roleCode, row.RoleCode, row.code, row.roleName, row.RoleName, row.name].some(value => value && assigned.has(key(value))) && ![false, 0, '0', 'Inactive'].includes(row.status ?? row.Status ?? row.isActive ?? row.IsActive))
  if (!matches.length) throw new Error('No active role configuration matches your login roles. Ask your administrator to check your role assignment.')
  for (const row of matches) {
    let permissions = row.permissions ?? row.Permissions
    if (typeof permissions === 'string') {
      try { permissions = JSON.parse(permissions) } catch { throw new Error('Your assigned role has an invalid permissions configuration. Contact your administrator.') }
    }
    if (!permissions || typeof permissions !== 'object' || Array.isArray(permissions)) throw new Error('The role service did not return screen permissions for your assigned role. Contact your administrator.')
  }
  const permissions = assignedPermissions(rows, roles)
  if (!Object.values(permissions).some(actions => actions.view === true)) {
    const names = matches.map(row => row.roleCode || row.RoleCode || row.code || row.roleName || row.name).join(', ')
    throw new Error(`Your active role (${names}) has no enabled screen permissions. Ask your administrator to enable the required screens for this role, then retry.`)
  }
  return permissions
}

export function assignedPermissions(rows, roles) {
  const assigned = new Set(roles.map(key))
  const result = {}
  for (const row of rows) {
    if (![row.roleCode, row.RoleCode, row.code, row.roleName, row.RoleName, row.name].some(value => assigned.has(key(value)))) continue
    if ([false, 0, '0', 'Inactive'].includes(row.status ?? row.Status ?? row.isActive ?? row.IsActive)) continue
    let permissions = row.permissions ?? row.Permissions ?? {}
    if (typeof permissions === 'string') {
      try { permissions = JSON.parse(permissions) } catch { continue }
    }
    for (const [module, actions] of Object.entries(permissions || {})) {
      result[module] ||= {}
      for (const action of ['view', 'create', 'edit', 'delete', 'export']) {
        result[module][action] ||= granted(actions?.view) && granted(actions?.[action])
      }
    }
  }
  return result
}

const portalModules = {
  'hod-marks': 'marks',
  dashboard: 'dashboard',
  profile: 'my_profile',
  notifications: 'notifications',
  announcements: 'notifications',
  students: 'student_profiles',
  subjects: 'subjects',
  electives: 'electives',
  syllabus: 'syllabus_management',
  attendance: 'student_attendance',
  'my-attendance': 'faculty_attendance',
  'my-payroll': 'faculty_payroll',
  marks: 'marks',
  results: 'results',
  timetable: 'timetable',
  materials: 'materials',
  assignments: 'materials',
  exams: 'examinations',
  'exam-management': 'examinations',
  'exam-scheduling': 'examinations',
  'exam-student-administration': 'examinations',
  'exam-staff-invigilation': 'examinations',
  'exam-day-operations': 'examinations',
  'exam-evaluation-results': 'examinations',
  'exam-examinations': 'examinations',
  'exam-calendar': 'examinations',
  'exam-timetable': 'examinations',
  'exam-subject-mapping': 'examinations',
  'exam-registration': 'examinations',
  'exam-student-records': 'examinations',
  'exam-halls': 'examinations',
  'exam-seating': 'examinations',
  'exam-staff-directory': 'examinations',
  'exam-invigilation': 'examinations',
  'exam-duty-schedule': 'examinations',
  'exam-attendance': 'examinations',
  'exam-monitoring': 'examinations',
  'exam-incidents': 'examinations',
  'exam-evaluation': 'examinations',
  'exam-results': 'examinations',
  'exam-reports': 'examinations',
  library: 'library',
  events: 'meetings_events',
  meetings: 'meetings_events',
  documents: 'my_profile',
  leave: 'faculty_leaves',
  payslips: 'faculty_payroll',
  fees: 'fees',
  placements: 'placement',
  'placement-training-resources': 'placement',
  'placement-drives': 'placement',
  'placement-companies': 'placement',
  'placement-applications': 'placement',
  'placement-interviews': 'placement',
  'placement-offers': 'placement',
  'placement-reports': 'placement',
  transport: 'transport',
  'transport-duty': 'transport',
  'transport-routes': 'transport',
  'transport-vehicles': 'transport',
  'transport-drivers': 'transport',
  'transport-assignments': 'transport',
  'transport-students': 'transport',
  'transport-trips': 'transport',
  'transport-maintenance': 'transport',
  'transport-reports': 'transport',
  settings: 'academic_settings',
}
export const additionalScreens = [
  ['/subject-management', 'Subject Management'], ['/timetable', 'Timetable Management'], ['/student-management/profiles', 'Student Profiles'], ['/student-management/attendance', 'Student Attendance'], ['/marks-management/marks-entry', 'Marks Management'], ['/faculty/leave-management', 'Faculty Leave Management'],
  ['/college-institution-management', 'Colleges'], ['/academic-year-management', 'Academic Years'], ['/department-management', 'Departments'], ['/courses', 'Courses'], ['/branches', 'Branches'], ['/semester-management', 'Semesters'], ['/section-management', 'Sections'], ['/rooms-management', 'Rooms & Classrooms'],
  ['/faculty', 'Faculty Directory'], ['/faculty/attendance', 'Faculty Attendance'], ['/faculty/payroll', 'Faculty Payroll'], ['/student-management/admissions', 'Student Admissions'], ['/student-management/promotions', 'Student Promotions'], ['/credits-management', 'Credits'], ['/elective-management', 'Electives'], ['/examination-setup', 'Exam Management'], ['/results', 'Grades & Results'], ['/fees', 'Fee Management'], ['/library', 'Library'], ['/meetings-events', 'Meetings / Events'], ['/placement', 'Placement'], ['/transport', 'Transport Management'], ['/inventory', 'Inventory Management'], ['/roles-designations', 'Permissions'], ['/demo-requests', 'Demo Requests'], ['/subscriptions', 'Subscriptions'], ['/settings', 'Settings'],
]

export function permissionModuleForScreen(path) {
  const pathname = String(path || '').split(/[?#]/)[0].replace(/\/+$/, '')
  // Canteen Manager routes use the backend module keys directly.  Keeping
  // these mappings explicit is important because create/edit actions are
  // checked separately from the manager dashboard shell permission.
  if (pathname.startsWith('/canteen-manager/outlets')) return 'canteen-outlets'
  if (pathname.startsWith('/canteen-manager/menu')) return 'canteen-menu'
  if (pathname.startsWith('/canteen-manager/orders')) return 'canteen-orders'
  if (pathname.startsWith('/canteen-manager/inventory')) return 'canteen-inventory'
  if (pathname.startsWith('/canteen-manager/categories')) return 'canteen-categories'
  if (pathname.startsWith('/canteen-manager/reports')) return 'canteen-reports'
  if (pathname.startsWith('/canteen-manager/feedback')) return 'canteen-feedback'
  if (pathname.startsWith('/canteen-manager/wallets')) return 'canteen-wallets'
  if (pathname.startsWith('/canteen-manager/settings')) return 'canteen-settings'
  const portal = path.match(/^\/(faculty|student|staff)-portal(?:\/([^/]+))?\/?$/)
  return portal ? portalModules[portal[2] || 'dashboard'] || null : findModuleForPath(path)?.permission?.module || null
}
export function canViewScreen(path, role, permissions = {}, access = {}) {
  if (!['admin', 'super_admin', 'faculty', 'student', 'staff', 'canteen_manager', 'canteen_cashier', 'cashier', 'canteen_chef', 'canteen_staff'].includes(role)) return false
  const pathname = String(path).split(/[?#]/)[0].replace(/\/+$/, '')
  // Customer Canteen is a shared self-service workflow. It is available from
  // the existing Student, Faculty and Non-Teaching Staff portals, but it does
  // not grant any operational canteen-management permissions.
  const customerCanteen = pathname.match(/^\/(faculty|student|staff)-portal\/canteen(?:\/|$)/)
  if (customerCanteen && ['faculty', 'student', 'staff'].includes(role)) return true
  // Cashier workspace access is anchored to the cashier's operational order
  // permission. It must not require the Manager-only dashboard grant.
  if (pathname === '/cashier-dashboard' || pathname.startsWith('/cashier-dashboard/')) {
    return ['cashier', 'canteen_cashier'].includes(role) &&
      hasModuleAction({ ...access, permissions }, 'canteen-orders')
  }
  if (pathname === '/canteen-chef-dashboard' || pathname.startsWith('/canteen-chef-dashboard/')) {
    return role === 'canteen_chef' &&
      // KitchenDisplayPage uses the existing assigned-outlet order workflow.
      // There is no canteen-kitchen module in the Access API/catalog.
      hasModuleAction({ ...access, permissions }, 'canteen-orders')
  }
  if (pathname === '/canteen-staff-dashboard' || pathname.startsWith('/canteen-staff-dashboard/')) {
    return role === 'canteen_staff' &&
      hasModuleAction({ ...access, permissions }, 'canteen-orders')
  }
  if (pathname.startsWith('/admin-dashboard/canteen') || pathname.startsWith('/canteen-manager')) {
    if (role === 'admin' && access?.isCollegeAdmin === true) return true
    const managerModule = permissionModuleForScreen(pathname)
    return hasModuleAction({ ...access, permissions }, managerModule || 'canteen-dashboard')
  }
  // Payslips is a faculty self-service screen. Its data endpoint is scoped to
  // the signed-in faculty member and must not depend on the admin payroll grant.
  if (role === 'faculty' && pathname === '/faculty-portal/payslips') return true
  // Student placements are a self-service screen backed by the signed-in
  // student's placement overview and application endpoints.
  if (role === 'student' && pathname === '/student-portal/placements') return true
  if (role === 'student' && pathname === '/student-portal/placement-training-resources') return true
  if (role === 'student' && pathname === '/student-portal/transport') return true
  // Student elective preferences are a self-service view; API reads and writes
  // remain scoped to the authenticated student's own record.
  if (role === 'student' && pathname === '/student-portal/electives') return true
  // The dashboard is the college-admin landing shell, not an optional module.
  // Keep module permissions responsible for dashboard widgets and feature links.
  if (pathname === '/admin/dashboard') return role === 'admin' && access.isSuperAdmin !== true
  if (pathname === '/superadmin/dashboard' || pathname === '/superadmin/settings') return role === 'super_admin' && access.isSuperAdmin === true
  if (/^\/college-institution-management\/add\/?$/.test(pathname) && access.isSuperAdmin !== true) return false
  if (pathname.startsWith('/client-onboarding') && access.isSuperAdmin !== true) return false
  if (role === 'staff' && isPersonalWorkspace(path, role)) return true
  // Own-profile access is necessary for the existing first-login completion flow.
  if (path === '/my-profile') return true
  if (role === 'admin' && /^\/(?:settings(?:\/.*)?|global-settings)\/?$/.test(path)) {
    return ['academic_settings', 'colleges', 'academic_years'].some(module => hasModuleAction({ ...access, permissions }, module))
  }
  const portal = path.match(/^\/(faculty|student|staff)-portal(?:\/([^/]+))?\/?$/)
  if (portal && portal[1] !== role) return false
  if (portal && portal[1] === 'student') {
    const screen = portal[2] || 'dashboard'
    if (!workspaceScreens.student.includes(screen)) return false
    const moduleKey = portalModules[screen]
    if (moduleKey) return hasModuleAction({ ...access, permissions }, moduleKey)
    return Object.values(permissions || {}).some(actions => granted(actions?.view))
  }
  if (!portal && role === 'student' && path !== '/my-subjects') return false
  if (path === '/my-subjects') return ['faculty', 'student'].includes(role) && hasModuleAction({ ...access, permissions }, 'subjects')
  return hasModuleAction({ ...access, permissions }, permissionModuleForScreen(path))
}

export function requiredActionForScreen(path) {
  const pathname = String(path || '').split(/[?#]/)[0]
  // The number-series edit route is read-only until a supported configuration API exists.
  if (/^\/settings\/number-series\/[^/]+\/edit\/?$/.test(pathname)) return 'view'
  if (/\/(?:create(?:-[^/]+)?|add|new)(?:\/|$)/.test(pathname)) return 'create'
  if (/\/(?:edit(?:-[^/]+)?)(?:\/|$)/.test(pathname)) return 'edit'
  return 'view'
}
