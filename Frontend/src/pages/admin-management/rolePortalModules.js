import { isLabAssistantIdentity } from '../../auth/labAssistantRole.js'

const PORTAL_CATALOG_META = {
  placement: {
    id: 'placement',
    name: 'Placement',
    category: 'Student Portal — Finance & Campus Services',
    description: 'View published drives, apply when eligible, track personal applications and access training resources.',
    viewOnly: true,
  },
  dashboard: {
    id: 'dashboard',
    name: 'Dashboard',
    category: 'Portal Overview',
    description: 'View live academic dashboard widgets, alerts, and daily overview cards.',
  },
  my_profile: {
    id: 'my_profile',
    name: 'My Profile',
    category: 'Portal Overview',
    description: 'View personal profile, academic/employee details, and update login password.',
  },
  notifications: {
    id: 'notifications',
    name: 'Notifications & Circulars',
    category: 'Portal Overview',
    description: 'Read institutional notices, class announcements, and important alerts.',
  },
  academic_settings: {
    id: 'academic_settings',
    name: 'Portal Settings',
    category: 'Portal Overview',
    description: 'Manage personal portal preferences and account security settings.',
  },
  subjects: {
    id: 'subjects',
    name: 'Subjects & Academics',
    category: 'Academics & Learning',
    description: 'View enrolled/assigned subjects, course credits, and faculty mapping.',
  },
  syllabus_management: {
    id: 'syllabus_management',
    name: 'Syllabus Library',
    category: 'Academics & Learning',
    description: 'Browse unit-wise syllabus documents, reference books, and learning outcomes.',
  },
  timetable: {
    id: 'timetable',
    name: 'My Timetable',
    category: 'Academics & Learning',
    description: 'View published class, lab, and faculty/section weekly schedules.',
  },
  materials: {
    id: 'materials',
    name: 'Study Materials',
    category: 'Academics & Learning',
    description: 'Access lecture notes, reference files, and faculty-shared study material.',
  },
  electives: {
    id: 'electives',
    name: 'Elective Preferences',
    category: 'Academics & Learning',
    description: 'View or manage department elective selections and approvals.',
  },
  student_profiles: {
    id: 'student_profiles',
    name: 'My Students / Directory',
    category: 'Students & Attendance',
    description: 'View assigned student rosters, roll numbers, and academic records.',
  },
  student_attendance: {
    id: 'student_attendance',
    name: 'Student Attendance',
    category: 'Students & Attendance',
    description: 'Track or mark subject-wise and daily session student attendance.',
  },
  faculty_directory: {
    id: 'faculty_directory',
    name: 'Faculty Directory',
    category: 'Students & Attendance',
    description: 'Browse department faculty profiles and contact directory.',
  },
  faculty_attendance: {
    id: 'faculty_attendance',
    name: 'My Attendance',
    category: 'Attendance & Leave',
    description: 'View personal biometric/shift attendance summary and logs.',
  },
  faculty_leaves: {
    id: 'faculty_leaves',
    name: 'Leave Management',
    category: 'Attendance & Leave',
    description: 'Apply for leaves and view leave balance and approval status.',
  },
  examinations: {
    id: 'examinations',
    name: 'Examinations',
    category: 'Exams & Results',
    description: 'View exam schedules, hall tickets, and assessment timelines.',
  },
  marks: {
    id: 'marks',
    name: 'Marks Entry',
    category: 'Exams & Results',
    description: 'Enter and verify internal/mid-term and lab assessment marks.',
  },
  results: {
    id: 'results',
    name: 'Grades & Results',
    category: 'Exams & Results',
    description: 'View published semester results, SGPA/CGPA, and grade sheets.',
  },
  fees: {
    id: 'fees',
    name: 'Fee Management',
    category: 'Finance & Campus Services',
    description: 'View tuition fee ledger, due balances, and download payment receipts.',
  },
  library: {
    id: 'library',
    name: 'Library Services',
    category: 'Finance & Campus Services',
    description: 'Search books, track issued items, or manage library circulation.',
  },
  inventory_management: {
    id: 'inventory_management',
    name: 'Inventory Management',
    category: 'Finance & Campus Services',
    description: 'View assigned Central Store assets, report repairs/returns, and submit supply requests.',
  },
  meetings_events: {
    id: 'meetings_events',
    name: 'Meetings & Events',
    category: 'Campus & Coordination',
    description: 'View academic meetings, workshops, and institutional event calendars.',
  },
}

