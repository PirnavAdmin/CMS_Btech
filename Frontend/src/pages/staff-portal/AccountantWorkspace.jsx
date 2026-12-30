import FinanceWorkflows, { workflows } from './FinanceWorkflows.jsx'
import { cloneElement, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import accountantOfficeBanner from '../../assets/accountant-office-banner.png'
import { Activity, ArrowDownToLine, ArrowRight, BadgeIndianRupee, Banknote, BookOpen, BriefcaseBusiness, CalendarDays, CheckCircle2, CircleAlert, CircleDollarSign, ClipboardCheck, Clock3, Download, FileCheck2, FileText, GraduationCap, HandCoins, Landmark, Plus, Printer, ReceiptText, Search, Settings2, ShieldCheck, Users, Wallet, X } from 'lucide-react'
import { useStaffFinanceMode } from './StaffPortalLayout.jsx'
import { accountantApi, validFeeAmount } from './accountantApi.js'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { isPortalPreview } from '../../auth/portalPreview.js'
import AccountantReport from './AccountantReport.jsx'
import InventoryPayablesPanel from './InventoryPayablesPanel.jsx'
import AccountantPayroll from './AccountantPayroll.jsx'
import { accountantPreviewData } from './accountantPreviewData.js'
import { accountantRights } from './accountantPermissions.js'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import AccountingPanel, { accountingScreens } from './AccountingPanel.jsx'
import './accountant-workspace.css'

const SELECTED_STUDENT_KEY = 'pirnav_accountant_selected_student'

const nav = [
  ['dashboard', 'Finance overview', Activity], ['my-profile', 'Accountant profile', BriefcaseBusiness], ['student-accounts', 'Student accounts', GraduationCap],
  ['staff-accounts', 'Staff accounts', Users],
  ['fee-collection', 'Fee collection', BadgeIndianRupee], ['pending-fees', 'Outstanding fees', Clock3],
  ['payment-receipts', 'Receipts', ReceiptText], ['student-ledger', 'Student ledger', BookOpen],
  ['fee-structures', 'Fee structures', Settings2], ['payment-plans', 'Instalment plans', CalendarDays],
  ['scholarships', 'Scholarships & concessions', HandCoins], ['refunds', 'Refunds & adjustments', ArrowDownToLine],
  ['expenses', 'Expenses & payables', Wallet], ['vendors', 'Vendor register', BriefcaseBusiness], ['staff-claims', 'Staff claims & advances', HandCoins], ['payroll', 'Payroll register', BadgeIndianRupee],
  ['budgets', 'Budgets & funds', Landmark], ['general-ledger', 'General ledger', BookOpen], ['trial-balance', 'Trial balance', FileCheck2],
  ['funds-grants', 'Grants & project funds', Landmark], ['utilization-certificates', 'Grant utilization certificates', FileCheck2],
  ['cashbook', 'Cash book', Banknote], ['investments', 'Fixed deposits', CircleDollarSign],
  ['reconciliation', 'Bank reconciliation', Banknote], ['tax-compliance', 'Tax & compliance', ShieldCheck],
  ['financial-statements', 'Financial statements', FileCheck2], ['income-expenditure', 'Income & expenditure', FileText], ['balance-sheet', 'Balance sheet', FileText], ['cash-flow', 'Cash flow statement', Activity], ['audit-findings', 'Audit observations', ClipboardCheck],
  ['asset-register', 'Fixed asset register', BriefcaseBusiness], ['fee-reports', 'Reports & audit', FileCheck2], ['documents', 'Finance documents', FileText],
]
const screenContent = Object.fromEntries(nav.map(([key, title]) => [key, title]))
const screenAliases = {
  'fee-collection': 'student-accounts', 'pending-fees': 'student-accounts', 'payment-receipts': 'student-accounts',
  'student-ledger': 'student-accounts', 'fee-structures': 'student-accounts', 'payment-plans': 'student-accounts',
  payroll: 'payroll-register', payslips: 'payroll-register', 'payroll-register': 'payroll-register',
  'salary-structure': 'staff-accounts', 'staff-claims': 'staff-accounts', 'tax-salary-deductions': 'staff-accounts',
  scholarships: 'student-accounts', refunds: 'student-accounts', vendors: 'expenses',
  'funds-grants': 'funds-grants', 'utilization-certificates': 'funds-grants', investments: 'cashbook',
  'income-expenditure': 'financial-statements', 'balance-sheet': 'financial-statements', 'cash-flow': 'financial-statements', 'audit-findings': 'fee-reports',
  budgets: 'expenses', 'general-ledger': 'expenses', 'trial-balance': 'expenses', 'asset-register': 'expenses', 'tax-compliance': 'tax-compliance', documents: 'fee-reports',
}
const workflowTabs = {
  'student-accounts': [['student-accounts', 'Accounts'], ['pending-fees', 'Outstanding & fines'], ['fee-collection', 'Record payment'], ['payment-receipts', 'Receipts'], ['student-ledger', 'Student ledger'], ['fee-structures', 'Fee plans'], ['payment-plans', 'Instalments'], ['scholarships', 'Scholarships'], ['refunds', 'Refunds']],
  'staff-accounts': [['staff-accounts', 'Staff Accounts'], ['payroll-register', 'Payroll & Payslips']],
  expenses: [['expenses', 'Payables'], ['vendors', 'Vendors'], ['staff-claims', 'Staff claims'], ['budgets', 'Budgets & funds'], ['general-ledger', 'General ledger'], ['trial-balance', 'Trial balance'], ['asset-register', 'Fixed assets']],
  'funds-grants': [['funds-grants', 'Fund register'], ['utilization-certificates', 'Utilization certificates']],
  cashbook: [['cashbook', 'Cash book'], ['investments', 'Fixed deposits']],
  'financial-statements': [['income-expenditure', 'Income & expenditure'], ['balance-sheet', 'Balance sheet'], ['cash-flow', 'Cash flow']],
  'fee-reports': [['fee-reports', 'MIS & audit trail'], ['audit-findings', 'Audit observations'], ['documents', 'Finance documents']],
}
const staffFinanceScreens = new Set(['staff-accounts', 'salary-structure', 'staff-claims', 'tax-salary-deductions'])
const payrollScreens = new Set(['payroll', 'payslips', 'payroll-register'])
const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(value) || 0)
const dateText = value => { if (!value) return '—'; const date = new Date(`${value.slice(0, 10)}T00:00:00`); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date) }
const todayKey = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }



const fieldExamples = [
  [/^fee amount/i, 'e.g. Enter payment amount'],
  [/^fine amount/i, 'e.g. Enter fine amount'],
  [/transaction reference/i, 'e.g. UPI123456789'],
  [/^remarks/i, 'e.g. First semester tuition payment'],
  [/^vendor name/i, 'e.g. ABC Traders'],
  [/^vendor code/i, 'e.g. ABC-2026'],
  [/^contact name/i, 'e.g. Bhavana'],
  [/^description/i, 'e.g. Laboratory equipment purchase'],
  [/^requested amount/i, 'e.g. 15000'],
  [/^category/i, 'e.g. Laboratory supplies'],
  [/^document label/i, 'e.g. Equipment invoice'],
  [/^document type/i, 'e.g. Invoice'],
  [/^reference code/i, 'e.g. INV2026001'],
  [/^address/i, 'e.g. Hyderabad, Telangana'],
  [/^email/i, 'e.g. accounts@abctraders.in'],
  [/^phone/i, 'e.g. 9876543210'],
  [/^reason/i, 'e.g. Personal leave'],
]
function Field({ label, children, ...props }) {
  const placeholder = fieldExamples.find(([pattern]) => pattern.test(label))?.[1]
  const control = placeholder && children && ['input', 'textarea'].includes(children.type) && !children.props.placeholder
    ? cloneElement(children, { placeholder }) : children
  return <label className="acct-field" {...props}><span>{label}</span>{control}</label>
}
function Metric({ label, value, icon: Icon, tone = 'teal', note }) { return <article className="acct-metric"><span className={`acct-metric__icon acct-tone--${tone}`}><Icon size={19} /></span><div><small>{label}</small><strong>{value}</strong>{note && <em>{note}</em>}</div></article> }
function Panel({ title, subtitle, icon: Icon, action, children, className = '' }) { return <section className={`acct-panel ${className}`}><header className="acct-panel__head"><div className="acct-panel__title"><span className="acct-panel__icon"><Icon size={18} /></span><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>{action}</header>{children}</section> }
function Empty({ children = 'No matching records.' }) { return <div className="acct-empty"><FileText size={22} /><span>{children}</span></div> }
function Modal({ title, children, onClose }) { return <div className="acct-modal-scrim" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}><section className="acct-modal" role="dialog" aria-modal="true" aria-label={title}><header><h2>{title}</h2><button type="button" className="acct-icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></header>{children}</section></div> }

