import { getAuthStorage } from '../../auth/auth.js'

export const STAFF_ATTENDANCE_STORAGE_KEY = 'nonTeachingAttendance'
const WEEKEND_DAYS = new Set([0, 6])
const SAMPLE_HOLIDAYS = new Set(['01-01', '01-26', '08-15', '10-02', '12-25'])
const SAMPLE_JOINING_DATE = '2024-06-17'
const SAMPLE_SHIFT = { name: 'General Staff Shift', start: '09:00', end: '17:00' }

export const localDateIso = (date = new Date()) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
export const localMonthKey = (date = new Date()) => localDateIso(date).slice(0, 7)
export const localMonthLabel = key => {
  const [year, month] = key.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}
export const shiftLocalMonth = (key, delta) => {
  const [year, month] = key.split('-').map(Number)
  const date = new Date(year, month - 1 + delta, 1)
  return localMonthKey(date)
}

const authIdentity = () => {
  const storage = getAuthStorage()
  return {
    userId: storage?.getItem('btech-user-id')?.trim() || '',
    employeeId: storage?.getItem('btech-employee-id')?.trim() || storage?.getItem('btech-employee-user-id')?.trim() || '',
    email: storage?.getItem('btech-user-email')?.trim() || '',
    name: storage?.getItem('btech-user-name')?.trim() || '',
    designation: storage?.getItem('btech-user-designation')?.trim() || '',
    designationId: storage?.getItem('btech-user-designation-id')?.trim() || '',
    departmentId: storage?.getItem('btech-user-department-id')?.trim() || '',
    department: storage?.getItem('btech-user-department')?.trim() || '',
    joiningDate: storage?.getItem('btech-user-joining-date')?.trim() || '',
    role: storage?.getItem('btech-user-assigned-role')?.trim() || '',
  }
}

const sampleEmployeeDirectory = [
  { employeeId: 'NTS-2022-048', email: 'sirisha.staff@pirnav.edu', name: 'Sirisha K.', departmentId: 'sample-chemistry', designationId: 'sample-lab-assistant', department: 'Chemistry Lab', designation: 'Lab Assistant', joiningDate: '2022-07-12', shift: { name: 'Morning Lab Shift', start: '08:30', end: '16:30' } },
  { employeeId: 'NTS-2024-031', email: 'sandhya.staff@pirnav.edu', name: 'Sandhya Amirepelli', departmentId: 'sample-administration', designationId: 'sample-admin-assistant', department: 'Administration', designation: 'Administrative Assistant', joiningDate: '2024-06-17', shift: SAMPLE_SHIFT },
]

const stableSampleId = identity => {
  const source = identity.employeeId || identity.userId || identity.email || 'non-teaching-staff'
  const suffix = [...source.toLowerCase()].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 7).toString(36).toUpperCase()
  return `NTS-SAMPLE-${suffix}`
}

export function resolveLocalStaffEmployee(identity = authIdentity()) {
  const normalize = value => String(value || '').trim().toLowerCase()
  const directoryMatch = sampleEmployeeDirectory.find(employee =>
    (identity.employeeId && normalize(employee.employeeId) === normalize(identity.employeeId))
    || (identity.email && normalize(employee.email) === normalize(identity.email)))
  if (directoryMatch) return { ...directoryMatch, ...Object.fromEntries(['employeeId','departmentId','department','designationId','designation','joiningDate'].filter(key => identity[key]).map(key => [key, identity[key]])), name: identity.name || directoryMatch.name, email: identity.email || directoryMatch.email, userId: identity.userId, hasActiveShift: true, status: 'Active' }

  const displayName = identity.name || 'Non-Teaching Staff Member'
  const designation = identity.designation || identity.role || 'Administrative Assistant'
  const labRole = /lab|technician/i.test(designation)
  return {
    employeeId: identity.employeeId || stableSampleId(identity),
    userId: identity.userId,
    email: identity.email,
    name: displayName,
    department: identity.department || (labRole ? 'Science Laboratory' : 'Administration'),
    departmentId: identity.departmentId || '',
    designationId: identity.designationId || '',
    designation,
    joiningDate: identity.joiningDate || SAMPLE_JOINING_DATE,
    shift: labRole ? { name: 'Morning Lab Shift', start: '08:30', end: '16:30' } : SAMPLE_SHIFT,
    hasActiveShift: true,
    status: 'Active',
    isSample: true,
  }
}

