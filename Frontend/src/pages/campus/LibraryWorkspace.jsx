import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FiActivity, FiAlertCircle, FiArchive, FiBookOpen, FiCheckCircle, FiChevronDown, FiCopy, FiCornerDownLeft, FiDollarSign, FiEdit2, FiEye, FiFilter, FiGrid, FiHash, FiLayers, FiList, FiMoreVertical, FiPlus, FiRefreshCw, FiRotateCcw, FiSearch, FiTrash2, FiUsers, FiXCircle } from 'react-icons/fi'
import DashboardLayout from '../../layouts/DashboardLayout'
import PageHeader from '../../components/PageHeader'
import FilterPanel from '../../components/FilterPanel'
import ViewDialog from '../../components/ViewDialog'
import ExportMenu from '../../components/ExportMenu'
import TablePagination from '../../components/TablePagination'
import StatusBadge from '../../components/StatusBadge'
import ScopedModuleNotice from '../../components/ScopedModuleNotice'
import { useAcademic } from '../../context/AcademicContext'
import { useScreenAccess } from '../../auth/ScreenAccess'
import { isPortalPreview } from '../../auth/portalPreview.js'
import { studentApi } from '../../api/apiEndpoints'
import useScopedModule from '../../services/useScopedModule'
import { useLibrarianRefreshRegistration } from '../librarian/LibrarianRefreshContext.jsx'
import { call, LIBRARY_DEFAULT_CATEGORIES, loadLibrary, requireId, saveBook } from '../../services/scopedModulesService'
import { CampusServiceEmpty, CampusServiceHeader, CampusServiceViews } from './CampusServiceUI'
import './LibraryWorkspace.css'

const tabs = ['Overview', 'Books', 'Issue & Return', 'Borrowers', 'Reports']
const libraryViewIcons = [FiActivity, FiBookOpen, FiCornerDownLeft, FiUsers, FiList]
const libraryViews = tabs.map((title, index) => [title, title, libraryViewIcons[index]])
const reports = ['Circulation', 'Overdue Books', 'Fine Collection', 'Inventory', 'Category Statistics', 'Borrower History', 'Most Borrowed Books', 'Lost Book Fines']
const empty = { books: [], circulation: [], borrowers: [], fines: [], categories: [] }
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const dateOffset = (value, days) => {
  const date = new Date(`${value}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
const daysOverdue = (dueDate, asOf = today()) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dueDate || '')) || dueDate >= asOf) return 0
  return Math.floor((Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / 86400000)
}
const sampleOverdueDueDate = dateOffset(today(), -4)
const librarySampleData = {
  categories: [
    { categoryId: 'sample-cse', categoryCode: 'CSE', categoryName: 'Computer Science', status: 'Active' },
    { categoryId: 'sample-math', categoryCode: 'MATH', categoryName: 'Mathematics', status: 'Active' },
    { categoryId: 'sample-eee', categoryCode: 'EEE', categoryName: 'Electrical Engineering', status: 'Active' },
  ],
  books: [
    { id: 'sample-book-1', bookId: 'sample-book-1', title: 'Introduction to Algorithms', author: 'Thomas H. Cormen', isbn: '9780262046305', accessionNo: 'LIB-01042', categoryId: 'sample-cse', category: 'Computer Science', categoryName: 'Computer Science', publisher: 'MIT Press', edition: '4th', publicationYear: '2022', language: 'English', rack: 'CS-A12', totalCopies: 12, availableCopies: 8, issuedCopies: 4, price: 5600, status: 'Active', createdAt: '2026-11-25', description: 'A comprehensive reference for modern algorithms and data structures.' },
    { id: 'sample-book-2', bookId: 'sample-book-2', title: 'Higher Engineering Mathematics', author: 'B. S. Grewal', isbn: '9789355010999', accessionNo: 'LIB-00816', categoryId: 'sample-math', category: 'Mathematics', categoryName: 'Mathematics', publisher: 'Khanna Publishers', edition: '44th', publicationYear: '2021', language: 'English', rack: 'MA-C09', totalCopies: 18, availableCopies: 11, issuedCopies: 7, price: 920, status: 'Active', createdAt: '2026-11-22', description: 'Core mathematics topics for undergraduate engineering courses.' },
    { id: 'sample-book-3', bookId: 'sample-book-3', title: 'Electrical Machinery', author: 'P. S. Bimbhra', isbn: '9788121927727', accessionNo: 'LIB-00493', categoryId: 'sample-eee', category: 'Electrical Engineering', categoryName: 'Electrical Engineering', publisher: 'Khanna Publishers', edition: '7th', publicationYear: '2019', language: 'English', rack: 'EE-B07', totalCopies: 9, availableCopies: 0, issuedCopies: 9, price: 1150, status: 'Active', createdAt: '2026-11-20', description: 'A reference text covering electrical machines and their applications.' },
  ],
  borrowers: [
    { id: 'sample-student-1', code: '22CSE014', name: 'Aarav Sharma', type: 'Student', department: 'Computer Science', courseName: 'B.Tech CSE', admissionNumber: '22CSE014', accountStatus: 'Active' },
    { id: 'sample-student-2', code: '23ECE008', name: 'Priya Singh', type: 'Student', department: 'Electronics', courseName: 'B.Tech ECE', admissionNumber: '23ECE008', accountStatus: 'Active' },
    { id: 'sample-student-3', code: '22EEE021', name: 'Rahul Verma', type: 'Student', department: 'Electrical Engineering', courseName: 'B.Tech EEE', admissionNumber: '22EEE021', accountStatus: 'Active' },
    { id: 'sample-student-4', code: '21CSE006', name: 'Meera Joshi', type: 'Student', department: 'Computer Science', courseName: 'B.Tech CSE', admissionNumber: '21CSE006', accountStatus: 'Active' },
    { id: 'sample-faculty-1', code: 'FAC-018', name: 'Dr. Kavitha Rao', type: 'Faculty', department: 'Computer Science', accountStatus: 'Active' },
    { id: 'sample-faculty-2', code: 'FAC-027', name: 'Prof. Suresh Bhandari', type: 'Faculty', department: 'Mathematics', accountStatus: 'Active' },
  ],
  circulation: [
    { id: 'sample-issue-1', issueId: 'sample-issue-1', borrowerId: 'sample-student-1', borrowerName: 'Aarav Sharma', borrowerCode: '22CSE014', borrowerType: 'Student', bookId: 'sample-book-1', bookTitle: 'Introduction to Algorithms', accession: 'LIB-01042', category: 'Computer Science', issueDate: '2026-11-24', dueDate: '2026-12-08', status: 'Issued', overdueDays: 0 },
    { id: 'sample-issue-2', issueId: 'sample-issue-2', borrowerId: 'sample-student-2', borrowerName: 'Priya Singh', borrowerCode: '23ECE008', borrowerType: 'Student', bookId: 'sample-book-2', bookTitle: 'Higher Engineering Mathematics', accession: 'LIB-00816', category: 'Mathematics', issueDate: dateOffset(today(), -18), dueDate: sampleOverdueDueDate, status: 'Overdue', overdueDays: daysOverdue(sampleOverdueDueDate) },
    { id: 'sample-issue-3', issueId: 'sample-issue-3', borrowerId: 'sample-student-3', borrowerName: 'Rahul Verma', borrowerCode: '22EEE021', borrowerType: 'Student', bookId: 'sample-book-3', bookTitle: 'Electrical Machinery', accession: 'LIB-00493', category: 'Electrical Engineering', issueDate: '2026-11-18', dueDate: '2026-12-02', status: 'Issued', overdueDays: 0 },
    { id: 'sample-issue-4', issueId: 'sample-issue-4', borrowerId: 'sample-student-4', borrowerName: 'Meera Joshi', borrowerCode: '21CSE006', borrowerType: 'Student', bookId: 'sample-book-1', bookTitle: 'Introduction to Algorithms', accession: 'LIB-01043', category: 'Computer Science', issueDate: '2026-11-04', dueDate: '2026-11-18', returnDate: '2026-11-17', status: 'Returned', overdueDays: 0 },
  ],
  fines: [
    { id: 'sample-fine-1', fineId: 'sample-fine-1', issueId: 'sample-issue-2', borrowerId: 'sample-student-2', borrowerName: 'Priya Singh', borrowerCode: '23ECE008', department: 'Electronics', borrowerType: 'Student', bookTitle: 'Higher Engineering Mathematics', category: 'Mathematics', dueDate: sampleOverdueDueDate, assessedDate: dateOffset(today(), -3), amount: daysOverdue(sampleOverdueDueDate) * 5, paidAmount: 0, balance: daysOverdue(sampleOverdueDueDate) * 5, status: 'Pending' },
    { id: 'sample-fine-2', fineId: 'sample-fine-2', issueId: 'sample-issue-4', borrowerId: 'sample-student-4', borrowerName: 'Meera Joshi', borrowerCode: '21CSE006', department: 'Computer Science', borrowerType: 'Student', bookTitle: 'Introduction to Algorithms', category: 'Computer Science', dueDate: '2026-11-18', assessedDate: '2026-11-17', amount: 10, paidAmount: 10, balance: 0, status: 'Paid' },
  ],
}
const sampleBorrowersStorageKey = collegeId => `cms-library-sample-borrowers-${collegeId || 'default'}`
function loadSampleBorrowers(collegeId) {
  try {
    const rows = JSON.parse(localStorage.getItem(sampleBorrowersStorageKey(collegeId)))
    return Array.isArray(rows) ? rows : null
  } catch { return null }
}
const sampleBooksStorageKey = collegeId => `cms-librarian-sample-books:${collegeId || 'preview'}`
const sampleCirculationStorageKey = collegeId => `cms-librarian-sample-circulation:${collegeId || 'preview'}`
function loadSampleBooks(collegeId) {
  try {
    const rows = JSON.parse(localStorage.getItem(sampleBooksStorageKey(collegeId)) || 'null')
    return Array.isArray(rows) ? rows : librarySampleData.books
  } catch {
    return librarySampleData.books
  }
}
function loadSampleCirculation(collegeId) {
  try {
    const rows = JSON.parse(localStorage.getItem(sampleCirculationStorageKey(collegeId)) || 'null')
    return Array.isArray(rows) ? rows : librarySampleData.circulation
  } catch {
    return librarySampleData.circulation
  }
}
const activeLoan = row => ['Issued', 'Overdue'].includes(row.status)
const activeBook = row => ![false, 0, '0'].includes(row.status)
const text = value => value == null || value === '' ? '—' : value
const same = (a, b) => String(a) === String(b)
const norm = value => String(value ?? '').trim().toLowerCase()
const facultyEmploymentStatus = row => {
  const status = String(row?.employmentStatus || row?.accountStatus || '').trim()
  return ['inactive', '0', 'false', 'resigned', 'retired'].includes(status.toLowerCase()) ? 'Inactive' : 'Active'
}
const matches = (query, ...values) => values.some(value => norm(value).includes(norm(query)))
const money = value => value != null && Number.isFinite(Number(value)) ? `INR ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}` : '—'
const isbnKey = value => String(value || '').replace(/[\s-]/g, '').toUpperCase()
const validIsbn = value => {
  if (/^\d{9}[\dX]$/.test(value)) return [...value].reduce((sum, digit, index) => sum + (digit === 'X' ? 10 : Number(digit)) * (10 - index), 0) % 11 === 0
  return /^\d{13}$/.test(value) && [...value].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0) % 10 === 0
}
const bookColumns = [['id', 'Book ID'], ['title', 'Book Title / Author'], ['isbn', 'ISBN'], ['category', 'Category'], ['publisher', 'Publisher'], ['edition', 'Edition'], ['totalCopies', 'Total Copies'], ['availableCopies', 'Available'], ['issuedCopies', 'Issued'], ['rack', 'Shelf / Rack'], ['displayStatus', 'Status']]
const loanColumns = [['id', 'Issue Ref.'], ['borrowerName', 'Borrower'], ['bookTitle', 'Book'], ['accession', 'Accession'], ['issueDate', 'Issued'], ['dueDate', 'Due'], ['returnDate', 'Returned'], ['overdueDays', 'Overdue Days'], ['fineLabel', 'Fine Balance'], ['status', 'Status']]
const borrowerColumns = [['name', 'Borrower'], ['code', 'Borrower ID'], ['type', 'Type'], ['department', 'Department / Branch'], ['issued', 'Books Issued'], ['overdue', 'Overdue'], ['accountStatus', 'Status']]
const fineColumns = [['borrowerName', 'Borrower'], ['bookTitle', 'Book'], ['dueDate', 'Due'], ['overdueDays', 'Overdue Days'], ['assessedDate', 'Assessed'], ['fineLabel', 'Fine'], ['paidLabel', 'Paid'], ['balanceLabel', 'Balance'], ['status', 'Payment Status'], ['paymentDate', 'Payment Date']]
const lostFineColumns = [['borrowerName', 'Student'], ['borrowerCode', 'Student ID'], ['bookTitle', 'Book'], ['accession', 'Accession'], ['fineLabel', 'Fine Amount'], ['status', 'Payment Status']]
const categoryColumns = [['category', 'Category'], ['titles', 'Titles'], ['totalCopies', 'Total Copies'], ['availableCopies', 'Available Copies']]
const mostBorrowedColumns = [['bookTitle', 'Book'], ['category', 'Category'], ['loanCount', 'Times Issued'], ['lastIssueDate', 'Last Issued']]
const button = 'erp-btn erp-btn--secondary'
const primary = 'erp-btn erp-btn--primary'

function LibraryTable({ rows, columns, actions, dashboard = false, compact = false, emptyMessage = 'No matching records.', label }) {
  const [sort, setSort] = useState({ key: '', direction: 1 })
  const centered = key => ['id', 'isbn', 'accession', 'issueDate', 'dueDate', 'returnDate', 'overdueDays', 'fineLabel', 'paidLabel', 'balanceLabel', 'status', 'displayStatus', 'accountStatus', 'issued', 'overdue', 'loanCount', 'lastIssueDate', 'totalCopies', 'availableCopies', 'issuedCopies', 'publicationYear'].includes(key)
  const visibleRows = sort.key ? [...rows].sort((a, b) => String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? ''), undefined, { numeric: true, sensitivity: 'base' }) * sort.direction) : rows
  return <div className={`library-table-wrap${label ? ' campus-service-scroll' : ''}${compact ? ' library-table-wrap--compact' : ''}`} role={label ? 'region' : undefined} aria-label={label} tabIndex={label ? 0 : undefined} style={compact ? { flex: '0 0 auto', height: 'auto', maxHeight: 'none', overflow: 'visible' } : undefined}>
    <table className={`erp-table library-table${label ? ' campus-service-table' : ''}${dashboard ? ' library-table--dashboard' : ''}${compact ? ' library-table--compact' : ''}${columns === bookColumns ? ' library-table--catalog' : ''}${columns === loanColumns ? ' library-table--loans' : ''}${columns === fineColumns ? ' library-table--fines' : ''}${columns.length >= 7 ? ' library-table--wide' : ''}${columns.length >= 9 ? ' library-table--dense' : ''}`} style={compact ? { width: '100%', minWidth: 0, maxWidth: '100%', tableLayout: 'fixed' } : undefined}>
      <thead><tr>{columns.map(([key, label]) => <th key={key} scope="col" className={centered(key) ? 'is-centered' : ''} aria-sort={sort.key === key ? (sort.direction === 1 ? 'ascending' : 'descending') : 'none'} style={compact ? { width: 'auto', minWidth: 0, padding: '5px 4px', fontSize: 10, lineHeight: 1.25, whiteSpace: 'normal', overflowWrap: 'anywhere' } : undefined}>
        <button type="button" className="library-sort" onClick={() => setSort(current => ({ key, direction: current.key === key ? -current.direction : 1 }))}>{label}{sort.key === key && <span aria-hidden="true">{sort.direction === 1 ? ' ↑' : ' ↓'}</span>}</button>
      </th>)}{actions && <th scope="col" className="is-centered">Actions</th>}</tr></thead>
      <tbody>{visibleRows.map(row => <tr key={row.id}>
        {columns.map(([key]) => <td key={key} className={centered(key) ? 'is-centered' : ''} title={String(row[key] ?? '')} style={compact ? { width: 'auto', minWidth: 0, padding: '5px 4px', fontSize: 10, lineHeight: 1.25, whiteSpace: 'normal', overflowWrap: 'anywhere' } : undefined}>{key === 'title' ? <><strong>{row.title}</strong><small>{row.author}</small></>
          : ['status', 'displayStatus', 'accountStatus'].includes(key) && row[key] ? <StatusBadge value={row[key]} /> : text(row[key])}</td>)}
        {actions && <td className="is-centered">{actions(row)}</td>}
      </tr>)}</tbody>
    </table>
    {!rows.length && <p className="library-empty" role="status">{emptyMessage}</p>}
  </div>
}

function LibraryActivityChart({ loans }) {
  const baseDate = new Date(`${today()}T12:00:00`)
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(baseDate.getFullYear(), baseDate.getMonth() - 5 + index, 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
  const issued = months.map(month => loans.filter(row => row.issueDate?.slice(0, 7) === month).length)
  const returned = months.map(month => loans.filter(row => row.returnDate?.slice(0, 7) === month).length)
  const count = Math.max(...issued, ...returned)
  if (!count) return <p className="library-dashboard__empty">No circulation recorded in the last six months.</p>

  const tickInterval = Math.ceil(count / 3)
  const maximum = tickInterval * 3
  const point = (value, index) => `${48 + index * 100},${168 - (value / maximum) * 120}`
  const issuedPoints = issued.map(point).join(' ')
  const returnedPoints = returned.map(point).join(' ')
  return <div className="library-chart">
    <div className="library-chart__legend"><span><i className="is-issued" />Books issued</span><span><i className="is-returned" />Books returned</span></div>
    <svg viewBox="0 0 600 220" role="img" aria-label="Monthly book issues and returns for the past six months">
      {[0, 1, 2, 3].map(tick => <g key={tick}><line x1="46" x2="558" y1={168 - tick * 40} y2={168 - tick * 40} /><text x="34" y={172 - tick * 40}>{tickInterval * tick}</text></g>)}
      <polyline className="library-chart__line is-issued" points={issuedPoints} />
      <polyline className="library-chart__line is-returned" points={returnedPoints} />
      {months.map((month, index) => <g key={month}>
        <circle className="library-chart__dot is-issued" cx={48 + index * 100} cy={168 - (issued[index] / maximum) * 120} r="3.5"><title>{`${month}: ${issued[index]} issued`}</title></circle>
        <circle className="library-chart__dot is-returned" cx={48 + index * 100} cy={168 - (returned[index] / maximum) * 120} r="3.5"><title>{`${month}: ${returned[index]} returned`}</title></circle>
        <text className="library-chart__date" x={48 + index * 100} y="199">{new Date(`${month}-15T12:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'Asia/Kolkata' })}</text>
      </g>)}
    </svg>
  </div>
}

