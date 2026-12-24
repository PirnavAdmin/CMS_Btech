import { getAuthStorage, getUserRoleDisplayName } from '../../auth/auth.js'
import { FiActivity, FiBookOpen, FiCalendar, FiClipboard, FiUserCheck, FiUsers } from 'react-icons/fi'
import { isLabAssistantIdentity } from '../../auth/labAssistantRole.js'
import { resolveLocalStaffEmployee } from './staffLocalAttendanceService.js'
import { STAFF_NAVIGATION, LAB_ASSISTANT_NAVIGATION } from './StaffPortalLayout.jsx'

const designationGroups = [
  { match: /librarian/i, keys: ['library-management', 'book-inventory', 'book-issue-return', 'maintenance-requests'] },
  { match: /accountant|accounts/i, keys: ['student-accounts', 'staff-accounts', 'payroll', 'staff-claims', 'expenses', 'vendors', 'funds-grants', 'cashbook', 'reconciliation', 'tax-compliance', 'financial-statements', 'fee-reports', 'attendance-leave'] },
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

export const isLabStaff = identity => isLabAssistantIdentity(identity.designation, identity.assignedRole)
export const isAccountantStaff = identity => /accountant|accounts/i.test(`${identity?.designation || ''} ${identity?.assignedRole || ''} ${identity?.roleDisplayName || getUserRoleDisplayName() || ''}`)

export const isExaminationHead = identity => /examination\s*(head|controller|officer)|controller\s*of\s*examinations/i.test(`${identity?.designation || ''} ${identity?.assignedRole || ''}`)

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
  try { permissions = JSON.parse(read('btech-user-permissions') || 'null') } catch { permissions = null }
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

export function getStaffPortalNavigation(identity = getStaffEmployeeIdentity(), canViewExamManagement = false) {
  const labStaff = isLabStaff(identity)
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
  const permissions = identity.permissions
  if (Array.isArray(permissions) && permissions.length) {
    const allowed = new Set(permissions
      .filter(item => item?.view !== false && item?.canView !== false)
      .map(item => typeof item === 'string' ? item : item?.moduleKey || item?.module || item?.key).filter(Boolean))
    items = items.filter(item => item.key === 'dashboard' || item.key === 'my-payroll' && allowed.has(item.key) || allowed.has(item.key) || allowed.has(item.permissionKey) || allowed.has(item.path) || allowed.has(item.label)
      || (item.key === 'my-attendance' && allowed.has('faculty_attendance'))
      || (item.key === 'leave' && allowed.has('faculty_leaves'))
      || (labStaff && allowed.has('lab_operations') && labOperationKeys.has(item.key))
      || (examinationHead && ['my-profile', 'my-attendance', 'leave', 'duty-roster', 'tasks', 'notices', 'meetings-events', 'documents'].includes(item.key))
      || (examinationHead && item.key.startsWith('exam-')))
  }
  if (isAccountantStaff(identity)) {
    const sections = { dashboard: 'Overview', 'my-profile': 'Overview', 'student-accounts': 'Student finance', 'staff-accounts': 'Staff finance', payroll: 'Staff finance', 'staff-claims': 'Staff finance', expenses: 'Accounts & payables', vendors: 'Accounts & payables', 'funds-grants': 'Funds & treasury', cashbook: 'Funds & treasury', reconciliation: 'Funds & treasury', 'tax-compliance': 'Compliance & reporting', 'financial-statements': 'Compliance & reporting', 'fee-reports': 'Compliance & reporting', 'attendance-leave': 'Staff & administration' }
    return items.map(item => ({ ...item, group: sections[item.key] || 'Reports & records' }))
  }
  return items
}
