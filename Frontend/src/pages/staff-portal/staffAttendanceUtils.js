const count = (counts, key) => {
  const value = Number(counts?.[key] || 0)
  return Number.isFinite(value) ? value : 0
}

export function summarizeAttendance(counts = {}) {
  return {
    presentDays: count(counts, 'present') + count(counts, 'late') + count(counts, 'halfDay') * 0.5,
    absentDays: count(counts, 'absent') + count(counts, 'lop'),
    leaveDays: count(counts, 'leave'),
    totalWorkingDays: ['present', 'late', 'halfDay', 'absent', 'leave', 'lop', 'notMarked']
      .reduce((total, key) => total + count(counts, key), 0),
  }
}

export function paginateAttendanceRecords(records = [], page = 1, pageSize = 10) {
  const size = Math.max(1, Math.floor(Number(pageSize) || 1))
  const totalPages = Math.max(1, Math.ceil(records.length / size))
  const currentPage = Math.min(totalPages, Math.max(1, Math.floor(Number(page) || 1)))
  const start = (currentPage - 1) * size
  return {
    page: currentPage,
    totalPages,
    rows: records.slice(start, start + size),
    firstRecord: records.length ? start + 1 : 0,
    lastRecord: Math.min(start + size, records.length),
  }
}

export function isCheckInDateAllowed(requestedDate, today) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(today || '')) && String(requestedDate || '').slice(0, 10) === today
}