function matchCategoryText(text) {
  if (!text) return null
  // 1. EEE / Electrical
  if (/\beee\b/i.test(text) || (/\belectrical\b/i.test(text) && !/\belectronics\b/i.test(text))) {
    return 'eee'
  }
  // 2. ECE / Electronics / Communication
  if (/\bece\b|electronics?|telecom|communication|circuits?|vlsi|embedded|microprocessor/i.test(text)) {
    return 'ece'
  }
  // 3. CSE / Computer Science / Software / Programming / Cyber / Cloud / Network
  if (/\bcse\b|computer|software|programming|coding|cyber|network/i.test(text)) {
    return 'cse'
  }
  // 4. IT / Information Technology / Data Science
  if (/\bit\b|information\s+tech|info\s*tech|data\s+science|database|analytics/i.test(text)) {
    return 'it'
  }
  // 5. Mechanical / Robotics / Thermal / CAD / Manufacturing / Automobile
  if (/\bmech|mechanical|robotics|thermal|cad|cam|fluid|automobile|manufacturing|machine\s+design/i.test(text)) {
    return 'mechanical'
  }
  // 6. Civil / Structural / Construction / Surveying / Geotechnical / Concrete
  if (/\bcivil|construction|structural|surveying|concrete|geotechnical|transportation/i.test(text)) {
    return 'civil'
  }
  // 7. Mathematics / Calculus / Algebra / Statistics
  if (/\bmath|mathematics|calculus|algebra|geometry|statistics|discrete/i.test(text)) {
    return 'mathematics'
  }
  // 8. Science / Physics / Chemistry / Biology
  if (/\bsci|science|physics|chemistry|biology|materials?\s+sci/i.test(text)) {
    return 'science'
  }
  return null
}

function resolveCategoryTheme(row) {
  const cat = (row.category || row.department || '').trim()
  if (cat) {
    const matched = matchCategoryText(cat)
    if (matched) return matched
    const hash = [...cat.toLowerCase()].reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) >>> 0, 7)
    const fallbacks = ['fallback-slate', 'fallback-plum', 'fallback-amber', 'fallback-cobalt']
    return fallbacks[hash % fallbacks.length]
  }

  const title = (row.title || '').trim()
  if (title) {
    const matched = matchCategoryText(title)
    if (matched) return matched
    const hash = [...title.toLowerCase()].reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) >>> 0, 7)
    const fallbacks = ['fallback-slate', 'fallback-plum', 'fallback-amber', 'fallback-cobalt']
    return fallbacks[hash % fallbacks.length]
  }

  return 'fallback-slate'
}

function BookCoverArtwork({ theme }) {
  return <svg className="library-book-illustration" viewBox="0 0 240 210" aria-hidden="true" focusable="false">
    <circle className="library-book-illustration-ticks" cx="120" cy="105" r="98" strokeDasharray="1 7" />
    <circle className="library-book-illustration-ring" cx="120" cy="105" r="88" strokeDasharray="4 6" />
    <circle className="library-book-illustration-glow" cx="120" cy="105" r="72" />
    <circle className="library-book-illustration-core" cx="120" cy="105" r="28" />
    <path className="library-book-illustration-cross" d="M120 14v10M120 186v10M29 105h10M201 105h10" />
    {theme === 'cse' ? <g className="library-book-art-lines">
      <rect x="78" y="62" width="84" height="82" rx="14" />
      <rect x="94" y="78" width="52" height="50" rx="9" />
      <path d="M94 103h52M120 78v50M78 82H60m18 20H48m30 22H60m102-42h18m-18 20h30m-30 22h18M90 62V45m20 17V34m20 28V44m20 18V33m-60 111v17m20-17v28m20-28v17m20-17v28" />
      <circle cx="120" cy="103" r="8" />
    </g> : theme === 'ece' ? <g className="library-book-art-lines">
      <path d="M48 105c18-42 36-42 54 0s36 42 54 0 36-42 54 0" />
      <path d="M48 105c18 26 36 26 54 0s36-26 54 0 36 26 54 0" strokeDasharray="3 4" opacity="0.6" />
      <circle cx="75" cy="84" r="6" /><circle cx="129" cy="105" r="7" /><circle cx="183" cy="84" r="6" />
      <line x1="120" y1="52" x2="120" y2="158" strokeDasharray="2 4" opacity="0.5" />
      <circle cx="120" cy="105" r="24" strokeDasharray="4 4" />
    </g> : theme === 'eee' ? <g className="library-book-art-lines">
      <path d="M126 48 88 104h30l-12 56 46-64h-32z" />
      <circle cx="120" cy="105" r="48" strokeDasharray="5 5" />
      <circle cx="120" cy="105" r="70" strokeDasharray="2 6" opacity="0.5" />
      <path d="M60 105h20m80 0h20M120 45v15m0 90v15" />
    </g> : theme === 'mechanical' ? <g className="library-book-art-lines">
      <circle cx="104" cy="95" r="42" />
      <circle cx="104" cy="95" r="22" />
      <circle cx="104" cy="95" r="9" />
      <path d="M104 45v10m0 80v10M54 95h10m80 0h10m-80-35 8 8m64 64 8 8m-80 0 8-8m64-64 8-8" />
      <circle cx="152" cy="132" r="26" />
      <circle cx="152" cy="132" r="13" />
      <circle cx="152" cy="132" r="5" />
      <path d="M152 100v6m0 52v6m-26-32h6m46 0h6m-37-22 5 5m28 28 5 5m-38 0 5-5m28-28 5-5" />
    </g> : theme === 'civil' ? <g className="library-book-art-lines">
      <path d="M44 148h152M52 148l68-88 68 88M120 60v88" />
      <path d="M68 148l52-44 52 44M86 148l34-22 34 22" />
      <line x1="52" y1="148" x2="188" y2="148" strokeWidth="4" />
      <circle cx="120" cy="60" r="5" /><circle cx="52" cy="148" r="4" /><circle cx="188" cy="148" r="4" />
      <path d="M44 158h152" strokeDasharray="3 5" opacity="0.6" />
    </g> : theme === 'it' ? <g className="library-book-art-lines">
      <ellipse cx="120" cy="65" rx="46" ry="15" />
      <path d="M74 65v25c0 8.3 20.6 15 46 15s46-6.7 46-15V65" />
      <path d="M74 90v25c0 8.3 20.6 15 46 15s46-6.7 46-15V90" />
      <path d="M74 115v25c0 8.3 20.6 15 46 15s46-6.7 46-15v-25" />
      <line x1="62" y1="102" x2="74" y2="102" /><circle cx="56" cy="102" r="6" />
      <line x1="166" y1="102" x2="178" y2="102" /><circle cx="184" cy="102" r="6" />
    </g> : theme === 'mathematics' ? <g className="library-book-art-lines">
      <ellipse cx="120" cy="105" rx="82" ry="32" transform="rotate(-28 120 105)" />
      <ellipse cx="120" cy="105" rx="82" ry="32" transform="rotate(28 120 105)" />
      <ellipse cx="120" cy="105" rx="43" ry="82" />
      <circle cx="120" cy="105" r="14" /><circle cx="55" cy="73" r="5" /><circle cx="183" cy="137" r="5" />
    </g> : theme === 'science' ? <g className="library-book-art-lines">
      <circle cx="120" cy="105" r="16" />
      <ellipse cx="120" cy="105" rx="76" ry="26" transform="rotate(30 120 105)" />
      <ellipse cx="120" cy="105" rx="76" ry="26" transform="rotate(-30 120 105)" />
      <ellipse cx="120" cy="105" rx="76" ry="26" transform="rotate(90 120 105)" />
      <circle cx="178" cy="138" r="5" /><circle cx="62" cy="72" r="5" /><circle cx="120" cy="30" r="5" />
    </g> : <g className="library-book-art-lines">
      <path d="m120 42 56 32v62l-56 32-56-32V74z" />
      <path d="m64 74 56 32 56-32M120 106v62" />
      <circle cx="120" cy="106" r="10" />
    </g>}
  </svg>
}

function BookCards({ rows, onView, onEdit, onDelete, canEdit, canDelete, editDisabled, deleteDisabled, actions, compact = false }) {
  return <div className="library-book-grid">
    {rows.map(row => {
      const themeKey = resolveCategoryTheme(row)
      const hasCopies = Number(row.availableCopies) > 0
      return <article className={`library-book-card${compact ? ' library-book-card--compact' : ''}`} data-cover-theme={themeKey} key={row.id}>
        {compact ? <div className="library-book-compact">
          <div className="library-book-compact__topline">
            <span className="library-book-compact__mark" aria-hidden="true">{row.imageUrl ? <img src={row.imageUrl} alt="" /> : <BookCoverArtwork theme={themeKey} />}</span>
            <div className="library-book-compact__identity">
              <span className="library-book-compact__category">{text(row.category || 'Library collection')}</span>
              <h3 title={row.title}>{text(row.title)}</h3>
              <p title={row.author}>{text(row.author)}</p>
            </div>
          </div>
          <span className={`library-book-compact__availability${hasCopies ? '' : ' is-unavailable'}`}>{hasCopies ? `${row.availableCopies} available` : 'Out of stock'}</span>
          <dl className="library-book-compact__details">
            <div><dt>ISBN</dt><dd title={row.isbn}>{text(row.isbn)}</dd></div>
            <div><dt>Category</dt><dd title={row.category}>{text(row.category)}</dd></div>
            <div><dt>Shelf</dt><dd title={row.rack}>{text(row.rack)}</dd></div>
            <div><dt>Copies</dt><dd>{Number(row.availableCopies) || 0} / {Number(row.totalCopies) || 0}</dd></div>
          </dl>
          <div className="library-book-card-footer">
            <div className="library-book-icon-actions">
              <button type="button" aria-label={`View ${row.title}`} title="View" onClick={() => onView(row)}><FiEye aria-hidden="true" /></button>
              {canEdit && <button type="button" aria-label={`Edit ${row.title}`} title="Edit" disabled={editDisabled} onClick={() => onEdit(row)}><FiEdit2 aria-hidden="true" /></button>}
              {canDelete && <button type="button" className="is-danger" aria-label={`Delete ${row.title}`} title="Delete" disabled={deleteDisabled} onClick={() => onDelete(row)}><FiTrash2 aria-hidden="true" /></button>}
              <div className="library-book-actions">{actions?.(row)}</div>
            </div>
          </div>
        </div> : <>
        <div className="library-book-stage">
          <button type="button" className="library-book-cover" data-cover-theme={themeKey} onClick={() => onView(row)} aria-label={`View details for ${row.title}`}>
            {/* 3D Gilded Paper Fore-Edge (Page Block) */}
            <span className="library-book-page-edge" aria-hidden="true" />

            {/* Hardcover Spine with Ribs, Headcaps & Vertical Gilded Title */}
            <span className="library-book-spine" aria-hidden="true">
              <span className="library-book-spine-cap top" />
              <span className="library-book-spine-title">{text(row.title)}</span>
              <span className="library-book-spine-ribs" />
              <span className="library-book-spine-cap bottom" />
            </span>

            {/* French Groove Hinge Joint */}
            <span className="library-book-hinge" aria-hidden="true" />

            {/* Luxury Bookcloth Texture & Precision Foil Inset */}
            <span className="library-book-cover-texture" aria-hidden="true" />
            <span className="library-book-cover-border" aria-hidden="true" />
            <span className="library-book-cover-art" aria-hidden="true" />
            {row.imageUrl && <img className="library-book-cover-image" src={row.imageUrl} alt="" onError={event => event.currentTarget.remove()} />}

            {/* Dynamic Holographic Foil Glare Sweep */}
            <span className="library-book-glare" aria-hidden="true" />

            {/* Satin Silk Bookmark Ribbon */}
            <span className="library-book-ribbon" aria-hidden="true" />

            {/* Cover Face Content Hierarchy */}
            <div className="library-book-cover-content">
              {/* Cover Header */}
              <div className="library-book-cover-header">
                <span className="library-book-cover-tag">{text(row.category || 'TECHNICAL SERIES')}</span>
                <span className="library-book-cover-edition">{row.edition ? `ED. ${row.edition}` : 'REF. 2026'}</span>
              </div>

              {/* Cover Title & Subtitle */}
              <div className="library-book-cover-title-wrap">
                <span className="library-book-cover-title">{text(row.title)}</span>
                <span className="library-book-cover-subtitle">{text(row.author)}</span>
              </div>

              {/* Centerpiece Cyber Hologram Artwork */}
              <div className="library-book-artwork-wrap">
                <BookCoverArtwork theme={themeKey} />
              </div>

              <div className="library-book-cover-catalog" aria-label="Book catalog details">
                <span className="library-book-cover-catalog-item is-wide"><small><FiHash aria-hidden="true" />ISBN</small><strong>{text(row.isbn)}</strong></span>
                <span className="library-book-cover-catalog-item"><small><FiLayers aria-hidden="true" />Total</small><strong>{text(row.totalCopies)}</strong></span>
                <span className={`library-book-cover-catalog-item ${!hasCopies ? 'is-unavailable' : ''}`}><small><FiCheckCircle aria-hidden="true" />Available</small><strong>{text(row.availableCopies)}</strong></span>
                <span className="library-book-cover-catalog-item"><small><FiCopy aria-hidden="true" />Issued</small><strong>{text(row.issuedCopies)}</strong></span>
                <span className="library-book-cover-catalog-item"><small><FiCheckCircle aria-hidden="true" />Status</small><strong>{activeBook(row) ? 'Active' : 'Inactive'}</strong></span>
                <span className={`library-book-cover-stock ${hasCopies ? 'is-available' : 'is-unavailable'}`}><i aria-hidden="true" />{hasCopies ? `${row.availableCopies} copies available` : 'No copies available'}</span>
              </div>

              {/* Cover Footer: University Digital Press Seal & Author Pill */}
              <div className="library-book-cover-footer">
                <span className="library-book-cover-seal" aria-hidden="true">
                  <span className="library-book-cover-seal-circle" />
                  <span>DIGITAL CAMPUS</span>
                </span>
                <span className="library-book-cover-author">
                  <span className="library-book-cover-author-dot" aria-hidden="true" />
                  <span className="library-book-cover-author-name">{text(row.author)}</span>
                </span>
              </div>
            </div>
          </button>
          <span className="library-book-shadow" aria-hidden="true" />
        </div>
        <div className="library-book-card-footer">
        <div className="library-book-icon-actions">
          <button type="button" aria-label={`View ${row.title}`} title="View" onClick={() => onView(row)}><FiEye aria-hidden="true" /></button>
          {canEdit && <button type="button" aria-label={`Edit ${row.title}`} title="Edit" disabled={editDisabled} onClick={() => onEdit(row)}><FiEdit2 aria-hidden="true" /></button>}
          {canDelete && <button type="button" className="is-danger" aria-label={`Delete ${row.title}`} title="Delete" disabled={deleteDisabled} onClick={() => onDelete(row)}><FiTrash2 aria-hidden="true" /></button>}
          <div className="library-book-actions">{actions?.(row)}</div>
        </div>
      </div>
        </>}
    </article>
    })}
    {!rows.length && <p className="library-empty" role="status">No matching records.</p>}
  </div>
}

