import { getAuthStorage, getUserRoleDisplayName } from '../../auth/auth.js'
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
const accountantDemoKeys = new Set(['student-accounts', 'staff-accounts', 'payroll', 'staff-claims', 'expenses', 'vendors', 'funds-grants', 'cashbook', 'reconciliation', 'tax-compliance', 'financial-statements', 'fee-reports', 'attendance-leave'])
const labAttendanceLeave = { ...STAFF_NAVIGATION[2], key: 'attendance-leave', label: 'Attendance & Leave',
  path: '/staff-portal/attendance-leave', desc: 'Review your attendance, balances and leave requests.' }
const labOperationKeys = new Set(['dashboard', 'duty-roster', ...LAB_ASSISTANT_NAVIGATION.slice(3).map(item => item.key)
  .filter(key => key !== 'documents' && key !== 'notices')])

export const isLabStaff = identity => isLabAssistantIdentity(identity.designation, identity.assignedRole)
export const isAccountantStaff = identity => /accountant|accounts/i.test(`${identity?.designation || ''} ${identity?.assignedRole || ''} ${identity?.roleDisplayName || getUserRoleDisplayName() || ''}`)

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

export function getStaffPortalNavigation(identity = getStaffEmployeeIdentity()) {
  const labStaff = isLabStaff(identity)
  if (labStaff) {
    const permissions = identity.permissions
    if (!Array.isArray(permissions) || !permissions.length) {
      const navigation = [...LAB_ASSISTANT_NAVIGATION]
      const labIndex = navigation.findIndex(item => item.key === 'my-laboratories')
      navigation.splice(labIndex < 0 ? navigation.length : labIndex, 0, STAFF_NAVIGATION.find(item => item.key === 'my-payroll'))
      return navigation
    }
    const allowed = new Set(permissions
      .filter(item => item?.view !== false && item?.canView !== false)
      .map(item => typeof item === 'string' ? item : item?.moduleKey || item?.module || item?.key).filter(Boolean))
    const filtered = LAB_ASSISTANT_NAVIGATION.filter(item => item.key === 'dashboard'
      || allowed.has(item.key) || allowed.has(item.path) || allowed.has(item.label)
      || item.key === 'laboratory-operations' && (allowed.has('practical-support') || allowed.has('safety-inspection')
        || allowed.has('/staff-portal/practical-support') || allowed.has('/staff-portal/safety-inspection'))
      || item.key === 'attendance-leave' && (allowed.has('my-attendance') || allowed.has('leave') || allowed.has('faculty_attendance') || allowed.has('faculty_leaves'))
      || allowed.has('lab_operations') && labOperationKeys.has(item.key))
    const legacySections = ['practical-support', 'safety-inspection'].filter(key => allowed.has(key)
      || allowed.has(`/staff-portal/${key}`))
    const hasUnifiedGrant = allowed.has('laboratory-operations') || allowed.has('/staff-portal/laboratory-operations') || allowed.has('lab_operations')
    const payrollItem = STAFF_NAVIGATION.find(item => item.key === 'my-payroll')
    const labIndex = filtered.findIndex(item => item.key === 'my-laboratories')
    filtered.splice(labIndex < 0 ? filtered.length : labIndex, 0, payrollItem)
    return filtered.map(item => item.key === 'laboratory-operations' && legacySections.length && !hasUnifiedGrant
      ? { ...item, availableSections: legacySections }
      : item)
  }
  const group = labStaff
    ? { keys: LAB_ASSISTANT_NAVIGATION.slice(3).map(item => item.key) }
    : isAccountantStaff(identity)
      ? designationGroups.find(item => item.match.test('Accountant'))
      : designationGroups.find(item => item.match.test(`${identity.designation || ''} ${identity.assignedRole || ''}`))
  const common = labStaff ? [STAFF_NAVIGATION[0], STAFF_NAVIGATION[1], labAttendanceLeave]
    : isAccountantStaff(identity) ? STAFF_NAVIGATION.slice(0, 2)
      : group?.keys?.includes('attendance-leave') ? STAFF_NAVIGATION.slice(0, 2) : STAFF_NAVIGATION.slice(0, 4)
  const keys = new Set(group?.keys || ['tasks', 'notices', 'meetings-events', 'documents'])
  let items = [...common, ...STAFF_NAVIGATION.filter(item => item.key === 'duty-roster' && labStaff), ...Array.from(keys, key => STAFF_NAVIGATION.find(item => item.key === key)).filter(Boolean)]
  const payrollItem = STAFF_NAVIGATION.find(item => item.key === 'my-payroll')
  const profileIndex = items.findIndex(item => item.key === 'my-profile')
  items.splice(profileIndex < 0 ? Math.min(2, items.length) : profileIndex + 1, 0, payrollItem)
  for (const key of keys) {
    if (items.some(item => item.key === key)) continue
    const [label, desc] = extraModules[key] || [key.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), 'Department workspace and assigned responsibilities.']
    const base = icons.find(item => item.key === (key.includes('maintenance') ? 'tasks' : key.includes('inventory') || key.includes('assets') ? 'documents' : 'tasks'))
    items.push({ ...base, key, label, desc, path: `/staff-portal/${key}` })
  }
  items = [...new Map(items.map(item => [item.key, item])).values()]
  const permissions = identity.permissions
  if (Array.isArray(permissions) && permissions.length) {
    const allowed = new Set(permissions
      .filter(item => item?.view !== false && item?.canView !== false)
      .map(item => typeof item === 'string' ? item : item?.moduleKey || item?.module || item?.key).filter(Boolean))
    const accountantRole = isAccountantStaff(identity)
    items = items.filter(item => item.key === 'dashboard' || item.key === 'my-payroll' || accountantRole && accountantDemoKeys.has(item.key) || allowed.has(item.key) || allowed.has(item.path) || allowed.has(item.label)
      || (item.key === 'my-attendance' && allowed.has('faculty_attendance'))
      || (item.key === 'leave' && allowed.has('faculty_leaves'))
      || (item.key === 'attendance-leave' && (allowed.has('faculty_attendance') || allowed.has('faculty_leaves') || allowed.has('my-attendance') || allowed.has('leave')))
      || (item.key === 'attendance-leave' && labStaff && (allowed.has('my-attendance') || allowed.has('leave')))
      || (labStaff && allowed.has('lab_operations') && labOperationKeys.has(item.key)))
  }
  if (isAccountantStaff(identity)) {
    const sections = { dashboard: 'Overview', 'my-profile': 'Overview', 'student-accounts': 'Student finance', 'staff-accounts': 'Staff finance', payroll: 'Staff finance', 'staff-claims': 'Staff finance', expenses: 'Accounts & payables', vendors: 'Accounts & payables', 'funds-grants': 'Funds & treasury', cashbook: 'Funds & treasury', reconciliation: 'Funds & treasury', 'tax-compliance': 'Compliance & reporting', 'financial-statements': 'Compliance & reporting', 'fee-reports': 'Compliance & reporting', 'attendance-leave': 'Staff & administration' }
    return items.map(item => ({ ...item, group: sections[item.key] || 'Reports & records' }))
  }
  return items
}