const employeeStorageId = employee => String(employee.employeeId || employee.email || employee.userId).trim().toLowerCase()
const safeReadStore = () => {
  try {
    const raw = window.localStorage.getItem(STAFF_ATTENDANCE_STORAGE_KEY)
    if (!raw) return { version: 1, employees: {} }
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || !parsed.employees || typeof parsed.employees !== 'object') return { version: 1, employees: {} }
    return parsed
  } catch {
    return { version: 1, employees: {} }
  }
}
const safeWriteStore = store => {
  try {
    window.localStorage.setItem(STAFF_ATTENDANCE_STORAGE_KEY, JSON.stringify(store))
  } catch {
    throw new Error('Attendance could not be saved in this browser. Check that local storage is available and has free space.')
  }
}
const dateAtNoon = iso => new Date(`${iso}T12:00:00`)
const isHoliday = iso => SAMPLE_HOLIDAYS.has(iso.slice(5))
export const isLocalScheduledWorkday = iso => {
  const day = dateAtNoon(iso).getDay()
  return !WEEKEND_DAYS.has(day) && !isHoliday(iso)
}
const addIsoDay = iso => {
  const date = dateAtNoon(iso)
  date.setDate(date.getDate() + 1)
  return localDateIso(date)
}
const durationParts = (checkIn, checkOut) => {
  const start = new Date(checkIn).getTime()
  const end = new Date(checkOut).getTime()
  const minutes = Math.max(0, Math.floor((end - start) / 60000))
  return { minutes, text: `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m` }
}
const formatTime = value => value ? new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—'
const formatShiftTime = value => {
  if (typeof value !== 'string' || !/^\d{1,2}:\d{2}$/.test(value)) return 'Time unavailable'
  const [hour, minute] = value.split(':').map(Number)
  const period = hour >= 12 ? 'PM' : 'AM'
  return `${String(hour % 12 || 12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`
}
export function formatEmployeeShift(shift) {
  if (typeof shift === 'string') return shift.trim() || 'No active shift assigned'
  if (!shift || typeof shift !== 'object' || Array.isArray(shift)) return 'No active shift assigned'
  const name = typeof shift.name === 'string' && shift.name.trim() ? shift.name.trim() : 'Assigned shift'
  return `${name} (${formatShiftTime(shift.start)} – ${formatShiftTime(shift.end)})`
}
const isLate = (instant, shift) => {
  const date = new Date(instant)
  const [hour, minute] = shift.start.split(':').map(Number)
  return date.getHours() * 60 + date.getMinutes() > hour * 60 + minute + 10
}

function createSeedRecord(date, employee) {
  const day = Number(date.slice(-2))
  const ordinal = Number(date.slice(0, 4)) * 372 + Number(date.slice(5, 7)) * 31 + day
  const [shiftHour, shiftMinute] = employee.shift.start.split(':').map(Number)
  const checkInMinute = shiftHour * 60 + shiftMinute - 12 + (ordinal % 34)
  const checkIn = new Date(`${date}T${String(Math.floor(checkInMinute / 60)).padStart(2, '0')}:${String(checkInMinute % 60).padStart(2, '0')}:00`)
  const status = ordinal % 29 === 0 ? 'Half Day' : isLate(checkIn.toISOString(), employee.shift) ? 'Late' : 'Present'
  const workedMinutes = status === 'Half Day' ? 225 : 7 * 60 + (ordinal % 43)
  const checkOut = new Date(checkIn.getTime() + workedMinutes * 60000)
  return { employeeId: employee.employeeId, date, checkIn: checkIn.toISOString(), checkOut: checkOut.toISOString(), status, sample: true }
}

function getEmployeeStore(employee, now) {
  const store = safeReadStore()
  const key = employeeStorageId(employee)
  let account = store.employees[key]
  if (!account || !Array.isArray(account.records)) {
    const records = []
    for (let date = employee.joiningDate; date < localDateIso(now); date = addIsoDay(date)) {
      if (!isLocalScheduledWorkday(date)) continue
      const ordinal = Number(date.slice(0, 4)) * 372 + Number(date.slice(5, 7)) * 31 + Number(date.slice(-2))
      if (ordinal % 41 === 0) {
        records.push({ employeeId: employee.employeeId, date, status: 'Leave', approved: true, leaveType: 'Casual Leave', sample: true })
      } else if (ordinal % 23 === 0) {
        records.push({ employeeId: employee.employeeId, date, status: 'Absent', sample: true })
      } else {
        records.push(createSeedRecord(date, employee))
      }
    }
    account = { employee: { ...employee }, records }
    store.employees[key] = account
    safeWriteStore(store)
  }
  account.records = account.records.filter(record => record && /^\d{4}-\d{2}-\d{2}$/.test(record.date) && record.date >= employee.joiningDate && record.employeeId === employee.employeeId)
  return { store, key, account }
}