function Details({ fields, className = 'library-details' }) {
  return <dl className={className}>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{text(value)}</dd></div>)}</dl>
}

function LibraryForm({ title, action, busy, error, onClose, onSubmit, readOnly = false, children }) {
  return <ViewDialog title={title} icon={FiBookOpen} busy={busy} onClose={onClose} showExport={false} maxWidth="780px" className="library-dialog"
    footerContent={<>
      <button className={button} type="button" disabled={busy} onClick={onClose}>Cancel</button>
      <button className={primary} type="submit" form="library-operation" disabled={busy || readOnly}>{readOnly ? 'Preview only' : busy ? 'Saving…' : action}</button>
    </>}>
    <form id="library-operation" className="library-form" onSubmit={onSubmit}>
      {error && <p className="library-error" role="alert">{error}</p>}
      <fieldset disabled={busy || readOnly}>{children}</fieldset>
    </form>
  </ViewDialog>
}

function StudentAccountEditor({ student, academicYearId, academicYearLabel, preview = false, busy, error, readOnly = false, onClose, onSave }) {
  const [validation, setValidation] = useState('')
  const submit = event => {
    event.preventDefault()
    setValidation('')
    const form = Object.fromEntries(new FormData(event.currentTarget).entries())
    if (!String(form.fullName || '').trim() || !String(form.studentCode || '').trim()) {
      setValidation('Enter the student name and student ID.'); return
    }
    if (!preview && !student?.academicYearId && !academicYearId) {
      setValidation('Choose an academic year in the portal before adding a student.'); return
    }
    onSave({
      studentCode: String(form.studentCode).trim(),
      fullName: String(form.fullName).trim(),
      email: String(form.email || '').trim() || null,
      mobile: String(form.mobile || '').trim() || null,
      gender: form.gender || null,
      dateOfBirth: form.dateOfBirth || null,
      address: String(form.address || '').trim() || null,
      academicYearId: preview ? (student?.academicYearId || academicYearId || '') : Number(student?.academicYearId || academicYearId),
      courseId: student?.courseId || null,
      branchId: student?.branchId || null,
      status: student?.status === 0 || student?.status === false ? 0 : 1,
    })
  }
  return <LibraryForm title={student ? 'Edit Student' : 'Add Student'} action={student ? 'Save Changes' : 'Add Student'} busy={busy} error={validation || error} readOnly={readOnly} onClose={onClose} onSubmit={submit}>
    <p className="library-hint library-full-field">This creates a campus student record. Active student records are available for library borrowing.</p>
    <label>Student ID / Roll Number<input className="erp-input" name="studentCode" required maxLength={50} defaultValue={student?.studentCode || student?.code || ''} placeholder="e.g. 24CSE018" /><small className="library-field-help">Use the ID assigned in the campus student directory.</small></label>
    <label>Full Name<input className="erp-input" name="fullName" required maxLength={150} defaultValue={student?.fullName || student?.studentName || student?.name || ''} placeholder="e.g. Asha Rao" /></label>
    <label>Academic Year<input className="erp-input" readOnly value={student?.academicYearName || academicYearLabel || (academicYearId ? `Academic year ${academicYearId}` : 'Select an academic year in the portal')} /></label>
    <label>Email<input className="erp-input" name="email" type="email" maxLength={150} defaultValue={student?.email || ''} placeholder="e.g. student@college.edu" /></label>
    <label>Mobile Number<input className="erp-input" name="mobile" inputMode="tel" maxLength={20} defaultValue={student?.mobile || ''} placeholder="e.g. 9876543210" /></label>
    <label>Gender<select className="erp-select" name="gender" defaultValue={student?.gender || ''}><option value="">Prefer not to say</option><option value="Male">Male</option><option value="Female">Female</option><option value="Other">Other</option></select></label>
    <label>Date of Birth<input className="erp-input" name="dateOfBirth" type="date" max={new Date().toISOString().slice(0, 10)} defaultValue={String(student?.dateOfBirth || '').slice(0, 10)} /></label>
    <label className="library-full-field">Address<input className="erp-input" name="address" maxLength={500} defaultValue={student?.address || ''} placeholder="House, street, city (optional)" /></label>
  </LibraryForm>
}

function FacultyLibraryAccountEditor({ faculty, onClose, onSave }) {
  const submit = event => {
    event.preventDefault()
    const form = Object.fromEntries(new FormData(event.currentTarget).entries())
    onSave({ employeeId: form.employeeId.trim(), fullName: form.fullName.trim(), department: form.department.trim(), email: form.email.trim(), borrowLimit: form.borrowLimit, employmentStatus: form.employmentStatus })
  }
  return <LibraryForm title={faculty ? 'Edit faculty library account' : 'Add faculty library account'} action={faculty ? 'Save changes' : 'Add faculty'} onClose={onClose} onSubmit={submit}>
    <p className="library-hint library-full-field">Sample directory changes stay in this browser. Faculty borrowing is not enabled in circulation.</p>
    <label>Employee ID<input className="erp-input" name="employeeId" required maxLength={50} defaultValue={faculty?.code || faculty?.employeeId || ''} /></label>
    <label>Faculty name<input className="erp-input" name="fullName" required maxLength={150} defaultValue={faculty?.name || faculty?.fullName || ''} /></label>
    <label>Department<input className="erp-input" name="department" required maxLength={120} defaultValue={faculty?.department || ''} /></label>
    <label>Email<input className="erp-input" name="email" type="email" maxLength={150} defaultValue={faculty?.email || ''} /></label>
    <label>Borrowing limit<input className="erp-input" name="borrowLimit" type="number" min="0" max="50" defaultValue={faculty?.borrowLimit || '5'} required /></label>
    <label>Account status<select className="erp-select" name="employmentStatus" defaultValue={faculty ? facultyEmploymentStatus(faculty) : 'Active'}><option>Active</option><option>Inactive</option></select></label>
  </LibraryForm>
}

function BookEditor({ book, books, categories, stockOnly, onSave, ...dialog }) {
  const [form, setForm] = useState(() => ({
    title: book?.title ?? '', author: book?.author ?? '', isbn: book?.isbn ?? '', accessionNo: book?.accessionNo ?? (stockOnly ? '' : `LIB-${Date.now()}`),
    categoryId: book?.categoryId ?? '', totalCopies: book?.totalCopies ?? '', publisher: book?.publisher ?? '',
    edition: book?.edition ?? '', publicationYear: book?.publicationYear ?? '', language: book?.language ?? 'English',
    rack: book?.rack ?? '', description: book?.description ?? '', imageUrl: book?.imageUrl ?? '', price: book?.price ?? '',
  }))
  const [validation, setValidation] = useState('')
  const categoryOptions = [
    ...categories.filter(activeBook).map(row => ({ value: String(row.categoryId), label: row.categoryName })),
    ...LIBRARY_DEFAULT_CATEGORIES
      .filter(defaultCategory => !categories.some(row =>
        norm(row.categoryCode) === norm(defaultCategory.categoryCode) ||
        norm(row.categoryName) === norm(defaultCategory.categoryName)))
      .map(defaultCategory => ({ value: `default:${defaultCategory.categoryCode}`, label: defaultCategory.categoryName })),
  ]
  const field = (key, label, { help, ...attrs } = {}) => <label>{label}<input className="erp-input" aria-label={label} {...attrs} value={form[key]}
    onChange={event => setForm({ ...form, [key]: event.target.value })} />{help && <small className="library-field-help">{help}</small>}</label>
  const submit = event => {
    event.preventDefault()
    setValidation('')
    const isbn = isbnKey(form.isbn)
    if (!form.title.trim() || !form.author.trim() || !form.accessionNo.trim() || !form.language.trim()) {
      setValidation('Enter a title, author, accession number and language.'); return
    }
    if (isbn && isbn !== isbnKey(book?.isbn) && !validIsbn(isbn)) {
      setValidation('Enter a valid ISBN-10 or ISBN-13, or leave it blank.'); return
    }
    if (books.some(row => row.id !== book?.id && (
      norm(row.accessionNo) === norm(form.accessionNo) || (isbn && isbnKey(row.isbn) === isbn) ||
      (!isbn && !row.isbn && norm(row.title) === norm(form.title) && norm(row.author) === norm(form.author) && norm(row.edition) === norm(form.edition))
    ))) {
      setValidation('A matching catalog record already exists. Manage its stock to add copies.'); return
    }
    if (Number(form.totalCopies) < (book?.issuedCopies || 0)) {
      setValidation('Total copies must cover all copies already issued.'); return
    }
    if (form.imageUrl && !/^https:\/\//i.test(form.imageUrl)) {
      setValidation('Enter a secure HTTPS image URL, or leave it blank.'); return
    }
    if (form.price !== '' && (!Number.isFinite(Number(form.price)) || Number(form.price) < 0 || Number(form.price) > 99999999.99)) {
      setValidation('Enter a valid price from 0 to 99,999,999.99.'); return
    }
    onSave({ ...form, price: form.price === '' ? null : Number(form.price), isbn: form.isbn === book?.isbn ? book.isbn : isbn })
  }
  const stock = field('totalCopies', 'Number of Copies', { required: true, type: 'number', min: Math.max(1, book?.issuedCopies || 0), max: 2147483647, placeholder: 'e.g. 3', help: 'Enter the total physical copies for this title. Register each copy in Inventory.' })
  return <LibraryForm {...dialog} title={stockOnly ? 'Manage Copies' : book ? 'Edit Book' : 'Add Book'} action={stockOnly ? 'Save Stock' : 'Save Book'} onSubmit={submit} error={validation || dialog.error}>
    {stockOnly ? <>
      <div className="library-full-field"><Details fields={[[ 'Book', book.title ], [ 'Accession', book.accessionNo ], [ 'Available', book.availableCopies ], [ 'Issued', book.issuedCopies ]]} />
        <p className="library-hint">Stock is tracked per catalog title. Individual copy barcodes are unavailable.</p></div>
      {stock}
    </> : <>
      <p className="library-hint library-full-field">Add the book details and number of physical copies. ISBN is optional and validated automatically when provided.</p>
      <section className="library-form-section library-full-field">
        <div className="library-form-section__heading"><h3>Book details</h3><p>Identify the title and its place in the catalog.</p></div>
        <div className="library-form-section__grid">
          {field('title', 'Book Title', { required: true, maxLength: 255, placeholder: 'e.g. Introduction to Algorithms' })}
          {field('author', 'Author', { required: true, maxLength: 200, placeholder: 'e.g. Thomas H. Cormen' })}
          <label><span>ISBN <span className="library-label-optional">Optional</span></span><input className="erp-input" maxLength={20} placeholder="10 or 13 digit ISBN" value={form.isbn}
            onChange={event => setForm({ ...form, isbn: event.target.value })} /><small className="library-field-help">Leave blank if unavailable. The ISBN is checked automatically if entered.</small></label>
          <label>Accession Number<input className="erp-input" aria-label="Accession Number" required maxLength={50} value={form.accessionNo}
            onChange={event => setForm({ ...form, accessionNo: event.target.value })} /><small className="library-field-help">Internal library catalog ID. A unique number is generated for you.</small></label>
          <label>Category<select className="erp-select" aria-label="Category" required value={form.categoryId} onChange={event => setForm({ ...form, categoryId: event.target.value })}>
            <option value="">Select category</option>
            {categoryOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select><small className="library-field-help">Choose the subject area readers will use to find this title.</small></label>
          {field('publisher', 'Publisher', { maxLength: 200, placeholder: 'e.g. MIT Press' })}
          {field('edition', 'Edition', { maxLength: 50, placeholder: 'e.g. 4th edition' })}
          {field('publicationYear', 'Publication Year', { type: 'number', min: 1901, max: 2155, placeholder: 'e.g. 2022' })}
          {field('language', 'Language', { required: true, maxLength: 50, placeholder: 'e.g. English' })}
        </div>
      </section>
      <section className="library-form-section library-full-field">
        <div className="library-form-section__heading"><h3>Copies and location</h3><p>Set the catalog quantity and shelf. Register each physical copy separately in Inventory; registering copies increases this total.</p></div>
        <div className="library-form-section__grid">{stock}
          {field('rack', 'Shelf / Rack', { maxLength: 100, placeholder: 'e.g. CSE-A2' })}
        </div>
      </section>
      {field('price', 'Price (₹)', { type: 'number', min: 0, max: 99999999.99, step: '0.01', placeholder: 'e.g. 560.00', help: 'Optional purchase price in rupees.' })}
      <label className="library-full-field">Book Cover Image URL<input className="erp-input" type="url" inputMode="url" placeholder="https://…" value={form.imageUrl}
        onChange={event => setForm({ ...form, imageUrl: event.target.value })} /><small className="library-field-help">Use a publicly accessible HTTPS image link. The preview appears in the book grid.</small></label>
      {form.imageUrl && <div className="library-image-preview library-full-field"><img src={form.imageUrl} alt="Book cover preview" onError={event => { event.currentTarget.hidden = true }} onLoad={event => { event.currentTarget.hidden = false }} /></div>}
      <label className="library-full-field">Description<textarea className="erp-input" maxLength={1000} rows={2} value={form.description}
        onChange={event => setForm({ ...form, description: event.target.value })} placeholder="A short summary to help readers identify the book" /><small className="library-field-help">Optional. Do not copy a long publisher description.</small></label>
    </>}
  </LibraryForm>
}

function IssueSearchPicker({ id, label, placeholder, query, setQuery, items, selected, onSelect, getPrimary, getSecondary, getSearchValues, emptyMessage }) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const matchesFound = items.filter(item => matches(query, ...getSearchValues(item)))
  const options = (query.trim() ? matchesFound : items).slice(0, 6)
  const choose = item => {
    onSelect(item)
    setQuery('')
    setActiveIndex(-1)
    setOpen(false)
  }
  return <div className="library-issue-picker library-full-field">
    <label htmlFor={id}>{label}</label>
    {selected && !open ? <div className="library-issue-picker__selected">
      <span className="library-issue-picker__selected-icon" aria-hidden="true">✓</span>
      <span className="library-issue-picker__selected-copy"><strong>{getPrimary(selected)}</strong><small>{getSecondary(selected)}</small></span>
      <button type="button" className={button} onClick={() => { setOpen(true); setActiveIndex(-1) }}>Change</button>
    </div> : <div className="library-issue-picker__control">
      <FiSearch aria-hidden="true" />
      <input id={id} className="erp-input" type="search" role="combobox" aria-autocomplete="list" aria-expanded={open}
        aria-controls={`${id}-results`} aria-activedescendant={open && options[activeIndex] ? `${id}-option-${activeIndex}` : undefined}
        autoComplete="off" placeholder={placeholder} value={query}
        onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setActiveIndex(-1); setOpen(true) }}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' && options.length) { event.preventDefault(); setOpen(true); setActiveIndex(index => Math.min(index + 1, options.length - 1)) }
          if (event.key === 'ArrowUp' && options.length) { event.preventDefault(); setActiveIndex(index => index < 1 ? options.length - 1 : index - 1) }
          if (event.key === 'Enter' && open && options.length) { event.preventDefault(); choose(options[activeIndex < 0 ? 0 : activeIndex]) }
          if (event.key === 'Escape') { setOpen(false); setQuery(''); setActiveIndex(-1) }
        }} />
      {query && <button type="button" className="library-issue-picker__clear" aria-label={`Clear ${label.toLowerCase()} search`} onClick={() => { setQuery(''); setActiveIndex(-1); setOpen(true) }}>×</button>}
      {open && <div className="library-issue-picker__results" id={`${id}-results`} role="listbox" aria-label={`${label} results`}>
        <div className="library-issue-picker__results-heading">{query.trim() ? `${matchesFound.length} match${matchesFound.length === 1 ? '' : 'es'}${matchesFound.length > options.length ? ' · showing first 6' : ''}` : `${items.length} available · showing up to 6`}</div>
        {options.length ? options.map((item, index) => <button type="button" role="option" aria-selected={index === activeIndex} id={`${id}-option-${index}`} className="library-issue-picker__option" key={item.id}
          onMouseEnter={() => setActiveIndex(index)} onClick={() => choose(item)}>
          <span className="library-issue-picker__option-copy"><strong>{getPrimary(item)}</strong><small>{getSecondary(item)}</small></span>
        </button>) : <p className="library-issue-picker__empty">{emptyMessage}</p>}
        {selected && <button type="button" className="library-issue-picker__cancel" onClick={() => { setOpen(false); setQuery('') }}>Keep current selection</button>}
      </div>}
    </div>}
  </div>
}