const buildPortalList = (entries) =>
  entries.map(({ id, category, name, description }) => ({
    ...PORTAL_CATALOG_META[id],
    ...(category ? { category } : {}),
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
  }))

export const STUDENT_PORTAL_MODULES = buildPortalList([
  { id: 'dashboard', category: 'Student Portal — Overview & Profile', name: 'Dashboard' },
  { id: 'my_profile', category: 'Student Portal — Overview & Profile', name: 'My Profile & Password Setup' },
  { id: 'notifications', category: 'Student Portal — Overview & Profile', name: 'Announcements & Notices' },
  { id: 'academic_settings', category: 'Student Portal — Overview & Profile', name: 'Portal Settings' },
  { id: 'subjects', category: 'Student Portal — Academics', name: 'My Academics / Subjects' },
  { id: 'syllabus_management', category: 'Student Portal — Academics', name: 'Syllabus' },
  { id: 'timetable', category: 'Student Portal — Academics', name: 'My Timetable' },
  { id: 'materials', category: 'Student Portal — Academics', name: 'Study Materials' },
  { id: 'student_attendance', category: 'Student Portal — Academics', name: 'My Attendance' },
  { id: 'examinations', category: 'Student Portal — Academics', name: 'Examinations' },
  { id: 'results', category: 'Student Portal — Academics', name: 'Grades & Results' },
  { id: 'fees', category: 'Student Portal — Finance & Campus Services', name: 'Fee Management' },
  { id: 'library', category: 'Student Portal — Finance & Campus Services', name: 'Library' },
  { id: 'placement' },
])

export const FACULTY_PORTAL_MODULES = buildPortalList([
  { id: 'dashboard', category: 'Faculty Portal — Workspace', name: 'Dashboard' },
  { id: 'my_profile', category: 'Faculty Portal — Workspace', name: 'My Profile' },
  { id: 'notifications', category: 'Faculty Portal — Workspace', name: 'Notifications' },
  { id: 'student_profiles', category: 'Faculty Portal — Teaching & Students', name: 'My Students' },
  { id: 'subjects', category: 'Faculty Portal — Teaching & Students', name: 'My Subjects' },
  { id: 'syllabus_management', category: 'Faculty Portal — Teaching & Students', name: 'Syllabus Library' },
  { id: 'timetable', category: 'Faculty Portal — Teaching & Students', name: 'My Timetable' },
  { id: 'materials', category: 'Faculty Portal — Teaching & Students', name: 'Study Materials' },
  { id: 'electives', category: 'Faculty Portal — Teaching & Students', name: 'Elective Approvals' },
  { id: 'student_attendance', category: 'Faculty Portal — Attendance & Evaluations', name: 'Student Attendance' },
  { id: 'faculty_attendance', category: 'Faculty Portal — Attendance & Evaluations', name: 'My Attendance' },
  { id: 'faculty_leaves', category: 'Faculty Portal — Attendance & Evaluations', name: 'Leave Management' },
  { id: 'examinations', category: 'Faculty Portal — Attendance & Evaluations', name: 'Exams' },
  { id: 'marks', category: 'Faculty Portal — Attendance & Evaluations', name: 'Marks Entry' },
  { id: 'results', category: 'Faculty Portal — Attendance & Evaluations', name: 'Grades & Results' },
  { id: 'meetings_events', category: 'Faculty Portal — Campus & Coordination', name: 'Meetings & Events' },
])

