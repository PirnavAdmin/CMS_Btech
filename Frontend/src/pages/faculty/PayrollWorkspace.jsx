import { FiCheck, FiCreditCard, FiFileText, FiPlus, FiPrinter, FiRotateCcw, FiSearch, FiUsers } from 'react-icons/fi'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import DashboardLayout from '../../layouts/DashboardLayout'
import PageHeader from '../../components/PageHeader'
import ViewDialog from '../../components/ViewDialog'
import StatusBadge from '../../components/StatusBadge'
import SearchableSelect from '../../components/SearchableSelect'
import TablePagination from '../../components/TablePagination'
import { useAcademic } from '../../context/AcademicContext'
import { useScreenAccess } from '../../auth/ScreenAccess'
import { facultyPayrollApi } from '../../api/apiEndpoints'
import ExportMenu from '../../components/ExportMenu'
import './PayrollWorkspace.css'
import facultyService from '../../services/facultyService'
import { isRecordActive } from '../../services/academicService'
import { filterValues, matchingRows } from '../../utils/directoryFilters'
import { printSingleRecord } from '../../utils/exportUtils'
import { showError, showSuccess } from '../../utils/toast'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' })
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })
const amount = value => value == null || value === '' || !Number.isFinite(Number(value)) ? 'Unavailable' : currency.format(Number(value))
const display = value => value == null || value === '' ? 'Unavailable' : String(value)
const monthNow = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}` }
const statusKey = row => String(row?.status ?? '').trim().toLowerCase()
export function payslipReleased(row, now = new Date()) {
  if (statusKey(row) !== 'paid') return false
  const value = row.payDate ?? row.paymentDate ?? row.paidAt
  if (!value) return false
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? new Date(String(value) + 'T00:00:00') : new Date(value)
  return Number.isFinite(date.getTime()) && date <= now
}
const tabs = ['Payroll Processing','Salary Records','Payslips']
const emptyFilters = { type: '', department: '', status: '' }
const filterFields = [
  { key: 'type', label: 'Employee type', placeholder: 'All types' },
  { key: 'department', label: 'Department', placeholder: 'All departments' },
  { key: 'status', label: 'Status', placeholder: 'All statuses' },
]
const noRecords = []
const pageSize = 10

function PayrollDetailFields({ fields }) {
  return <dl className="payroll-detail-fields">
    {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{display(value)}</dd></div>)}
  </dl>
}

function PayrollDetailsDialog({ record, month, onClose }) {
  const payrollMonth = record.payrollMonth || month
  const monthDate = new Date(`${payrollMonth}-01T00:00:00`)
  const period = Number.isFinite(monthDate.getTime()) ? monthFormat.format(monthDate) : payrollMonth
  const payDate = new Date(`${String(record.scheduledPayday || record.payDate || '').slice(0, 10)}T00:00:00Z`)
  const employment = [
    ['Employee code', record.employeeId], ['Department', record.department],
    ['Payroll month', period], ['Scheduled pay date', Number.isFinite(payDate.getTime()) ? dateFormat.format(payDate) : null],
  ]
  const attendance = [
    ['Working days', record.working], ['Days present', record.present],
    ['Paid leave', record.paidLeave], ['Loss of pay', record.lop],
  ].filter(([, value]) => value != null && String(value).trim() !== '')
  const amounts = [['Gross salary', amount(record.grossSalary)], ['Deductions', amount(record.deductions)], ['Net salary', amount(record.netSalary)]]
  const print = () => {
    const sections = [
      { title: 'Employee and payroll period', rows: [['Employee', record.fullName], ...employment, ['Status', record.status], ...attendance] },
      { title: 'Salary breakdown', rows: amounts },
      ...(record.holdReason ? [{ title: 'Payroll hold', rows: [['Reason', record.holdReason]] }] : []),
    ]
    try { printSingleRecord({ title: 'Payroll details', sections }) }
    catch (failure) { showError(failure.message || 'Payroll details could not be printed.') }
  }

  return <ViewDialog title="Payroll details" subtitle={display(record.fullName)} icon={FiCreditCard}
    className="payroll-details-dialog" maxWidth="760px" onClose={onClose} showExport={false}
    footerActions={<button type="button" className="erp-btn erp-btn--secondary" onClick={print}><FiPrinter aria-hidden="true" /> Print / Save PDF</button>}>
    <section className="payroll-detail-salary" aria-labelledby="payroll-salary-heading">
      <header><h3 id="payroll-salary-heading">Salary breakdown</h3><StatusBadge value={record.status || 'Unavailable'} tone={record.status ? undefined : 'unknown'} /></header>
      <PayrollDetailFields fields={amounts} />
    </section>
    <div className="payroll-detail-sections">
      <section aria-labelledby="payroll-employment-heading">
        <h3 id="payroll-employment-heading">Employment &amp; period</h3>
        <PayrollDetailFields fields={employment} />
      </section>
      <section aria-labelledby="payroll-attendance-heading">
        <h3 id="payroll-attendance-heading">Attendance</h3>
        {attendance.length ? <PayrollDetailFields fields={attendance} /> : <p>Attendance totals are unavailable for this record.</p>}
      </section>
    </div>
    {record.holdReason && <section className="payroll-detail-hold"><h3>Hold reason</h3><p>{record.holdReason}</p></section>}
  </ViewDialog>
}

export default function PayrollWorkspace() {
  const { selectedCollegeId, scopeRecords, activeDepartments = [] } = useAcademic(), { canAction } = useScreenAccess()
  const navigate = useNavigate()
  const [tab,setTab] = useState(tabs[0]), [month,setMonth] = useState(monthNow)
  const [records,setRecords] = useState([]), [loading,setLoading] = useState(false), [error,setError] = useState('')
  const [loadedScope, setLoadedScope] = useState('')
  const [members,setMembers] = useState([]), [salary,setSalary] = useState(null), [salaryError,setSalaryError] = useState('')
  const [query,setQuery] = useState(''), [filters, setFilters] = useState(emptyFilters), [page,setPage] = useState(1)
  const [selected,setSelected] = useState(null), [hold,setHold] = useState(null), [reason,setReason] = useState(''), [busy,setBusy] = useState(false), [notice,setNotice] = useState('')
  const [holdError, setHoldError] = useState('')
  const [approvingId, setApprovingId] = useState(null)
  const [approvalError, setApprovalError] = useState('')
  const generation = useRef(0), lock = useRef(false)
  const scope = JSON.stringify([selectedCollegeId, month, tab])
  const scopedRecords = loadedScope === scope ? records : noRecords
  const directoryLoading = Boolean(selectedCollegeId) && (loadedScope !== scope || loading)
  const directoryError = loadedScope === scope ? error : ''
  const ready = Boolean(selectedCollegeId && !directoryLoading && !directoryError)
  const isSalary = tab === 'Salary Records'
  const isPayslips = tab === 'Payslips'
  const canHold = canAction('/faculty/payroll','edit')
  const canCreate = canAction('/faculty/payroll','create')
  const creatingSalary = canCreate && isSalary && salary && salary.collegeId === selectedCollegeId && salary.payrollMonth === month
  const clearFilters = useCallback(() => { setQuery(''); setFilters(emptyFilters); setPage(1) }, [])
  useEffect(() => { clearFilters() }, [selectedCollegeId, clearFilters])
  const load = useCallback(async () => {
    const version = ++generation.current
    setLoadedScope(scope); setError(''); setApprovalError(''); setRecords([]); setMembers([]); setSelected(null); setLoading(true)
    try {
      if (!selectedCollegeId) return
      const fetchRows = tab === 'Salary Records' ? facultyPayrollApi.getSalaryRecords : tab === 'Payslips' ? facultyPayrollApi.getPayslips : facultyPayrollApi.getAll
      const [rows,faculty] = await Promise.all([fetchRows({month,collegeId:selectedCollegeId}), facultyService.list()])
      // Payroll feeds omit college IDs. Associate only by actual faculty identity/code.
      const scopedMembers = scopeRecords(faculty)
      const scoped = rows.filter(row => scopedMembers.some(member => row.facultyId != null ? String(member.facultyId || member.id) === String(row.facultyId) : row.employeeId && String(member.facultyCode || member.employeeId) === String(row.employeeId)))
      if (version !== generation.current) return
      setMembers(scopedMembers.filter(isRecordActive))
      setRecords(scoped
        .filter(row => tab !== 'Payroll Processing' || row.payrollId != null)
        .filter(row => tab !== 'Payslips' || payslipReleased(row))
        .map(row => ({...row, payrollRecordId:tab === 'Payroll Processing' ? row.payrollId : row.payrollId ?? row.id})))
    } catch (failure) { if (version === generation.current) setError(failure.message || 'Payroll could not be loaded.') }
    finally { if (version === generation.current) setLoading(false) }
  }, [scope, selectedCollegeId, scopeRecords, month, tab])
  useEffect(() => {
    let active = true
    queueMicrotask(() => { if (active) load() })
    return () => { active = false; generation.current++ }
  }, [load])

  const term = query.trim().toLowerCase()
  const hasFilters = Boolean(query || Object.values(filters).some(Boolean))
  const { rows, options } = useMemo(() => {
    const valueOf = (record, key) => String(record[key] ?? '').trim()
    const searched = term ? scopedRecords.filter(row => [row.fullName, row.employeeId, row.department]
      .join(' ').toLowerCase().includes(term)) : scopedRecords
    const predicates = Object.fromEntries(Object.entries(filters)
      .filter(([, value]) => value)
      .map(([key, value]) => [key, row => valueOf(row, key) === value]))
    return {
      rows: matchingRows(searched, predicates),
      options: Object.fromEntries(filterFields.map(({ key }) => [key,
        filterValues(searched, predicates, key, row => valueOf(row, key), filters[key]),
      ])),
    }
  }, [scopedRecords, term, filters])
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages)
  const fallbackOptions = {
    type: ['Teaching', 'Non-Teaching'],
    department: selectedCollegeId ? [...new Set(activeDepartments.map(row => row.departmentName || row.name).filter(Boolean))].sort((a, b) => a.localeCompare(b)) : [],
    status: isPayslips ? ['Paid'] : ['Draft', 'Processed', 'Paid', 'Hold'],
  }
  const noMatches = hasFilters && scopedRecords.length > 0
  const monthLabel = monthFormat.format(new Date(`${month}-01T00:00:00`))
  const summary = isPayslips ? [{ label: 'Released', value: ready ? scopedRecords.length : '—' }] : [
    { label: 'Records', value: ready ? scopedRecords.length : '—' },
    { label: 'Paid', value: ready ? scopedRecords.filter(row => statusKey(row) === 'paid').length : '—', tone: 'completed' },
    { label: 'On hold', value: ready ? scopedRecords.filter(row => statusKey(row) === 'hold').length : '—', tone: 'warning' },
  ]
  const openSalary = () => {
    setSalaryError('')
    setSalary({ collegeId: selectedCollegeId, payrollMonth: month, facultyId: '', grossSalary: '', deductions: '0', payDate: '' })
  }
  const changeSalary = event => {
    const { name, value } = event.target
    setSalary(current => ({ ...current, [name]: value }))
  }
  const saveSalary = async event => {
    event.preventDefault()
    if (!creatingSalary || lock.current) return
    const facultyId = Number(salary.facultyId)
    const grossSalary = Number(salary.grossSalary)
    const deductions = Number(salary.deductions)
    if (!members.some(member => Number(member.facultyId || member.id) === facultyId) ||
        !salary.payDate || salary.payDate < `${month}-01` ||
        [salary.grossSalary, salary.deductions].some(value => !/^\d+(\.\d{1,2})?$/.test(value) || Number(value) > 9999999999.99) ||
        deductions > grossSalary) {
      setSalaryError('Select a faculty member and enter a valid payday and amounts. Deductions cannot exceed gross salary.')
      return
    }
    lock.current = true
    setBusy(true)
    setSalaryError('')
    const version = generation.current
    try {
      await facultyPayrollApi.createSalary({ ...salary, collegeId: Number(salary.collegeId), facultyId, grossSalary, deductions })
      setSalary(null)
      if (version !== generation.current) return
      setNotice('Salary record created.')
      clearFilters()
      await load()
    } catch (failure) {
      if (version === generation.current) setSalaryError(failure.message || 'Salary record could not be saved.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const saveHold = async event => {
    event.preventDefault()
    if (!canHold || lock.current || !hold?.payrollRecordId || !reason.trim()) return
    lock.current = true; setBusy(true); setHoldError('')
    const version = generation.current
    try {
      await facultyPayrollApi.hold(hold.payrollRecordId, reason.trim())
      setHold(null)
      if (version !== generation.current) return
      setNotice('Payroll placed on hold.')
      await load()
    } catch (failure) {
      if (version === generation.current) setHoldError(failure.message || 'Payroll hold failed.')
    }
    finally { lock.current=false;setBusy(false) }
  }
  const approvePayroll = async row => {
    if (!canHold || !ready || tab !== tabs[0] || statusKey(row) !== 'draft' || !row.payrollRecordId || lock.current) return
    const revisionNo = Number(row.revisionNo)
    if (!Number.isInteger(revisionNo) || revisionNo < 1) {
      setApprovalError('Refresh payroll to load the record revision before approving.')
      return
    }

    lock.current = true
    setBusy(true)
    setApprovingId(row.payrollRecordId)
    setApprovalError('')
    const version = generation.current
    try {
      const approved = await facultyPayrollApi.approve(row.payrollRecordId, revisionNo)
      if (version !== generation.current) return
      if (statusKey(approved) !== 'processed') throw new Error('The server could not confirm approval. Refresh payroll to check the current status.')
      showSuccess('Payroll approved.')
      navigate('/faculty')
    } catch (failure) {
      if (version === generation.current) setApprovalError(failure.message || 'Payroll approval failed.')
    } finally {
      lock.current = false
      setApprovingId(null)
      setBusy(false)
    }
  }
  const changeTab = next => {
    if (next === tab) return
    clearFilters(); setNotice(''); setTab(next)
  }
  const exportColumns = [
    { label: 'Employee', value: 'fullName' }, { label: 'Employee code', value: 'employeeId' },
    { label: 'Department', value: 'department' }, { label: 'Status', value: 'status' },
    ...[['grossSalary', 'Gross salary'], ['deductions', 'Deductions'], ['netSalary', 'Net salary']]
      .map(([key, label]) => ({ label, value: row => row[key] ?? 'Unavailable' })),
  ]
  return <DashboardLayout><main className="faculty-payroll">
    <PageHeader title="Faculty Payroll" compactSummary={summary} />
    <section className="payroll-directory" aria-labelledby="payroll-directory-title">
      <nav className="payroll-navigation" aria-label="Payroll sections">
        {tabs.map((value, index) => {
          const Icon = [FiCreditCard, FiUsers, FiFileText][index]
          return <button key={value} type="button" aria-pressed={tab === value} onClick={() => changeTab(value)}>
            <Icon aria-hidden="true" />{value}
          </button>
        })}
      </nav>
      <header className="payroll-directory-heading">
        <div>
          <h2 id="payroll-directory-title">{tab === 'Payroll Processing' ? 'Payroll Directory' : tab}</h2>
          <p className="payroll-directory-count" role="status">
            {monthLabel}{ready && ` · ${rows.length}${hasFilters ? ` of ${scopedRecords.length}` : ''} ${rows.length === 1 && !hasFilters ? 'record' : 'records'}`}
          </p>
        </div>
        <div className="payroll-directory-actions">
          <ExportMenu rows={ready ? rows : noRecords} columns={exportColumns} screen="faculty-payroll" filename={`faculty-payroll-${month}`} title={`Faculty payroll ${month}`} scope="Filtered college records" loading={directoryLoading} />
          {isSalary && canCreate && selectedCollegeId && <button type="button" className="erp-btn erp-btn--primary" disabled={!ready || busy} onClick={openSalary}>
            <FiPlus aria-hidden="true" /> Add Salary Record
          </button>}
        </div>
      </header>

      <div className="payroll-filters" role="group" aria-label="Payroll filters">
        <label className="payroll-filter payroll-filter--search">
          <span>Search payroll</span>
          <span className="payroll-search">
            <FiSearch aria-hidden="true" />
            <input type="search" placeholder="Employee, ID or department" value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} />
          </span>
        </label>
        <label className="payroll-filter payroll-filter--month">
          <span>Payroll month</span>
          <input type="month" value={month} onChange={event => {
            const next = event.target.value
            if (/^\d{4}-(0[1-9]|1[0-2])$/.test(next) && next !== month) { clearFilters(); setNotice(''); setMonth(next) }
          }} />
        </label>
        {filterFields.map(({ key, label, placeholder }) => {
          const choices = scopedRecords.length ? options[key] : [...new Set([...fallbackOptions[key], ...options[key]])]
          return (
            <div className="payroll-filter" key={key} data-selected={Boolean(filters[key])}>
              <span aria-hidden="true">{label}</span>
              <SearchableSelect
                label={label}
                value={filters[key]}
                options={[{ value: '', label: placeholder }, ...choices]}
                placeholder={placeholder}
                hideSearch={choices.length < 8}
                searchPlaceholder={`Search ${label.toLowerCase()}`}
                minMenuWidth={224}
                triggerProps={{ title: filters[key] || placeholder, 'aria-description': filters[key] ? `Selected: ${filters[key]}` : placeholder }}
                onChange={value => { setFilters(current => ({ ...current, [key]: value })); setPage(1) }}
              />
            </div>
          )
        })}
        <button type="button" className="payroll-clear" onClick={clearFilters}>
          <FiRotateCcw aria-hidden="true" /> Clear filters
        </button>
      </div>

      {notice && <p className="payroll-feedback" role="status">{notice}</p>}
      {directoryError && <p className="payroll-feedback" role="alert">{directoryError} <button type="button" className="erp-btn erp-btn--secondary" onClick={load}>Retry payroll</button></p>}
      {ready && approvalError && <div className="payroll-feedback payroll-feedback--error" role="alert">
        <span>{approvalError}</span><button type="button" className="erp-btn erp-btn--secondary" onClick={load}>Refresh payroll</button>
      </div>}
      {!selectedCollegeId ? <p className="payroll-empty">Select a college to view payroll.</p>
        : directoryLoading ? <p className="payroll-empty" role="status">Loading payroll…</p>
        : rows.length ? <>
          <div className="payroll-table" role="region" aria-label="Payroll records" tabIndex={0}>
            <table>
              <thead><tr>{['Employee','Department','Working days','LOP','Gross','Deductions','Net salary','Status','Actions'].map((label, index) => <th key={label} scope="col" className={index >= 2 && index <= 6 ? 'payroll-number' : undefined}>{label}</th>)}</tr></thead>
              <tbody>{rows.slice((current - 1) * pageSize, current * pageSize).map((row, index) => <tr key={row.payrollRecordId || row.employeeId || index}>
                <td><strong>{row.fullName}</strong><small>{row.employeeId}</small></td>
                <td>{display(row.department)}</td>
                <td className="payroll-number">{display(row.working)}</td>
                <td className="payroll-number">{display(row.lop)}</td>
                <td className="payroll-number">{amount(row.grossSalary)}</td>
                <td className="payroll-number">{amount(row.deductions)}</td>
                <td className="payroll-number"><strong>{amount(row.netSalary)}</strong></td>
                <td><StatusBadge value={display(row.status)} tone={row.status ? undefined : 'unknown'} /></td>
                <td><div className="payroll-row-actions">
                  <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setSelected(row)}>View payroll</button>
                  {tab === tabs[0] && canHold && row.payrollRecordId && statusKey(row) === 'draft' && <button type="button" className="erp-btn erp-btn--primary" disabled={busy} onClick={() => approvePayroll(row)}>
                    <FiCheck aria-hidden="true" /> {approvingId === row.payrollRecordId ? 'Approving…' : 'Approve'}
                  </button>}
                  {tab === 'Payroll Processing' && canHold && row.payrollRecordId && <button type="button" className="erp-btn erp-btn--secondary" disabled={busy || statusKey(row) === 'paid'} onClick={() => { setHold(row); setReason(row.holdReason || ''); setHoldError('') }}>Place hold</button>}
                </div></td>
              </tr>)}</tbody>
            </table>
          </div>
          {pages > 1 && <TablePagination page={current} totalPages={pages} onPageChange={setPage} />}
        </> : !directoryError && <div className="payroll-empty">
          <span className="payroll-empty-icon"><FiFileText aria-hidden="true" /></span>
          <h3>{noMatches ? 'No matching records' : isPayslips ? 'No released payslips' : 'No payroll records'}</h3>
          <p>{noMatches ? 'Try a different search or clear the filters.' : isPayslips
            ? `Payslips for ${monthLabel} appear after payment is confirmed and the pay date has arrived.`
            : `There are no saved salary records for ${monthLabel}.`}</p>
          {noMatches ? <button type="button" className="erp-btn erp-btn--secondary" onClick={clearFilters}>Clear all filters</button>
            : canCreate && !isPayslips && !isSalary && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => changeTab('Salary Records')}>Go to Salary Records</button>}
        </div>}
    </section>
    {creatingSalary && <ViewDialog title="Add Salary Record" subtitle={month} onClose={() => setSalary(null)} busy={busy} showExport={false} hideFooter>
      <form className="payroll-hold-form payroll-salary-form" onSubmit={saveSalary}>
        <label>Faculty member<select name="facultyId" required value={salary.facultyId} onChange={changeSalary}>
          <option value="">Select faculty member</option>
          {members.map(member => <option key={member.facultyId || member.id} value={member.facultyId || member.id}>{member.fullName || member.facultyName || member.facultyCode}{member.fullName && member.facultyCode ? ` (${member.facultyCode})` : ''}</option>)}
        </select></label>
        {!members.length && <p>No faculty members found for this college.</p>}
        <label>Gross salary (INR)<input name="grossSalary" type="number" required min="0" max="9999999999.99" step="0.01" value={salary.grossSalary} onChange={changeSalary} /></label>
        <label>Deductions (INR)<input name="deductions" type="number" required min="0" max="9999999999.99" step="0.01" value={salary.deductions} onChange={changeSalary} /></label>
        <label>Pay date<input name="payDate" type="date" required min={`${month}-01`} value={salary.payDate} onChange={changeSalary} /></label>
        {salaryError && <p role="alert">{salaryError}</p>}
        <div className="payroll-row-actions">
          <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => setSalary(null)}>Cancel</button>
          <button type="submit" className="erp-btn erp-btn--primary" disabled={busy || !members.length}>{busy ? 'Saving…' : 'Save Salary Record'}</button>
        </div>
      </form>
    </ViewDialog>}
    {selected && <PayrollDetailsDialog record={selected} month={month} onClose={() => setSelected(null)} />}
    {hold && <ViewDialog title="Place payroll on hold" onClose={()=>setHold(null)} busy={busy} showExport={false} hideFooter><form className="payroll-hold-form" onSubmit={saveHold}><label>Hold reason<textarea required value={reason} onChange={event=>setReason(event.target.value)} /></label>{holdError && <p role="alert">{holdError}</p>}<div className="payroll-row-actions"><button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={()=>setHold(null)}>Cancel</button><button type="submit" className="erp-btn erp-btn--primary" disabled={busy}>{busy?'Saving…':'Confirm hold'}</button></div></form></ViewDialog>}
  </main></DashboardLayout>
}