function IssueEditor({ books, borrowers, loans, initialBook, borrowingDays = 14, allowUnenrolled = false, onSave, ...dialog }) {
  const loanDays = Math.min(365, Math.max(1, Number(borrowingDays) || 14))
  const [borrowerQuery, setBorrowerQuery] = useState('')
  const [bookQuery, setBookQuery] = useState('')
  const [borrowerId, setBorrowerId] = useState('')
  const [bookId, setBookId] = useState(initialBook?.id ?? '')
  const [issueDate, setIssueDate] = useState(today)
  const [dueDate, setDueDate] = useState(() => dateOffset(today(), loanDays))
  const [review, setReview] = useState(false)
  const [validation, setValidation] = useState('')
  const borrower = borrowers.find(row => same(row.id, borrowerId))
  const book = books.find(row => same(row.id, bookId))
  const borrowed = loans.filter(row => same(row.borrowerId, borrowerId) && activeLoan(row))
  const submit = event => {
    event.preventDefault()
    setValidation('')
    if (borrowed.some(row => same(row.bookId, bookId))) {
      setValidation('This borrower already has an active issue for this book.'); return
    }
    if (!allowUnenrolled && norm(borrower?.membershipStatus) !== 'active') {
      setValidation('This college profile is not enrolled in the library yet. Enroll the student or faculty member under Borrowers, then issue the book.'); return
    }
    if (!borrower || !book || !issueDate || !dueDate || dueDate < issueDate || dueDate > dateOffset(issueDate, loanDays)) {
      setValidation('Choose an available book, an enrolled borrower and a valid due date.'); return
    }
    if (!review) { setReview(true); return }
    const faculty = norm(borrower?.type) === 'faculty'
    onSave({ ...(faculty
      ? { memberType: 'Faculty', facultyId: requireId(borrower.profileId || borrower.directoryId, 'faculty') }
      : { memberType: 'Student', studentId: requireId(borrowerId, 'student') }),
    bookId: requireId(bookId, 'book'), issueDate, dueDate })
  }
  return <LibraryForm {...dialog} title={review ? 'Confirm Issue' : 'Issue Book'} action={review ? 'Confirm Issue' : 'Review Issue'} onSubmit={submit} error={validation || dialog.error}>
    {review ? <div className="library-full-field">
      <Details fields={[[ 'Borrower', borrower?.name ], [ 'Borrower Type', borrower?.type ], [ 'Borrower ID', borrower?.code ], [ 'Book', book?.title ], [ 'Accession', book?.accessionNo ], [ 'Issue Date', issueDate ], [ 'Due Date', dueDate ]]} />
      <button type="button" className={button} onClick={() => setReview(false)}>Edit Issue Details</button>
    </div> : <>
      <IssueSearchPicker id="issue-borrower-search" label="Borrower" placeholder="Search students and faculty by name or ID" query={borrowerQuery} setQuery={setBorrowerQuery}
        items={borrowers} selected={borrower} onSelect={row => setBorrowerId(String(row.id))}
        getPrimary={row => `${row.name} · ${row.type}`} getSecondary={row => [row.code, row.department, row.courseName, norm(row.membershipStatus) === 'active' ? 'Library member' : 'Not enrolled in library'].filter(Boolean).join(' · ')}
        getSearchValues={row => [row.name, row.code, row.admissionNumber, row.rollNumber, row.department, row.courseName]}
        emptyMessage="No active enrolled student or faculty member matches that search." />
      {borrower && <div className="library-full-field"><Details fields={[[ 'Type', borrower.type ], [ 'Department / Branch', borrower.department ], [ 'Course', borrower.courseName ], [ 'Active Loans', borrowed.length ]]} /></div>}
      <IssueSearchPicker id="issue-book-search" label="Available book" placeholder="Search by title, ISBN, or accession number" query={bookQuery} setQuery={setBookQuery}
        items={books} selected={book} onSelect={row => setBookId(String(row.id))}
        getPrimary={row => row.title} getSecondary={row => `${row.accessionNo || row.isbn || 'Catalog title'} · ${row.availableCopies} available${row.category ? ` · ${row.category}` : ''}`}
        getSearchValues={row => [row.title, row.isbn, row.accessionNo, row.category, row.author]}
        emptyMessage="No available title matches. Check the title, ISBN, or accession number." />
      <label>Issue Date<input className="erp-input" aria-label="Issue Date" type="date" required max={today()} value={issueDate} onChange={event => { setIssueDate(event.target.value); if (dueDate < event.target.value || dueDate > dateOffset(event.target.value, loanDays)) setDueDate(dateOffset(event.target.value, loanDays)) }} /><small className="library-field-help">Use the date the book is handed to the borrower.</small></label>
      <label>Due Date<input className="erp-input" aria-label="Due Date" type="date" required min={issueDate} max={dateOffset(issueDate, loanDays)} value={dueDate} onChange={event => setDueDate(event.target.value)} /><small className="library-field-help">Example: with a {loanDays}-day loan period and an issue date of 4 Dec, the suggested due date is 18 Dec. The saved college policy sets the maximum.</small></label>
    </>}
  </LibraryForm>
}

function RecordOperation({ kind, row, onSave, ...dialog }) {
  const [date, setDate] = useState(today)
  const [amount, setAmount] = useState(row.balance ?? '')
  const [receiptNo, setReceiptNo] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('CASH')
  const [reason, setReason] = useState('')
  const names = { return: 'Confirm Return', payment: 'Record Fine Payment', waive: 'Waive Fine Balance', archive: 'Archive Book', restore: 'Restore Book', delete: 'Delete Book' }
  const submit = event => {
    event.preventDefault()
    onSave(kind === 'return' ? { returnDate: date, remarks: reason.trim() || null }
      : kind === 'payment' ? { amount: Number(amount), receiptNo: receiptNo.trim(), paymentMethod, paymentDate: date }
      : kind === 'waive' ? { reason: reason.trim() } : {})
  }
  return <LibraryForm {...dialog} title={names[kind]} action={names[kind]} onSubmit={submit}>
    <div className="library-full-field"><Details fields={kind === 'return'
      ? [['Borrower', row.borrowerName], ['Book', row.bookTitle], ['Accession', row.accession], ['Issue Date', row.issueDate], ['Due Date', row.dueDate], ['Overdue Days', row.overdueDays], ['Recorded Fine Balance', row.fineLabel]]
      : kind === 'payment' || kind === 'waive' ? [['Borrower', row.borrowerName], ['Book', row.bookTitle], ['Outstanding Balance', row.balanceLabel]]
      : [['Book', row.title], ['Accession', row.accessionNo]]} /></div>
    {kind === 'return' && <>
      <label>Return Date<input className="erp-input" type="date" min={row.issueDate} max={today()} required value={date} onChange={event => setDate(event.target.value)} /></label>
      <label>Remarks<input className="erp-input" maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
    </>}
    {kind === 'payment' && <>
      <label>Payment Amount<input className="erp-input" type="number" step="0.01" min="0.01" max={row.balance} required value={amount} onChange={event => setAmount(event.target.value)} placeholder="e.g. 50.00" /><small className="library-field-help">Enter the amount actually received; it cannot exceed the outstanding balance.</small></label>
      <label>Receipt Number<input className="erp-input" required maxLength={100} value={receiptNo} onChange={event => setReceiptNo(event.target.value)} placeholder="e.g. receipt number from your cashier" /><small className="library-field-help">Use the real college receipt reference.</small></label>
      <label>Payment Method<select className="erp-select" value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)}>{['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CHEQUE', 'ONLINE'].map(method => <option key={method} value={method}>{method.replaceAll('_', ' ')}</option>)}</select></label>
      <label>Payment Date<input className="erp-input" type="date" min={row.assessedDate} max={today()} required value={date} onChange={event => setDate(event.target.value)} /><small className="library-field-help">Use the date payment was actually received.</small></label>
    </>}
    {kind === 'waive' && <label className="library-full-field">Reason<textarea className="erp-input" required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>}
  </LibraryForm>
}

function RenewEditor({ row, onSave, ...dialog }) {
  const suggested = new Date(`${row.dueDate || today()}T12:00:00`)
  suggested.setDate(suggested.getDate() + 14)
  const [dueDate, setDueDate] = useState(suggested.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))
  const [validation, setValidation] = useState('')
  const submit = event => {
    event.preventDefault()
    if (dueDate <= (row.dueDate || today())) { setValidation('The renewed due date must be after the current due date.'); return }
    onSave({ dueDate })
  }
  return <LibraryForm {...dialog} title="Renew Book" action="Confirm Renewal" error={validation} onSubmit={submit}>
    <div className="library-full-field"><Details fields={[[ 'Borrower', row.borrowerName ], [ 'Borrower ID', row.borrowerCode ], [ 'Book', row.bookTitle ], [ 'Current Due Date', row.dueDate ]]} /></div>
    <label>New Due Date<input className="erp-input" type="date" required min={row.dueDate || today()} value={dueDate} onChange={event => setDueDate(event.target.value)} /><small className="library-field-help">Choose a date after the current due date and within the college’s loan policy.</small></label>
    <p className="library-hint library-full-field">The new due date will be saved to the library service and recorded in the issue history.</p>
  </LibraryForm>
}

function LostBookDialog({ row, onSave, ...dialog }) {
  const [amount, setAmount] = useState(String(row.replacementCost ?? ''))
  const [reason, setReason] = useState('')
  const [validation, setValidation] = useState('')
  const submit = event => {
    event.preventDefault()
    const value = Number(amount)
    if (!Number.isFinite(value) || value < 0) { setValidation('Enter a valid replacement fine amount.'); return }
    if (!reason.trim()) { setValidation('Enter a reason for marking this book as lost.'); return }
    onSave({ amount: Math.round(value * 100) / 100, reason: reason.trim() })
  }
  return <LibraryForm {...dialog} title="Assess Lost-Book Fine" action="Assess Fine" error={validation || dialog.error} onSubmit={submit}>
    <p className="library-hint">This assesses a replacement fine against the active issue. Inventory condition can be updated separately after the physical copy is confirmed lost.</p>
    <div className="library-full-field"><Details fields={[[ 'Student', row.borrowerName ], [ 'Student ID', row.borrowerCode ], [ 'Book', row.bookTitle ], [ 'Accession', row.accession ]]} /></div>
    <label>Lost Book Fine Amount<input className="erp-input" type="number" min="0" step="0.01" required value={amount} onChange={event => setAmount(event.target.value)} placeholder="e.g. 1200.00 if this is your approved replacement charge" /><small className="library-field-help">Use the college’s approved replacement charge; this example is illustrative.</small></label>
    <label className="library-full-field">Reason<textarea className="erp-input" required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="e.g. Borrower confirmed the copy cannot be returned" /><small className="library-field-help">Record the reason the charge is being assessed.</small></label>
  </LibraryForm>
}

function OverdueFineDialog({ row, rules = {}, onSave, ...dialog }) {
  const graceDays = Math.max(0, Number(rules.gracePeriodDays) || 0)
  const overdueDaysAfterGrace = Math.max(0, Number(row.overdueDays) - graceDays)
  const dailyRate = Math.max(0, Number(rules.finePerDay) || 0)
  const cap = Math.max(0, Number(rules.maximumFine) || 0)
  const suggested = Math.min(overdueDaysAfterGrace * dailyRate, cap)
  const [amount, setAmount] = useState(suggested.toFixed(2))
  const [reason, setReason] = useState(`Overdue by ${row.overdueDays} days; ${graceDays} grace days applied.`)
  const [validation, setValidation] = useState('')
  const submit = event => {
    event.preventDefault()
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) { setValidation('The calculated fine is zero. Check the fine schedule or wait until the grace period has passed.'); return }
    if (value > cap) { setValidation(`Fine cannot exceed the configured maximum of ${money(cap)}.`); return }
    if (!reason.trim()) { setValidation('Enter a short reason for this assessment.'); return }
    onSave({ amount: Math.round(value * 100) / 100, reason: reason.trim() })
  }
  return <LibraryForm {...dialog} title="Assess Overdue Fine" action="Assess Fine" error={validation || dialog.error} onSubmit={submit}>
    <p className="library-hint">Suggested amount = late days after grace × daily rate, capped at the college maximum. Review the amount before saving; fine rules are not posted automatically.</p>
    <div className="library-full-field"><Details fields={[[ 'Borrower', row.borrowerName ], [ 'Borrower ID', row.borrowerCode ], [ 'Book', row.bookTitle ], [ 'Due date', row.dueDate ], [ 'Days overdue', row.overdueDays ], [ 'Grace period', `${graceDays} days` ], [ 'Daily rate', money(dailyRate) ], [ 'Maximum fine', money(cap) ]]} /></div>
    <label>Fine Amount (₹)<input className="erp-input" type="number" min="0.01" max={cap} step="0.01" required value={amount} onChange={event => setAmount(event.target.value)} placeholder={`e.g. ${suggested.toFixed(2)}`} /><small className="library-field-help">Suggested from this college’s saved fine rule. Confirm the policy before assessing.</small></label>
    <label className="library-full-field">Reason<textarea className="erp-input" required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="e.g. 3 chargeable days at ₹5 per day" /><small className="library-field-help">This note appears with the fine record for audit and payment follow-up.</small></label>
  </LibraryForm>
}