export const LIBRARIAN_PORTAL_MODULES = buildPortalList([
  { id: 'dashboard', category: 'Library Portal — Workspace', name: 'Dashboard' },
  { id: 'my_profile', category: 'Library Portal — Workspace', name: 'My Profile' },
  { id: 'library', category: 'Library Portal — Operations', name: 'Library Catalog & Circulation', description: 'Covers All Books, Add Book, Issue & Return, fines, book inventory records, and library reports.' },
  { id: 'student_profiles', category: 'Library Portal — Operations', name: 'Student Borrowers Lookup', description: 'Covers Student Library Accounts, All Members, and the student lookup in Issue & Return.' },
  { id: 'faculty_directory', category: 'Library Portal — Operations', name: 'Faculty Borrowers Lookup', description: 'Covers Faculty Library Accounts and faculty results in All Members.' },
  { id: 'notifications', category: 'Library Portal — Operations', name: 'Notifications & Notices' },
  { id: 'inventory_management', category: 'Library Portal — Store & Assets', name: 'Inventory (My Assets & Supply Requests)', description: 'Covers My Assets & Repairs (acknowledge, return, report repair) and non-book Supply Requests sent to Central Store Admin. Books remain under Library Catalog & Circulation.' },
])

const ACCOUNTANT_MODULE_IDS = [
  'dashboard', 'my_profile', 'notifications', 'student-accounts', 'staff-accounts', 'expenses',
  'vendors', 'funds-grants', 'cashbook', 'reconciliation', 'tax-compliance',
  'financial-statements', 'fee-reports', 'attendance-leave', 'faculty_leaves',
]
export const ACCOUNTANT_PORTAL_MODULES = ACCOUNTANT_MODULE_IDS.map(id => {
  const labels = {
    'student-accounts': ['Student Accounts', 'Student fee accounts, ledgers, collections and payment plans.'],
    'staff-accounts': ['Staff Accounts', 'Staff payroll, claims, payslips and salary records.'],
    expenses: ['Expenses & Payables', 'Expenses, general ledger, assets and payable records.'],
    vendors: ['Vendors', 'Manage finance vendors and supplier records.'],
    'funds-grants': ['Funds & Grants', 'Track grants, utilization and institutional funds.'],
    cashbook: ['Cashbook & Investments', 'Cashbook entries, investments and treasury activity.'],
    reconciliation: ['Bank Reconciliation', 'Reconcile bank transactions and settlement records.'],
    'tax-compliance': ['Tax Compliance', 'Tax deductions, filings and compliance records.'],
    'financial-statements': ['Financial Statements', 'Income and expenditure, balance sheet and cash-flow reports.'],
    'fee-reports': ['Fee & Audit Reports', 'Fee collection, audit findings and financial reports.'],
    'attendance-leave': ['Staff Attendance', 'View attendance, check in and check out.'],
    faculty_leaves: ['Staff Leave', 'Leave balances and requests.'],
    notifications: ['Announcements', 'Read published announcements for this staff member.'],
  }[id]
  const permissionKey = {
    dashboard: 'dashboard', my_profile: 'my_profile', notifications: 'notifications',
    'staff-accounts': 'faculty_payroll', 'attendance-leave': 'faculty_attendance', faculty_leaves: 'faculty_leaves',
  }[id] || 'fees'
  return { id, permissionKey, viewOnly: id === 'notifications', name: labels?.[0] || (id === 'my_profile' ? 'My Profile' : 'Dashboard'), description: labels?.[1] || PORTAL_CATALOG_META[id]?.description || '', category: 'Accountant Portal' }
})

