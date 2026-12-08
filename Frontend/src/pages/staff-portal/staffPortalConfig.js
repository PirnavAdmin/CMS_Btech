import { getAuthStorage } from '../../auth/auth.js'
import { isLabAssistantIdentity } from '../../auth/labAssistantRole.js'
import { resolveLocalStaffEmployee } from './staffLocalAttendanceService.js'
import { STAFF_NAVIGATION, LAB_ASSISTANT_NAVIGATION } from './StaffPortalLayout.jsx'

const designationGroups = [
  { match: /librarian/i, keys: ['library-management', 'book-inventory', 'book-issue-return', 'maintenance-requests'] },
  { match: /accountant|accounts/i, keys: ['tasks', 'documents'] },
  { match: /system\s*administrator/i, keys: ['tasks', 'notices', 'meetings-events', 'system-management', 'network-monitoring', 'it-assets', 'maintenance-requests'] },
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
const labOperationKeys = new Set(['dashboard', 'duty-roster', ...LAB_ASSISTANT_NAVIGATION.slice(5).map(item => item.key)
  .filter(key => key !== 'documents' && key !== 'notices')])

export const isLabStaff = identity => isLabAssistantIdentity(identity.designation, identity.assignedRole)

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
  const common = STAFF_NAVIGATION.slice(0, 5)
  const labStaff = isLabStaff(identity)
  const group = labStaff
    ? { keys: LAB_ASSISTANT_NAVIGATION.slice(5).map(item => item.key) }
    : designationGroups.find(item => item.match.test(identity.designation || ''))
  const keys = new Set(group?.keys || ['tasks', 'notices', 'meetings-events', 'documents'])
  let items = [...common, ...STAFF_NAVIGATION.filter(item => keys.has(item.key))]
  for (const key of keys) {
    if (items.some(item => item.key === key)) continue
    const [label, desc] = extraModules[key] || [key.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), 'Department workspace and assigned responsibilities.']
    const base = icons.find(item => item.key === (key.includes('maintenance') ? 'tasks' : key.includes('inventory') || key.includes('assets') ? 'documents' : 'tasks'))
    items.push({ ...base, key, label, desc, path: `/staff-portal/${key}` })
  }
  const permissions = identity.permissions
  if (Array.isArray(permissions) && permissions.length) {
    const allowed = new Set(permissions
      .filter(item => item?.view !== false && item?.canView !== false)
      .map(item => typeof item === 'string' ? item : item?.moduleKey || item?.module || item?.key).filter(Boolean))
    items = items.filter(item => item.key === 'dashboard' || allowed.has(item.key) || allowed.has(item.path) || allowed.has(item.label)
      || (item.key === 'my-attendance' && allowed.has('faculty_attendance'))
      || (item.key === 'leave' && allowed.has('faculty_leaves'))
      || (labStaff && allowed.has('lab_operations') && labOperationKeys.has(item.key)))
  }
  return items
}
