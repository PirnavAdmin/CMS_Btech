// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { getStaffPortalNavigation } from './staffPortalConfig.js'
import { readLabAssistantDemo, writeLabAssistantDemo } from './labAssistantDemoStore.js'
import { LAB_SAMPLE_DATA } from './labAssistantSampleData.js'

const keysFor = designation => getStaffPortalNavigation({ designation }).map(item => item.key)

describe('designation and department portal scoping', () => {
  afterEach(() => localStorage.clear())

  it('keeps shared staff modules and grants lab modules only to lab roles', () => {
    const lab = keysFor('Lab Assistant')
    expect(lab).toContain('attendance-leave')
    expect(lab).not.toContain('my-attendance')
    expect(lab).not.toContain('leave')
    expect(keysFor('Lab Incharge')).toContain('attendance-leave')
    expect(lab).toContain('my-laboratories')
    expect(keysFor('Accountant')).toEqual(['dashboard', 'my-profile', 'student-accounts', 'staff-accounts', 'payroll', 'staff-claims', 'expenses', 'vendors', 'funds-grants', 'cashbook', 'reconciliation', 'tax-compliance', 'financial-statements', 'fee-reports', 'attendance-leave'])
    expect(keysFor('Accountant')).not.toContain('procurement')
    expect(keysFor('Accountant')).not.toContain('my-laboratories')
    expect(keysFor('System Administrator')).toContain('network-monitoring')
    expect(keysFor('Network Assistant')).toContain('network-support')
    expect(keysFor('Librarian')).toContain('book-issue-return')
  })

  it('resolves navigation for staff identities without an accountant designation', () => {
    const navigation = getStaffPortalNavigation({ designation: 'Non-Teaching Staff' })
    expect(navigation.map(item => item.key)).toContain('tasks')
    expect(navigation.map(item => item.key)).toContain('documents')
  })

  it('opens the Lab Incharge workspace and expands its shared operations grant to every lab screen', () => {
    const navigation = getStaffPortalNavigation({
      designation: 'Lab Incharge',
      permissions: [{ moduleKey: 'lab_operations', canView: true }],
    })
    expect(navigation.map(item => item.key)).toEqual([
      'dashboard', 'duty-roster', 'my-laboratories', 'lab-timetable', 'equipment-inventory',
      'maintenance-requests', 'stock-management', 'laboratory-operations',
    ])
    expect(getStaffPortalNavigation({ designation: 'Non-Teaching Staff', assignedRole: 'LAB_ASSISTANT' })
      .some(item => item.key === 'my-laboratories')).toBe(true)
  })

  it('keeps both legacy practical and safety routes available through Laboratory Operations', () => {
    expect(getStaffPortalNavigation({ designation: 'Lab Assistant', permissions: ['safety-inspection'] })
      .find(item => item.key === 'laboratory-operations')?.availableSections).toEqual(['safety-inspection'])
    expect(getStaffPortalNavigation({ designation: 'Lab Assistant', permissions: ['practical-support'] })
      .find(item => item.key === 'laboratory-operations')?.availableSections).toEqual(['practical-support'])
  })

  it('honors assigned module permissions and employee-specific department data', () => {
    const permitted = getStaffPortalNavigation({ designation: 'Lab Assistant', permissions: ['dashboard', 'my-attendance'] }).map(item => item.key)
    expect(permitted).toEqual(['dashboard', 'attendance-leave'])

    const cse = { employeeId: 'CSE-01', departmentId: '11', department: 'CSE' }
    const ece = { employeeId: 'ECE-01', departmentId: '12', department: 'ECE' }
    const cseData = readLabAssistantDemo(cse)
    const eceData = readLabAssistantDemo(ece)
    expect(cseData.laboratories.length).toBeGreaterThan(0)
    expect(cseData.laboratories.every(lab => lab.id.includes('CSE'))).toBe(true)
    expect(eceData.laboratories.length).toBeGreaterThan(0)
    expect(eceData.laboratories.every(lab => lab.id.includes('ECE'))).toBe(true)
    writeLabAssistantDemo({ ...cseData, recentActivity: ['CSE-only activity'] }, cse)
    expect(readLabAssistantDemo(ece).recentActivity).not.toContain('CSE-only activity')
    expect(readLabAssistantDemo(cse).recentActivity).toContain('CSE-only activity')
  })

  it('includes Exam Management only when the caller confirms screen permission', () => {
    expect(getStaffPortalNavigation({ designation: 'Staff' }).map(item => item.key)).not.toContain('exam-management')
    expect(getStaffPortalNavigation({ designation: 'Examination Head' }).map(item => item.key)).toContain('exam-management')
    const navigation = getStaffPortalNavigation({ designation: 'Staff' }, true)
    const examItems = navigation.filter(item => item.key.startsWith('exam-'))
    expect(navigation.filter(item => item.key === 'exam-management')).toHaveLength(1)
    expect(navigation.find(item => item.key === 'exam-management')).toMatchObject({
      path: '/staff-portal/exam-management',
      section: 'EXAMINATION',
    })
    expect(examItems.map(item => item.section)).toContain('EXAMINATION SETUP')
    expect(examItems.map(item => item.section)).toContain('SCHEDULING & INFRASTRUCTURE')
    expect(examItems.map(item => item.section)).toContain('STAFF & DUTIES')
    expect(examItems.map(item => item.section)).toContain('EXAMINATION OPERATIONS')
    expect(examItems.map(item => item.section)).toContain('EVALUATION & RESULTS')
    expect(navigation.filter(item => item.section === 'DASHBOARD')).toHaveLength(1)
    expect(navigation.filter(item => item.section === 'STAFF WORKSPACE').map(item => item.key)).toContain('my-attendance')
    expect(navigation.map(item => item.key)).toContain('tasks')
    expect(navigation.some(item => !item.section)).toBe(false)
    expect(navigation.map(item => item.key)).toContain('my-profile')
    expect(getStaffPortalNavigation({ designation: 'Staff', permissions: ['dashboard'] }, true).map(item => item.key)).toContain('exam-management')
  })

  it('restores and scopes the existing Science Laboratory sample data without deleting the legacy record', () => {
    const employee = { employeeId: 'SCI-01', departmentId: 'SCI', department: 'Science Laboratory' }
    const scopedKey = 'cms-lab-assistant-demo-v1:sci:sci-01'
    localStorage.setItem('cms-lab-assistant-demo-v1', JSON.stringify({ ...LAB_SAMPLE_DATA, stockRequests: [], recentActivity: [] }))
    const restored = readLabAssistantDemo(employee)
    expect(restored.laboratories).toHaveLength(LAB_SAMPLE_DATA.laboratories.length)
    expect(restored.timetable.length).toBeGreaterThan(0)
    expect(restored.equipment.length).toBeGreaterThan(0)
    expect(restored.maintenance.length).toBeGreaterThan(0)
    expect(restored.stock.length).toBeGreaterThan(0)
    expect(restored.practicals.length).toBeGreaterThan(0)
    expect(restored.safety.length).toBeGreaterThan(0)
    expect(localStorage.getItem('cms-lab-assistant-demo-v1')).not.toBeNull()
    writeLabAssistantDemo(restored, employee)
    expect(localStorage.getItem(scopedKey)).not.toBeNull()
    expect(readLabAssistantDemo(employee).laboratories).toHaveLength(LAB_SAMPLE_DATA.laboratories.length)
  })
})