const STUDENT_ROLE_CODES = new Set(['STUDENT', 'CLASS_REP', 'CLASS_REPRESENTATIVE', 'CR'])
const FACULTY_ROLE_CODES = new Set([
  'FACULTY', 'TEACHING_FACULTY', 'PROFESSOR', 'ASSISTANT_PROFESSOR', 'ASST_PROF',
  'ASSOCIATE_PROFESSOR', 'ASSOC_PROF', 'LECTURER', 'LAB_FACULTY',
])
const LIBRARIAN_ROLE_CODES = new Set(['LIBRARIAN', 'LIBRARY_ADMIN', 'ASSISTANT_LIBRARIAN'])
export const LAB_ASSISTANT_PORTAL_MODULES = [
  ['lab-dashboard', 'Lab Dashboard', 'Overview of assigned laboratories and practical sessions.'],
  ['my-laboratories', 'My Laboratories', 'View assigned laboratories and room details.'],
  ['lab-timetable', 'Lab Timetable', 'View scheduled laboratory sessions.'],
  ['duty-roster', 'Duty Roster', 'View support sessions scheduled in your assigned laboratories.'],
  ['equipment-inventory', 'Equipment Inventory', 'View equipment and its condition.'],
  ['maintenance-requests', 'Maintenance Requests', 'Report equipment issues and track requests.'],
  ['stock-management', 'Stock Management', 'View consumables, record usage, and request stock.'],
  ['practical-support', 'Practical Support', 'Prepare practical sessions and update checklists.'],
  ['safety-inspection', 'Safety Inspection', 'Record inspection results and evidence.'],
].map(([id, name, description]) => ({ id, name, description, category: 'Lab Assistant Portal', permissionKey: 'lab_operations' }))
  .concat(buildPortalList([
    { id: 'inventory_management', category: 'Lab Assistant Portal — Store & Assets', name: 'Inventory (My Assets, Issued Supplies & Supply Requests)',
      description: 'Covers Central Store assigned assets (acknowledge, return, report repair), issued lab consumables, and supply requests sent to Admin.' },
    { id: 'faculty_attendance', category: 'Lab Assistant Portal', name: 'My Attendance',
      description: 'View personal attendance, check in, and check out.' },
    { id: 'faculty_leaves', category: 'Lab Assistant Portal', name: 'Leave Management',
      description: 'View balances, apply for leave, and cancel pending requests.' },
    { id: 'notifications', category: 'Lab Assistant Portal', name: 'Announcements',
      description: 'View official notices and circulars in the Staff Portal.' },
  ]))

export const modulePermissionKey = (module) => module.permissionKey || module.id

const canteenModule = (id, name, description) => ({ id, name, description, category: 'Canteen Portal', permissionKey: id })
export const CANTEEN_MANAGER_PORTAL_MODULES = ['my_profile','canteen-dashboard','canteen-menu','canteen-orders','canteen-inventory','canteen-outlets','canteen-categories','canteen-reports','canteen-feedback','canteen-wallets','canteen-settings'].map(key => canteenModule(key, key.replace('canteen-', '').replace('-', ' '), 'Canteen access'))
export const CANTEEN_CASHIER_PORTAL_MODULES = ['my_profile','canteen-dashboard','canteen-orders','canteen-menu','canteen-wallets','canteen-reports'].map(key => canteenModule(key, key.replace('canteen-', '').replace('-', ' '), 'Canteen access'))
export const CANTEEN_CHEF_PORTAL_MODULES = ['my_profile','canteen-dashboard','canteen-orders','canteen-menu','canteen-inventory'].map(key => canteenModule(key, key.replace('canteen-', '').replace('-', ' '), 'Canteen access'))
export const CANTEEN_STAFF_PORTAL_MODULES = CANTEEN_CHEF_PORTAL_MODULES

const hodPortalKeys = ['dashboard', 'notifications', 'materials', 'examinations', 'my_profile', 'meetings_events']
export function newHodPermissions() {
  const grants = {}
  for (const key of [...hodPortalKeys, 'colleges', 'academic_years', 'courses', 'branches', 'semesters',
    'sections', 'subjects', 'syllabus_management', 'timetable', 'faculty_payroll', 'library']) {
    grants[key] = { view: true, create: false, edit: false, delete: false, export: false }
  }
  for (const key of ['departments', 'faculty_directory', 'student_profiles', 'student_attendance',
    'examinations', 'marks', 'materials', 'electives', 'faculty_attendance', 'faculty_leaves']) {
    grants[key] = { view: true, create: true, edit: true, delete: false, export: false }
  }
  return grants
}

const normalizeRoleCode = (role) => String(role?.code || role?.roleCode || '').trim().toUpperCase().replace(/[\s-]+/g, '_').replace(/^COLLEGE_[1-9]\d*_/, '')

