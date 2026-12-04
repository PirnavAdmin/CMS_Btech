import { useCallback, useEffect, useState } from 'react'
import { LAB_SAMPLE_DATA } from './labAssistantSampleData.js'

const STORE_KEY = 'cms-lab-assistant-demo-v1'
const CHANGE_EVENT = 'cms-lab-assistant-demo-change'
const clone = value => JSON.parse(JSON.stringify(value))
const emptyData = () => ({ laboratories: [], timetable: [], equipment: [], maintenance: [], stock: [], stockRequests: [], practicals: [], safety: [], safetyHistory: [], recentActivity: [] })
const normalizeData = data => Object.fromEntries(Object.entries(emptyData()).map(([key, fallback]) => [key, Array.isArray(data?.[key]) ? data[key] : fallback]))
const PYTHON_PRACTICAL_MATERIALS = ['35 desktop systems', 'Python 3', 'Projector', 'Practical manuals']
const PYTHON_PRACTICAL_CHECKLIST = ['Switch on all 35 computers', 'Check Python 3 installation', 'Verify internet connectivity', 'Check projector and display', 'Arrange practical manuals', 'Confirm faculty requirements']
const syncPythonPracticalDefaults = data => ({
  ...data,
  practicals: data.practicals.map(session => {
    const isPythonPractical = String(session.subject || '').toLowerCase().includes('python')
      || session.materials?.some(item => String(item).toLowerCase().includes('python'))
    if (!isPythonPractical) return session

    const checklist = Array.isArray(session.checklist) ? session.checklist : []
    const checked = Array.isArray(session.checked) ? session.checked : []
    const legacyStepMap = {
      'Check Python installation': 'Check Python 3 installation',
      'Verify network access': 'Verify internet connectivity',
      'Test projector': 'Check projector and display',
    }
    const nextChecked = [...new Set(checked.map(step => legacyStepMap[step] || step))]
    return {
      ...session,
      materials: PYTHON_PRACTICAL_MATERIALS,
      checklist: PYTHON_PRACTICAL_CHECKLIST,
      checked: nextChecked,
      status: session.status === 'Completed' && nextChecked.length < PYTHON_PRACTICAL_CHECKLIST.length ? 'Preparation pending' : session.status,
    }
  }),
})
const employeeStoreKey = employee => `${STORE_KEY}:${String(employee?.departmentId || employee?.department || 'unassigned').toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${String(employee?.employeeId || employee?.email || employee?.userId || 'staff').toLowerCase().replace(/[^a-z0-9@.-]+/g, '-')}`
const departmentCode = employee => `${employee?.department || ''} ${employee?.departmentCode || ''}`.toLowerCase()
const copyForDepartment = (value, department) => {
  if (Array.isArray(value)) return value.map(item => copyForDepartment(item, department))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === 'department' ? department : copyForDepartment(item, department)]))
  if (typeof value === 'string') return value.replace(/CSE/g, 'SCI').replace(/Computer Science/gi, department)
  return value
}
const seedForEmployee = employee => {
  const department = departmentCode(employee)
  if (/\b(cse|computer science)\b/.test(department)) return { ...clone(LAB_SAMPLE_DATA), stockRequests: [], safetyHistory: [], recentActivity: [] }
  if (/\b(ece|electronics|electrical)\b/.test(department)) {
    const data = { ...clone(LAB_SAMPLE_DATA), stockRequests: [], safetyHistory: [], recentActivity: [] }
    const labNames = new Map()
    data.laboratories = data.laboratories.map(lab => {
      const name = lab.name.replace(/Programming|Python|Networking|Project/g, 'Electronics')
      labNames.set(lab.name, name)
      return { ...lab, id: lab.id.replace('CSE', 'ECE'), name, department: employee.department || 'ECE', description: 'Electronics and communication practicals for assigned department batches.' }
    })
    data.timetable = data.timetable.map(row => ({ ...row, batch: row.batch.replace('CSE', 'ECE'), subject: row.subject.replace(/Java|Python|DBMS|Networking|Web Technology|Project Work/g, 'Electronics'), lab: labNames.get(row.lab) || row.lab }))
    data.equipment = data.equipment.map(row => ({ ...row, location: labNames.get(row.location) || row.location }))
    data.maintenance = data.maintenance.map(row => ({ ...row, lab: labNames.get(row.lab) || row.lab }))
    data.practicals = data.practicals.map(row => ({ ...row, batch: row.batch.replace('CSE', 'ECE'), subject: row.subject.replace(/Java Programming|Python Programming/g, 'Electronics Practical'), lab: labNames.get(row.lab) || row.lab }))
    data.safety = data.safety.map(row => ({ ...row, area: labNames.get(row.area) || row.area }))
    return data
  }
  if (/\b(science laboratory|laboratory|chemistry lab)\b/.test(department)) {
    const data = copyForDepartment(clone(LAB_SAMPLE_DATA), employee.department || 'Science Laboratory')
    data.stockRequests = []
    data.safetyHistory = []
    data.recentActivity = []
    data.laboratories = data.laboratories.map((lab, index) => ({ ...lab, id: `LAB-SCI-${String(index + 1).padStart(2, '0')}`, department: employee.department || 'Science Laboratory' }))
    return data
  }
  return emptyData()
}

export function readLabAssistantDemo(employee = {}) {
  const key = employeeStoreKey(employee)
  try {
    const saved = localStorage.getItem(key)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (parsed && Array.isArray(parsed.laboratories) && Array.isArray(parsed.equipment)) return syncPythonPracticalDefaults(normalizeData(parsed))
    }
    // Preserve the existing shared lab demo for the current Science Laboratory
    // workspace. Keep the original key intact; the scoped copy is written on its
    // first change so data is never discarded by this migration.
    if (/\b(science laboratory|laboratory|chemistry lab)\b/.test(departmentCode(employee))) {
      const legacy = JSON.parse(localStorage.getItem(STORE_KEY) || 'null')
      if (legacy && Array.isArray(legacy.laboratories) && Array.isArray(legacy.equipment)) return syncPythonPracticalDefaults(normalizeData(legacy))
    }
  } catch { /* Invalid department-scoped data safely falls back to the scoped sample set. */ }
  return syncPythonPracticalDefaults(seedForEmployee(employee))
}

export function writeLabAssistantDemo(next, employee = {}) {
  const key = employeeStoreKey(employee)
  try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* Keep the current screen usable for this visit. */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { key, data: next } }))
  return next
}

export function useLabAssistantDemo(employee = {}) {
  const key = employeeStoreKey(employee)
  const [data, setData] = useState(() => readLabAssistantDemo(employee))
  useEffect(() => {
    setData(readLabAssistantDemo(employee))
    const sync = event => { if (event.detail?.key === key) setData(event.detail.data || readLabAssistantDemo(employee)) }
    const storage = event => { if (event.key === key) setData(readLabAssistantDemo(employee)) }
    window.addEventListener(CHANGE_EVENT, sync)
    window.addEventListener('storage', storage)
    return () => { window.removeEventListener(CHANGE_EVENT, sync); window.removeEventListener('storage', storage) }
  }, [key])
  const update = useCallback(updater => {
    const current = readLabAssistantDemo(employee)
    const next = typeof updater === 'function' ? updater(current) : updater
    setData(writeLabAssistantDemo(next, employee))
  }, [key])
  return { data, update }
}