function LostFineEditor({ row, onSave, ...dialog }) {
  const [amount, setAmount] = useState(String(row.amount ?? ''))
  const [status, setStatus] = useState(row.status || 'Pending')
  const submit = event => {
    event.preventDefault()
    const value = Number(amount)
    if (!Number.isFinite(value) || value < 0) return
    onSave({ amount: Math.round(value * 100) / 100, status })
  }
  return <LibraryForm {...dialog} title="Edit Lost Book Fine" action="Save Fine" onSubmit={submit}>
    <div className="library-full-field"><Details fields={[[ 'Student', row.borrowerName ], [ 'Book', row.bookTitle ], [ 'Current Fine', money(row.amount) ]]} /></div>
    <label>Fine Amount<input className="erp-input" type="number" min="0" step="0.01" required value={amount} onChange={event => setAmount(event.target.value)} /></label>
    <label>Payment Status<select className="erp-select" value={status} onChange={event => setStatus(event.target.value)}>{['Pending', 'Partially Paid', 'Paid'].map(value => <option key={value}>{value}</option>)}</select></label>
  </LibraryForm>
}

const librarianScreenTab = screen => {
  if (['dashboard'].includes(screen)) return 'Overview'
  if (['issue-books', 'return-books', 'renew-books', 'issued-books'].includes(screen)) return 'Issue & Return'
  if (['members', 'student-accounts', 'faculty-accounts'].includes(screen)) return 'Borrowers'
  if (screen === 'member-history') return 'Reports'
  if (['pending-fines', 'paid-fines', 'fine-collection', 'fine-rules', 'reports', 'overdue-report', 'member-activity', 'most-borrowed'].includes(screen)) return 'Reports'
  return 'Books'
}