export const resolvePortalScopeKey = (role) => {
  const code = normalizeRoleCode(role)
  const name = String(role?.name || role?.roleName || '').trim().toUpperCase()
  if (code === 'CANTEEN_MANAGER' || /CANTEEN\s+MANAGER/i.test(name)) return 'canteen-manager'
  if (code === 'CASHIER' || code === 'CANTEEN_CASHIER' || /CANTEEN\s+CASHIER/i.test(name)) return 'canteen-cashier'
  if (code === 'CANTEEN_CHEF' || /CANTEEN\s+CHEF/i.test(name)) return 'canteen-chef'
  if (code === 'CANTEEN_STAFF' || /CANTEEN\s+STAFF/i.test(name)) return 'canteen-staff'
  if (isLabAssistantIdentity(code, name)) {
    return 'lab-assistant'
  }
  if (STUDENT_ROLE_CODES.has(code) || code.startsWith('STUDENT_') || /\bSTUDENT\b|\bCLASS REP/i.test(name)) {
    return 'student'
  }
  if (FACULTY_ROLE_CODES.has(code) || (role?.category === 'Teaching' && !['HOD', 'PRINCIPAL', 'DEAN'].includes(code))) {
    return 'faculty'
  }
  if (code === 'FINANCE_OFFICER' || code === 'ACCOUNTANT' || /ACCOUNTANT|FINANCE\s*&?\s*ACCOUNTS/i.test(name)) {
    return 'accountant'
  }
  if (LIBRARIAN_ROLE_CODES.has(code) || /\bLIBRARIAN\b/i.test(name)) {
    return 'librarian'
  }
  return 'admin'
}

export const getRoleEligibleModules = (role, catalog) => {
  if (normalizeRoleCode(role) === 'HOD') {
    const workspace = hodPortalKeys.filter(id => !catalog.some(item => item.id === id))
      .map(id => ({ ...PORTAL_CATALOG_META[id], category: 'HOD Workspace' }))
    return [...workspace, ...catalog]
  }
  const scope = resolvePortalScopeKey(role)
  if (scope === 'student') return STUDENT_PORTAL_MODULES
  if (scope === 'faculty') return FACULTY_PORTAL_MODULES
  if (scope === 'librarian') return LIBRARIAN_PORTAL_MODULES
  if (scope === 'lab-assistant') return LAB_ASSISTANT_PORTAL_MODULES
  if (scope === 'accountant') return ACCOUNTANT_PORTAL_MODULES
  if (scope === 'canteen-manager') return CANTEEN_MANAGER_PORTAL_MODULES
  if (scope === 'canteen-cashier') return CANTEEN_CASHIER_PORTAL_MODULES
  if (scope === 'canteen-chef') return CANTEEN_CHEF_PORTAL_MODULES
  if (scope === 'canteen-staff') return CANTEEN_STAFF_PORTAL_MODULES
  return catalog
}

export const getRoleScopeNotice = (role) => {
  const scope = resolvePortalScopeKey(role)
  if (scope === 'student') {
    return 'Showing Student Portal screens only. Administrative modules are hidden for Student / CR roles; use CR preset to grant extra student-level actions.'
  }
  if (scope === 'faculty') {
    return 'Showing Faculty Portal screens only. College-wide administration and finance modules remain excluded.'
  }
  if (scope === 'librarian') {
    return 'Showing Library & staff workspace screens only.'
  }
  if (scope === 'lab-assistant') {
    return 'Lab screens and Duty Roster share Laboratory Operations. Attendance and Leave have their own permissions.'
  }
  if (scope === 'accountant') return 'Finance screens share Fees permissions. Payroll, attendance, leave and announcements use separate permissions.'
  return null
}