export default function AccountantWorkspace({ screen: requestedScreen = 'dashboard', employee = {}, adminView = false, initialStaffCreate = false }) {
  const navigate = useNavigate()
  const { access, status: accessStatus, collegeId } = useScreenAccess()
  const feePaymentPermissionKnown = accessStatus === 'ready'
  const rights = adminView ? { fees: !isPortalPreview() } : accountantRights(access, accessStatus, collegeId, isPortalPreview())
  const canRecordFeePayment = rights.recordPayment
  const feePaymentPermissionMessage = canRecordFeePayment
    ? ''
    : feePaymentPermissionKnown
      ? 'You do not have permission to record fee payments.'
      : accessStatus === 'loading'
        ? 'Checking fee payment permissions. Payment actions are disabled.'
        : 'Fee payment permissions are unavailable. Payment actions are disabled.'
  const canCreateFeeFine = rights.create
  const canWaiveFeeFine = rights.create
  const feeFinePermissionMessage = canCreateFeeFine
    ? ''
    : feePaymentPermissionKnown
      ? 'You do not have permission to assess fines.'
      : accessStatus === 'loading'
        ? 'Checking fee fine permissions. Fine actions are disabled.'
        : 'Fee fine permissions are unavailable. Fine actions are disabled.'
  const canCreateRefundRequest = rights.create
  const refundPermissionMessage = canCreateRefundRequest ? '' : feePaymentPermissionKnown
    ? 'You do not have permission to create refund requests.'
    : 'Refund request permissions are unavailable. Create actions are disabled.'
  const financeCreatePermissionKnown = accessStatus === 'ready'
  const canCreateFinanceRequest = rights.create
  const canEditFinanceVendor = rights.edit
  const financeCreatePermissionMessage = canCreateFinanceRequest ? '' : financeCreatePermissionKnown
    ? 'You do not have permission to create vendors or submit expense requests.'
    : 'Finance permissions are unavailable. Create actions are disabled.'
  const financeEditPermissionMessage = canEditFinanceVendor ? '' : financeCreatePermissionKnown
    ? 'You do not have permission to edit vendors.'
    : 'Finance permissions are unavailable. Edit actions are disabled.'
  const [screen, setScreen] = useState(requestedScreen === 'financial-statements' ? 'income-expenditure' : requestedScreen)
  const [query, setQuery] = useState('')
  const [studentId, setStudentId] = useState(() => { try { return sessionStorage.getItem(SELECTED_STUDENT_KEY) || '' } catch { return '' } })
  const [payrollMonth] = useState(() => { const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - 1); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` })
  const [modal, setModal] = useState('')
  const [form, setForm] = useState({})
  const [receiptView, setReceiptView] = useState(null)
  const [feeDashboard, setFeeDashboard] = useState(null)
  const [feePlans, setFeePlans] = useState([])
  const [feeConcessions, setFeeConcessions] = useState([])
  const [financeVendors, setFinanceVendors] = useState([])
  const [expenseRequests, setExpenseRequests] = useState([])
  const [expenseDetail, setExpenseDetail] = useState(null)
  const [staffFinanceRequests, setStaffFinanceRequests] = useState([])
  const [staffFinanceRequestDetail, setStaffFinanceRequestDetail] = useState(null)
  const [feePending, setFeePending] = useState([])
  const [ledgerStudents, setLedgerStudents] = useState([])
  const [ledgerStudentLookupError, setLedgerStudentLookupError] = useState('')
  const [feeHistory, setFeeHistory] = useState([])
  const [feeLedger, setFeeLedger] = useState(null)
  const [feeReportData, setFeeReportData] = useState(null)
  const [ownPayroll, setOwnPayroll] = useState([])
  const [staffDirectory, setStaffDirectory] = useState([])
  const [feeFines, setFeeFines] = useState([])
  const [refundRequests, setRefundRequests] = useState([])
  const [refundPayments, setRefundPayments] = useState([])
  const [limitResult, setLimitResult] = useState(null)
  const [refundDetail, setRefundDetail] = useState(null)
  const [feeLoading, setFeeLoading] = useState(false)
  const [feeError, setFeeError] = useState('')
  const [feeSuccess, setFeeSuccess] = useState('')
  const [feeQuery, setFeeQuery] = useState('')
  const [staffQuery, setStaffQuery] = useState('')
  const [feeFilter, setFeeFilter] = useState('All')
  const [staffFinanceFilter, setStaffFinanceFilter] = useState('ALL')
  const [feeBusy, setFeeBusy] = useState(false)
  const feeLoadSequence = useRef(0)
  const isStaffSection = useStaffFinanceMode() === 'staff'
  const canonicalScreen = payrollScreens.has(screen) ? 'staff-accounts' : screenAliases[screen] || screen
  const activeWorkflowKey = payrollScreens.has(screen) ? 'payroll-register' : canonicalScreen
  const title = screen === 'dashboard' && isStaffSection ? 'Staff finance overview' : payrollScreens.has(screen) ? 'Payroll & Payslips' : screenContent[staffFinanceScreens.has(screen) ? 'staff-accounts' : screen] || 'Finance overview'
  const workflow = workflowTabs[canonicalScreen]?.filter(([key]) =>
    !adminView || !['fee-collection', 'staff-accounts', 'payroll'].includes(key))
  const paymentForLimit = modal === 'refund-create' && canCreateRefundRequest ? Number(form.paymentId) : 0
  const limit = limitResult?.collegeId === collegeId && limitResult?.paymentId === paymentForLimit ? limitResult : null
  useEffect(() => {
    setLimitResult(null)
    if (!paymentForLimit) return
    let active = true
    accountantApi.refundLimit(paymentForLimit).then(result => {
      if (active) setLimitResult({ ...result, collegeId })
    }).catch(error => {
      if (active) setLimitResult({ collegeId, paymentId: paymentForLimit, error: error.message || 'Request limit unavailable.' })
    })
    return () => { active = false }
  }, [paymentForLimit, collegeId])
  const trendMax = feeDashboard?.collectionTrend.reduce((max, point) => Math.max(max, point.amount), 1)
  const closeModal = () => { setModal(''); setForm({}) }
  useEffect(() => {
    if (!modal) return undefined
    const onKeyDown = event => { if (event.key === 'Escape') closeModal() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modal])
  useEffect(() => setScreen(requestedScreen === 'financial-statements' ? 'income-expenditure' : requestedScreen), [requestedScreen])

  const loadFeeScreen = async () => {
    const requestSequence = ++feeLoadSequence.current
    const isCurrentRequest = () => requestSequence === feeLoadSequence.current
    setFeeLoading(true)
    setFeeError('')
    if (screen === 'dashboard') setFeeDashboard(null)
    if (['student-accounts', 'fee-collection', 'pending-fees'].includes(screen)) setFeePending([])
    if (['pending-fees', 'fee-collection'].includes(screen)) setFeeFines([])
    if (['payment-receipts', 'cashbook'].includes(screen)) setFeeHistory([])
    if (screen === 'student-ledger') { setFeeLedger(null); setLedgerStudents([]); setLedgerStudentLookupError('') }
    if (staffFinanceScreens.has(screen)) { setOwnPayroll([]); setStaffDirectory([]) }
    if (screen === 'fee-reports') setFeeReportData(null)
    if (['fee-structures', 'payment-plans'].includes(screen)) setFeePlans([])
    if (screen === 'scholarships') setFeeConcessions([])
    if (screen === 'vendors') setFinanceVendors([])
    if (screen === 'expenses') { setExpenseRequests([]); setFinanceVendors([]) }
    if (screen === 'staff-claims') { setStaffFinanceRequests([]); setStaffFinanceRequestDetail(null) }
    if (screen === 'refunds') { setRefundRequests([]); setRefundPayments([]) }
    if (isPortalPreview()) {
      const sample = accountantPreviewData
      const searchedFees = sample.fees.filter(row => `${row.studentName} ${row.studentCode} ${row.feeCode} ${row.feeCategory}`.toLowerCase().includes(feeQuery.trim().toLowerCase()))
      if (screen === 'dashboard') setFeeDashboard(sample.dashboard)
      if (['student-accounts', 'fee-collection', 'pending-fees'].includes(screen)) {
        setFeePending(feeFilter === 'Overdue' ? searchedFees.filter(row => row.overdue) : searchedFees)
        setFeeFines(sample.fines)
      }
      if (['payment-receipts', 'cashbook'].includes(screen)) setFeeHistory(sample.history)
      if (screen === 'student-ledger') {
        setLedgerStudents(sample.fees.map(row => ({ studentId: row.studentId, fullName: row.studentName, studentCode: row.studentCode })))
        const selected = sample.fees.find(row => String(row.studentId) === String(studentId)) || sample.fees[0]
        if (selected) {
          setStudentId(String(selected.studentId))
          setFeeLedger({ studentId: selected.studentId, fees: sample.fees.filter(row => row.studentId === selected.studentId), payments: sample.history.filter(row => row.studentId === selected.studentId), assignments: sample.fees.filter(row => row.studentId === selected.studentId).map(row => ({ studentFeeId: row.studentFeeId, feeCode: row.feeCode, dueDate: row.dueDate, amount: row.payableAmount, paidAmount: row.paidAmount, feeBalance: row.balanceAmount, fineBalance: row.finePending })) })
        }
      }
      if (staffFinanceScreens.has(screen)) {
        setOwnPayroll(sample.payroll)
        setStaffDirectory(sample.employees)
        const claims = sample.claims.filter(row => staffFinanceFilter === 'ALL' || row.requestType === staffFinanceFilter)
          .filter(row => `${row.requesterName} ${row.requesterEmployeeId} ${row.category} ${row.description}`.toLowerCase().includes(feeQuery.trim().toLowerCase()))
        setStaffFinanceRequests(claims)
      }
      if (screen === 'fee-reports') setFeeReportData({ dashboard: sample.dashboard, pending: sample.fees, history: sample.history })
      if (['fee-structures', 'payment-plans'].includes(screen)) setFeePlans(sample.plans)
      if (screen === 'scholarships') setFeeConcessions(sample.concessions)
      if (screen === 'vendors') setFinanceVendors(sample.vendors)
      if (screen === 'expenses') { setExpenseRequests(sample.expenses); setFinanceVendors(sample.vendors) }
      if (screen === 'refunds') { setRefundRequests(sample.refunds); setRefundPayments(sample.history) }
      setFeeLoading(false)
      return
    }
    try {
      if (screen === 'dashboard') {
        const result = await accountantApi.dashboard()
        if (!isCurrentRequest()) return
        setFeeDashboard(result)
      }
      if (['student-accounts', 'fee-collection', 'pending-fees'].includes(screen)) {
        const rows = await accountantApi.outstanding({ search: feeQuery || undefined, overdueOnly: feeFilter === 'Overdue' })
        if (!isCurrentRequest()) return
        setFeePending(rows)
        if (['pending-fees', 'fee-collection'].includes(screen)) {
          const fines = await accountantApi.fines()
          if (!isCurrentRequest()) return
          setFeeFines(fines)
        }
      }
      if (screen === 'payment-receipts') {
        const rows = await accountantApi.history({ search: feeQuery || undefined })
        if (!isCurrentRequest()) return
        setFeeHistory(rows)
      }
      if (screen === 'cashbook') {
        const rows = await accountantApi.cashBookFeeReceipts({ search: feeQuery || undefined })
        if (!isCurrentRequest()) return
        setFeeHistory(rows)
      }
      if (screen === 'student-ledger') {
        const [candidates, directoryResult] = await Promise.all([
          accountantApi.outstanding({}),
          accountantApi.studentDirectory().then(rows => ({ rows })).catch(error => ({ error })),
        ])
        if (!isCurrentRequest()) return
        setFeePending(candidates)
        const directoryRows = directoryResult.rows || []
        const candidateStudents = directoryRows.length ? directoryRows : [...new Map(candidates.map(row => [row.studentId, { studentId: row.studentId, fullName: row.studentName, studentCode: row.studentCode }])).values()]
        setLedgerStudents(candidateStudents)
        setLedgerStudentLookupError(directoryResult.error
          ? 'Student directory access is unavailable. Students with outstanding fees remain selectable.'
          : !directoryRows.length && candidates.length
            ? 'The student directory returned no rows. Students with outstanding fees remain selectable.'
            : '')
        const selectedNumericId = Number(studentId)
        const selectedId = candidateStudents.find(row => Number(row.studentId) === selectedNumericId)?.studentId ?? candidateStudents[0]?.studentId
        if (selectedId) setStudentId(String(selectedId))
        if (!selectedId) setFeeLedger({ fees: [], payments: [], studentId: null })
        else {
          const ledger = await accountantApi.studentLedger(selectedId)
          if (!isCurrentRequest()) return
          setFeeLedger({ ...ledger, studentId: selectedId })
        }
      }
      if (staffFinanceScreens.has(screen)) {
        const [salaryResult, directoryResult, claimsResult] = await Promise.allSettled([
          accountantApi.salaryRecords({ month: payrollMonth }), accountantApi.payrollEmployees(),
          accountantApi.staffFinanceRequests({ search: feeQuery || undefined, requestType: staffFinanceFilter === 'ALL' ? undefined : staffFinanceFilter }),
        ])
        if (!isCurrentRequest()) return
        if (salaryResult.status === 'fulfilled') setOwnPayroll(salaryResult.value)
        else throw salaryResult.reason
        setStaffDirectory(directoryResult.status === 'fulfilled' ? directoryResult.value : [])
        setStaffFinanceRequests(claimsResult.status === 'fulfilled' ? claimsResult.value : [])
        const optionalFailures = [directoryResult, claimsResult].filter(result => result.status === 'rejected')
        if (optionalFailures.length) setFeeError(`Some staff account data could not be loaded: ${optionalFailures.map(result => result.reason?.message || 'API request failed').join('; ')}`)
      }
      if (screen === 'fee-reports') {
        const [dashboardResult, pendingResult, historyResult] = await Promise.allSettled([
          accountantApi.dashboard(), accountantApi.outstanding({ search: feeQuery || undefined }), accountantApi.history({ search: feeQuery || undefined }),
        ])
        if (!isCurrentRequest()) return
        setFeeReportData({
          dashboard: dashboardResult.status === 'fulfilled' ? dashboardResult.value : null,
          pending: pendingResult.status === 'fulfilled' ? pendingResult.value : null,
          history: historyResult.status === 'fulfilled' ? historyResult.value : null,
        })
        const failures = [dashboardResult, pendingResult, historyResult].filter(result => result.status === 'rejected')
        if (failures.length) setFeeError(`Some fee report data could not be loaded: ${failures.map(result => result.reason?.message || 'API request failed').join('; ')}`)
      }
      if (['fee-structures', 'payment-plans'].includes(screen)) {
        const rows = await accountantApi.feePlans()
        if (!isCurrentRequest()) return
        setFeePlans(rows)
      }
      if (screen === 'scholarships') {
        const rows = await accountantApi.concessions({ search: feeQuery || undefined })
        if (!isCurrentRequest()) return
        setFeeConcessions(rows)
      }
      if (screen === 'vendors') {
        const rows = await accountantApi.financeVendors({ search: feeQuery || undefined })
        if (!isCurrentRequest()) return
        setFinanceVendors(rows)
      }
      if (screen === 'expenses') {
        const [requestsResult, vendorsResult] = await Promise.allSettled([
          accountantApi.expenseRequests({ search: feeQuery || undefined }),
          accountantApi.financeVendors({ status: 'ACTIVE' }),
        ])
        if (!isCurrentRequest()) return
        if (requestsResult.status === 'fulfilled') setExpenseRequests(requestsResult.value)
        if (vendorsResult.status === 'fulfilled') setFinanceVendors(vendorsResult.value)
        const failures = [requestsResult, vendorsResult].filter(result => result.status === 'rejected')
        if (failures.length) setFeeError(`Some expense screen data could not be loaded: ${failures.map(result => result.reason?.message || 'API request failed').join('; ')}`)
      }
      if (screen === 'refunds') {
        const [requestsResult, paymentsResult] = await Promise.allSettled([accountantApi.refundRequests(), accountantApi.history()])
        if (!isCurrentRequest()) return
        if (requestsResult.status === 'fulfilled') setRefundRequests(requestsResult.value)
        if (paymentsResult.status === 'fulfilled') setRefundPayments(paymentsResult.value)
        const failures = [requestsResult, paymentsResult].filter(result => result.status === 'rejected')
        if (failures.length) setFeeError(`Some refund screen data could not be loaded: ${failures.map(result => result.reason?.message || 'API request failed').join('; ')}`)
      }
    } catch (error) {
      if (!isCurrentRequest()) return
      setFeeError(error?.message || 'Fee information could not be loaded. Please try again.')
    } finally { if (isCurrentRequest()) setFeeLoading(false) }
  }
  useEffect(() => {
    if (accessStatus !== 'ready' && !isPortalPreview()) {
      // Invalidate any request started under the previous access/college scope.
      // Otherwise it could resolve while access is refreshing and repaint data
      // belonging to the prior scope.
      feeLoadSequence.current += 1
      setFeeLoading(false)
      setFeeError('')
      setFeeDashboard(null)
      setFeePending([])
      setFeeFines([])
      setFeeHistory([])
      setFeeLedger(null)
      setLedgerStudents([])
      setLedgerStudentLookupError('')
      setFeeReportData(null)
      setOwnPayroll([])
      setStaffDirectory([])
      setFeeConcessions([])
      setFinanceVendors([])
      setExpenseRequests([])
      setStaffFinanceRequests([])
      setRefundRequests([])
      setRefundPayments([])
      return
    }
    if (['dashboard', 'student-accounts', 'fee-collection', 'pending-fees', 'payment-receipts', 'student-ledger', 'fee-reports', 'fee-structures', 'payment-plans', 'scholarships', 'expenses', 'vendors', 'cashbook', 'refunds'].includes(screen) || staffFinanceScreens.has(screen)) loadFeeScreen()
    // Search and status filters intentionally reload the matching server list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, feeQuery, feeFilter, studentId, payrollMonth, staffFinanceFilter, accessStatus, access?.collegeId])

  const recordFeePayment = async event => {
    event.preventDefault()
    if (!canRecordFeePayment) { setFeeError(feePaymentPermissionMessage); return }
    const studentFeeId = Number(form.studentFeeId)
    const feeAmount = Number(form.amount)
    const fineAmount = Number(form.fineAmount ?? 0)
    const selectedFee = feePending.find(row => row.studentFeeId === studentFeeId)
    const selectedFine = feeFines.find(row => row.fineId === Number(form.fineId))
    const paymentMode = form.paymentMode || 'UPI'
    if (!Number.isSafeInteger(studentFeeId) || studentFeeId <= 0) { setFeeError('Select a valid outstanding fee record.'); return }
    if (!validFeeAmount(feeAmount) || feeAmount <= 0) { setFeeError('Enter a payment amount greater than zero with at most two decimal places.'); return }
    if (!selectedFee || feeAmount > selectedFee.balanceAmount) { setFeeError('Select a current fee record and enter an amount within the outstanding balance.'); return }
    if (!validFeeAmount(fineAmount)) { setFeeError('Enter a valid fine amount with at most two decimal places.'); return }
    if (fineAmount > 0 && (!selectedFine || selectedFine.studentFeeId !== studentFeeId || fineAmount > selectedFine.pendingAmount)) { setFeeError('Select a pending fine for this fee record and enter an amount no greater than its pending balance.'); return }
    if (paymentMode !== 'CASH' && !form.reference?.trim()) { setFeeError('A transaction reference is required for non-cash payments.'); return }
    setFeeBusy(true); setFeeError(''); setFeeSuccess('')
    let paymentRecorded = false
    try {
      const result = await accountantApi.collect({ studentFeeId, feeAmount, fineAmount, fineId: form.fineId, paymentMode, transactionReference: form.reference, remarks: form.remarks, paymentDate: form.date || undefined })
      paymentRecorded = true
      if (!result || !Number.isSafeInteger(result.paymentId) || !Number.isSafeInteger(result.receiptId)) throw new Error('The payment response did not include valid payment and receipt IDs. Check payment history before retrying.')
      const receipt = await accountantApi.receipt(result.receiptId)
      if (receipt.paymentId !== result.paymentId || receipt.studentId !== selectedFee.studentId ||
          receipt.feeAmount !== feeAmount || receipt.fineAmount !== fineAmount) {
        throw new Error('Receipt details do not match the submitted payment.')
      }
      setReceiptView(receipt); setModal('receipt'); setFeeSuccess(`Payment ${result.paymentCode} recorded. Receipt ${receipt.receiptNumber} is ready.`)
      setForm({}); await loadFeeScreen()
    } catch (error) {
      if (paymentRecorded) { setForm({}); await loadFeeScreen() }
      setFeeError(paymentRecorded ? `Payment was recorded, but confirmation or receipt loading failed: ${error?.message || 'unknown error'}. Check payment history before retrying.` : error?.message || 'Payment could not be recorded. Check payment history before retrying.')
    }
    finally { setFeeBusy(false) }
  }

  const approveFeePlan = async () => {
    if (!rights.edit || feeBusy || form.plan?.status !== 'SUBMITTED') return
    setFeeBusy(true); setFeeError(''); setFeeSuccess('')
    try {
      const plan = await accountantApi.approvePlan(form.plan)
      setFeeSuccess(`Approved ${plan.name}. The plan has not been published.`)
      closeModal()
      await loadFeeScreen()
    } catch (error) {
      closeModal()
      await loadFeeScreen()
      setFeeError(error?.message || 'Fee plan approval failed.')
    } finally { setFeeBusy(false) }
  }
  const createFeeFine = async event => {
    event.preventDefault()
    if (!canCreateFeeFine) { setFeeError(feeFinePermissionMessage); return }
    setFeeBusy(true); setFeeError(''); setFeeSuccess('')
    try {
      const fine = await accountantApi.createFine({ studentFeeId: form.studentFeeId, fineType: form.fineType, reason: form.reason, amount: form.amount, assessedOn: form.assessedOn || undefined })
      if (!Number.isSafeInteger(fine?.fineId)) throw new Error('The server did not return a valid fine ID.')
      setModal(''); setForm({}); setFeeSuccess(`Fine ${fine.fineCode} created.`); await loadFeeScreen()
    } catch (error) { setFeeError(error?.message || 'Fine could not be created.') }
    finally { setFeeBusy(false) }
  }
  const waiveFeeFine = async event => {
    event.preventDefault()
    if (!canWaiveFeeFine) { setFeeError('You do not have permission to waive fines.'); return }
    setFeeBusy(true); setFeeError(''); setFeeSuccess('')
    try {
      const fine = await accountantApi.waiveFine(form.fineId, { waivedAmount: form.waivedAmount, reason: form.reason })
      setModal(''); setForm({}); setFeeSuccess(`Fine ${fine.fineCode} updated. Remaining balance ${money(fine.pendingAmount)}.`); await loadFeeScreen()
    } catch (error) { setFeeError(error?.message || 'Fine waiver could not be saved.') }
    finally { setFeeBusy(false) }
  }
  const openFeeReceipt = async row => {
    setFeeBusy(true); setFeeError('')
    try { setReceiptView(await accountantApi.receipt(row.receiptId)); setModal('receipt') }
    catch (error) { setFeeError(error?.message || 'Receipt details could not be loaded.') }
    finally { setFeeBusy(false) }
  }

  const openRefundRequest = async row => {
    setFeeBusy(true); setFeeError('')
    try { setRefundDetail(await accountantApi.refundRequest(row.refundRequestId)); setModal('refund-detail') }
    catch (error) { setFeeError(error?.message || 'Refund request details could not be loaded.') }
    finally { setFeeBusy(false) }
  }

  const openExpenseRequest = async row => {
    setFeeBusy(true); setFeeError('')
    try { setExpenseDetail(await accountantApi.expenseRequest(row.expenseRequestId)); setModal('expense-detail') }
    catch (error) { setFeeError(error?.message || 'Expense request details could not be loaded.') }
    finally { setFeeBusy(false) }
  }

  const openStaffFinanceRequest = async row => {
    setFeeBusy(true); setFeeError('')
    try { setStaffFinanceRequestDetail(await accountantApi.staffFinanceRequest(row.requestId)); setModal('staff-finance-request-detail') }
    catch (error) { setFeeError(error?.message || 'Staff request details could not be loaded.') }
    finally { setFeeBusy(false) }
  }

  const submitFinanceVendor = async event => {
    event.preventDefault()
    const isUpdate = modal === 'vendor-edit'
    if (isUpdate ? !canEditFinanceVendor : !canCreateFinanceRequest) {
      setFeeError(isUpdate ? financeEditPermissionMessage : financeCreatePermissionMessage)
      return
    }
    setFeeBusy(true); setFeeError(''); setFeeSuccess('')
    try {
      const saved = isUpdate
        ? await accountantApi.updateFinanceVendor(form.vendorId, form)
        : await accountantApi.createFinanceVendor(form)
      setModal(''); setForm({})
      setFeeSuccess(`Vendor ${saved.vendorName} ${isUpdate ? 'updated' : 'created'} successfully.`)
      await loadFeeScreen()
    } catch (error) { setFeeError(error?.message || 'Vendor could not be saved.') }
    finally { setFeeBusy(false) }
  }

  const submitExpenseRequest = async event => {
    event.preventDefault()
    if (!canCreateFinanceRequest) { setFeeError(financeCreatePermissionMessage); return }
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0 || !validFeeAmount(amount)) {
      setFeeError('Enter an amount greater than zero with at most two decimal places.')
      return
    }
    if (!String(form.category || '').trim() || String(form.category).trim().length > 100) {
      setFeeError('Enter an institution-defined expense category of up to 100 characters.')
      return
    }
    if (!String(form.description || '').trim() || String(form.description).trim().length > 1000) {
      setFeeError('Enter a description of up to 1000 characters.')
      return
    }
    const supportingDocuments = (form.supportingDocuments || []).filter(item => String(item.label || '').trim())
    setFeeBusy(true); setFeeError(''); setFeeSuccess('')
    try {
      const result = await accountantApi.createExpenseRequest({ ...form, amount, supportingDocuments })
      setModal(''); setForm({})
      setFeeSuccess(`Expense request ${result.requestCode} created with status REQUESTED. No payable or payment was created.`)
      await loadFeeScreen()
    } catch (error) { setFeeError(error?.message || 'Expense request could not be created.') }
    finally { setFeeBusy(false) }
  }

  const submitStaffFinanceRequest = async event => {
    event.preventDefault()
    if (!canCreateFinanceRequest) { setFeeError(financeCreatePermissionMessage); return }
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0 || !validFeeAmount(amount)) {
      setFeeError('Enter an amount greater than zero with at most two decimal places.')
      return
    }
    if (!String(form.category || '').trim() || String(form.category).trim().length > 100) {
      setFeeError('Enter a request category of up to 100 characters.')
      return
    }
    if (!String(form.description || '').trim() || String(form.description).trim().length > 1000) {
      setFeeError('Enter a request description of up to 1000 characters.')
      return
    }
    const supportingDocuments = (form.supportingDocuments || []).filter(item => String(item.label || '').trim())
    setFeeBusy(true); setFeeError(''); setFeeSuccess('')
    try {
      const result = await accountantApi.createStaffFinanceRequest({ ...form, amount, supportingDocuments })
      setModal(''); setForm({})
      setFeeSuccess(`${result.requestType === 'CLAIM' ? 'Claim' : 'Advance'} request ${result.requestCode} was submitted with status REQUESTED. No reimbursement or payroll deduction was made.`)
      await loadFeeScreen()
    } catch (error) { setFeeError(error?.message || 'Staff request could not be created.') }
    finally { setFeeBusy(false) }
  }

  const createRefundRequest = async event => {
    event.preventDefault()
    if (!canCreateRefundRequest) { setFeeError(refundPermissionMessage); return }
    const paymentId = Number(form.paymentId)
    const amount = Number(form.requestedAmount)
    const payment = refundPayments.find(row => row.paymentId === paymentId)
    if (!Number.isSafeInteger(paymentId) || paymentId <= 0 || !payment) { setFeeError('Select a valid original payment from this college.'); return }
    if (!Number.isFinite(amount) || amount <= 0 || !validFeeAmount(amount) || !(limit?.remainingRequestAmount >= amount) || limit.originalPaymentAmount !== payment.totalAmount) { setFeeError('Enter a positive amount with at most two decimal places, within the remaining request limit.'); return }
    if (!String(form.reason || '').trim() || String(form.reason).trim().length > 500) { setFeeError('Enter a reason of up to 500 characters.'); return }
    setFeeBusy(true); setFeeError(''); setFeeSuccess('')
    try {
      const result = await accountantApi.createRefundRequest({ paymentId, requestedAmount: amount, reason: form.reason })
      setModal(''); setForm({}); setFeeSuccess(`Refund request ${result.refundRequestCode} was submitted for review. No payment or balance was changed.`)
      await loadFeeScreen()
    } catch (error) { setFeeError(error?.message || 'Refund request could not be created.') }
    finally { setFeeBusy(false) }
  }

  const exportCsv = (name, rows) => {
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); link.download = `${name}.csv`; link.click(); URL.revokeObjectURL(link.href)
  }
  return <main className={`acct-workspace ${screen === 'dashboard' ? 'acct-workspace--dashboard' : ''} ${staffFinanceScreens.has(screen) ? 'acct-workspace--staff-accounts' : ''}`}>
    {screen === 'dashboard' && <div className="acct-office-banner"><img src={accountantOfficeBanner} alt="Accountant working with a calculator in a modern finance office" /><div className="acct-office-banner__greeting"><h1>Good day, {employee.name || 'Accountant'}!</h1><p>Here is your college fee overview from the finance service.</p><span className="acct-office-banner__accents" aria-hidden="true"><i /><i /></span></div></div>}
    {screen !== 'staff-accounts' && <header className="acct-page-heading"><div><p className="acct-eyebrow">{['dashboard', 'student-accounts', 'fee-collection', 'pending-fees', 'payment-receipts', 'student-ledger', 'fee-reports', 'fee-structures', 'payment-plans', 'cashbook'].includes(screen) ? 'COLLEGE FEE COLLECTION · LIVE DATA' : 'ACCOUNTANT WORKSPACE'}</p>{screen !== 'dashboard' && <><h1>{title}</h1><p>Institutional accounts, student finance and compliance workflows · INR.</p></>}{screen === 'dashboard' && <p className="acct-current-date">{new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</p>}</div></header>}
    {isPortalPreview() && <div className="acct-preview-note" role="status">Sample data preview · Changes do not reach the college database.</div>}
    {(['dashboard', 'student-accounts', 'fee-collection', 'pending-fees', 'payment-receipts', 'student-ledger', 'fee-reports', 'fee-structures', 'payment-plans', 'scholarships', 'refunds', 'expenses', 'vendors', 'budgets', 'funds-grants', 'utilization-certificates', 'cashbook', 'reconciliation', 'general-ledger', 'trial-balance', 'tax-compliance', 'asset-register', 'documents'].includes(screen) || staffFinanceScreens.has(screen)) && <>
      {feeLoading && <div className="acct-empty" role="status">{staffFinanceScreens.has(screen) ? 'Loading staff finance records…' : 'Loading fee records…'}</div>}
      {feeError && <div className="acct-toast" role="alert"><CircleAlert size={16} />{feeError}<button type="button" onClick={() => loadFeeScreen()}>Retry</button></div>}
      {feeSuccess && <div className="acct-toast" role="status"><CheckCircle2 size={16} />{feeSuccess}<button type="button" onClick={() => setFeeSuccess('')} aria-label="Dismiss"><X size={15} /></button></div>}
    </>}

    {adminView && <nav className="acct-workflow-tabs" aria-label="Finance registers">
      {['student-accounts', 'expenses', 'funds-grants', 'cashbook', 'reconciliation', 'tax-compliance', 'financial-statements', 'fee-reports'].map(key =>
        <button key={key} type="button" className={(screenAliases[screen] || screen) === key ? 'is-active' : ''}
          onClick={() => { setScreen(key === 'financial-statements' ? 'income-expenditure' : key); setQuery('') }}>{screenContent[key]}</button>)}
    </nav>}
    {workflow && <nav className="acct-workflow-tabs" aria-label={`${title} workflow`}>{workflow.map(([key, label]) => <button key={key} type="button" className={activeWorkflowKey === key ? 'is-active' : ''} aria-current={activeWorkflowKey === key ? 'page' : undefined} disabled={key === 'fee-collection' && !canRecordFeePayment} title={key === 'fee-collection' && !canRecordFeePayment ? feePaymentPermissionMessage : undefined} onClick={() => { if (adminView) setScreen(key); else navigate('/staff-portal/' + key); setQuery('') }}>{label}</button>)}</nav>}
    {['dashboard', 'student-accounts', 'pending-fees', 'fee-collection'].includes(screen) && !adminView && !canRecordFeePayment && <div className="acct-toast" role={feePaymentPermissionKnown ? 'alert' : 'status'}><CircleAlert size={16} />{feePaymentPermissionMessage}</div>}


    {screen === 'dashboard' && <>
      {feeDashboard && <div className="acct-metrics">
        <Metric label="Fees assigned" value={money(feeDashboard.totalAssigned)} icon={GraduationCap} note="Active academic year" />
        <Metric label="Fees collected" value={money(feeDashboard.totalCollected)} icon={BadgeIndianRupee} tone="blue" note={`${feeDashboard.paymentsCount} ${feeDashboard.paymentsCount === 1 ? 'payment' : 'payments'}`} />
        <Metric label="Outstanding fees" value={money(feeDashboard.totalPending)} icon={Clock3} tone="amber" note={`${feeDashboard.studentsWithPending} ${feeDashboard.studentsWithPending === 1 ? 'student' : 'students'}`} />
        <Metric label="Overdue fees" value={money(feeDashboard.totalOverdue)} icon={CircleAlert} tone="violet" note={`${feeDashboard.studentsOverdue} ${feeDashboard.studentsOverdue === 1 ? 'student' : 'students'} overdue`} />
      </div>}
      <div className="acct-quick-actions" aria-label="Quick actions">
        <Link className="acct-button acct-button--secondary" to="/staff-portal/student-accounts"><GraduationCap size={16} /> Outstanding Fees</Link>
        <Link className="acct-button acct-button--secondary" to="/staff-portal/payment-receipts"><ReceiptText size={16} /> Payment Receipts</Link>
        {canRecordFeePayment ? <Link className="acct-button acct-button--primary" to="/staff-portal/fee-collection"><Plus size={16} /> Record Payment</Link> : <button className="acct-button acct-button--primary" type="button" disabled title={feePaymentPermissionMessage}><Plus size={16} /> Record Payment</button>}
        <Link className="acct-button acct-button--secondary" to="/staff-portal/pending-fees"><CircleAlert size={16} /> Manage Fines</Link>
      </div>
      {feeDashboard && <Panel className="acct-dashboard-overview" title="Fee collection overview" subtitle="Daily payments linked to student fee assignments at this college" icon={GraduationCap}>
        <div className="acct-chart-legend"><span><i className="is-collected" /> Collected <strong>{money(feeDashboard.totalCollected)}</strong></span><span>Current outstanding <strong>{money(feeDashboard.totalPending)}</strong></span></div>
        {feeDashboard.collectionTrend.length ? <div className="acct-fee-chart" aria-label="Daily fee collections" role="list">{feeDashboard.collectionTrend.map(point => { return <div className="acct-fee-chart__month" role="listitem" key={point.date} title={`${dateText(point.date)}: collected ${money(point.amount)} · ${point.paymentCount} payments`}><div className="acct-fee-chart__bars"><i className="is-collected" style={{ height: `${Math.max(point.amount ? 4 : 0, point.amount / trendMax * 100)}%` }} /></div><small>{dateText(point.date)}</small><strong>{money(point.amount)}</strong></div> })}</div>
          : feeDashboard.paymentsCount || feeDashboard.totalCollected
            ? <p role="alert">Collections exist but the daily breakdown is missing. Refresh the dashboard.</p>
            : <div className="acct-empty acct-empty--compact"><FileText size={22} /><span>No payments linked to student fee assignments for this college. Daily collections will appear here after payment.</span></div>}
      </Panel>}
      {feeDashboard && <Panel className="acct-dashboard-categories" title="Fee categories" subtitle="Net assigned, collected & pending across active categories" icon={Landmark}><PaginatedTableRows rows={feeDashboard.byCategory}><div className="acct-table-wrap"><table className="acct-table acct-table--dense"><thead><tr><th>Fee category</th><th className="is-num">Assigned</th><th className="is-num">Collected</th><th className="is-num">Pending</th></tr></thead><tbody>{feeDashboard.byCategory.map(row => <tr key={row.feeCategoryId}><td><strong>{row.categoryName}</strong><small className="acct-cell-meta">{`Category #${row.feeCategoryId}`}</small></td><td className="is-num">{money(row.assigned)}</td><td className="is-num">{money(row.collected)}</td><td className="is-num">{money(row.pending)}</td></tr>)}</tbody></table>{!feeDashboard.byCategory.length && <Empty>No fee category totals are available.</Empty>}</div></PaginatedTableRows></Panel>}
    </>}

    {staffFinanceScreens.has(screen) && (() => {
      const gross = ownPayroll.reduce((sum, row) => sum + Number(row.grossSalary || 0), 0)
      const deductions = ownPayroll.reduce((sum, row) => sum + Number(row.deductions || 0), 0)
      const payrollByEmployee = new Map(ownPayroll.map(row => [String(row.facultyId || row.employeeId), row]))
      const staffRows = staffDirectory.length ? staffDirectory.map(employee => ({ ...employee, ...(payrollByEmployee.get(String(employee.facultyId || employee.employeeId)) || {}) })) : ownPayroll
      const visibleStaff = staffRows.filter(row => [row.fullName, row.employeeId, row.department, row.designation].some(value => String(value || '').toLowerCase().includes(staffQuery.trim().toLowerCase())))
      const monthLabel = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' }).format(new Date(`${payrollMonth}-01T00:00:00`))
      return <>
        <nav className="acct-staff-section-nav" aria-label="Staff account sections">
          <a href="#acct-staff-directory">Employee directory</a>
          <a href="#acct-staff-compensation">Salary &amp; deductions</a>
        </nav>
        <section className="acct-staff-section" id="acct-staff-directory">
        <div className="acct-metrics acct-metrics--three acct-staff-metrics"><Metric label="Staff records" value={staffRows.length} icon={Users} note={`Payroll ${monthLabel}`} /><Metric label="Gross salary" value={money(gross)} icon={BadgeIndianRupee} tone="blue" note={`Payroll ${monthLabel}`} /><Metric label="Payroll deductions" value={money(deductions)} icon={ArrowDownToLine} tone="amber" note="Current payroll" /></div>
        <Panel className="acct-staff-directory-panel" title="Staff Accounts" subtitle={`Employee directory & salary summary · ${monthLabel}`} icon={Users} action={<div className="acct-toolbar"><SearchBox value={staffQuery} onChange={setStaffQuery} placeholder="Search name, ID or dept" /></div>}>
          <PaginatedTableRows rows={visibleStaff}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Employee name</th><th>Employee ID</th><th>Department</th><th>Designation</th><th className="is-num">Gross salary</th><th className="is-num">Deductions</th><th className="is-num">Net salary</th><th>Status</th></tr></thead><tbody>{visibleStaff.map(row => {
            const rawEmpId = String(row.employeeId || '')
            const shortEmpId = /^[0-9a-f]{24,}$/i.test(rawEmpId) ? `${rawEmpId.slice(0, 8)}…` : (rawEmpId || '—')
            return <tr key={row.payrollId || row.facultyId || row.employeeId}><td><strong>{row.fullName}</strong></td><td title={rawEmpId || undefined}>{shortEmpId}</td><td>{row.department || '—'}</td><td>{row.designation || '—'}</td><td className="is-num">{money(row.grossSalary)}</td><td className="is-num">{money(row.deductions)}</td><td className="is-num"><strong>{money(row.netSalary)}</strong></td><td><Status value={row.employmentStatus || row.status || 'Active'} /></td></tr>
          })}</tbody></table>{!visibleStaff.length && <Empty>{staffRows.length ? 'No staff match this search.' : 'No staff directory records were returned.'}</Empty>}</div></PaginatedTableRows>
        </Panel>
        </section>
        <section className="acct-staff-section" id="acct-staff-compensation">
          <h2 className="acct-staff-section-title">Payroll deductions</h2>
          <AccountantPayroll key={`staff-deductions-${collegeId}`} collegeId={collegeId} rights={rights} view="deductions" />
        </section>
      </>
    })()}

    {screen === 'my-profile' && <Panel title="Accountant profile" subtitle="Staff identity and college assignment" icon={BriefcaseBusiness}><div className="acct-table-wrap"><table className="acct-table"><tbody>{[['Employee', employee.name || employee.fullName || '—'], ['Employee ID', employee.employeeId || employee.staffId || '—'], ['Department', employee.department || '—'], ['Designation', employee.designation || 'Accountant'], ['College', employee.collegeName || 'Current college']].map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody></table></div></Panel>}

    {screen === 'student-accounts' && <Panel title="Outstanding student fee records" subtitle="Fee records with a remaining balance" icon={GraduationCap} action={<SearchBox value={feeQuery} onChange={setFeeQuery} placeholder="Student, code or fee" />}><FeePendingTable rows={feePending} onCollect={canRecordFeePayment ? row => { setForm({ studentFeeId: row.studentFeeId, amount: String(row.balanceAmount), paymentMode: 'UPI' }); navigate('/staff-portal/fee-collection') } : undefined} onLedger={row => { setStudentId(String(row.studentId)); sessionStorage.setItem(SELECTED_STUDENT_KEY, String(row.studentId)); adminView ? setScreen('student-ledger') : navigate('/staff-portal/student-ledger') }} /></Panel>}
    {screen === 'fee-collection' && <div className="acct-two-col acct-fee-collection"><Panel className="acct-fee-payment-panel" title="Record payment" subtitle="Payment is posted to the college fee ledger and returns an official receipt" icon={BadgeIndianRupee}><form className="acct-form acct-fee-payment-form" onSubmit={recordFeePayment}><Field label="Outstanding fee record"><select required value={form.studentFeeId || ''} onChange={event => setForm({ ...form, studentFeeId: Number(event.target.value), amount: '' })}><option value="">Select a fee record</option>{feePending.map(row => <option key={row.studentFeeId} value={row.studentFeeId}>{row.studentName} · {row.studentCode} · {row.feeCategory} · balance {money(row.balanceAmount)}</option>)}</select></Field>{feePending.find(row => row.studentFeeId === Number(form.studentFeeId)) && <div className="acct-balance-callout"><span>Outstanding balance</span><strong>{money(feePending.find(row => row.studentFeeId === Number(form.studentFeeId)).balanceAmount)}</strong></div>}<Field label="Fee amount (₹)"><input type="number" min="0.01" step="0.01" max={feePending.find(row => row.studentFeeId === Number(form.studentFeeId))?.balanceAmount} required value={form.amount || ''} onChange={event => setForm({ ...form, amount: event.target.value })} /></Field><Field label="Fine amount (₹), if collecting a fine"><input type="number" min="0" step="0.01" max={feeFines.find(row => row.fineId === Number(form.fineId))?.pendingAmount} value={form.fineAmount || ''} onChange={event => setForm({ ...form, fineAmount: event.target.value, fineId: '' })} /></Field>{Number(form.fineAmount) > 0 && <Field label="Fine ID"><select required value={form.fineId || ''} onChange={event => setForm({ ...form, fineId: Number(event.target.value) })}><option value="">Select pending fine</option>{feeFines.filter(row => row.studentFeeId === Number(form.studentFeeId) && row.pendingAmount > 0).map(row => <option key={row.fineId} value={row.fineId}>{row.fineCode} · pending {money(row.pendingAmount)}</option>)}</select></Field>}<div className="acct-form-grid"><Field label="Payment mode"><select value={form.paymentMode || 'UPI'} onChange={event => setForm({ ...form, paymentMode: event.target.value })}>{[['CASH','Cash'],['UPI','UPI'],['CARD','Card'],['BANK_TRANSFER','Bank transfer'],['CHEQUE','Cheque']].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></Field><Field label="Payment date"><input type="date" value={form.date || todayKey()} onChange={event => setForm({ ...form, date: event.target.value })} /></Field></div>{form.paymentMode !== 'CASH' && <Field label="Transaction reference"><input required maxLength="150" value={form.reference || ''} onChange={event => setForm({ ...form, reference: event.target.value })} /></Field>}<Field label="Remarks (optional)"><input maxLength="500" value={form.remarks || ''} onChange={event => setForm({ ...form, remarks: event.target.value })} /></Field><button disabled={!canRecordFeePayment || feeBusy || feeLoading || !feePending.length} className="acct-button acct-button--primary" type="submit"><Plus size={16} />{feeBusy ? 'Recording…' : 'Record payment'}</button>{!feePending.length && !feeLoading && <p className="acct-form-footnote">No outstanding fee records are available for payment.</p>}</form></Panel><Panel className="acct-fee-records-panel" title="Fee records" subtitle="Select a backend outstanding fee record to collect against" icon={ShieldCheck}><FeePendingTable rows={feePending} onCollect={canRecordFeePayment ? row => setForm({ studentFeeId: row.studentFeeId, amount: String(row.balanceAmount), paymentMode: 'UPI' }) : undefined} /></Panel></div>}

    {screen === 'pending-fees' && <><Panel title="Outstanding student fees" subtitle="Fee records returned by the college-scoped fee collection API" icon={Clock3} action={<div className="acct-toolbar"><select aria-label="Filter dues" value={feeFilter} onChange={event => setFeeFilter(event.target.value)}><option>All</option><option>Overdue</option></select><SearchBox value={feeQuery} onChange={setFeeQuery} placeholder="Student, code or fee" /></div>}><FeePendingTable rows={feePending} onCollect={canRecordFeePayment ? row => { setForm({ studentFeeId: row.studentFeeId, amount: String(row.balanceAmount), paymentMode: 'UPI' }); navigate('/staff-portal/fee-collection') } : undefined} /></Panel><Panel title="Fine management" subtitle="Assessed fines and pending balances from the fee service" icon={CircleAlert} action={<button className="acct-button acct-button--primary" type="button" disabled={!canCreateFeeFine || !feePending.length} title={!canCreateFeeFine ? feeFinePermissionMessage : undefined} onClick={() => { setForm({ studentFeeId: feePending[0]?.studentFeeId, fineType: 'LATE_PAYMENT' }); setModal('fine-create') }}>Assess fine</button>}>{!canCreateFeeFine && <p className="acct-form-footnote" role={feePaymentPermissionKnown ? 'alert' : 'status'}>{feeFinePermissionMessage}</p>}<FeeFineTable rows={feeFines} onWaive={canWaiveFeeFine ? fine => { setForm({ fineId: fine.fineId, waivedAmount: String(fine.pendingAmount), reason: '' }); setModal('fine-waive') } : undefined} /></Panel></>}
    {screen === 'payment-receipts' && <Panel title="Payment receipts" subtitle="Payment history returned by the fee collection API" icon={ReceiptText} action={<SearchBox value={feeQuery} onChange={setFeeQuery} placeholder="Receipt, student or payment" />}><FeeHistoryTable rows={feeHistory} onView={openFeeReceipt} /></Panel>}
    {screen === 'student-ledger' && <Panel title="Student ledger" subtitle="Active assignments, outstanding fee items and payment history" icon={BookOpen} action={ledgerStudents.length > 0 && <Field label="Student"><select value={String(feeLedger?.studentId || '')} onChange={event => { setStudentId(event.target.value); sessionStorage.setItem(SELECTED_STUDENT_KEY, event.target.value) }}>{ledgerStudents.map(row => <option key={row.studentId} value={row.studentId}>{row.fullName || row.studentName} · {row.studentCode}</option>)}</select></Field>}>{ledgerStudentLookupError && <p className="acct-form-footnote" role="status">{ledgerStudentLookupError}</p>}{feeLedger ? <ApiStudentLedger ledger={feeLedger} onViewReceipt={openFeeReceipt} /> : <Empty>Student fee ledger could not be loaded.</Empty>}</Panel>}
    {screen === 'fee-structures' && <Panel title="Fee structures" subtitle="College-scoped academic fee plans from the existing fee-plan service" icon={Settings2} action={<SearchBox value={query} onChange={setQuery} placeholder="Plan name, code, batch or category" />}><AcademicFeePlansTable rows={feePlans.filter(plan => `${plan.name} ${plan.code} ${plan.batch} ${plan.quota || ''} ${plan.studentCategory || ''} ${plan.status}`.toLowerCase().includes(query.toLowerCase()))} onInstallments={() => setScreen('payment-plans')} onApprove={rights.edit ? plan => { setForm({ plan }); setModal('approve-plan') } : undefined} /></Panel>}
    {screen === 'payment-plans' && <Panel title="Instalment plans" subtitle="Scheduled installments configured on college academic fee plans" icon={CalendarDays} action={<SearchBox value={query} onChange={setQuery} placeholder="Plan, batch or installment number" />}><AcademicInstallmentTable rows={feePlans.filter(plan => String(plan.paymentMode).toUpperCase() === 'INSTALLMENTS').flatMap(plan => (plan.installments || []).map(installment => ({ ...installment, feeStructureId: plan.feeStructureId, code: plan.code, name: plan.name, batch: plan.batch, cycle: plan.cycle }))).filter(row => `${row.name} ${row.code} ${row.batch} ${row.number}`.toLowerCase().includes(query.toLowerCase()))} /></Panel>}
    {screen === 'scholarships' && <Panel title="Recorded student concessions" subtitle="College-scoped concession amounts already persisted on fee assignments" icon={HandCoins} action={<SearchBox value={feeQuery} onChange={setFeeQuery} placeholder="Student, code or fee plan" />}><p className="acct-form-footnote">This is a read-only list of existing fee assignment concessions. The database does not define scholarship applications, decision reasons, approval authority or approval history, so no application or approval actions are offered here.</p><FeeConcessionTable rows={feeConcessions} />{!feeConcessions.length && !feeLoading && !feeError && <Empty>No recorded fee concessions were returned for this college.</Empty>}</Panel>}
    {screen === 'refunds' && <Panel title="Refund requests" subtitle="College-scoped requests linked to original fee payments. Requests do not change payments, receipts, or student balances." icon={ArrowDownToLine} action={<button type="button" className="acct-button acct-button--primary" disabled={!canCreateRefundRequest || feeLoading || !refundPayments.length} title={!canCreateRefundRequest ? refundPermissionMessage : !refundPayments.length ? 'No original payment records are available.' : undefined} onClick={() => { setForm({ paymentId: refundPayments[0]?.paymentId || '', requestedAmount: '', reason: '' }); setFeeError(''); setModal('refund-create') }}>New refund request</button>}><p className="acct-form-footnote">Submitted requests remain in REQUESTED status. Approval, settlement, receipt reversal, and balance adjustment are not available.</p>{!canCreateRefundRequest && <p className="acct-form-footnote" role={feePaymentPermissionKnown ? 'alert' : 'status'}>{refundPermissionMessage}</p>}<RefundRequestTable rows={refundRequests} onView={openRefundRequest} />{refundRequests.length === 0 && !feeLoading && !feeError && <Empty>No refund requests have been recorded for this college.</Empty>}</Panel>}
    {screen === 'expenses' && <InventoryPayablesPanel key={'inv-payables-' + collegeId} rights={rights} collegeId={collegeId} adminView={adminView} />}
    {screen === 'expenses' && <Panel title="Expense requests" subtitle="General non-PO expense requests tracked in Finance" icon={Wallet} action={<div className="acct-toolbar"><SearchBox value={feeQuery} onChange={setFeeQuery} placeholder="Request or vendor" /><button type="button" className="acct-button acct-button--primary" disabled={!canCreateFinanceRequest || feeBusy || feeLoading} title={!canCreateFinanceRequest ? financeCreatePermissionMessage : undefined} onClick={() => { setForm({ category: '', description: '', amount: '', vendorId: '', supportingDocuments: [] }); setFeeError(''); setModal('expense-create') }}><Plus size={15} /> New expense request</button></div>}><p className="acct-form-footnote">Use the Inventory Supplier Invoices &amp; Payments panel above for PO-linked supplier bills. Non-PO requests are tracked below and settled via the Finance register.</p>{!canCreateFinanceRequest && <p className="acct-form-footnote" role={financeCreatePermissionKnown ? 'alert' : 'status'}>{financeCreatePermissionMessage}</p>}<ExpenseRequestTable rows={expenseRequests} onView={openExpenseRequest} /></Panel>}
    {payrollScreens.has(screen) && <AccountantPayroll key={`${collegeId}-payroll-register-${screen}`} collegeId={collegeId} rights={rights} initialPayslips={screen === 'payslips'} initialCreate={initialStaffCreate} view="register" />}
    {screen === 'vendors' && <Panel title="Suppliers & vendors" subtitle="College vendor directory for non-PO expenses and contact details" icon={BriefcaseBusiness} action={<div className="acct-toolbar"><SearchBox value={feeQuery} onChange={setFeeQuery} placeholder="Vendor, contact or code" /><button type="button" className="acct-button acct-button--primary" disabled={!canCreateFinanceRequest || feeBusy || feeLoading} title={!canCreateFinanceRequest ? financeCreatePermissionMessage : undefined} onClick={() => { setForm({ vendorCode: '', vendorName: '', contactName: '', email: '', phone: '', address: '', status: 'ACTIVE' }); setFeeError(''); setModal('vendor-create') }}><Plus size={15} /> Add vendor</button></div>}>{!canCreateFinanceRequest && <p className="acct-form-footnote" role={financeCreatePermissionKnown ? 'alert' : 'status'}>{financeCreatePermissionMessage}</p>}{!canEditFinanceVendor && <p className="acct-form-footnote" role={financeCreatePermissionKnown ? 'alert' : 'status'}>{financeEditPermissionMessage}</p>}<FinanceVendorTable rows={financeVendors} onEdit={canEditFinanceVendor ? vendor => { setForm({ ...vendor }); setFeeError(''); setModal('vendor-edit') } : undefined} /></Panel>}
    {workflows[screen] && <FinanceWorkflows key={'workflow-'+collegeId+'-'+screen} {...{screen,rights,collegeId}} />}
    {accountingScreens[screen] && <AccountingPanel key={'books-' + collegeId + '-' + screen} screen={screen} rights={rights} collegeId={collegeId} />}
    {screen === 'cashbook' && <><Panel title="Student fee receipts" subtitle="Read-only transactions from the existing college-scoped fee collection API" icon={ReceiptText} action={<SearchBox value={feeQuery} onChange={setFeeQuery} placeholder="Receipt, student or payment" />}><p className="acct-form-footnote">This view lists fee receipts only. It does not represent bank deposits, cash expenses, other income, or cash balances.</p><FeeHistoryTable rows={feeHistory} onView={openFeeReceipt} /></Panel><p className="acct-form-footnote">Fee receipts are separate from posted journals. Use Reconciliation for bank matches.</p></>}
    {screen === 'reconciliation' && <Panel title="Fee payment references" subtitle="Internal receipts for comparison only. Compare with the bank register above." icon={Banknote}>
      {rights.fees && <AccountantReport key={collegeId} report="paymentReferences" />}
    </Panel>}
    {screen === 'documents' && <Panel title="Finance document references" subtitle="Supporting metadata recorded on expenses, staff claims and advances. Files are not stored here." icon={FileText}>
      {rights.fees ? <AccountantReport key={collegeId} report="documents" /> : <p role="status">Finance view permission is required.</p>}
    </Panel>}
    {screen === 'fee-reports' && <>{feeReportData && <div className="acct-metrics acct-metrics--three"><Metric label="Fees received" value={feeReportData.dashboard ? money(feeReportData.dashboard.totalCollected) : 'Unavailable'} icon={CheckCircle2} tone="blue" /><Metric label="Outstanding balance" value={feeReportData.dashboard ? money(feeReportData.dashboard.totalPending) : feeReportData.pending ? money(feeReportData.pending.reduce((sum, row) => sum + Number(row.balanceAmount || 0), 0)) : 'Unavailable'} icon={Clock3} tone="amber" /><Metric label="Payments returned" value={feeReportData.history ? feeReportData.history.length : 'Unavailable'} icon={ReceiptText} /></div>}<Panel title="Fee collection report" subtitle="College-scoped fee dashboard, outstanding balances and payment history" icon={FileCheck2} action={<button className="acct-button acct-button--secondary" type="button" disabled={!feeReportData?.history} onClick={() => feeReportData?.history && exportCsv('college-fee-payment-history', [['Payment ID','Receipt','Student ID','Student','Fee','Amount','Fine','Total','Date','Mode'], ...feeReportData.history.map(row => [row.paymentId,row.receiptNumber,row.studentId,row.studentName,row.feeCode,row.feeAmount,row.fineAmount,row.totalAmount,row.paymentDate,row.paymentMode])])}><Download size={16} /> Export college fee payment history</button>}>{feeReportData?.pending ? <FeePendingTable rows={feeReportData.pending} /> : <Empty>Outstanding fee report data could not be loaded.</Empty>}<h3 className="acct-subheading">Payment history</h3>{feeReportData?.history ? <FeeHistoryTable rows={feeReportData.history} /> : <Empty>Payment history could not be loaded.</Empty>}</Panel>
      {rights.fees && <Panel title="Request audit trail" subtitle="Refunds, expenses, staff claims and advances" icon={FileCheck2}>
        <AccountantReport key={collegeId} report="requestAudit" />
      </Panel>}
      {rights.payroll && <Panel title="Payroll audit trail" subtitle="Recorded status and revision changes" icon={FileCheck2}>
        <AccountantReport key={collegeId} report="payrollAudit" />
      </Panel>}
    </>}

    {['vendor-create', 'vendor-edit'].includes(modal) && <Modal title={modal === 'vendor-edit' ? 'Edit vendor' : 'Add vendor'} onClose={closeModal}><form className="acct-form" onSubmit={submitFinanceVendor}><Field label="Vendor code"><input required maxLength={40} value={form.vendorCode || ''} onChange={event => setForm({ ...form, vendorCode: event.target.value })} /></Field><Field label="Vendor name"><input required maxLength={200} value={form.vendorName || ''} onChange={event => setForm({ ...form, vendorName: event.target.value })} /></Field><Field label="Contact name"><input maxLength={150} value={form.contactName || ''} onChange={event => setForm({ ...form, contactName: event.target.value })} /></Field><div className="acct-form-grid"><Field label="Email"><input type="email" maxLength={254} value={form.email || ''} onChange={event => setForm({ ...form, email: event.target.value })} /></Field><Field label="Phone"><input type="tel" maxLength={40} value={form.phone || ''} onChange={event => setForm({ ...form, phone: event.target.value })} /></Field></div><Field label="Address"><textarea maxLength={500} value={form.address || ''} onChange={event => setForm({ ...form, address: event.target.value })} /></Field><Field label="Lifecycle status"><select value={form.status || 'ACTIVE'} onChange={event => setForm({ ...form, status: event.target.value })}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></Field>{!modal.includes('edit') && !canCreateFinanceRequest && <p className="acct-form-footnote" role="alert">{financeCreatePermissionMessage}</p>}{modal === 'vendor-edit' && !canEditFinanceVendor && <p className="acct-form-footnote" role="alert">{financeEditPermissionMessage}</p>}<div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button disabled={feeBusy || (modal === 'vendor-edit' ? !canEditFinanceVendor : !canCreateFinanceRequest)} title={modal === 'vendor-edit' ? financeEditPermissionMessage : financeCreatePermissionMessage} className="acct-button acct-button--primary">{feeBusy ? 'Saving…' : modal === 'vendor-edit' ? 'Save vendor' : 'Add vendor'}</button></div></form></Modal>}
    {modal === 'expense-create' && <Modal title="New expense request" onClose={closeModal}><form className="acct-form" onSubmit={submitExpenseRequest}><Field label="Category (institution-defined)"><input required maxLength={100} value={form.category || ''} onChange={event => setForm({ ...form, category: event.target.value })} /></Field><Field label="Description"><textarea required maxLength={1000} value={form.description || ''} onChange={event => setForm({ ...form, description: event.target.value })} /></Field><Field label="Requested amount (₹)"><input required type="number" min="0.01" step="0.01" max="9999999999.99" value={form.amount || ''} onChange={event => setForm({ ...form, amount: event.target.value })} /></Field><Field label="Vendor (optional)"><select value={form.vendorId || ''} onChange={event => setForm({ ...form, vendorId: event.target.value })}><option value="">No vendor reference</option>{financeVendors.filter(vendor => vendor.status === 'ACTIVE').map(vendor => <option key={vendor.vendorId} value={vendor.vendorId}>{vendor.vendorName} · {vendor.vendorCode}</option>)}</select></Field><div className="acct-form-footnote">Supporting document metadata only; this form does not upload or store files.</div>{(form.supportingDocuments || []).map((document, index) => <fieldset className="acct-form" key={index}><Field label="Document label"><input required maxLength={150} value={document.label || ''} onChange={event => setForm({ ...form, supportingDocuments: form.supportingDocuments.map((item, rowIndex) => rowIndex === index ? { ...item, label: event.target.value } : item) })} /></Field><Field label="Document type (optional)"><input maxLength={80} value={document.documentType || ''} onChange={event => setForm({ ...form, supportingDocuments: form.supportingDocuments.map((item, rowIndex) => rowIndex === index ? { ...item, documentType: event.target.value } : item) })} /></Field><Field label="Reference code (optional)"><input maxLength={200} value={document.referenceCode || ''} onChange={event => setForm({ ...form, supportingDocuments: form.supportingDocuments.map((item, rowIndex) => rowIndex === index ? { ...item, referenceCode: event.target.value } : item) })} /></Field><button type="button" className="acct-inline-button" onClick={() => setForm({ ...form, supportingDocuments: form.supportingDocuments.filter((_, rowIndex) => rowIndex !== index) })}>Remove metadata</button></fieldset>)}<button type="button" className="acct-button acct-button--secondary" onClick={() => setForm({ ...form, supportingDocuments: [...(form.supportingDocuments || []), { label: '', documentType: '', referenceCode: '' }] })}>Add supporting-document metadata</button><p className="acct-form-footnote">Submission records a REQUESTED expense only. No approval, payable, journal entry or payment is created.</p>{!canCreateFinanceRequest && <p className="acct-form-footnote" role="alert">{financeCreatePermissionMessage}</p>}<div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button disabled={!canCreateFinanceRequest || feeBusy} title={financeCreatePermissionMessage} className="acct-button acct-button--primary">{feeBusy ? 'Submitting…' : 'Submit request'}</button></div></form></Modal>}
    {modal === 'expense-detail' && expenseDetail && <Modal title={`Expense request ${expenseDetail.requestCode}`} onClose={closeModal}><div className="acct-receipt"><dl><div><dt>Status</dt><dd>{expenseDetail.status}</dd></div><div><dt>Category</dt><dd>{expenseDetail.category}</dd></div><div><dt>Description</dt><dd>{expenseDetail.description}</dd></div><div><dt>Requested amount</dt><dd>{money(expenseDetail.amount)}</dd></div><div><dt>Vendor</dt><dd>{expenseDetail.vendorName ? `${expenseDetail.vendorName} · ${expenseDetail.vendorCode}` : 'Not specified'}</dd></div><div><dt>Submitted</dt><dd>{dateText(expenseDetail.createdAt)}</dd></div></dl><h3>Supporting-document metadata</h3>{expenseDetail.supportingDocuments.map(item => <p key={item.documentMetadataId}>{item.label}{item.documentType ? ` · ${item.documentType}` : ''}{item.referenceCode ? ` · ${item.referenceCode}` : ''}</p>)}{!expenseDetail.supportingDocuments.length && <p>No document metadata was recorded.</p>}<h3>Request history</h3>{expenseDetail.history.map(item => <p key={item.historyId}>{item.toStatus} · {item.action} · {dateText(item.createdAt)}{item.note ? ` · ${item.note}` : ''}</p>)}</div><p className="acct-form-footnote">This request is tracking data only. Approval, accounting and settlement rules are not configured.</p><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Close</button></div></Modal>}
    {modal === 'staff-finance-request-create' && <Modal title={form.requestType === 'ADVANCE' ? 'New advance request' : 'New staff claim'} onClose={closeModal}><form className="acct-form" onSubmit={submitStaffFinanceRequest}><Field label="Request type"><select value={form.requestType || 'CLAIM'} onChange={event => setForm({ ...form, requestType: event.target.value })}><option value="CLAIM">Reimbursement claim</option><option value="ADVANCE">Advance request</option></select></Field><Field label="Category"><input required maxLength={100} value={form.category || ''} onChange={event => setForm({ ...form, category: event.target.value })} /></Field><Field label="Description"><textarea required maxLength={1000} value={form.description || ''} onChange={event => setForm({ ...form, description: event.target.value })} /></Field><Field label="Requested amount (₹)"><input required type="number" min="0.01" step="0.01" max="9999999999.99" value={form.amount || ''} onChange={event => setForm({ ...form, amount: event.target.value })} /></Field><div className="acct-form-footnote">Evidence metadata only; no file upload. Submission records a REQUESTED item and does not trigger reimbursement, approval or payroll deductions.</div>{(form.supportingDocuments || []).map((document, index) => <fieldset className="acct-form" key={index}><Field label="Evidence label"><input required maxLength={150} value={document.label || ''} onChange={event => setForm({ ...form, supportingDocuments: form.supportingDocuments.map((item, rowIndex) => rowIndex === index ? { ...item, label: event.target.value } : item) })} /></Field><Field label="Document type (optional)"><input maxLength={80} value={document.documentType || ''} onChange={event => setForm({ ...form, supportingDocuments: form.supportingDocuments.map((item, rowIndex) => rowIndex === index ? { ...item, documentType: event.target.value } : item) })} /></Field><Field label="Reference code (optional)"><input maxLength={200} value={document.referenceCode || ''} onChange={event => setForm({ ...form, supportingDocuments: form.supportingDocuments.map((item, rowIndex) => rowIndex === index ? { ...item, referenceCode: event.target.value } : item) })} /></Field><button type="button" className="acct-inline-button" onClick={() => setForm({ ...form, supportingDocuments: form.supportingDocuments.filter((_, rowIndex) => rowIndex !== index) })}>Remove evidence metadata</button></fieldset>)}<button type="button" className="acct-button acct-button--secondary" onClick={() => setForm({ ...form, supportingDocuments: [...(form.supportingDocuments || []), { label: '', documentType: '', referenceCode: '' }] })}>Add evidence metadata</button>{!canCreateFinanceRequest && <p className="acct-form-footnote" role="alert">{financeCreatePermissionMessage}</p>}<div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button disabled={!canCreateFinanceRequest || feeBusy} title={financeCreatePermissionMessage} className="acct-button acct-button--primary">{feeBusy ? 'Submitting…' : 'Submit request'}</button></div></form></Modal>}
    {modal === 'staff-finance-request-detail' && staffFinanceRequestDetail && <Modal title={`${staffFinanceRequestDetail.requestType === 'CLAIM' ? 'Claim' : 'Advance'} request ${staffFinanceRequestDetail.requestCode}`} onClose={closeModal}><div className="acct-receipt"><dl><div><dt>Staff member</dt><dd>{staffFinanceRequestDetail.requesterName} · {staffFinanceRequestDetail.requesterEmployeeId}</dd></div><div><dt>Status</dt><dd>{staffFinanceRequestDetail.status}</dd></div><div><dt>Category</dt><dd>{staffFinanceRequestDetail.category}</dd></div><div><dt>Description</dt><dd>{staffFinanceRequestDetail.description}</dd></div><div><dt>Requested amount</dt><dd>{money(staffFinanceRequestDetail.amount)}</dd></div><div><dt>Submitted</dt><dd>{dateText(staffFinanceRequestDetail.createdAt)}</dd></div></dl><h3>Evidence metadata</h3>{staffFinanceRequestDetail.supportingDocuments.map(item => <p key={item.documentMetadataId}>{item.label}{item.documentType ? ` · ${item.documentType}` : ''}{item.referenceCode ? ` · ${item.referenceCode}` : ''}</p>)}{!staffFinanceRequestDetail.supportingDocuments.length && <p>No evidence metadata was recorded.</p>}<h3>Request history</h3>{staffFinanceRequestDetail.history.map(item => <p key={item.historyId}>{item.toStatus} · {item.action} · {dateText(item.createdAt)}</p>)}</div><p className="acct-form-footnote">No reimbursement, approval, advance repayment schedule, payroll deduction or settlement is available.</p><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Close</button></div></Modal>}
    {modal === 'receipt' && receiptView && <Modal title="Official fee receipt" onClose={closeModal}><div className="acct-receipt"><div className="acct-receipt__mark"><ReceiptText size={21} /><span>COLLEGE FEE RECEIPT</span></div><h3>Payment received</h3><strong className="acct-receipt__amount">{money(receiptView.totalAmount)}</strong><dl><div><dt>Receipt number</dt><dd>{receiptView.receiptNumber}</dd></div><div><dt>Payment code</dt><dd>{receiptView.paymentCode}</dd></div><div><dt>Student</dt><dd>{receiptView.studentName}</dd></div><div><dt>Student code</dt><dd>{receiptView.studentCode}</dd></div><div><dt>Fee</dt><dd>{receiptView.feeCode} · {receiptView.feeCategory}</dd></div><div><dt>Fee amount</dt><dd>{money(receiptView.feeAmount)}</dd></div><div><dt>Fine amount</dt><dd>{money(receiptView.fineAmount)}</dd></div><div><dt>Payment mode</dt><dd>{receiptView.paymentMode}</dd></div><div><dt>Reference</dt><dd>{receiptView.transactionReference || '—'}</dd></div><div><dt>Issued</dt><dd>{dateText(receiptView.issuedAt)}{receiptView.issuedByName ? ` · ${receiptView.issuedByName}` : ''}</dd></div></dl></div><div className="acct-modal-actions"><button className="acct-button acct-button--secondary" onClick={closeModal}>Close</button><button className="acct-button acct-button--primary" onClick={() => window.print()}><Printer size={16} /> Print receipt</button></div></Modal>}
    {modal === 'approve-plan' && form.plan && <Modal title="Approve submitted fee plan" onClose={closeModal}>
      <div className="acct-form">
        <p>{form.plan.name} · {form.plan.code} · Revision {form.plan.revision}</p>
        <p>Batch {form.plan.batch} · {money(form.plan.totalAmount)} · {form.plan.paymentMode}</p>
        <p>Approval records the decision for this revision. Publication is a separate action.</p>
        <div className="acct-modal-actions"><button onClick={closeModal} disabled={feeBusy}>Cancel</button>
          <button className="acct-button acct-button--primary" disabled={feeBusy || !rights.edit} onClick={approveFeePlan}>Confirm approval</button></div>
      </div>
    </Modal>}
    {modal === 'fine-create' && <Modal title="Assess fee fine" onClose={closeModal}><form className="acct-form" onSubmit={createFeeFine}><Field label="Outstanding fee record"><select required value={form.studentFeeId || ''} onChange={event => setForm({ ...form, studentFeeId: Number(event.target.value) })}>{feePending.map(row => <option key={row.studentFeeId} value={row.studentFeeId}>{row.studentName} · {row.feeCode} · {row.feeCategory}</option>)}</select></Field><Field label="Fine type"><select value={form.fineType || 'LATE_PAYMENT'} onChange={event => setForm({ ...form, fineType: event.target.value })}><option value="LATE_PAYMENT">Late payment</option><option value="OTHER">Other</option></select></Field><Field label="Reason"><textarea required maxLength="500" value={form.reason || ''} onChange={event => setForm({ ...form, reason: event.target.value })} /></Field><Field label="Amount (₹)"><input required type="number" min="0.01" step="0.01" value={form.amount || ''} onChange={event => setForm({ ...form, amount: event.target.value })} /></Field><Field label="Assessed on"><input type="date" value={form.assessedOn || todayKey()} onChange={event => setForm({ ...form, assessedOn: event.target.value })} /></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button disabled={!canCreateFeeFine || feeBusy} title={!canCreateFeeFine ? feeFinePermissionMessage : undefined} className="acct-button acct-button--primary">{feeBusy ? 'Saving…' : 'Assess fine'}</button></div></form></Modal>}
    {modal === 'fine-waive' && <Modal title="Waive fine amount" onClose={closeModal}><form className="acct-form" onSubmit={waiveFeeFine}><Field label="Waived amount (₹)"><input required type="number" min="0.01" step="0.01" value={form.waivedAmount || ''} onChange={event => setForm({ ...form, waivedAmount: event.target.value })} /></Field><Field label="Reason"><textarea required maxLength="500" value={form.reason || ''} onChange={event => setForm({ ...form, reason: event.target.value })} /></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button disabled={!canWaiveFeeFine || feeBusy} title={!canWaiveFeeFine ? 'You do not have permission to waive fines.' : undefined} className="acct-button acct-button--primary">{feeBusy ? 'Saving…' : 'Save waiver'}</button></div></form></Modal>}
    {modal === 'refund-create' && <Modal title="Create refund request" onClose={closeModal}><form className="acct-form" onSubmit={createRefundRequest}><Field label="Original payment"><select required value={form.paymentId || ''} onChange={event => setForm({ ...form, paymentId: Number(event.target.value), requestedAmount: '' })}><option value="">Select payment</option>{refundPayments.map(row => <option key={row.paymentId} value={row.paymentId}>{row.receiptNumber} · {row.studentName} · {money(row.totalAmount)}</option>)}</select></Field>{paymentForLimit > 0 && (!limit ? <p role="status">Checking request limit...</p> : limit.error ? <p role="alert">{limit.error}</p> :
      <p>Already requested {money(limit.openRequestedAmount)} - Remaining request limit {money(limit.remainingRequestAmount)}</p>)}
      {feeError && <p role="alert">{feeError}</p>}<Field label="Requested amount (₹)"><input required type="number" min="0.01" step="0.01" max={limit?.remainingRequestAmount} value={form.requestedAmount || ''} onChange={event => setForm({ ...form, requestedAmount: event.target.value })} /></Field><Field label="Reason"><textarea required maxLength="500" value={form.reason || ''} onChange={event => setForm({ ...form, reason: event.target.value })} /></Field><p className="acct-form-footnote">This records a request for review only. It does not refund money or alter the original payment.</p><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button disabled={!canCreateRefundRequest || feeBusy || !(limit?.remainingRequestAmount > 0)} title={!canCreateRefundRequest ? refundPermissionMessage : undefined} className="acct-button acct-button--primary">{feeBusy ? 'Submitting…' : 'Submit request'}</button></div></form></Modal>}
    {modal === 'refund-detail' && refundDetail && <Modal title={`Refund request ${refundDetail.refundRequestCode}`} onClose={closeModal}><div className="acct-receipt"><dl><div><dt>Status</dt><dd>{refundDetail.status}</dd></div><div><dt>Original payment</dt><dd>{refundDetail.paymentCode} · Payment {refundDetail.paymentId}</dd></div><div><dt>Student</dt><dd>{refundDetail.studentName} · {refundDetail.studentCode}</dd></div><div><dt>Original amount</dt><dd>{money(refundDetail.originalPaymentAmount)}</dd></div><div><dt>Requested amount</dt><dd>{money(refundDetail.requestedAmount)}</dd></div><div><dt>Reason</dt><dd>{refundDetail.reason}</dd></div><div><dt>Submitted</dt><dd>{dateText(refundDetail.createdAt)}</dd></div></dl><h3>Request history</h3>{refundDetail.history.map(item => <p key={item.refundRequestHistoryId}>{item.toStatus} · {item.action} · {dateText(item.createdAt)}{item.note ? ` · ${item.note}` : ''}</p>)}</div><p className="acct-form-footnote">Approval, settlement, payment reversal, and balance adjustment are not available.</p><div className="acct-modal-actions"><button className="acct-button acct-button--secondary" onClick={closeModal}>Close</button></div></Modal>}
  </main>
}



function AcademicFeePlansTable({ rows, onInstallments, onApprove }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Plan</th><th>Academic scope</th><th>Batch / audience</th><th>Category ID</th><th>Cycle / payment</th><th>Total</th><th>Status</th><th /></tr></thead><tbody>{rows.map(row => <tr key={row.feeStructureId}><td><strong>{row.name}</strong><small>{row.code} ? ID {row.feeStructureId} ? v{row.version} r{row.revision}</small></td><td>Year {row.academicYearId}<small>Course {row.courseId} ? Branch {row.branchId}{row.semesterId ? ` ? Semester ${row.semesterId}` : ''}</small></td><td>{row.batch}<small>{[row.quota,row.studentCategory].filter(Boolean).join(' ? ') || 'All eligible students'}</small></td><td>{row.feeCategoryId}</td><td>{row.cycle} ? {row.paymentMode}</td><td>{money(row.totalAmount)}</td><td><Status value={row.status} /></td><td><button type="button" className="acct-inline-button" disabled={String(row.paymentMode).toUpperCase() !== 'INSTALLMENTS'} onClick={onInstallments}>View schedule</button>{row.status === 'SUBMITTED' && onApprove && <button type="button" className="acct-inline-button" onClick={() => onApprove(row)}>Approve</button>}</td></tr>)}</tbody></table>{!rows.length && <Empty>No fee plans were returned for this college and search.</Empty>}</div></PaginatedTableRows> }
function AcademicInstallmentTable({ rows }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Plan</th><th>Batch</th><th>Cycle</th><th>Installment</th><th>Due date</th><th>Amount</th></tr></thead><tbody>{rows.map((row,index)=><tr key={`${row.feeStructureId}-${row.number}-${index}`}><td><strong>{row.name}</strong><small>{row.code} ? plan ID {row.feeStructureId}</small></td><td>{row.batch}</td><td>{row.cycle}</td><td>{row.number}</td><td>{dateText(row.dueDate)}</td><td><strong>{money(row.amount)}</strong></td></tr>)}</tbody></table>{!rows.length && <Empty>No installment schedules were returned for active fee plans.</Empty>}</div></PaginatedTableRows> }

function PayrollTable({ rows }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Payroll month</th><th>Employee</th><th>Designation</th><th>Status</th><th>Gross</th><th>Deductions</th><th>Net pay</th><th>Paid date</th></tr></thead><tbody>{rows.map((row,index) => <tr key={row.payrollId || row.id || index}><td>{row.payrollMonth}</td><td>{row.fullName || row.employeeId}</td><td>{row.designation || '?'}</td><td><Status value={row.status || 'Released'} /></td><td>{money(row.grossSalary)}</td><td>{money(row.deductions)}</td><td><strong>{money(row.netSalary)}</strong></td><td>{dateText(row.payDate || row.paidAt)}</td></tr>)}</tbody></table></div></PaginatedTableRows> }
function RefundRequestTable({ rows, onView }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Request</th><th>Student</th><th>Original payment</th><th>Original total</th><th>Requested</th><th>Status</th><th>Submitted</th><th /></tr></thead><tbody>{rows.map(row => <tr key={row.refundRequestId}><td><strong>{row.refundRequestCode}</strong><small>Request ID {row.refundRequestId}</small></td><td>{row.studentName}<small>{row.studentCode}</small></td><td>{row.paymentCode}<small>Payment ID {row.paymentId}</small></td><td>{money(row.originalPaymentAmount)}</td><td><strong>{money(row.requestedAmount)}</strong></td><td><Status value={row.status} /></td><td>{dateText(row.createdAt)}</td><td><button type="button" className="acct-inline-button" onClick={() => onView(row)}>Details</button></td></tr>)}</tbody></table></div></PaginatedTableRows> }
function FeeConcessionTable({ rows }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Student</th><th>Fee plan</th><th>Academic year</th><th>Assigned amount</th><th>Recorded concession</th><th>Net assigned</th><th>Assigned on</th><th>Status</th></tr></thead><tbody>{rows.map(row => <tr key={row.feeAssignmentId}><td><strong>{row.studentName}</strong><small>{row.studentCode} · Student ID {row.studentId}</small></td><td>{row.feeStructureName}<small>{row.feeStructureCode} · Plan ID {row.feeStructureId}</small></td><td>{row.academicYearId}</td><td>{money(row.assignedAmount)}</td><td><strong>{money(row.concessionAmount)}</strong>{row.remarks && <small>{row.remarks}</small>}</td><td>{money(row.netAmount)}</td><td>{dateText(row.assignedOn)}</td><td><Status value={row.status} /></td></tr>)}</tbody></table>{!rows.length && <Empty>No fee assignment concessions match this search.</Empty>}</div></PaginatedTableRows> }
function FinanceVendorTable({ rows, onEdit }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Vendor</th><th>Contact</th><th>Email / phone</th><th>Lifecycle</th><th>Created</th><th>Action</th></tr></thead><tbody>{rows.map(row => <tr key={row.vendorId}><td><strong>{row.vendorName}</strong><small>{row.vendorCode} · Vendor ID {row.vendorId}</small></td><td>{row.contactName || '—'}</td><td>{row.email || '—'}<small>{row.phone || '—'}</small></td><td><Status value={row.status} /></td><td>{dateText(row.createdAt)}</td><td>{onEdit ? <button type="button" className="acct-inline-button" onClick={() => onEdit(row)}>Edit</button> : <span className="acct-muted">Read only</span>}</td></tr>)}</tbody></table>{!rows.length && <Empty>No vendor records were returned.</Empty>}</div></PaginatedTableRows> }
function ExpenseRequestTable({ rows, onView }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Request</th><th>Category</th><th>Vendor</th><th className="is-num">Requested amount</th><th>Status</th><th>Submitted</th><th /></tr></thead><tbody>{rows.map(row => <tr key={row.expenseRequestId}><td><strong>{row.requestCode}</strong><small>Request ID {row.expenseRequestId}</small></td><td>{row.category}<small>{row.description}</small></td><td>{row.vendorName || '—'}{row.vendorCode && <small>{row.vendorCode}</small>}</td><td className="is-num"><strong>{money(row.amount)}</strong></td><td><Status value={row.status} /></td><td>{dateText(row.createdAt)}</td><td><button type="button" className="acct-inline-button" onClick={() => onView(row)}>Details</button></td></tr>)}</tbody></table>{!rows.length && <Empty>No expense requests were returned.</Empty>}</div></PaginatedTableRows> }
function StaffFinanceRequestTable({ rows, onView }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Request</th><th>Staff member</th><th>Type / category</th><th>Description</th><th>Requested amount</th><th>Status</th><th>Submitted</th><th /></tr></thead><tbody>{rows.map(row => <tr key={row.requestId}><td><strong>{row.requestCode}</strong><small>Request ID {row.requestId}</small></td><td>{row.requesterName}<small>{row.requesterEmployeeId}</small></td><td>{row.requestType === 'CLAIM' ? 'Claim' : 'Advance'}<small>{row.category}</small></td><td>{row.description}</td><td><strong>{money(row.amount)}</strong></td><td><Status value={row.status} /></td><td>{dateText(row.createdAt)}</td><td><button type="button" className="acct-inline-button" onClick={() => onView(row)}>Details</button></td></tr>)}</tbody></table>{!rows.length && <Empty>No claim or advance request records were returned.</Empty>}</div></PaginatedTableRows> }

function SearchBox({ value, onChange, placeholder }) {
  const examples = {
    'Search name, ID or dept': 'e.g. Bhavana or employee ID',
    'Student, code or fee': 'e.g. Poorna Sai or 26REC0503',
    'Receipt, student or payment': 'e.g. 26REC0503 or receipt number',
    'Request or vendor': 'e.g. Laboratory equipment or ABC Traders',
    'Vendor, contact or code': 'e.g. ABC Traders or vendor code',
    'Request, staff member or category': 'e.g. Bhavana or travel claim',
    'Plan name, code, batch or category': 'e.g. Tuition Fee or plan code',
    'Plan, batch or installment number': 'e.g. Tuition Fee or installment 1',
    'Student, code or fee plan': 'e.g. Poorna Sai or 26REC0503',
  }
  const example = examples[placeholder] || placeholder
  return <label className="acct-search"><Search size={15} aria-hidden="true" /><input name="tableSearch" type="search" autoComplete="off" aria-label={placeholder} value={value} onChange={event => onChange(event.target.value)} placeholder={example} /></label>
}
function Status({ value }) { const tone = /approved|active|recorded|reconciled/i.test(value) ? 'good' : /declined|overdue/i.test(value) ? 'bad' : 'warn'; return <span className={`acct-status acct-status--${tone}`}>{value}</span> }
function FeePendingTable({ rows, onCollect, onLedger }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table acct-table--dense"><thead><tr><th>Student / code</th><th>Fee record</th><th>Programme</th><th className="is-num">Payable</th><th className="is-num">Paid</th><th className="is-num">Fine</th><th className="is-num">Balance</th><th>Due date</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.map(row => <tr key={row.studentFeeId}><td><strong>{row.studentName}</strong><small>{row.studentCode}</small></td><td>{row.feeCode}<small>{row.feeCategory} · Inst. {row.installmentNumber}</small></td><td>{row.courseName || '—'}{row.branchName ? <small>{row.branchName}</small> : null}</td><td className="is-num">{money(row.payableAmount)}</td><td className="is-num">{money(row.paidAmount)}</td><td className="is-num">{money(row.finePending)}</td><td className="is-num"><strong>{money(row.balanceAmount)}</strong></td><td className="acct-nowrap">{dateText(row.dueDate)}{row.daysOverdue > 0 && <small>{row.daysOverdue}d overdue</small>}</td><td><Status value={row.overdue ? 'Overdue' : 'Pending'} /></td><td><div className="acct-inline-actions">{onCollect && <button className="acct-inline-button" type="button" disabled={row.balanceAmount <= 0} onClick={() => onCollect(row)}>Collect</button>}{onLedger && <button className="acct-inline-button" type="button" onClick={() => onLedger(row)}>Ledger</button>}</div></td></tr>)}</tbody></table>{!rows.length && <Empty>No outstanding fee records were returned.</Empty>}</div></PaginatedTableRows> }
function ApiStudentLedger({ ledger, onViewReceipt }) {
  const fees = ledger.fees || []
  const payments = ledger.payments || []
  const totalPayable = fees.reduce((sum, row) => sum + row.payableAmount, 0)
  const totalPaidOnOpenFees = fees.reduce((sum, row) => sum + row.paidAmount, 0)
  const balance = fees.reduce((sum, row) => sum + row.balanceAmount, 0)
  return <>
    <div className="acct-metrics acct-metrics--three"><Metric label="Open fee payable" value={money(totalPayable)} icon={FileText} /><Metric label="Paid against open fees" value={money(totalPaidOnOpenFees)} icon={CheckCircle2} tone="blue" /><Metric label="Open balance" value={money(balance)} icon={Clock3} tone="amber" /></div>
    {!!ledger.assignments?.length && <>
      <h3 className="acct-subheading">All active fee assignments</h3>
      <PaginatedTableRows rows={ledger.assignments} recordLabel="fee assignments"><div className="acct-table-wrap"><table className="acct-table">
        <thead><tr><th>Fee</th><th>Due date</th><th>Amount</th><th>Paid</th><th>Fee balance</th><th>Fine balance</th></tr></thead>
        <tbody>{ledger.assignments.map(item => <tr key={item.studentFeeId}>
          <td>{item.feeCode}</td><td>{dateText(item.dueDate)}</td><td>{money(item.amount)}</td>
          <td>{money(item.paidAmount)}</td><td>{money(item.feeBalance)}</td><td>{money(item.fineBalance)}</td>
        </tr>)}</tbody>
      </table></div></PaginatedTableRows>
    </>}
    <h3 className="acct-subheading">Outstanding fee items</h3><FeePendingTable rows={fees} />
    <h3 className="acct-subheading">Payment history</h3><FeeHistoryTable rows={payments} onView={onViewReceipt} />
    {!fees.length && !payments.length && !ledger.assignments?.length && <Empty>No fee items or payments were returned for this student.</Empty>}
  </>
}
function FeeHistoryTable({ rows, onView }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Receipt / payment</th><th>Student</th><th>Fee</th><th>Date</th><th>Mode</th><th className="is-num">Fee amount</th><th className="is-num">Fine</th><th className="is-num">Total</th><th /></tr></thead><tbody>{rows.map(row => <tr key={row.paymentId}><td><strong>{row.receiptNumber}</strong><small>{row.paymentCode}</small></td><td>{row.studentName}<small>{row.studentCode}</small></td><td>{row.feeCode}<small>{row.feeCategory}</small></td><td className="acct-nowrap">{dateText(row.paymentDate)}</td><td>{row.paymentMode}</td><td className="is-num">{money(row.feeAmount)}</td><td className="is-num">{money(row.fineAmount)}</td><td className="is-num"><strong>{money(row.totalAmount)}</strong></td><td><button type="button" className="acct-icon-button" aria-label={`View receipt ${row.receiptNumber}`} onClick={() => onView(row)}><Printer size={15} /></button></td></tr>)}</tbody></table>{!rows.length && <Empty>No payment history records were returned.</Empty>}</div></PaginatedTableRows> }
function FeeFineTable({ rows, onWaive }) { return <PaginatedTableRows rows={rows}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Fine</th><th>Student</th><th>Fee</th><th>Reason</th><th>Assessed</th><th>Amount</th><th>Waived</th><th>Pending</th><th>Status</th><th /></tr></thead><tbody>{rows.map(row => <tr key={row.fineId}><td><strong>{row.fineCode}</strong><small>{row.fineType} · ID {row.fineId}</small></td><td>{row.studentName}<small>{row.studentCode}</small></td><td>{row.feeCode}<small>fee ID {row.studentFeeId}</small></td><td>{row.reason}</td><td>{dateText(row.assessedOn)}</td><td>{money(row.amount)}</td><td>{money(row.waivedAmount)}</td><td><strong>{money(row.pendingAmount)}</strong></td><td><Status value={row.status} /></td><td>{row.pendingAmount > 0 && <button type="button" className="acct-inline-button" disabled={!onWaive} title={!onWaive ? 'You do not have permission to create or waive fee fines.' : undefined} onClick={() => onWaive?.(row)}>Waive</button>}</td></tr>)}</tbody></table>{!rows.length && <Empty>No fine records were returned.</Empty>}</div></PaginatedTableRows> }