function LibraryScreen({ collegeId, academicYearId, academicYearLabel, portalScreen, basePath = '/faculty-portal' }) {
  const navigate = useNavigate()
  const { canAction } = useScreenAccess()
  const canCreate = canAction('/library', 'create')
  const canEdit = canAction('/library', 'edit')
  const canDelete = canAction('/library', 'delete')
  const canExport = canAction('/library', 'export')
  const scope = {
    collegeId,
    enabled: Boolean(collegeId),
    area: !portalScreen || (portalScreen && !['members', 'faculty-accounts', 'member-history'].includes(portalScreen))
      ? 'circulation'
      : undefined,
  }
  const { data, state, reload, mutate } = useScopedModule(loadLibrary, scope, empty)
  const refreshWorkspace = useCallback(() => reload().catch(() => {}), [reload])
  useLibrarianRefreshRegistration(portalScreen === 'add-book' ? null : refreshWorkspace)
  const [tab, setTab] = useState(() => librarianScreenTab(portalScreen))
  const [mode, setMode] = useState(() => ['renew-books', 'return-books', 'issued-books'].includes(portalScreen) ? 'Issued Books' : 'Issue Book')
  const [report, setReport] = useState(() => portalScreen === 'overdue-report' ? 'Overdue Books' : ['paid-fines', 'pending-fines', 'fine-collection'].includes(portalScreen) ? 'Fine Collection' : ['member-activity', 'member-history'].includes(portalScreen) ? 'Borrower History' : portalScreen === 'most-borrowed' ? 'Most Borrowed Books' : 'Circulation')
  const [filters, setFilters] = useState({})
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [modal, setModal] = useState(() => portalScreen === 'add-book' ? { kind: 'edit' } : null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [studentBusy, setStudentBusy] = useState(false)
  const isTestEnv = typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test'
  const [bookView, setBookView] = useState(isTestEnv || portalScreen ? 'table' : 'cards')
  const [sampleBooks, setSampleBooks] = useState(() => loadSampleBooks(collegeId))
  const [sampleBorrowerRows, setSampleBorrowerRows] = useState(() => loadSampleBorrowers(collegeId))
  const [sampleCirculationRows, setSampleCirculationRows] = useState(() => loadSampleCirculation(collegeId))
  const [sampleLostBookFines, setSampleLostBookFines] = useState([])
  const errors = data.resourceErrors || {}
  const hasRecords = [data.books, data.circulation, data.borrowers, data.fines, data.categories].some(rows => rows.length > 0)
  const libraryAccessDenied = ['books', 'issues', 'fines', 'categories'].some(key => errors[key]?.status === 403)
  const samplePreview = Boolean(portalScreen) && isPortalPreview() && !state.loading && !state.waitingForContext && !state.error && !Object.keys(errors).length && !hasRecords
  const savedPreviewBorrowers = sampleBorrowerRows || librarySampleData.borrowers
  const previewFaculty = librarySampleData.borrowers.filter(row => norm(row.type) === 'faculty' && !savedPreviewBorrowers.some(saved => norm(saved.type) === 'faculty' && same(saved.id, row.id)))
  const displayData = samplePreview ? { ...librarySampleData, books: sampleBooks, borrowers: [...savedPreviewBorrowers, ...previewFaculty], circulation: sampleCirculationRows } : data
  const canManageSampleBooks = samplePreview
  const ready = key => samplePreview || (!state.loading && !state.error && !state.waitingForContext && !errors[key])
  const writable = key => !samplePreview && ready(key) && !state.saving
  const catalog = displayData.books.map(book => ({ ...book, displayStatus: activeBook(book) ? 'Active' : 'Archived' }))
  const finesByIssue = new Map(displayData.fines.map(row => [String(row.issueId), row]))
  const loans = displayData.circulation.map(row => {
    const borrower = displayData.borrowers.find(item => same(item.id, row.borrowerId))
    const suppliedBorrowerName = String(row.borrowerName ?? '').trim()
    const linkedBorrowerName = String(borrower?.name ?? '').trim()
    const borrowerCode = String(row.borrowerCode ?? '').trim()
    const isMissingBorrower = value => !value || /^(?:(?:student|faculty)\s+)?(?:null|undefined)$/i.test(value)
    const borrowerName = !isMissingBorrower(suppliedBorrowerName) ? suppliedBorrowerName
      : !isMissingBorrower(linkedBorrowerName) ? linkedBorrowerName
        : !isMissingBorrower(borrowerCode) ? borrowerCode : 'Unknown borrower'
    const dueDate = row.dueDate
    const overdueDays = daysOverdue(dueDate, row.returnDate || today())
    const status = activeLoan(row) ? (overdueDays > 0 ? 'Overdue' : 'Issued') : row.status
    return { ...row, borrowerName, dueDate, status, overdueDays,
      fineLabel: ready('fines') ? money(finesByIssue.get(row.id)?.balance) : 'Unavailable' }
  })
  const borrowers = displayData.borrowers.map(row => {
    const current = loans.filter(loan => same(loan.borrowerId, row.id) && activeLoan(loan))
    return { ...row, issued: ready('issues') ? current.length : 'Unavailable', overdue: ready('issues') ? current.filter(loan => loan.status === 'Overdue').length : 'Unavailable',
      accountStatus: norm(row.type) === 'faculty' ? facultyEmploymentStatus(row) : row.studentStatus || (typeof row.status === 'string' ? row.status : row.status === true || row.status === 1 ? 'Active' : row.status === false || row.status === 0 ? 'Inactive' : undefined) }
  })
  const fines = displayData.fines.map(row => ({ ...row,
    status: norm(row.status) === 'waived' ? 'Waived' : Number(row.balance) <= 0 ? 'Paid' : Number(row.paidAmount) > 0 ? 'Partially Paid' : 'Pending',
    fineLabel: money(row.amount), paidLabel: money(row.paidAmount), balanceLabel: money(row.balance) }))
  const lostBookFines = samplePreview ? sampleLostBookFines : fines.filter(row => /lost|replacement/i.test(String(row.fineReason || row.remarks || '')))
  const eligibleBorrowers = borrowers.filter(row => {
    const activeAccount = !['inactive', 'suspended', 'deactivated'].includes(norm(row.accountStatus))
    return activeAccount
  })
  const availableBooks = catalog.filter(row => activeBook(row) && row.availableCopies > 0 && (
    displayData.categories.some(category => same(category.categoryId, row.categoryId) && activeBook(category)) ||
    (samplePreview && String(row.categoryId || '').startsWith('default:') &&
      LIBRARY_DEFAULT_CATEGORIES.some(category => `default:${category.categoryCode}` === String(row.categoryId)))
  ))
  const canIssue = canCreate && ['books', 'issues', 'students', 'categories'].every(writable) && eligibleBorrowers.length > 0
  const isCategoryReport = tab === 'Reports' && report === 'Category Statistics'
  const categoryStats = [...new Set(catalog.map(row => row.category || 'Uncategorized'))].map(category => {
    const group = catalog.filter(row => (row.category || 'Uncategorized') === category)
    return { id: category, category, titles: group.length,
      totalCopies: group.reduce((sum, row) => sum + (Number(row.totalCopies) || 0), 0),
      availableCopies: group.reduce((sum, row) => sum + (Number(row.availableCopies) || 0), 0) }
  })
  const mostBorrowed = Object.values(loans.reduce((groups, loan) => {
    if ((filters.from && String(loan.issueDate || '') < filters.from) || (filters.to && String(loan.issueDate || '') > filters.to)) return groups
    const key = String(loan.bookId || loan.bookTitle || loan.bookCode || 'unknown')
    const row = groups[key] || { bookTitle: loan.bookTitle || 'Unknown title', category: loan.category || 'Uncategorized', loanCount: 0, lastIssueDate: '' }
    row.loanCount += 1
    if (String(loan.issueDate || '') > row.lastIssueDate) row.lastIssueDate = loan.issueDate || ''
    groups[key] = row
    return groups
  }, {})).sort((a, b) => b.loanCount - a.loanCount || a.bookTitle.localeCompare(b.bookTitle))
  const isMostBorrowedReport = tab === 'Reports' && report === 'Most Borrowed Books'
  const isBooks = tab === 'Books' || (tab === 'Reports' && ['Inventory', 'Category Statistics'].includes(report))
  const isLostFineView = (tab === 'Issue & Return' && mode === 'Lost Book Fines') || (tab === 'Reports' && report === 'Lost Book Fines')
  const isFines = tab === 'Reports' && report === 'Fine Collection'
  const isFineManagement = tab === 'Reports' && ['pending-fines', 'paid-fines', 'fine-collection'].includes(portalScreen)
  const isBorrowers = tab === 'Borrowers'
  const advancedFilterCount = [
    isBooks || (tab === 'Reports' && (!isFineManagement || isFines)),
    isBooks,
    isBorrowers || (tab === 'Reports' && !isBooks && (!isFineManagement || isFines)),
    isBorrowers,
    tab === 'Reports' && !isBooks && !isFineManagement,
    tab === 'Reports' && report === 'Borrower History',
    tab !== 'Books',
    tab === 'Reports' && !isBooks,
  ].filter(Boolean).length
  const showFilterDisclosure = advancedFilterCount > 2 || (isBooks && advancedFilterCount > 1)
  const resource = isBooks ? 'books' : isLostFineView ? 'issues' : isFines ? 'fines' : portalScreen === 'faculty-accounts' ? 'faculty' : isBorrowers ? 'students' : 'issues'
  const directoryReady = portalScreen === 'faculty-accounts' ? ready('faculty')
    : portalScreen === 'student-accounts' ? ready('students') : ready('students') || ready('faculty')
  const memberDirectoryRows = borrowers.filter(row => portalScreen === 'student-accounts' ? norm(row.type) === 'student'
    : portalScreen === 'faculty-accounts' ? norm(row.type) === 'faculty' : true)
  const records = isCategoryReport ? categoryStats : isMostBorrowedReport ? mostBorrowed : isBooks ? catalog : isLostFineView ? lostBookFines : isFines ? fines : isBorrowers ? memberDirectoryRows : loans
  const columns = isCategoryReport ? categoryColumns : isMostBorrowedReport ? mostBorrowedColumns : isBooks ? bookColumns : isLostFineView ? lostFineColumns : isFines ? fineColumns : isBorrowers ? borrowerColumns : loanColumns
  const filtered = records.filter(row => {
    const date = row.issueDate || row.assessedDate || row.lastIssueDate
    return matches(filters.query, row.category, row.title, row.author, row.isbn, row.bookTitle, row.accessionNo, row.accession, row.loanCount, row.lastIssueDate,
      row.borrowerName, row.borrowerCode, row.admissionNumber, row.rollNumber, row.name, row.code, row.email, row.designation, row.fineId, row.fineCode, row.issueId, row.id) &&
      (!filters.category || row.category === filters.category) &&
      (!filters.department || row.department === filters.department) &&
      (!filters.type || (row.borrowerType || row.type) === filters.type) &&
      (!isFineManagement || portalScreen !== 'pending-fines' || Number(row.balance) > 0) &&
      (!isFineManagement || portalScreen !== 'paid-fines' || norm(row.status) === 'paid') &&
      (!filters.status || (row.displayStatus || row.accountStatus || row.status) === filters.status) &&
      (!filters.availability || (filters.availability === 'available' ? row.availableCopies > 0 : row.availableCopies === 0)) &&
      (isMostBorrowedReport || !filters.from || date >= filters.from) && (isMostBorrowedReport || !filters.to || date <= filters.to) &&
      (tab !== 'Issue & Return' || mode === 'Lost Book Fines' || activeLoan(row)) &&
      (tab !== 'Reports' || report !== 'Overdue Books' || row.status === 'Overdue') &&
      (tab !== 'Reports' || report !== 'Borrower History' || !filters.borrower || same(row.borrowerId, filters.borrower)) &&
      (!isLostFineView || !filters.status || row.status === filters.status)
  })
  const totalPages = Math.max(1, Math.ceil(filtered.length / size))
  const currentPage = Math.min(totalPages, page)
  const visible = filtered.slice((currentPage - 1) * size, currentPage * size)
  const choose = (setter, value) => { setter(value); setPage(1); setFilters({}) }
  const filter = (key, value) => { setFilters(current => ({ ...current, [key]: value })); setPage(1) }
  const open = (kind, row) => { setError(''); setModal({ kind, row }); if (kind === 'issue') reload().catch(() => {}) }
  const close = () => { if (!state.saving) setModal(null) }
  const commit = async (allowed, key, operation, message) => {
    if (!allowed || !writable(key)) return
    setError('')
    setNotice('')
    const saved = await mutate(operation, { onError: reason => setError(reason.message || 'Library operation could not be completed.') })
    if (saved) { setModal(null); setNotice(message) }
  }
  const college = () => requireId(collegeId, 'college')
  const persistSampleBooks = next => {
    setSampleBooks(next)
    localStorage.setItem(sampleBooksStorageKey(collegeId), JSON.stringify(next))
  }
  const persistSampleBorrowers = next => {
    setSampleBorrowerRows(next)
    localStorage.setItem(sampleBorrowersStorageKey(collegeId), JSON.stringify(next))
  }
  const persistSampleCirculation = next => {
    setSampleCirculationRows(next)
    localStorage.setItem(sampleCirculationStorageKey(collegeId), JSON.stringify(next))
  }
  const saveStudent = async payload => {
    setStudentBusy(true)
    setError('')
    try {
      const student = modal.row
      if (samplePreview) {
        const localId = student?.id || `sample-student-${crypto.randomUUID()}`
        const localRecord = {
          ...student,
          ...payload,
          id: localId,
          studentId: student?.studentId || localId,
          code: payload.studentCode,
          name: payload.fullName,
          type: 'Student',
          accountStatus: payload.status ? 'Active' : 'Inactive',
        }
        const current = sampleBorrowerRows || librarySampleData.borrowers
        persistSampleBorrowers(student ? current.map(row => row.id === student.id ? localRecord : row) : [localRecord, ...current])
        setNotice(student ? 'Sample student updated in this browser.' : 'Sample student added in this browser.')
      } else {
        const body = { ...payload, collegeId: requireId(collegeId, 'college') }
        if (student) await studentApi.update(requireId(student.studentId || student.id, 'student'), body)
        else await studentApi.create(body)
        await reload()
        setNotice(student ? 'Student record updated.' : 'Student added to the campus directory and library borrower list.')
      }
      setModal(null)
    } catch (reason) {
      setError(reason?.message || 'The student record could not be saved.')
    } finally {
      setStudentBusy(false)
    }
  }
  const saveFacultyPreview = payload => {
    const editing = modal.row
    const id = editing?.id || `sample-faculty-${crypto.randomUUID()}`
    const current = sampleBorrowerRows || librarySampleData.borrowers
    const record = { ...editing, id, directoryId: id, code: payload.employeeId, name: payload.fullName, department: payload.department, type: 'Faculty', accountStatus: payload.employmentStatus, ...payload }
    persistSampleBorrowers(editing ? current.map(row => row.id === id ? record : row) : [record, ...current])
    setModal(null)
    setNotice(editing ? 'Sample faculty account updated in this browser.' : 'Sample faculty account added in this browser. It is not a campus faculty profile.')
  }
  const deleteFacultyPreview = () => {
    const row = modal?.row
    if (!row) return
    const current = sampleBorrowerRows || librarySampleData.borrowers
    persistSampleBorrowers(current.filter(item => item.id !== row.id))
    setModal(null); setNotice(`${row.name} removed from this browser's sample faculty list.`)
  }
  const changeStudentStatus = async (student, status) => {
    setStudentBusy(true)
    setError('')
    try {
      if (samplePreview) {
        const current = sampleBorrowerRows || librarySampleData.borrowers
        persistSampleBorrowers(current.map(row => row.id === student.id ? { ...row, status, accountStatus: status ? 'Active' : 'Inactive' } : row))
      } else {
        await studentApi.updateStatus(requireId(student.studentId || student.id, 'student'), status)
        await reload()
      }
      setModal(null)
      setNotice(status ? 'Student reactivated.' : 'Student deactivated in the campus student directory.')
    } catch (reason) {
      setError(reason?.message || 'The student status could not be changed.')
    } finally {
      setStudentBusy(false)
    }
  }
  const saveSampleBook = (form, old) => {
    const category = displayData.categories.find(row => String(row.categoryId) === String(form.categoryId)) ||
      LIBRARY_DEFAULT_CATEGORIES.find(row => `default:${row.categoryCode}` === String(form.categoryId))
    const totalCopies = Math.max(0, Number(form.totalCopies) || 0)
    const issuedCopies = Number(old?.issuedCopies) || 0
    const id = old?.id || `sample-book-${crypto.randomUUID()}`
    const book = {
      ...old,
      ...form,
      id,
      bookId: id,
      categoryId: form.categoryId || old?.categoryId,
      category: category?.categoryName || old?.category || 'Uncategorized',
      categoryName: category?.categoryName || old?.categoryName || 'Uncategorized',
      totalCopies,
      issuedCopies,
      availableCopies: Math.max(0, totalCopies - issuedCopies),
      status: old?.status ?? 'Active',
      displayStatus: activeBook(old || { status: 'Active' }) ? 'Active' : 'Archived',
      createdAt: old?.createdAt || today(),
    }
    persistSampleBooks(old ? sampleBooks.map(row => row.id === old.id ? book : row) : [book, ...sampleBooks])
    setModal(null)
    setNotice(old ? 'Sample book updated in this browser.' : 'Sample book added in this browser.')
  }
  const saveSampleIssue = body => {
    const book = catalog.find(row => same(row.id, body.bookId))
    const borrower = eligibleBorrowers.find(row => same(row.id, body.memberType === 'Faculty' ? `faculty:${body.facultyId}` : body.studentId))
    if (!book || !borrower || book.availableCopies < 1) {
      setError('The selected book or borrower is no longer available. Refresh the sample data and try again.')
      return
    }
    const localIssueId = `sample-issue-${crypto.randomUUID()}`
    const issue = {
      id: localIssueId, issueId: localIssueId,
      borrowerId: borrower.id, borrowerName: borrower.name, borrowerCode: borrower.code,
      borrowerType: borrower.type || 'Student', bookId: book.id, bookTitle: book.title,
      accession: book.accessionNo, category: book.category, issueDate: body.issueDate,
      dueDate: body.dueDate, status: 'Issued', overdueDays: 0,
    }
    persistSampleCirculation([issue, ...sampleCirculationRows])
    persistSampleBooks(sampleBooks.map(row => row.id === book.id ? {
      ...row, availableCopies: Math.max(0, Number(row.availableCopies) - 1),
      issuedCopies: Number(row.issuedCopies || 0) + 1,
    } : row))
    setModal(null)
    setNotice('Sample book issued in this browser. No library service data was changed.')
  }
  const saveRecordOperation = body => {
    const { kind, row } = modal
    if (samplePreview && kind === 'return') {
      const book = sampleBooks.find(item => same(item.id, row.bookId))
      persistSampleCirculation(sampleCirculationRows.map(item => same(item.id, row.id)
        ? { ...item, returnDate: body.returnDate, status: 'Returned', overdueDays: 0 } : item))
      if (book) persistSampleBooks(sampleBooks.map(item => same(item.id, book.id)
        ? { ...item, availableCopies: Number(item.availableCopies || 0) + 1, issuedCopies: Math.max(0, Number(item.issuedCopies || 0) - 1) } : item))
      setModal(null)
      setNotice('Sample book return saved in this browser.')
      return
    }
    if (samplePreview && ['delete', 'archive', 'restore'].includes(kind)) {
      if (kind === 'delete') persistSampleBooks(sampleBooks.filter(book => book.id !== row.id))
      else persistSampleBooks(sampleBooks.map(book => book.id === row.id ? { ...book, status: kind === 'restore' } : book))
      setModal(null)
      setNotice(kind === 'delete' ? 'Sample book deleted from this browser.' : kind === 'restore' ? 'Sample book restored.' : 'Sample book archived.')
      return
    }
    const query = { collegeId: college() }
    if (kind === 'return') return commit(canCreate, 'issues', () => call('library/issues/' + requireId(row.id) + '/return', { method: 'POST', query, body }), 'Book returned.')
    if (kind === 'payment' || kind === 'waive') {
      if ((kind === 'payment' && !body.receiptNo) || (kind === 'waive' && !body.reason)) { setError('Enter the required receipt number or reason.'); return }
      return commit(canEdit, 'fines', () => call('library/fines/' + requireId(row.id) + (kind === 'payment' ? '/payments' : '/waive'),
        { method: kind === 'payment' ? 'POST' : 'PATCH', query, body }), kind === 'payment' ? 'Fine payment recorded.' : 'Fine balance waived.')
    }
    return commit(kind === 'delete' ? canDelete : canEdit, 'books', () => call('library/books/' + requireId(row.id) + (kind === 'delete' ? '' : '/status'),
      { method: kind === 'delete' ? 'DELETE' : 'PATCH', query, ...(kind !== 'delete' && { body: { status: kind === 'restore' } }) }), kind === 'delete' ? 'Book deleted.' : kind === 'restore' ? 'Book restored.' : 'Book archived.')
  }
  const saveLostBook = ({ amount, reason }) => {
    const row = modal.row
    if (samplePreview) {
      const fine = { id: `lost-${row.id}`, issueId: row.id, borrowerId: row.borrowerId, borrowerName: row.borrowerName, borrowerCode: row.borrowerCode,
        bookTitle: row.bookTitle, accession: row.accession, department: row.department, category: row.category, assessedDate: today(), amount,
        paidAmount: 0, balance: amount, fineLabel: money(amount), status: 'Pending', reason }
      setSampleLostBookFines(current => [fine, ...current.filter(item => item.id !== fine.id)])
      setModal(null); setNotice('Sample lost-book fine assessed in this browser.')
      return
    }
    commit(canCreate, 'fines', () => call('library/fines', { method: 'POST', body: {
      collegeId: college(), issueId: requireId(row.id, 'issue'), fineReason: 'LOST_BOOK_REPLACEMENT',
      fineAmount: amount, assessedDate: today(), remarks: reason,
    } }), 'Lost-book replacement fine assessed.')
  }
  const saveOverdueFine = ({ amount, reason }) => {
    const row = modal.row
    return commit(canCreate, 'fines', () => call('library/fines', { method: 'POST', body: {
      collegeId: college(), issueId: requireId(row.id, 'issue'), fineReason: 'OVERDUE',
      fineAmount: amount, assessedDate: today(), remarks: reason,
    } }), 'Overdue fine assessed using the selected college’s fine schedule.')
  }
  const saveLostFine = ({ amount, status }) => {
    setSampleLostBookFines(current => current.map(item => item.id !== modal.row.id ? item : ({ ...item, amount, status, paidAmount: status === 'Paid' ? amount : status === 'Pending' ? 0 : Math.min(item.paidAmount || 0, amount), balance: status === 'Paid' ? 0 : status === 'Pending' ? amount : Math.max(0, amount - Math.min(item.paidAmount || 0, amount)), fineLabel: money(amount) })))
    setModal(null); setNotice('Temporary lost-book fine updated.')
  }
  const saveRenewal = ({ dueDate }) => {
    if (samplePreview) {
      persistSampleCirculation(sampleCirculationRows.map(row => same(row.id, modal.row.id) ? { ...row, dueDate } : row))
      setNotice('Sample book renewed in this browser.')
    } else {
      return commit(canEdit || canCreate, 'issues', () => call(`library/issues/${requireId(modal.row.id, 'issue')}/renew`, {
        method: 'POST', query: { collegeId: college() }, body: { dueDate },
      }), 'Book renewed and issue history updated.')
    }
    setModal(null)
  }
  const sampleBookDialog = samplePreview && ['edit', 'copies', 'delete', 'archive', 'restore', 'issue', 'return', 'renew', 'mark-lost', 'edit-lost-fine'].includes(modal?.kind)
  const permissionLockedDialog = (modal?.kind === 'edit' && (modal.row ? !canEdit : !canCreate)) || (modal?.kind === 'copies' && !canEdit) || (modal?.kind === 'issue' && !canCreate)
  const dialog = { busy: state.saving, error, onClose: close, readOnly: samplePreview ? !sampleBookDialog : permissionLockedDialog }
  const options = (label, key, values) => <label>{label}<select className="erp-select" value={filters[key] || ''} onChange={event => filter(key, event.target.value)}>
    <option value="">All</option>{[...new Set(values.filter(Boolean))].sort().map(value => <option key={value}>{value}</option>)}
  </select></label>
  const actions = tab === 'Books' ? row => <details className="library-book-menu">
      <summary aria-label={'Actions menu for ' + row.title} title="Book actions"><FiMoreVertical aria-hidden="true" /></summary>
      <div className="library-book-menu-items" role="group" aria-label={'Book actions for ' + row.title}>
        {(canEdit || canManageSampleBooks) && <button type="button" disabled={!canManageSampleBooks && (!writable('books') || !ready('categories'))} onClick={event => { event.currentTarget.closest('details').open = false; open('copies', row) }}><FiCopy aria-hidden="true" />Manage Copies</button>}
        {(canCreate || samplePreview) && <button type="button" disabled={samplePreview ? !availableBooks.some(book => book.id === row.id) || !eligibleBorrowers.length : !canIssue || !availableBooks.some(book => book.id === row.id)} onClick={event => { event.currentTarget.closest('details').open = false; open('issue', row) }}><FiPlus aria-hidden="true" />Issue Book</button>}
        {(canEdit || canManageSampleBooks) && <button type="button" disabled={!canManageSampleBooks && !writable('books')} onClick={event => { event.currentTarget.closest('details').open = false; open(activeBook(row) ? 'archive' : 'restore', row) }}>{activeBook(row) ? <FiArchive aria-hidden="true" /> : <FiRotateCcw aria-hidden="true" />}{activeBook(row) ? 'Archive' : 'Restore'}</button>}
      </div>
    </details>
    : isBorrowers ? row => <div className="library-row-actions">
      <button type="button" className={button} title="View borrower" aria-label={`View ${row.name}`} onClick={() => open('borrower', row)}><FiEye aria-hidden="true" /></button>
    </div>
    : tab === 'Issue & Return' && mode === 'Issued Books' && (canCreate || samplePreview) ? row => <div className="library-row-actions"><button className={button} title="Return book" aria-label={`Return ${row.bookTitle}`} disabled={!samplePreview && !writable('issues')} onClick={() => open('return', row)}><FiCornerDownLeft aria-hidden="true" />Return</button><button className={button} title="Renew book" aria-label={`Renew ${row.bookTitle}`} disabled={!samplePreview && !writable('issues')} onClick={() => open('renew', row)}><FiRefreshCw aria-hidden="true" />Renew</button>{!samplePreview && row.overdueDays > Number(data.fineRules?.gracePeriodDays || 0) && !finesByIssue.has(row.id) && canCreate && <button className={button} title="Assess overdue fine" aria-label={`Assess overdue fine for ${row.borrowerName}`} disabled={!writable('fines')} onClick={() => open('assess-overdue', row)}><FiAlertCircle aria-hidden="true" /></button>}{!lostBookFines.some(item => same(item.issueId, row.id)) && <button className={button} title="Assess lost book fine" aria-label={`Assess lost book fine for ${row.borrowerName}`} disabled={!samplePreview && !writable('fines')} onClick={() => open('mark-lost', row)}><FiAlertCircle aria-hidden="true" /></button>}</div>
    : isLostFineView && samplePreview ? row => <button className={button} title="Edit fine" onClick={() => open('edit-lost-fine', row)}><FiEdit2 aria-hidden="true" />Edit Fine</button>
    : isFines && portalScreen === 'paid-fines' ? row => <button type="button" className={button} title="View payment details" aria-label={`View payment details for ${row.borrowerName}`} onClick={() => open('fine-details', row)}><FiEye aria-hidden="true" />View</button>
    : isFines && canEdit ? row => <div className="library-row-actions">
      {row.balance > 0 && <button className={button} title="Record payment" aria-label={`Record payment for ${row.borrowerName}`} disabled={!writable('fines')} onClick={() => open('payment', row)}><FiDollarSign aria-hidden="true" />Payment</button>}
      {canEdit && <button className={button} title="Waive fine" aria-label={`Waive fine for ${row.borrowerName}`} disabled={!writable('fines') || !(row.balance > 0)} onClick={() => open('waive', row)}><FiXCircle aria-hidden="true" />Waive</button>}
    </div> : undefined
  const bookTableActions = row => <div className="library-row-actions librarian-book-crud-actions">
    <button type="button" className={button} title="View book" aria-label={`View ${row.title}`} onClick={() => open('book', row)}><FiEye aria-hidden="true" /></button>
    {(canEdit || canManageSampleBooks) && <button type="button" className={button} title="Edit book" aria-label={`Edit ${row.title}`} disabled={!canManageSampleBooks && (!writable('books') || !ready('categories'))} onClick={() => open('edit', row)}><FiEdit2 aria-hidden="true" /></button>}
    {(canDelete || canManageSampleBooks) && <button type="button" className={`${button} is-danger`} title="Delete book" aria-label={`Delete ${row.title}`} disabled={!canManageSampleBooks && !writable('books')} onClick={() => open('delete', row)}><FiTrash2 aria-hidden="true" /></button>}
    {actions?.(row)}
  </div>
  const totalCopies = catalog.reduce((sum, book) => sum + (Number(book.totalCopies) || 0), 0)
  const availableCopies = catalog.reduce((sum, book) => sum + (Number(book.availableCopies) || 0), 0)
  const issuedLoans = loans.filter(activeLoan)
  const overdueLoans = loans.filter(row => row.status === 'Overdue')
  const dueSoonLoans = loans.filter(row => activeLoan(row) && row.dueDate >= today() && row.dueDate <= dateOffset(today(), 3))
  const recentLoans = [...loans].sort((a, b) => String(b.issueDate || '').localeCompare(String(a.issueDate || ''))).slice(0, 5)
  const recentBooks = [...catalog].sort((a, b) => String(b.createdAt || b.id || '').localeCompare(String(a.createdAt || a.id || ''))).slice(0, 5)
  const collectedFine = displayData.fines.reduce((sum, row) => sum + (Number(row.paidAmount) || 0), 0)
  const pendingFine = displayData.fines.reduce((sum, row) => sum + (Number(row.balance) || 0), 0)
  const studentCount = borrowers.filter(row => norm(row.type) === 'student').length
  const facultyCount = borrowers.filter(row => norm(row.type) === 'faculty').length
  const dashboardStats = [
    ['Copies in Collection', ready('books') ? totalCopies.toLocaleString('en-IN') : '—', FiBookOpen],
    ['Available Copies', ready('books') ? availableCopies.toLocaleString('en-IN') : '—', FiCheckCircle],
    ['Issued Books', ready('issues') ? issuedLoans.length.toLocaleString('en-IN') : '—', FiCopy],
    ['Overdue Books', ready('issues') ? overdueLoans.length.toLocaleString('en-IN') : '—', FiAlertCircle],
    ['Library Members', ready('students') && ready('faculty') ? (studentCount + facultyCount).toLocaleString('en-IN') : '—', FiLayers],
    ['Pending Fines', ready('fines') ? money(pendingFine) : '—', FiAlertCircle],
  ]
  const goToLibraryScreen = screen => navigate(`${basePath}/${screen}`)
  const goIssue = () => { if (portalScreen) return goToLibraryScreen('issue-books'); setTab('Issue & Return'); setMode('Issue Book'); open('issue') }
  const goReturns = () => { if (portalScreen) return goToLibraryScreen('return-books'); setTab('Issue & Return'); setMode('Issued Books') }
  const reportSelector = tab === 'Reports' && !isFineManagement && <label className="library-report-select">Report Type<select className="erp-select" value={report} onChange={event => choose(setReport, event.target.value)}>{reports.map(item => <option key={item}>{item}</option>)}</select></label>
  const searchLabel = isFineManagement ? 'Search fines' : 'Search'
  const search = <label className="library-search">{portalScreen && searchLabel}
    <span className="library-search-control">
      <FiSearch aria-hidden="true" />
      <input type="search" className="erp-input" aria-label={searchLabel} value={filters.query || ''} onChange={event => filter('query', event.target.value)}
        placeholder={isBooks ? 'Search title, author, ISBN or accession' : isFineManagement ? 'Student, book, issue or fine ID' : 'Search borrower, book or reference'} />
    </span>
  </label>
  const filterFields = <>
    {(isBooks || (tab === 'Reports' && (!isFineManagement || isFines))) && options('Category', 'category', records.map(row => row.category))}
    {isBooks && <label>Availability<select className="erp-select" value={filters.availability || ''} onChange={event => filter('availability', event.target.value)}>
      <option value="">All</option><option value="available">Available</option><option value="unavailable">Out of stock</option>
    </select></label>}
    {(isBorrowers || (tab === 'Reports' && !isBooks && (!isFineManagement || isFines))) && options('Department', 'department', records.map(row => row.department))}
    {isBorrowers && options('Member type', 'type', records.map(row => row.type))}
    {tab === 'Reports' && !isBooks && !isFineManagement && options('Borrower Type', 'type', records.map(row => row.borrowerType))}
    {tab === 'Reports' && report === 'Borrower History' && <label>Borrower<select className="erp-select" value={filters.borrower || ''} onChange={event => filter('borrower', event.target.value)}>
      <option value="">All borrowers</option>{borrowers.map(row => <option key={row.id} value={row.id}>{row.name} · {row.code}</option>)}
    </select></label>}
    {tab !== 'Books' && options('Status', 'status', records.map(row => row.displayStatus || row.accountStatus || row.status))}
    {tab === 'Reports' && !isBooks && ['from', 'to'].map(key => <label key={key}>{isFineManagement ? (key === 'from' ? 'Assessed from' : 'Assessed to') : (key === 'from' ? 'From' : 'To')}
      <input className="erp-input" type="date" value={filters[key] || ''} min={key === 'to' ? filters.from : undefined} max={key === 'from' ? filters.to : undefined} onChange={event => filter(key, event.target.value)} />
    </label>)}
  </>
  const toolbarActions = <>
    {canExport && ready(resource) && (!isBorrowers || (ready('students') && ready('faculty'))) && <ExportMenu rows={filtered} columns={columns.map(([key, label]) => ({ key, label }))} title={tab === 'Reports' ? report : tab} filename={'library-' + (tab === 'Reports' ? report : tab).toLowerCase().replaceAll(' ', '-')} />}
    {isBorrowers && portalScreen === 'student-accounts' && <button type="button" className={primary} disabled={!samplePreview && (!canCreate || !writable('students'))} onClick={() => open('student')}><FiPlus aria-hidden="true" />Add Student</button>}
    {isBorrowers && portalScreen === 'faculty-accounts' && <button type="button" className={primary} onClick={() => samplePreview ? open('faculty') : navigate('/faculty/new', { state: { returnTo: window.location.pathname } })}><FiPlus aria-hidden="true" />Add Faculty</button>}
    {tab === 'Books' && <div className="library-view-switcher" role="group" aria-label="Book view layout">
      <button type="button" className={`erp-btn ${bookView === 'cards' ? 'erp-btn--primary' : 'erp-btn--secondary'}`} onClick={() => setBookView('cards')} aria-pressed={bookView === 'cards'}>{!portalScreen && <FiGrid aria-hidden="true" />}Grid View</button>
      <button type="button" className={`erp-btn ${bookView === 'table' ? 'erp-btn--primary' : 'erp-btn--secondary'}`} onClick={() => setBookView('table')} aria-pressed={bookView === 'table'}>{!portalScreen && <FiList aria-hidden="true" />}Table View</button>
    </div>}
    {tab === 'Books' && (portalScreen || canCreate) && <button className={`${primary} library-add-book-action`} disabled={!samplePreview && (!canCreate || !writable('books') || !ready('categories'))} title={!samplePreview && !canCreate ? 'Your account does not have book creation access.' : undefined} onClick={() => open('edit')}><FiPlus aria-hidden="true" />Add Book</button>}
  </>
  const clearFilters = () => choose(setFilters, {})
  const activeFilterCount = Object.entries(filters).filter(([key, value]) => key !== 'query' && Boolean(value)).length
  const Workspace = portalScreen ? 'main' : 'div'
  const content = <Workspace className={`library-workspace${portalScreen ? ' library-workspace--portal' : ' campus-service campus-service--library'}`}>
    {portalScreen ? <PageHeader title={portalScreen === 'dashboard' || tab === 'Overview' ? 'Library Overview' : ({ 'all-books': 'All Books', 'add-book': 'Add New Book', 'issue-books': 'Issue & Return', 'return-books': 'Issued Books', 'renew-books': 'Issued Books', 'issued-books': 'Issued Books', 'members': 'Library Members', 'student-accounts': 'Student Library Accounts', 'faculty-accounts': 'Faculty Library Accounts', 'member-history': 'Member History', 'pending-fines': 'Pending Fines', 'paid-fines': 'Paid Fines', 'fine-collection': 'Fine Collection', 'reports': 'Reports & Analytics', 'overdue-report': 'Overdue Books Report', 'member-activity': 'Member Activity', 'most-borrowed': 'Most Borrowed Books' })[portalScreen] || 'Library Management'} subtitle={tab === 'Overview' ? 'At-a-glance view of books, circulation, and fines.' : undefined} compactSummary={tab === 'Overview' || portalScreen === 'dashboard' ? <div className="library-dashboard__stats">{dashboardStats.map(([label, value, Icon]) => <article className="library-dashboard__stat" key={label}><span className="library-dashboard__stat-icon"><Icon aria-hidden="true" /></span><span className="library-dashboard__stat-label">{label}</span><strong>{value}</strong></article>)}</div> : undefined} />
      : <CampusServiceHeader title={tab === 'Overview' ? 'Library Overview' : 'Library Management'} icon={FiBookOpen} metrics={dashboardStats} />}
    {samplePreview ? <div className="library-sample-notice" role="status"><FiBookOpen aria-hidden="true" /><span><strong>Sample data preview</strong><small>Changes stay in this browser and never reach the live library service.</small></span><button type="button" onClick={() => reload().catch(() => {})} aria-label="Retry loading live library data"><FiRefreshCw />Retry live data</button></div> : <ScopedModuleNotice state={state} data={data} resource={resource} onRetry={reload} showRelated={!isBorrowers} permissionMessage={portalScreen && libraryAccessDenied ? 'Library access was denied. The assigned role needs Library Catalog & Circulation → View in this college.' : undefined} />}
    {notice && <p className="library-notice" role="status">{notice}</p>}
    {isBorrowers && !samplePreview && portalScreen !== 'faculty-accounts' && errors.faculty && <p className="library-error" role="status">The faculty directory could not be loaded. Retry to refresh the member list.</p>}
    {!portalScreen && <CampusServiceViews label="Library views" views={libraryViews} current={tab} onChange={item => choose(setTab, item)} />}
    {tab === 'Overview' && <section className="library-dashboard" aria-label="Library dashboard">
      {portalScreen && <div className="library-dashboard__date">{new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date())}</div>}
      <div className="library-dashboard__columns">
        <section className="library-panel library-dashboard__panel"><header className="library-dashboard__panel-heading"><div><h3>Circulation activity</h3><p>Issues and returns over six months</p></div></header>
          {ready('issues') ? <LibraryActivityChart loans={loans} /> : <p className="library-dashboard__empty">Circulation data is unavailable.</p>}
        </section>
        <section className="library-panel library-dashboard__panel"><header className="library-dashboard__panel-heading"><div><h3>Recently added</h3><p>New titles in your catalog</p></div><button type="button" className="library-dashboard__link" onClick={() => portalScreen ? goToLibraryScreen('all-books') : setTab('Books')}>Browse books</button></header>
          {ready('books') && recentBooks.length ? <ul className="library-dashboard__books">{recentBooks.map(row => <li key={row.id}><span className="library-dashboard__book-icon"><FiBookOpen aria-hidden="true" /></span><span><strong>{row.title}</strong><small>{row.author} · {row.category}</small></span><b>{row.availableCopies} available</b></li>)}</ul> : <p className="library-dashboard__empty">{ready('books') ? 'No books in the catalog yet.' : 'Catalog data is unavailable.'}</p>}
        </section>
        <section className="library-panel library-dashboard__panel"><header className="library-dashboard__panel-heading"><h3>Quick Actions</h3></header>
          <div className="library-dashboard__quick">
            <button type="button" onClick={goIssue} disabled={samplePreview ? !availableBooks.length || !eligibleBorrowers.length : !canIssue || !availableBooks.length}><span className="is-purple"><FiCopy aria-hidden="true" /></span>Issue Book</button>
            <button type="button" onClick={goReturns} disabled={!ready('issues')}><span className="is-green"><FiCheckCircle aria-hidden="true" /></span>Return Book</button>
            <button type="button" onClick={() => portalScreen ? goToLibraryScreen('add-book') : (setTab('Books'), open('edit'))} disabled={!samplePreview && (!canCreate || !writable('books') || !ready('categories'))}><span className="is-blue"><FiBookOpen aria-hidden="true" /></span>Add New Book</button>
            <button type="button" onClick={() => portalScreen ? goToLibraryScreen('student-accounts') : setTab('Borrowers')}><span className="is-orange"><FiLayers aria-hidden="true" /></span>Student Records</button>
            <button type="button" onClick={() => portalScreen ? goToLibraryScreen('overdue-report') : (setTab('Reports'), setReport('Overdue Books'))}><span className="is-rose"><FiAlertCircle aria-hidden="true" /></span>View Overdue</button>
            <button type="button" onClick={() => portalScreen ? goToLibraryScreen('reports') : setTab('Reports')}><span className="is-teal"><FiHash aria-hidden="true" /></span>Generate Report</button>
          </div>
        </section>
        <section className="library-panel library-dashboard__panel"><header className="library-dashboard__panel-heading"><div><h3>Recent Transactions</h3><p>Latest circulation activity</p></div><button type="button" className="library-dashboard__link" onClick={() => { setTab('Issue & Return'); setMode('Issued Books') }}>View all</button></header>
          {ready('issues') ? <LibraryTable rows={recentLoans} columns={loanColumns.slice(0, 6)} dashboard emptyMessage="No circulation activity yet." /> : <p className="library-dashboard__empty">Circulation data is unavailable.</p>}
        </section>
        <section className="library-panel library-dashboard__panel"><header className="library-dashboard__panel-heading"><div><h3>Overdue Books</h3><p>Loans that need your attention</p></div><button type="button" className="library-dashboard__link" onClick={() => { setTab('Reports'); setReport('Overdue Books') }}>View all · {ready('issues') ? overdueLoans.length : '—'}</button></header>
          {ready('issues') && overdueLoans.length ? <ul className="library-dashboard__alerts">{overdueLoans.slice(0, 5).map(row => <li key={row.id}><span className="library-dashboard__alert-icon"><FiAlertCircle aria-hidden="true" /></span><span><strong>{row.borrowerName}</strong><small>{row.bookTitle} · Due {row.dueDate || 'date unavailable'}</small></span><b>{Number(row.overdueDays) || 0} days</b></li>)}</ul> : <p className="library-dashboard__empty">{ready('issues') ? 'No overdue books. You’re all caught up.' : 'Overdue data is unavailable.'}</p>}
        </section>
        <section className="library-panel library-dashboard__panel"><header className="library-dashboard__panel-heading"><div><h3>Collection Snapshot</h3><p>Current library totals</p></div></header>
          <div className="library-dashboard__activity">{[['Active loans', ready('issues') ? issuedLoans.length : '—'], ['Due in 3 days', ready('issues') ? dueSoonLoans.length : '—'], ['Pending fines', ready('fines') ? money(pendingFine) : '—'], ['Fine collected', ready('fines') ? money(collectedFine) : '—']].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
          <div className="library-dashboard__category-chart"><h4>Category distribution</h4>{categoryStats.length ? [...categoryStats].sort((a, b) => b.titles - a.titles).slice(0, 4).map(row => <div key={row.category}><span>{row.category}</span><div role="progressbar" aria-label={`${row.category} titles`} aria-valuemin="0" aria-valuemax={catalog.length || 1} aria-valuenow={row.titles}><i style={{ width: `${Math.max(4, catalog.length ? row.titles / catalog.length * 100 : 0)}%` }} /></div><b>{row.titles}</b></div>) : <p className="library-dashboard__empty">Category statistics are unavailable.</p>}</div>
        </section>
      </div>
    </section>}
    {tab !== 'Overview' && <section className="library-panel" aria-label={tab}>
      {tab === 'Issue & Return' && <div className="library-mode-bar">
        <div className="library-tabs" role="group" aria-label="Circulation mode">{['Issue Book', 'Issued Books', 'Lost Book Fines'].map(item =>
          <button key={item} type="button" aria-pressed={mode === item} onClick={() => choose(setMode, item)}>{item}</button>)}</div>
        {mode === 'Issue Book' && (canCreate || samplePreview) && <button type="button" className={primary} disabled={samplePreview ? !availableBooks.length || !eligibleBorrowers.length : !canIssue || !availableBooks.length || !eligibleBorrowers.length} onClick={() => open('issue')}>Start Issue</button>}
      </div>}
      {portalScreen ? <div className={`library-toolbar${isBooks ? ' library-toolbar--catalog' : ''}${isFineManagement ? ' library-toolbar--fines' : ''}${tab === 'Issue & Return' ? ' library-toolbar--circulation' : ''}${showFilterDisclosure ? ' library-toolbar--has-filters' : ''}`}>
        {tab === 'Reports' && !isFineManagement && <label>Report Type<select className="erp-select" value={report} onChange={event => choose(setReport, event.target.value)}>{reports.map(item => <option key={item}>{item}</option>)}</select></label>}
        <label className="library-search">
          <span className="library-search-control">
            <FiSearch aria-hidden="true" />
            <input type="search" className="erp-input" aria-label={isBooks ? 'Search books' : isFineManagement ? 'Search fines' : 'Search library records'} value={filters.query || ''} onChange={event => filter('query', event.target.value)}
              placeholder={isBooks ? 'Search title, author, ISBN or accession' : isFineManagement ? 'Student, book, issue or fine ID' : 'Search borrower, book or reference'} />
          </span>
        </label>
        {showFilterDisclosure && <button type="button" className="library-filters-trigger" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(value => !value)}><FiFilter aria-hidden="true" />Filters<FiChevronDown className={filtersOpen ? 'is-open' : ''} aria-hidden="true" /></button>}
        <div className={`library-advanced-filters${showFilterDisclosure ? ' is-disclosed' : ''}${filtersOpen ? ' is-open' : ''}`} hidden={showFilterDisclosure && !filtersOpen}>
        {(isBooks || (tab === 'Reports' && (!isFineManagement || isFines))) && options('Category', 'category', records.map(row => row.category))}
        {isBooks && <label>Availability<select className="erp-select" value={filters.availability || ''} onChange={event => filter('availability', event.target.value)}>
          <option value="">All</option><option value="available">Available</option><option value="unavailable">Out of stock</option>
        </select></label>}
        {(isBorrowers || (tab === 'Reports' && !isBooks && (!isFineManagement || isFines))) && options('Department', 'department', records.map(row => row.department))}
        {isBorrowers && options('Member type', 'type', records.map(row => row.type))}
        {tab === 'Reports' && !isBooks && !isFineManagement && options('Borrower Type', 'type', records.map(row => row.borrowerType))}
        {tab === 'Reports' && report === 'Borrower History' && <label>Borrower<select className="erp-select" value={filters.borrower || ''} onChange={event => filter('borrower', event.target.value)}>
          <option value="">All borrowers</option>{borrowers.map(row => <option key={row.id} value={row.id}>{row.name} · {row.code}</option>)}
        </select></label>}
        {tab !== 'Books' && options('Status', 'status', records.map(row => row.displayStatus || row.accountStatus || row.status))}
        {tab === 'Reports' && !isBooks && ['from', 'to'].map(key => <label key={key}>{isFineManagement ? (key === 'from' ? 'Assessed from' : 'Assessed to') : (key === 'from' ? 'From' : 'To')}
          <input className="erp-input" type="date" value={filters[key] || ''} min={key === 'to' ? filters.from : undefined} max={key === 'from' ? filters.to : undefined} onChange={event => filter(key, event.target.value)} />
        </label>)}
        </div>
        <div className="library-toolbar-actions">
        {canExport && ready(resource) && (!isBorrowers || (ready('students') && ready('faculty'))) && <ExportMenu rows={filtered} columns={columns.map(([key, label]) => ({ key, label }))} title={tab === 'Reports' ? report : tab} filename={'library-' + (tab === 'Reports' ? report : tab).toLowerCase().replaceAll(' ', '-')} />}
        {isBorrowers && portalScreen === 'student-accounts' && <button type="button" className={primary} disabled={!samplePreview && (!canCreate || !writable('students'))} onClick={() => open('student')}><FiPlus aria-hidden="true" />Add Student</button>}
        {isBorrowers && portalScreen === 'faculty-accounts' && <button type="button" className={primary} onClick={() => samplePreview ? open('faculty') : navigate('/faculty/new', { state: { returnTo: window.location.pathname } })}><FiPlus aria-hidden="true" />Add Faculty</button>}
        {tab === 'Books' && <div className="library-view-switcher" role="group" aria-label="Book view layout">
          <button type="button" className={`erp-btn ${bookView === 'cards' ? 'erp-btn--primary' : 'erp-btn--secondary'}`} onClick={() => setBookView('cards')} aria-pressed={bookView === 'cards'}>Grid View</button>
          <button type="button" className={`erp-btn ${bookView === 'table' ? 'erp-btn--primary' : 'erp-btn--secondary'}`} onClick={() => setBookView('table')} aria-pressed={bookView === 'table'}>Table View</button>
        </div>}
        {tab === 'Books' && (portalScreen ? true : canCreate) && <button className={`${primary} library-add-book-action`} disabled={!samplePreview && (!canCreate || !writable('books') || !ready('categories'))} title={!samplePreview && !canCreate ? 'Your account does not have book creation access.' : undefined} onClick={() => open('edit')}><FiPlus aria-hidden="true" />Add Book</button>}
        </div>
      </div> : <FilterPanel key={tab} className="library-filter-panel" search={search} leadingActions={reportSelector}
        filters={filterFields} actions={toolbarActions} active={activeFilterCount > 0} activeCount={activeFilterCount} onClear={clearFilters} />}
      {(isBorrowers ? directoryReady : ready(resource)) && <>
        {!portalScreen && !filtered.length ? <CampusServiceEmpty icon={libraryViews.find(([key]) => key === tab)[2]} title={Object.values(filters).some(Boolean) ? 'No matching records.' : 'No records yet.'}>
          {Object.values(filters).some(Boolean) && <button type="button" className={button} onClick={clearFilters}>Reset search and filters</button>}
        </CampusServiceEmpty> : tab === 'Books' && bookView === 'cards' ? (
          <BookCards rows={visible} onView={row => open('book', row)} onEdit={row => open('edit', row)} onDelete={row => open('delete', row)}
            canEdit={canEdit || canManageSampleBooks} canDelete={canDelete || canManageSampleBooks} editDisabled={!canManageSampleBooks && (!writable('books') || !ready('categories'))} deleteDisabled={!canManageSampleBooks && !writable('books')} actions={actions} compact={Boolean(portalScreen)} />
        ) : (
          <LibraryTable rows={visible} columns={columns} actions={tab === 'Books' && portalScreen ? bookTableActions : actions} label={portalScreen ? undefined : `${tab === 'Reports' ? report : tab} table`} />
        )}
        {(portalScreen || filtered.length > 0) && <footer className="library-pagination"><span className="library-pagination__count">{portalScreen ? `${filtered.length} matching records` : `${(currentPage - 1) * size + 1}–${Math.min(currentPage * size, filtered.length)} of ${filtered.length} records`}</span><div className="library-pagination__controls"><label><span>Rows per page</span><select className="erp-select" value={size} onChange={event => { setSize(Number(event.target.value)); setPage(1) }}>
          {[10, 25, 50].map(value => <option key={value}>{value}</option>)}
        </select></label>{totalPages > 1 && <TablePagination currentPage={currentPage} totalPages={totalPages} onPageChange={setPage} />}</div></footer>}
      </>}
    </section>}
    {(modal?.kind === 'edit' || modal?.kind === 'copies') && <BookEditor {...dialog} stockOnly={modal.kind === 'copies'} book={modal.row} books={catalog} categories={displayData.categories}
      onSave={form => samplePreview ? saveSampleBook(form, modal.row) : commit((modal.row ? canEdit : canCreate) && ready('categories'), 'books', () => saveBook(form, modal.row, scope, displayData.categories), modal.kind === 'copies' ? 'Copy stock updated.' : 'Book saved.')} />}
    {modal?.kind === 'student' && <StudentAccountEditor student={modal.row} academicYearId={academicYearId} academicYearLabel={academicYearLabel} preview={samplePreview} busy={studentBusy} error={error}
      readOnly={samplePreview ? false : modal.row ? !canEdit || !writable('students') : !canCreate || !writable('students')}
      onClose={() => { if (!studentBusy) setModal(null) }} onSave={saveStudent} />}
    {modal?.kind === 'faculty' && samplePreview && <FacultyLibraryAccountEditor faculty={modal.row} onClose={close} onSave={saveFacultyPreview} />}
    {modal?.kind === 'delete-faculty' && samplePreview && <ViewDialog title="Delete sample faculty account?" subtitle={modal.row.name} onClose={close} showExport={false} footerContent={<><button type="button" className={button} onClick={close}>Cancel</button><button type="button" className={`${primary} is-danger`} onClick={deleteFacultyPreview}><FiTrash2 aria-hidden="true" />Delete account</button></>}><p className="library-hint">This removes the sample faculty entry from this browser. It does not delete a campus faculty profile.</p></ViewDialog>}
    {modal?.kind === 'deactivate-student' && <ViewDialog title="Deactivate this student?" subtitle={modal.row.name} busy={studentBusy} onClose={() => { if (!studentBusy) setModal(null) }} showExport={false} maxWidth="520px"
      footerContent={<><button type="button" className={button} disabled={studentBusy} onClick={() => setModal(null)}>Cancel</button><button type="button" className={`${primary} is-danger`} disabled={studentBusy || (!samplePreview && !writable('students'))} onClick={() => changeStudentStatus(modal.row, 0)}>{studentBusy ? 'Saving…' : 'Deactivate Student'}</button></>}>
      {error && <p className="library-error" role="alert">{error}</p>}
      <p className="library-hint">Deactivation changes the campus student record, not just library access. The student will no longer be offered for new issues in this portal.</p>
    </ViewDialog>}
    {modal?.kind === 'issue' && <IssueEditor {...dialog} books={availableBooks} borrowers={eligibleBorrowers} loans={loans} initialBook={modal.row} borrowingDays={data.librarySettings?.borrowingDays} allowUnenrolled={samplePreview}
      onSave={body => samplePreview ? saveSampleIssue(body) : commit(canIssue, 'issues', () => call('library/issues', { method: 'POST', body: { collegeId: college(), ...body } }), 'Book issued.')} />}
    {modal?.kind === 'renew' && <RenewEditor {...dialog} row={modal.row} onSave={saveRenewal} />}
    {modal && ['return', 'payment', 'waive', 'archive', 'restore', 'delete'].includes(modal.kind) && <RecordOperation {...dialog} kind={modal.kind} row={modal.row} onSave={saveRecordOperation} />}
    {modal?.kind === 'mark-lost' && <LostBookDialog {...dialog} row={{ ...modal.row, replacementCost: catalog.find(book => same(book.id, modal.row.bookId))?.price }} onSave={saveLostBook} />}
    {modal?.kind === 'assess-overdue' && <OverdueFineDialog {...dialog} row={modal.row} rules={data.fineRules} onSave={saveOverdueFine} />}
    {modal?.kind === 'edit-lost-fine' && <LostFineEditor {...dialog} row={modal.row} onSave={saveLostFine} />}
    {modal?.kind === 'book' && <ViewDialog title="Book Details" subtitle={modal.row.title} icon={FiBookOpen} onClose={close} showExport={false} maxWidth="1000px" className="library-dialog">
      <Details fields={[[ 'Author', modal.row.author ], [ 'ISBN', modal.row.isbn ], [ 'Category', modal.row.category ], [ 'Accession', modal.row.accessionNo ],
        [ 'Shelf / Rack', modal.row.rack ], [ 'Publisher', modal.row.publisher ], [ 'Edition', modal.row.edition ], [ 'Publication Year', modal.row.publicationYear ],
        [ 'Language', modal.row.language ], [ 'Price', money(modal.row.price) ], [ 'Total Copies', modal.row.totalCopies ], [ 'Available', modal.row.availableCopies ], [ 'Issued', modal.row.issuedCopies ], [ 'Description', modal.row.description ]]} />
    </ViewDialog>}
    {modal?.kind === 'fine-details' && <ViewDialog title="Fine Payment Details" subtitle={`${modal.row.borrowerName} · ${modal.row.bookTitle}`} onClose={close} showExport={false} maxWidth="640px" className="library-dialog"><Details fields={[[ 'Borrower', modal.row.borrowerName ], [ 'Borrower ID', modal.row.borrowerCode ], [ 'Book', modal.row.bookTitle ], [ 'Fine amount', modal.row.fineLabel ], [ 'Paid amount', modal.row.paidLabel ], [ 'Payment status', modal.row.status ], [ 'Payment date', modal.row.paymentDate || 'Not recorded' ], [ 'Receipt', modal.row.receiptNo || modal.row.receiptNumber || '—' ], [ 'Method', modal.row.paymentMethod || '—' ]]} /></ViewDialog>}
    {modal?.kind === 'borrower' && <ViewDialog title="Borrower Details" subtitle={modal.row.name} icon={FiUsers} onClose={close} showExport={false} maxWidth="1120px" className="library-dialog library-dialog--borrower">
      <Details className="library-details library-details--borrower" fields={[[ 'Borrower ID', modal.row.code ], [ 'Type', modal.row.type ], [ 'Department / Branch', modal.row.department ], [ 'Course', modal.row.courseName ],
        [ 'Status', modal.row.accountStatus ], [ 'Books Issued', modal.row.issued ], [ 'Overdue', modal.row.overdue ]]} />
      <h3 className="library-dialog-section-title">Loan History</h3>{ready('issues') ? <LibraryTable compact columns={loanColumns} rows={loans.filter(row => same(row.borrowerId, modal.row.id))} emptyMessage="No loans for this borrower." /> : <p>Loan history is unavailable.</p>}
      <h3 className="library-dialog-section-title">Outstanding Fines</h3>{ready('fines') ? <LibraryTable compact columns={fineColumns} rows={fines.filter(row => same(row.borrowerId, modal.row.id) && row.balance > 0)} emptyMessage="No outstanding fines." /> : <p>Fine records are unavailable.</p>}
    </ViewDialog>}
  </Workspace>
  return portalScreen ? content : <DashboardLayout>{content}</DashboardLayout>
}

export default function LibraryWorkspace({ portalScreen, basePath = '/faculty-portal' }) {
  const { selectedCollegeId, selectedAcademicYearId, selectedAcademicYear } = useAcademic()
  return <LibraryScreen key={`${selectedCollegeId || 'unselected'}:${portalScreen || 'admin'}`} collegeId={selectedCollegeId} academicYearId={selectedAcademicYearId} academicYearLabel={selectedAcademicYear?.name || selectedAcademicYear?.academicYearName || ''} portalScreen={portalScreen} basePath={basePath} />
}