export const getRolePermissionPresets = (role) => {
  const scope = resolvePortalScopeKey(role)
  if (scope === 'lab-assistant') {
    return [
      { id: 'lab-assistant', label: 'Lab Assistant Standard' },
      { id: 'read', label: 'Read Only' },
    ]
  }
  if (scope === 'student') {
    return [
      { id: 'student', label: 'Student Standard' },
      { id: 'cr', label: 'CR / Class Rep' },
      { id: 'read', label: 'Read Only' },
      { id: 'full', label: 'Full Portal' },
    ]
  }
  if (scope === 'faculty') {
    return [
      { id: 'faculty', label: 'Faculty Standard' },
      { id: 'read', label: 'Read Only' },
      { id: 'full', label: 'Full Portal' },
    ]
  }
  if (scope === 'librarian') {
    return [
      { id: 'librarian', label: 'Librarian Standard' },
      { id: 'read', label: 'Read Only' },
      { id: 'full', label: 'Full Portal' },
    ]
  }
  if (scope === 'accountant') return [{ id: 'read', label: 'Read Only' }, { id: 'full', label: 'Full Portal' }]
  return [
    { id: 'hod', label: 'HOD Standard' },
    { id: 'faculty', label: 'Faculty Standard' },
    { id: 'read', label: 'Read Only' },
    { id: 'full', label: 'Full Access' },
  ]
}

export const buildPortalPresetPermissions = (presetName, visibleModules, fullCatalog) => {
  const scopeModules = Array.isArray(visibleModules) && visibleModules.length ? visibleModules : fullCatalog
  const emptyAll = {}
  fullCatalog.forEach((mod) => {
    emptyAll[modulePermissionKey(mod)] = { view: false, create: false, edit: false, delete: false, export: false }
  })
  scopeModules.forEach((mod) => {
    emptyAll[modulePermissionKey(mod)] = { view: false, create: false, edit: false, delete: false, export: false }
  })

  if (presetName === 'full') {
    scopeModules.forEach((mod) => {
      emptyAll[modulePermissionKey(mod)] = { view: true, create: !mod.viewOnly, edit: !mod.viewOnly, delete: !mod.viewOnly, export: !mod.viewOnly }
    })
    return emptyAll
  }

  if (presetName === 'read') {
    scopeModules.forEach((mod) => {
      const key = modulePermissionKey(mod)
      emptyAll[key] = { view: true, create: false, edit: false, delete: false, export: !mod.viewOnly && key !== 'lab_operations' }
    })
    return emptyAll
  }

  if (presetName === 'student' || presetName === 'cr') {
    const crEditIds = presetName === 'cr' ? new Set(['notifications', 'student_attendance']) : new Set()
    const exportIds = new Set(['syllabus_management', 'timetable', 'materials', 'results', 'fees'])
    scopeModules.forEach((mod) => {
      const canEdit = crEditIds.has(mod.id)
      emptyAll[mod.id] = {
        view: true,
        create: canEdit,
        edit: canEdit,
        delete: false,
        export: exportIds.has(mod.id) || canEdit,
      }
    })
    return emptyAll
  }

  if (presetName === 'lab-assistant') {
    emptyAll.lab_operations = { view: true, create: true, edit: true, delete: false, export: false }
    emptyAll.inventory_management = { view: true, create: true, edit: true, delete: false, export: true }
    emptyAll.faculty_attendance = { view: true, create: true, edit: true, delete: false, export: false }
    emptyAll.faculty_leaves = { view: true, create: true, edit: true, delete: false, export: false }
    return emptyAll
  }

  if (presetName === 'librarian') {
    const editIds = new Set(['library', 'inventory_management'])
    scopeModules.forEach((mod) => {
      const canEdit = editIds.has(mod.id)
      emptyAll[mod.id] = { view: true, create: canEdit, edit: canEdit, delete: false, export: true }
    })
    return emptyAll
  }

  if (presetName === 'faculty') {
    const editIds = new Set(['student_attendance', 'marks', 'materials', 'faculty_leaves'])
    scopeModules.forEach((mod) => {
      const canEdit = editIds.has(mod.id)
      emptyAll[mod.id] = { view: true, create: canEdit, edit: canEdit, delete: false, export: true }
    })
    return emptyAll
  }

  return null
}
