export const LIBRARY_DEMO_AS_OF_DATE = '2026-12-07'
export const LIBRARY_DEMO_FINE_RATE = 5

export const LIBRARY_DEMO_BOOKS = [
  { id: 'demo-react', bookId: 'DEMO-LIB-001', title: 'React JS Complete Guide', author: 'Alex Banks and Eve Porcello', issueDate: '2026-12-01', dueDate: '2026-12-07', returnDate: '', paidAmount: 0 },
  { id: 'demo-java', bookId: 'DEMO-LIB-002', title: 'Java Programming', author: 'Herbert Schildt', issueDate: '2026-12-03', dueDate: '2026-12-15', returnDate: '', paidAmount: 0 },
  { id: 'demo-python', bookId: 'DEMO-LIB-003', title: 'Python for Data Science', author: 'Jake VanderPlas', issueDate: '2026-11-20', dueDate: '2026-11-27', returnDate: '2026-11-25', paidAmount: 0 },
  { id: 'demo-database', bookId: 'DEMO-LIB-004', title: 'Database Management Systems', author: 'Raghu Ramakrishnan and Johannes Gehrke', issueDate: '2026-11-25', dueDate: '2026-12-02', returnDate: '2026-12-05', paidAmount: 0 },
  { id: 'demo-networks', bookId: 'DEMO-LIB-005', title: 'Advanced Computer Networks', author: 'Behrouz A. Forouzan', issueDate: '2026-12-06', dueDate: '2026-12-13', returnDate: '', paidAmount: 0 },
  { id: 'demo-software', bookId: 'DEMO-LIB-006', title: 'Software Engineering', author: 'Ian Sommerville', issueDate: '2026-11-15', dueDate: '2026-11-22', returnDate: '2026-11-22', paidAmount: 0 },
]

export function libraryDemoStorageKey(collegeId, facultyKey) {
  return `cms-faculty-library-demo:${collegeId}:${facultyKey}`
}

export function createLibraryDemoDefaults() {
  return {
    asOfDate: LIBRARY_DEMO_AS_OF_DATE,
    dailyFineRate: LIBRARY_DEMO_FINE_RATE,
    records: LIBRARY_DEMO_BOOKS.map(row => ({ ...row })),
  }
}

export function readLibraryDemo(storageKey, storage = globalThis.localStorage) {
  try {
    const saved = storage.getItem(storageKey)
    if (saved == null) {
      const seeded = createLibraryDemoDefaults()
      storage.setItem(storageKey, JSON.stringify(seeded))
      return seeded
    }
    const value = JSON.parse(saved)
    if (!value || !Array.isArray(value.records)) throw new Error('Invalid saved demo data.')
    return {
      asOfDate: /^\d{4}-\d{2}-\d{2}$/.test(value.asOfDate) ? value.asOfDate : LIBRARY_DEMO_AS_OF_DATE,
      dailyFineRate: Number.isFinite(Number(value.dailyFineRate)) && Number(value.dailyFineRate) >= 0 ? Number(value.dailyFineRate) : LIBRARY_DEMO_FINE_RATE,
      records: value.records.filter(row => row && row.id).map(row => ({ paidAmount: 0, ...row })),
    }
  } catch {
    const seeded = createLibraryDemoDefaults()
    try { storage.setItem(storageKey, JSON.stringify(seeded)) } catch { /* caller reports persistence errors when a user edits */ }
    return seeded
  }
}

export function writeLibraryDemo(storageKey, value, storage = globalThis.localStorage) {
  storage.setItem(storageKey, JSON.stringify(value))
}

const dayNumber = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return NaN
  return Date.parse(`${value}T00:00:00Z`) / 86400000
}

export function overdueDays(dueDate, endDate) {
  const due = dayNumber(dueDate), end = dayNumber(endDate)
  return Number.isFinite(due) && Number.isFinite(end) ? Math.max(0, end - due) : 0
}

export function libraryDemoStatus(row, asOfDate) {
  if (row.returnDate) return overdueDays(row.dueDate, row.returnDate) > 0 ? 'Returned Late' : 'Returned On Time'
  const overdue = overdueDays(row.dueDate, asOfDate)
  if (overdue > 0) return 'Overdue'
  const due = dayNumber(row.dueDate), today = dayNumber(asOfDate)
  return Number.isFinite(due) && Number.isFinite(today) && due - today <= 7 ? 'Due Soon' : 'Issued'
}

export function libraryFineAmount(row, asOfDate, dailyFineRate) {
  const endDate = row.returnDate || asOfDate
  return overdueDays(row.dueDate, endDate) * Math.max(0, Number(dailyFineRate) || 0)
}

export function libraryPendingFine(row, asOfDate, dailyFineRate) {
  return Math.max(0, libraryFineAmount(row, asOfDate, dailyFineRate) - Math.max(0, Number(row.paidAmount) || 0))
}