export function buildLocalMonthlyAttendance(employee, records, monthKey, now = new Date()) {
  const [year, month] = monthKey.split('-').map(Number)
  const daysInMonth = new Date(year, month, 0).getDate()
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay()
  const today = localDateIso(now)
  const byDate = new Map(records.map(record => [record.date, record]))
  const counts = { present: 0, late: 0, halfDay: 0, absent: 0, leave: 0, lop: 0, holiday: 0, weeklyOff: 0, notMarked: 0 }
  const monthRecords = []

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${monthKey}-${String(day).padStart(2, '0')}`
    if (date < employee.joiningDate) continue
    const weekday = dateAtNoon(date).toLocaleDateString('en-GB', { weekday: 'long' })
    let record = byDate.get(date)
    let status = record?.status
    if (!status && isHoliday(date)) status = 'Holiday'
    else if (!status && WEEKEND_DAYS.has(dateAtNoon(date).getDay())) status = 'Weekly off'
    else if (!status && date > today) status = 'Scheduled'
    else if (!status && date === today) status = 'Not Marked'
    else if (!status) status = 'Absent'

    if (status === 'Holiday') counts.holiday += 1
    else if (status === 'Weekly off') counts.weeklyOff += 1
    else if (status === 'Present') counts.present += 1
    else if (status === 'Late') counts.late += 1
    else if (status === 'Half Day') counts.halfDay += 1
    else if (status === 'Absent') counts.absent += 1
    else if (status === 'Leave') counts.leave += 1
    else if (status === 'Loss of Pay') counts.lop += 1
    else if (status === 'Not Marked') counts.notMarked += 1

    const duration = record?.checkIn && record?.checkOut ? durationParts(record.checkIn, record.checkOut) : null
    monthRecords.push({
      date, day: weekday, dayNum: day,
      checkIn: formatTime(record?.checkIn), checkOut: formatTime(record?.checkOut),
      rawCheckIn: record?.checkIn || '', rawCheckOut: record?.checkOut || '',
      hours: duration?.text || (record?.checkIn ? 'In shift' : '—'),
      status, remarks: record?.leaveType ? `${record.leaveType} · Approved` : record?.sample ? 'Sample attendance record' : '',
      attendanceId: record ? `${employeeStorageId(employee)}:${date}` : null,
    })
  }

  const attended = counts.present + counts.late + counts.halfDay * 0.5
  const workingTotal = counts.present + counts.late + counts.halfDay + counts.absent + counts.leave + counts.lop
  return {
    monthKey, monthLabel: localMonthLabel(monthKey), year, monthIndex: month - 1,
    totalDays: daysInMonth, firstDayOfWeek, joiningDate: employee.joiningDate,
    records: monthRecords, counts, attended, workingTotal,
    percentage: workingTotal ? `${((attended / workingTotal) * 100).toFixed(1)}%` : '—',
  }
}

export function getLocalAttendanceSnapshot({ monthKey = localMonthKey(), now = new Date(), identity = authIdentity() } = {}) {
  const employee = resolveLocalStaffEmployee(identity)
  const { account } = getEmployeeStore(employee, now)
  const records = account.records
  const attendanceMonth = buildLocalMonthlyAttendance(employee, records, monthKey, now)
  const todayRecord = records.find(record => record.date === localDateIso(now))
  const today = localDateIso(now)
  return {
    identity: { ...employee, facultyId: employee.employeeId, shiftLabel: formatEmployeeShift(employee.shift) },
    monthKey,
    attendanceMonth,
    todayAttendance: {
      date: today,
      available: true,
      attendanceId: todayRecord ? `${employeeStorageId(employee)}:${today}` : null,
      checkedIn: Boolean(todayRecord?.checkIn),
      checkInTime: formatTime(todayRecord?.checkIn),
      rawCheckIn: todayRecord?.checkIn || '',
      checkedOut: Boolean(todayRecord?.checkOut),
      checkOutTime: formatTime(todayRecord?.checkOut),
      rawCheckOut: todayRecord?.checkOut || '',
      workedHours: todayRecord?.checkIn && todayRecord?.checkOut ? durationParts(todayRecord.checkIn, todayRecord.checkOut).text : '',
      status: todayRecord?.status || 'Not Marked',
    },
    apiHealth: { attendance: 'ok' },
    rawAttendance: records,
  }
}

export function recordLocalCheckIn(employee, now = new Date()) {
  const date = localDateIso(now)
  if (date < employee.joiningDate) throw new Error('Check-in is unavailable before your Date of Joining.')
  if (!employee.hasActiveShift) throw new Error('No active shift is assigned to your employee profile.')
  if (!isLocalScheduledWorkday(date)) throw new Error('Check-in is available on scheduled working days only.')
  const { store, key, account } = getEmployeeStore(employee, now)
  let record = account.records.find(item => item.date === date)
  if (record?.checkIn) throw new Error('You have already checked in today.')
  if (!record) {
    record = { employeeId: employee.employeeId, date, sample: false }
    account.records.push(record)
  }
  record.checkIn = now.toISOString()
  record.status = isLate(record.checkIn, employee.shift) ? 'Late' : 'Present'
  store.employees[key] = account
  safeWriteStore(store)
  return record
}

export function recordLocalCheckOut(employee, now = new Date()) {
  const date = localDateIso(now)
  const { store, key, account } = getEmployeeStore(employee, now)
  const record = account.records.find(item => item.date === date)
  if (!record?.checkIn) throw new Error('Complete check-in before checking out.')
  if (record.checkOut) throw new Error('You have already checked out today.')
  record.checkOut = now.toISOString()
  const duration = durationParts(record.checkIn, record.checkOut)
  if (duration.minutes < 4 * 60) record.status = 'Half Day'
  store.employees[key] = account
  safeWriteStore(store)
  return record
}
