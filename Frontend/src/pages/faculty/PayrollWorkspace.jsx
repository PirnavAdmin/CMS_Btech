import { FiAlertCircle, FiAward, FiBarChart2, FiCheck, FiCreditCard, FiDollarSign, FiDownload, FiEdit2, FiFileText, FiLayers, FiMail, FiPlus, FiPrinter, FiRotateCcw, FiSearch, FiSliders, FiTrash2, FiTrendingUp, FiUsers } from 'react-icons/fi'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DashboardLayout from '../../layouts/DashboardLayout'
import PageHeader from '../../components/PageHeader'
import ViewDialog from '../../components/ViewDialog'
import StatusBadge from '../../components/StatusBadge'
import SearchableSelect from '../../components/SearchableSelect'
import TablePagination from '../../components/TablePagination'
import { useAcademic } from '../../context/AcademicContext'
import { useScreenAccess } from '../../auth/ScreenAccess'
import { facultyPayrollApi, facultyProfileApi } from '../../api/apiEndpoints'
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
const monthNow = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` }
const statusKey = row => String(row?.status ?? '').trim().toLowerCase()
const payrollErrorText = (failure, fallback) => {
  const msg = String(failure?.backendMessage || failure?.message || '').trim()
  if (!msg || msg === 'Something went wrong. Please try again.') return fallback
  return msg
}
export function payslipReleased(row, now = new Date()) {
  if (statusKey(row) !== 'paid') return false
  // Current responses include the college-local release decision. Older rows only include a payday.
  if (row.releaseEligible != null) return row.releaseEligible === true || row.releaseEligible === 1
  // Legacy paid summaries can omit both the release decision and all date fields.
  if (row.scheduledPayday == null && row.payDate == null && row.paymentDate == null) return true
  const payday = String(row.scheduledPayday || row.payDate || row.paymentDate || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payday)) return false
  const date = new Date(payday + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === payday &&
    new Date(payday + 'T00:00:00') <= now
}

const tabs = [
  { label: 'Salary Records', icon: FiUsers },
  { label: 'Payroll Processing', icon: FiCreditCard },
  { label: 'Payslips', icon: FiFileText },
  { label: 'Salary Structures', icon: FiLayers },
  { label: 'Salary Assignments', icon: FiSliders },
  { label: 'Salary Revisions', icon: FiTrendingUp },
  { label: 'Bonuses', icon: FiAward },
  { label: 'Salary Advances', icon: FiDollarSign },
  { label: 'Monthly Summary', icon: FiBarChart2 },
]

const salaryFields = [
  { name: 'grossSalary', label: 'Gross salary (INR)' },
  { name: 'deductions', label: 'Deductions (INR)' },
]

const EARNING_COMPONENTS = [
  { key: 'basicPay', label: 'Basic Pay' },
  { key: 'hra', label: 'HRA' },
  { key: 'da', label: 'DA' },
  { key: 'conveyanceAllowance', label: 'Conveyance' },
  { key: 'medicalAllowance', label: 'Medical' },
  { key: 'otherAllowance', label: 'Other Allowance' },
]

const DEDUCTION_COMPONENTS = [
  { key: 'pf', label: 'Provident Fund (PF)' },
  { key: 'professionalTax', label: 'Professional Tax' },
  { key: 'tds', label: 'TDS' },
  { key: 'esi', label: 'ESI' },
  { key: 'otherDeductions', label: 'Other Deductions' },
]

const maxSalaryAmount = 9999999999.99
const isSalaryAmount = value => /^\d+(\.\d{1,2})?$/.test(value) && Number(value) <= maxSalaryAmount
const emptyFilters = { type: '', department: '', status: '' }
const filterFields = [
  { key: 'type', label: 'Employee type', placeholder: 'All types' },
  { key: 'department', label: 'Department', placeholder: 'All departments' },
  { key: 'status', label: 'Status', placeholder: 'All statuses' },
]
const noRecords = []
const pageSize = 10

const num = value => {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : 0
}

function computeTotals(item = {}) {
  const gross = EARNING_COMPONENTS.reduce((sum, f) => sum + num(item[f.key]), 0)
  const deductions = DEDUCTION_COMPONENTS.reduce((sum, f) => sum + num(item[f.key]), 0)
  return { gross, deductions, net: gross - deductions }
}

function emptyStructureDraft(collegeId) {
  return {
    collegeId,
    structureName: '',
    staffType: 'Teaching',
    department: '',
    designation: '',
    basicPay: '0',
    hra: '0',
    da: '0',
    conveyanceAllowance: '0',
    medicalAllowance: '0',
    otherAllowance: '0',
    pf: '0',
    professionalTax: '0',
    tds: '0',
    esi: '0',
    otherDeductions: '0',
    isActive: true,
  }
}

function emptyAssignmentDraft(collegeId, row = null) {
  return {
    assignmentId: row?.assignmentId || null,
    collegeId,
    facultyId: row?.facultyId ? String(row.facultyId) : '',
    structureId: row?.structureId ? String(row.structureId) : '',
    basicPay: String(row?.basicPay ?? 0),
    hra: String(row?.hra ?? 0),
    da: String(row?.da ?? 0),
    conveyanceAllowance: String(row?.conveyanceAllowance ?? 0),
    medicalAllowance: String(row?.medicalAllowance ?? 0),
    otherAllowance: String(row?.otherAllowance ?? 0),
    pf: String(row?.pf ?? 0),
    professionalTax: String(row?.professionalTax ?? 0),
    tds: String(row?.tds ?? 0),
    esi: String(row?.esi ?? 0),
    otherDeductions: String(row?.otherDeductions ?? 0),
    bankName: row?.bankName || '',
    bankAccountNo: row?.bankAccountNo || '',
    ifscCode: row?.ifscCode || '',
    panNumber: row?.panNumber || '',
    uanNumber: row?.uanNumber || '',
    status: row?.status === 'Inactive' ? 'Inactive' : 'Active',
  }
}

function SalaryRecordDialog({ salary, members, monthLabel, busy, error, onChange, onSave, onClose }) {
  const facultyRef = useRef(null)
  const [submitted, setSubmitted] = useState(false)
  const validGross = isSalaryAmount(salary.grossSalary)
  const validDeductions = isSalaryAmount(salary.deductions)
  const gross = Number(salary.grossSalary)
  const deductions = Number(salary.deductions)
  const minimumDate = `${salary.payrollMonth}-01`
  const errors = {}

  if (!members.some(member => String(member.facultyId || member.id) === salary.facultyId)) {
    errors.facultyId = 'Select a faculty member.'
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(salary.payDate)) errors.payDate = 'Enter a valid pay date.'
  else if (salary.payDate < minimumDate) errors.payDate = 'Choose a date on or after the start of the payroll month.'
  const amountError = `Enter an amount from ₹0 to ${amount(maxSalaryAmount)} with up to two decimal places.`
  if (!validGross) errors.grossSalary = amountError
  if (!validDeductions) errors.deductions = amountError
  else if (validGross && deductions > gross) errors.deductions = 'Deductions cannot exceed gross salary.'

  const fieldError = name => submitted && errors[name]
  const fieldProps = name => ({
    name,
    required: true,
    value: salary[name],
    onChange,
    'aria-invalid': fieldError(name) ? true : undefined,
    'aria-describedby': fieldError(name) ? `salary-${name}-error` : undefined,
  })
  const renderError = name => fieldError(name) && <span className="payroll-salary-field-error" id={`salary-${name}-error`}>{errors[name]}</span>
  const net = validGross && validDeductions && deductions <= gross ? gross - deductions : null

  const submit = event => {
    event.preventDefault()
    if (busy || !members.length) return
    const invalidField = Object.keys(errors)[0]
    if (invalidField) {
      setSubmitted(true)
      event.currentTarget.elements.namedItem(invalidField)?.focus()
      return
    }
    onSave()
  }

  return <ViewDialog title={salary?.payrollId ? 'Edit Salary Record' : 'Add Salary Record'} subtitle={`Payroll month · ${monthLabel}`}
    icon={FiCreditCard} className="payroll-salary-dialog" maxWidth="640px" initialFocusRef={facultyRef}
    onClose={onClose} busy={busy} showExport={false}
    footerContent={<div className="payroll-salary-actions">
      <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={onClose}>Cancel</button>
      <button type="submit" form="payroll-salary-form" className="erp-btn erp-btn--primary" disabled={busy || !members.length}>
        {!busy && <FiCheck aria-hidden="true" />}{busy ? 'Saving…' : salary?.payrollId ? 'Update Salary Record' : 'Save Salary Record'}
      </button>
    </div>}>
    <form id="payroll-salary-form" className="payroll-salary-form" noValidate onSubmit={submit} aria-busy={busy}>
      <fieldset disabled={busy || !members.length} className="payroll-salary-fields">
        <div className="payroll-salary-field">
          <label htmlFor="salary-faculty">Faculty member</label>
          <select id="salary-faculty" ref={facultyRef} {...fieldProps('facultyId')} disabled={Boolean(salary?.payrollId)}>
            <option value="" disabled>Select faculty member</option>
            {members.map(member => {
              const id = member.facultyId || member.id
              const name = member.fullName || member.facultyName
              const code = member.facultyCode || member.employeeId
              return <option key={id} value={id}>{name && code ? `${name} (${code})` : name || code || id}</option>
            })}
          </select>
          {renderError('facultyId')}
        </div>
        <div className="payroll-salary-field">
          <label htmlFor="salary-pay-date">Pay date</label>
          <input id="salary-pay-date" type="date" min={minimumDate} {...fieldProps('payDate')} />
          {renderError('payDate')}
        </div>
        {salaryFields.map(({ name, label }) => <div className="payroll-salary-field" key={name}>
          <label htmlFor={`salary-${name}`}>{label}</label>
          <div className="payroll-salary-amount">
            <span aria-hidden="true">₹</span>
            <input id={`salary-${name}`} type="text" inputMode="decimal" placeholder="0.00" {...fieldProps(name)} />
          </div>
          {renderError(name)}
        </div>)}
      </fieldset>
      {!members.length && <p className="payroll-salary-message"><FiAlertCircle aria-hidden="true" />No active faculty members are available for this college.</p>}
      <div className="payroll-salary-preview">
        <div><label htmlFor="salary-net">Net salary</label><span>Gross salary less deductions</span></div>
        <output id="salary-net" htmlFor="salary-grossSalary salary-deductions" aria-live="off">{net === null ? '—' : amount(net)}</output>
      </div>
      {error && <p className="payroll-salary-message payroll-salary-message--error" role="alert"><FiAlertCircle aria-hidden="true" />{error}</p>}
    </form>
  </ViewDialog>
}

function SalaryStructureDialog({ draft, editing, busy, error, onChange, onSave, onClose }) {
  const { gross, deductions, net } = computeTotals(draft)
  const submit = event => {
    event.preventDefault()
    if (!busy) onSave()
  }

  return <ViewDialog
    title={editing ? 'Edit Salary Structure' : 'Create Salary Structure'}
    subtitle="Define reusable earnings & deductions components"
    icon={FiLayers}
    className="payroll-salary-dialog"
    maxWidth="720px"
    onClose={onClose}
    busy={busy}
    showExport={false}
    footerContent={<div className="payroll-salary-actions">
      <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={onClose}>Cancel</button>
      <button type="submit" form="payroll-structure-form" className="erp-btn erp-btn--primary" disabled={busy || !draft.structureName.trim() || deductions > gross}>
        {!busy && <FiCheck aria-hidden="true" />}{busy ? 'Saving…' : editing ? 'Update Structure' : 'Save Structure'}
      </button>
    </div>}
  >
    <form id="payroll-structure-form" className="payroll-salary-form" onSubmit={submit} aria-busy={busy}>
      <div className="payroll-component-grid">
        <div className="payroll-salary-field">
          <label htmlFor="struct-name">Structure Name *</label>
          <input id="struct-name" name="structureName" type="text" required value={draft.structureName} onChange={onChange} placeholder="e.g. Assistant Professor Scale" />
        </div>
        <div className="payroll-salary-field">
          <label htmlFor="struct-type">Staff Type</label>
          <select id="struct-type" name="staffType" value={draft.staffType} onChange={onChange}>
            <option value="Teaching">Teaching</option>
            <option value="Non-Teaching">Non-Teaching</option>
            <option value="All">All Staff</option>
          </select>
        </div>
        <div className="payroll-salary-field">
          <label htmlFor="struct-dept">Department (Optional)</label>
          <input id="struct-dept" name="department" type="text" value={draft.department} onChange={onChange} placeholder="e.g. CSE" />
        </div>
        <div className="payroll-salary-field">
          <label htmlFor="struct-desig">Designation (Optional)</label>
          <input id="struct-desig" name="designation" type="text" value={draft.designation} onChange={onChange} placeholder="e.g. Professor" />
        </div>
      </div>

      <div className="payroll-component-section">
        <h4>Earnings (INR)</h4>
        <div className="payroll-component-grid payroll-component-grid--3">
          {EARNING_COMPONENTS.map(({ key, label }) => (
            <div className="payroll-salary-field" key={key}>
              <label htmlFor={`struct-${key}`}>{label}</label>
              <input id={`struct-${key}`} name={key} type="number" min="0" step="0.01" value={draft[key]} onChange={onChange} />
            </div>
          ))}
        </div>
      </div>

      <div className="payroll-component-section">
        <h4>Deductions (INR)</h4>
        <div className="payroll-component-grid payroll-component-grid--3">
          {DEDUCTION_COMPONENTS.map(({ key, label }) => (
            <div className="payroll-salary-field" key={key}>
              <label htmlFor={`struct-${key}`}>{label}</label>
              <input id={`struct-${key}`} name={key} type="number" min="0" step="0.01" value={draft[key]} onChange={onChange} />
            </div>
          ))}
        </div>
      </div>

      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 500 }}>
        <input type="checkbox" name="isActive" checked={draft.isActive !== false} onChange={e => onChange({ target: { name: 'isActive', value: e.target.checked } })} />
        Active salary structure template
      </label>

      <div className="payroll-salary-preview">
        <div>
          <label>Net Take-Home</label>
          <span>Gross {amount(gross)} − Deductions {amount(deductions)}</span>
        </div>
        <output>{amount(net)}</output>
      </div>
      {deductions > gross && <p className="payroll-salary-message payroll-salary-message--error" role="alert">Deductions cannot exceed gross salary.</p>}
      {error && <p className="payroll-salary-message payroll-salary-message--error" role="alert"><FiAlertCircle aria-hidden="true" />{error}</p>}
    </form>
  </ViewDialog>
}

function SalaryAssignmentDialog({ draft, members, structures, busy, error, onChange, onPickStructure, onSave, onClose }) {
  const { gross, deductions, net } = computeTotals(draft)
  const submit = event => {
    event.preventDefault()
    if (!busy) onSave()
  }

  return <ViewDialog
    title={draft.assignmentId ? 'Edit Salary Assignment' : 'Assign Salary Structure'}
    subtitle="Configure employee compensation & bank details"
    icon={FiSliders}
    className="payroll-salary-dialog"
    maxWidth="740px"
    onClose={onClose}
    busy={busy}
    showExport={false}
    footerContent={<div className="payroll-salary-actions">
      <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={onClose}>Cancel</button>
      <button type="submit" form="payroll-assignment-form" className="erp-btn erp-btn--primary" disabled={busy || !draft.facultyId || deductions > gross}>
        {!busy && <FiCheck aria-hidden="true" />}{busy ? 'Saving…' : 'Save Assignment'}
      </button>
    </div>}
  >
    <form id="payroll-assignment-form" className="payroll-salary-form" onSubmit={submit} aria-busy={busy}>
      <div className="payroll-component-grid">
        <div className="payroll-salary-field">
          <label htmlFor="assign-faculty">Employee *</label>
          <select id="assign-faculty" name="facultyId" value={draft.facultyId} onChange={onChange} disabled={Boolean(draft.assignmentId)} required>
            <option value="" disabled>Select employee</option>
            {members.map(member => {
              const id = member.facultyId || member.id
              const name = member.fullName || member.facultyName
              const code = member.facultyCode || member.employeeId
              return <option key={id} value={id}>{name && code ? `${name} (${code})` : name || code || id}</option>
            })}
          </select>
        </div>
        <div className="payroll-salary-field">
          <label htmlFor="assign-structure">Apply Template (Optional)</label>
          <select id="assign-structure" name="structureId" value={draft.structureId} onChange={onPickStructure}>
            <option value="">Custom / Manual Breakdown</option>
            {structures.map(s => (
              <option key={s.structureId} value={String(s.structureId)}>
                {s.structureName} ({amount(s.netSalary)})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="payroll-component-section">
        <h4>Earnings (INR)</h4>
        <div className="payroll-component-grid payroll-component-grid--3">
          {EARNING_COMPONENTS.map(({ key, label }) => (
            <div className="payroll-salary-field" key={key}>
              <label htmlFor={`assign-${key}`}>{label}</label>
              <input id={`assign-${key}`} name={key} type="number" min="0" step="0.01" value={draft[key]} onChange={onChange} />
            </div>
          ))}
        </div>
      </div>

      <div className="payroll-component-section">
        <h4>Deductions (INR)</h4>
        <div className="payroll-component-grid payroll-component-grid--3">
          {DEDUCTION_COMPONENTS.map(({ key, label }) => (
            <div className="payroll-salary-field" key={key}>
              <label htmlFor={`assign-${key}`}>{label}</label>
              <input id={`assign-${key}`} name={key} type="number" min="0" step="0.01" value={draft[key]} onChange={onChange} />
            </div>
          ))}
        </div>
      </div>

      <div className="payroll-component-section">
        <h4>Bank &amp; Statutory Details (Optional)</h4>
        <div className="payroll-component-grid payroll-component-grid--3">
          <div className="payroll-salary-field">
            <label htmlFor="assign-bank">Bank Name</label>
            <input id="assign-bank" name="bankName" type="text" value={draft.bankName} onChange={onChange} />
          </div>
          <div className="payroll-salary-field">
            <label htmlFor="assign-acct">Account Number</label>
            <input id="assign-acct" name="bankAccountNo" type="text" value={draft.bankAccountNo} onChange={onChange} />
          </div>
          <div className="payroll-salary-field">
            <label htmlFor="assign-ifsc">IFSC Code</label>
            <input id="assign-ifsc" name="ifscCode" type="text" value={draft.ifscCode} onChange={onChange} />
          </div>
          <div className="payroll-salary-field">
            <label htmlFor="assign-pan">PAN Number</label>
            <input id="assign-pan" name="panNumber" type="text" value={draft.panNumber} onChange={onChange} />
          </div>
          <div className="payroll-salary-field">
            <label htmlFor="assign-uan">UAN Number</label>
            <input id="assign-uan" name="uanNumber" type="text" value={draft.uanNumber} onChange={onChange} />
          </div>
          <div className="payroll-salary-field">
            <label htmlFor="assign-status">Status</label>
            <select id="assign-status" name="status" value={draft.status} onChange={onChange}>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>
      </div>

      <div className="payroll-salary-preview">
        <div>
          <label>Net Take-Home</label>
          <span>Gross {amount(gross)} − Deductions {amount(deductions)}</span>
        </div>
        <output>{amount(net)}</output>
      </div>
      {deductions > gross && <p className="payroll-salary-message payroll-salary-message--error" role="alert">Deductions cannot exceed gross salary.</p>}
      {error && <p className="payroll-salary-message payroll-salary-message--error" role="alert"><FiAlertCircle aria-hidden="true" />{error}</p>}
    </form>
  </ViewDialog>
}

function PayrollDetailFields({ fields }) {
  return <dl className="payroll-detail-fields">
    {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{display(value)}</dd></div>)}
  </dl>
}

const paymentReferenceLimit = 120

function PayrollPaymentDialog({ record, monthLabel, busy, error, onConfirm, onRefresh, onClose }) {
  const referenceRef = useRef(null)
  const [reference, setReference] = useState('')
  const paymentReference = reference.trim()
  const needsRefresh = Boolean(error?.needsRefresh)
  const employeeDetails = [record.employeeId, record.department].filter(Boolean).join(' · ')

  const submit = event => {
    event.preventDefault()
    if (!busy && !needsRefresh && paymentReference && paymentReference.length <= paymentReferenceLimit) {
      onConfirm(paymentReference)
    }
  }

  return <ViewDialog title="Confirm payroll payment" subtitle={monthLabel} icon={FiCreditCard}
    className="payroll-payment-dialog" maxWidth="560px" descriptionId="payroll-payment-instructions"
    initialFocusRef={referenceRef} onClose={onClose} busy={busy} showExport={false}
    footerContent={<div className="payroll-salary-actions">
      <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={onClose}>Cancel</button>
      {needsRefresh ? (
        <button type="button" className="erp-btn erp-btn--primary" onClick={onRefresh}><FiRotateCcw aria-hidden="true" /> Refresh payroll</button>
      ) : (
        <button type="submit" form="payroll-payment-form" className="erp-btn erp-btn--primary"
          disabled={busy || !paymentReference || paymentReference.length > paymentReferenceLimit}>
          {!busy && <FiCheck aria-hidden="true" />}{busy ? 'Confirming…' : 'Confirm payment'}
        </button>
      )}
    </div>}>
    <section className="payroll-payment-summary" aria-label="Payment details">
      <div><h3>{display(record.fullName)}</h3>{employeeDetails && <p>{employeeDetails}</p>}</div>
      <PayrollDetailFields fields={[['Net salary', amount(record.netSalary)]]} />
    </section>
    <form id="payroll-payment-form" className="payroll-salary-form" onSubmit={submit} aria-busy={busy}>
      <div className="payroll-salary-field">
        <label htmlFor="payroll-payment-reference">Payment reference</label>
        <input id="payroll-payment-reference" ref={referenceRef} type="text" required autoComplete="off" spellCheck={false}
          maxLength={paymentReferenceLimit} value={reference} onChange={event => setReference(event.target.value)}
          readOnly={busy || needsRefresh} aria-describedby="payroll-payment-instructions" />
        <p id="payroll-payment-instructions">Enter the bank or transaction reference for this completed payment.</p>
      </div>
      {error && <p className="payroll-salary-message payroll-salary-message--error" role="alert"><FiAlertCircle aria-hidden="true" />{error.message}</p>}
    </form>
  </ViewDialog>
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
  const componentBreakdown = [
    ['Basic Pay', record.basicSalary],
    ['HRA', record.hra],
    ['DA', record.da],
    ['Conveyance', record.conveyanceAllowance],
    ['Medical', record.medicalAllowance],
    ['Other Allowances', record.otherAllowances],
    ['Provident Fund', record.pf],
    ['Professional Tax', record.professionalTax],
    ['TDS', record.tds],
    ['ESI', record.esi],
    ['Other Deductions', record.otherDeductions],
  ].filter(([, value]) => value != null && Number(value) > 0)

  const print = () => {
    const sections = [
      { title: 'Employee and payroll period', rows: [['Employee', record.fullName], ...employment, ['Status', record.status], ...attendance] },
      { title: 'Salary breakdown', rows: [...amounts, ...componentBreakdown.map(([l, v]) => [l, amount(v)])] },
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
      {componentBreakdown.length > 0 && (
        <div className="payroll-detail-components">
          <PayrollDetailFields fields={componentBreakdown.map(([label, val]) => [label, amount(val)])} />
        </div>
      )}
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

function InteractivePayslipModal({ record, collegeName, collegeAddress, month, busy, onDownload, onSendEmail, onClose }) {
  const payrollMonth = record.payrollMonth || month
  const monthDate = new Date(`${payrollMonth}-01T00:00:00`)
  const period = Number.isFinite(monthDate.getTime()) ? monthFormat.format(monthDate) : payrollMonth
  const payDate = new Date(`${String(record.scheduledPayday || record.payDate || '').slice(0, 10)}T00:00:00Z`)
  const basicPayDisplay = num(record.basicSalary) || (num(record.hra) + num(record.da) + num(record.conveyanceAllowance) + num(record.medicalAllowance) + num(record.otherAllowances) === 0 ? num(record.grossSalary) : 0)
  const itemizedEarnings = basicPayDisplay + num(record.hra) + num(record.da) + num(record.conveyanceAllowance) + num(record.medicalAllowance) + num(record.otherAllowances)
  const otherAllowancesDisplay = num(record.otherAllowances) + Math.max(0, num(record.grossSalary) - itemizedEarnings)
  const itemizedDeductions = num(record.pf) + num(record.professionalTax) + num(record.tds) + num(record.esi) + num(record.otherDeductions)
  const otherDeductionsDisplay = num(record.otherDeductions) + Math.max(0, num(record.deductions) - itemizedDeductions)

  return (
    <ViewDialog
      title={`Payslip Preview — ${display(record.fullName)} (${display(record.employeeId)})`}
      subtitle={period}
      icon={FiFileText}
      className="payroll-payslip-modal"
      maxWidth="780px"
      onClose={onClose}
      busy={busy}
      showExport={false}
      footerContent={
        <div className="payroll-salary-actions">
          {statusKey(record) === 'paid' && facultyPayrollApi.sendEmail && (
            <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => onSendEmail(record)}>
              <FiMail aria-hidden="true" /> Email Payslip
            </button>
          )}
          {statusKey(record) === 'paid' && (
            <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => onDownload(record)}>
              <FiDownload aria-hidden="true" /> Download PDF
            </button>
          )}
          <button type="button" className="erp-btn erp-btn--primary" onClick={() => window.print()}>
            <FiPrinter aria-hidden="true" /> Print / Save PDF
          </button>
        </div>
      }
    >
      <div className="payslip-paper">
        <div className="payslip-paper__header">
          <h2>{(record.collegeName || collegeName || 'COLLEGE / INSTITUTION').toUpperCase()}</h2>
          {(record.collegeAddress || collegeAddress) && <p>{record.collegeAddress || collegeAddress}</p>}
          <p className="payslip-paper__period">Salary Payslip for the Month of {period}</p>
        </div>

        <div className="payslip-meta-grid">
          <div className="payslip-meta-item"><span>Employee ID:</span><strong>{display(record.employeeId)}</strong></div>
          <div className="payslip-meta-item"><span>Staff Name:</span><strong>{display(record.fullName)}</strong></div>
          <div className="payslip-meta-item"><span>Department:</span><strong>{display(record.department)}</strong></div>
          <div className="payslip-meta-item"><span>Designation:</span><strong>{display(record.designation)}</strong></div>
          <div className="payslip-meta-item"><span>Pay Date:</span><strong>{Number.isFinite(payDate.getTime()) ? dateFormat.format(payDate) : '—'}</strong></div>
          <div className="payslip-meta-item"><span>Payment Ref:</span><strong>{record.paymentReference || '—'}</strong></div>
          <div className="payslip-meta-item"><span>Bank / Account:</span><strong>{record.bankName ? `${record.bankName} (${record.bankAccountNo || '—'})` : '—'}</strong></div>
          <div className="payslip-meta-item"><span>Status:</span><StatusBadge value={display(record.status)} /></div>
        </div>

        <div className="payslip-tables-grid">
          <div className="payslip-section">
            <h4>EARNINGS</h4>
            <table className="payslip-table">
              <tbody>
                <tr><td>Basic Pay</td><td>{amount(basicPayDisplay)}</td></tr>
                <tr><td>House Rent Allowance (HRA)</td><td>{amount(record.hra ?? 0)}</td></tr>
                <tr><td>Dearness Allowance (DA)</td><td>{amount(record.da ?? 0)}</td></tr>
                <tr><td>Conveyance Allowance</td><td>{amount(record.conveyanceAllowance ?? 0)}</td></tr>
                <tr><td>Medical Allowance</td><td>{amount(record.medicalAllowance ?? 0)}</td></tr>
                <tr><td>Other Allowances</td><td>{amount(otherAllowancesDisplay)}</td></tr>
                <tr className="subtotal"><td>Total Gross Earnings</td><td>{amount(record.grossSalary)}</td></tr>
              </tbody>
            </table>
          </div>

          <div className="payslip-section">
            <h4>DEDUCTIONS</h4>
            <table className="payslip-table">
              <tbody>
                <tr><td>Provident Fund (PF)</td><td>{amount(record.pf ?? 0)}</td></tr>
                <tr><td>Professional Tax (PT)</td><td>{amount(record.professionalTax ?? 0)}</td></tr>
                <tr><td>TDS (Income Tax)</td><td>{amount(record.tds ?? 0)}</td></tr>
                <tr><td>ESI</td><td>{amount(record.esi ?? 0)}</td></tr>
                <tr><td>Other Deductions</td><td>{amount(otherDeductionsDisplay)}</td></tr>
                <tr className="subtotal"><td>Total Deductions</td><td>{amount(record.deductions)}</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="payslip-net-box">
          <div>
            <span>Net Take-Home Salary</span>
            <strong>{amount(record.netSalary)}</strong>
          </div>
          <div className="payslip-net-note">
            <div>This is a computer-generated salary slip.</div>
            <div>Authorized Signature &amp; Seal</div>
          </div>
        </div>
      </div>
    </ViewDialog>
  )
}

export default function PayrollWorkspace() {
  const { selectedCollegeId, selectedCollege, scopeRecords, activeDepartments = [] } = useAcademic(), { canAction } = useScreenAccess()
  const collegeName = selectedCollege?.collegeName || selectedCollege?.name || ''
  const collegeAddress = [selectedCollege?.addressLine1, selectedCollege?.city, selectedCollege?.state].filter(Boolean).join(', ')
  const [tab, setTab] = useState('Salary Records'), [month, setMonth] = useState(monthNow)
  const [records, setRecords] = useState([]), [structures, setStructures] = useState([]), [assignments, setAssignments] = useState([])
  const [revisions, setRevisions] = useState([]), [bonuses, setBonuses] = useState([]), [advances, setAdvances] = useState([]), [summaryData, setSummaryData] = useState(null)
  const [loading, setLoading] = useState(false), [error, setError] = useState('')
  const [loadedScope, setLoadedScope] = useState('')
  const [members, setMembers] = useState([]), [salary, setSalary] = useState(null), [salaryError, setSalaryError] = useState('')
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)
  const [releaseHoldTarget, setReleaseHoldTarget] = useState(null)
  const [structureModal, setStructureModal] = useState(null), [structureError, setStructureError] = useState('')
  const [deleteStructureTarget, setDeleteStructureTarget] = useState(null)
  const [assignmentModal, setAssignmentModal] = useState(null), [assignmentError, setAssignmentError] = useState('')
  const [revisionModal, setRevisionModal] = useState(null), [revisionError, setRevisionError] = useState('')
  const [bonusModal, setBonusModal] = useState(null), [bonusError, setBonusError] = useState('')
  const [advanceModal, setAdvanceModal] = useState(null), [advanceError, setAdvanceError] = useState('')
  const [query, setQuery] = useState(''), [filters, setFilters] = useState(emptyFilters), [page, setPage] = useState(1)
  const [selected, setSelected] = useState(null), [viewingPayslip, setViewingPayslip] = useState(null), [hold, setHold] = useState(null), [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [notice, setNotice] = useState('')
  const [holdError, setHoldError] = useState('')
  const [approvingId, setApprovingId] = useState(null)
  const [approvalError, setApprovalError] = useState('')
  const [payment, setPayment] = useState(null)
  const [paymentError, setPaymentError] = useState(null)
  const [selectedPayrollIds, setSelectedPayrollIds] = useState([])
  const generation = useRef(0), lock = useRef(false)
  // Read-only payroll users need no access to the broader faculty directory.
  const payrollOnly = canAction('/faculty/payroll', 'view') && !canAction('/faculty', 'view') &&
    !canAction('/faculty/payroll', 'create') && !canAction('/faculty/payroll', 'edit')
  const scope = JSON.stringify([selectedCollegeId, month, tab, payrollOnly])
  const scopedRecords = loadedScope === scope ? records : noRecords
  const directoryLoading = Boolean(selectedCollegeId) && (loadedScope !== scope || loading)
  const directoryError = loadedScope === scope ? error : ''
  const ready = Boolean(selectedCollegeId && !directoryLoading && !directoryError)
  const isSalary = tab === 'Salary Records'
  const isProcessing = tab === 'Payroll Processing'
  const isPayslips = tab === 'Payslips'
  const isStructures = tab === 'Salary Structures'
  const isAssignments = tab === 'Salary Assignments'
  const isRevisions = tab === 'Salary Revisions'
  const isBonuses = tab === 'Bonuses'
  const isAdvances = tab === 'Salary Advances'
  const isSummaryTab = tab === 'Monthly Summary'
  const isExtraTab = isStructures || isAssignments || isRevisions || isBonuses || isAdvances || isSummaryTab
  const canHold = canAction('/faculty/payroll', 'edit')
  const canCreate = canAction('/faculty/payroll', 'create')
  const creatingSalary = canCreate && isSalary && salary && salary.collegeId === selectedCollegeId && salary.payrollMonth === month
  const confirmingPayment = canHold && ready && isProcessing && payment?.scope === scope
  const clearFilters = useCallback(() => { setQuery(''); setFilters(emptyFilters); setPage(1); setSelectedPayrollIds([]) }, [])
  useEffect(() => { clearFilters() }, [selectedCollegeId, tab, month, clearFilters])

  const load = useCallback(async () => {
    const version = ++generation.current
    setLoadedScope(scope); setError(''); setApprovalError(''); setRecords([]); setMembers([]); setSelected(null); setPayment(null); setLoading(true)
    try {
      if (!selectedCollegeId) return
      if (isStructures) {
        const structRows = await facultyPayrollApi.getSalaryStructures({ collegeId: selectedCollegeId })
        if (version !== generation.current) return
        setStructures(structRows)
        return
      }
      if (isAssignments) {
        const [assignRows, structRows, faculty] = await Promise.all([
          facultyPayrollApi.getSalaryAssignments({ collegeId: selectedCollegeId }),
          facultyPayrollApi.getSalaryStructures({ collegeId: selectedCollegeId }),
          facultyService.list(),
        ])
        if (version !== generation.current) return
        setAssignments(assignRows)
        setStructures(structRows)
        setMembers(scopeRecords(faculty).filter(isRecordActive))
        return
      }
      if (isRevisions) {
        const [revRows, faculty, assignRows, payrollRows] = await Promise.all([
          facultyPayrollApi.getRevisions({ collegeId: selectedCollegeId }),
          facultyService.list(),
          facultyPayrollApi.getSalaryAssignments ? facultyPayrollApi.getSalaryAssignments({ collegeId: selectedCollegeId }) : Promise.resolve([]),
          facultyPayrollApi.getAll ? facultyPayrollApi.getAll({ month, collegeId: selectedCollegeId }) : Promise.resolve([]),
        ])
        if (version !== generation.current) return
        setRevisions(revRows)
        setAssignments(assignRows || [])
        setMembers(scopeRecords(faculty).filter(isRecordActive))
        setRecords((payrollRows || []).filter(r => r.payrollId != null))
        return
      }
      if (isBonuses) {
        const [bonusRows, faculty, payrollRows] = await Promise.all([
          facultyPayrollApi.getBonuses({ collegeId: selectedCollegeId, month }),
          facultyService.list(),
          facultyPayrollApi.getAll ? facultyPayrollApi.getAll({ month, collegeId: selectedCollegeId }) : Promise.resolve([]),
        ])
        if (version !== generation.current) return
        setBonuses(bonusRows)
        setMembers(scopeRecords(faculty).filter(isRecordActive))
        setRecords((payrollRows || []).filter(r => r.payrollId != null))
        return
      }
      if (isAdvances) {
        const [advRows, faculty, payrollRows] = await Promise.all([
          facultyPayrollApi.getAdvances({ collegeId: selectedCollegeId }),
          facultyService.list(),
          facultyPayrollApi.getAll ? facultyPayrollApi.getAll({ month, collegeId: selectedCollegeId }) : Promise.resolve([]),
        ])
        if (version !== generation.current) return
        setAdvances(advRows)
        setMembers(scopeRecords(faculty).filter(isRecordActive))
        setRecords((payrollRows || []).filter(r => r.payrollId != null))
        return
      }
      if (isSummaryTab) {
        const [summaryRes, payrollRows] = await Promise.all([
          facultyPayrollApi.getSummary({ collegeId: selectedCollegeId, month }),
          facultyPayrollApi.getAll ? facultyPayrollApi.getAll({ month, collegeId: selectedCollegeId }) : Promise.resolve([]),
        ])
        if (version !== generation.current) return
        setSummaryData(summaryRes)
        setRecords((payrollRows || []).filter(r => r.payrollId != null))
        return
      }

      const fetchRows = tab === 'Salary Records'
        ? facultyPayrollApi.getSalaryRecords
        : tab === 'Payslips' && facultyPayrollApi.getPayslips
          ? (async p => (await facultyPayrollApi.getPayslips(p)) ?? (await facultyPayrollApi.getAll(p)))
          : facultyPayrollApi.getAll
      const [rows, faculty] = await Promise.all([
        fetchRows({
          month,
          collegeId: selectedCollegeId,
          ...(tab === 'Payslips' ? { management: true } : {})
        }),
        payrollOnly ? [] : facultyService.list()
      ])

      const scopedMembers = scopeRecords(faculty)
      const scoped = payrollOnly
        ? scopeRecords(rows.filter(row => String(row.collegeId) === String(selectedCollegeId)))
        : rows.filter(row => scopedMembers.some(member => row.facultyId != null ? String(member.facultyId || member.id) === String(row.facultyId) : row.employeeId && String(member.facultyCode || member.employeeId) === String(row.employeeId)))
      if (version !== generation.current) return
      setMembers(scopedMembers.filter(isRecordActive))
      setRecords(scoped
        .filter(row => !isProcessing || row.payrollId != null)
        .filter(row => tab !== 'Payslips' || payslipReleased(row))
        .map(row => ({ ...row, payrollRecordId: isProcessing ? row.payrollId : row.payrollId ?? row.id })))
    } catch (failure) { if (version === generation.current) setError(payrollErrorText(failure, 'Payroll could not be loaded. Please check the backend connection and payroll migrations.')) }
    finally { if (version === generation.current) setLoading(false) }
  }, [scope, payrollOnly, selectedCollegeId, scopeRecords, month, tab, isProcessing, isStructures, isAssignments, isRevisions, isBonuses, isAdvances, isSummaryTab])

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

  const filteredStructures = useMemo(() => {
    if (!term) return structures
    return structures.filter(s => [s.structureName, s.staffType, s.department, s.designation].join(' ').toLowerCase().includes(term))
  }, [structures, term])

  const filteredAssignments = useMemo(() => {
    if (!term) return assignments
    return assignments.filter(a => [a.fullName, a.employeeId, a.department, a.structureName].join(' ').toLowerCase().includes(term))
  }, [assignments, term])

  const filteredRevisions = useMemo(() => {
    if (!term) return revisions
    return revisions.filter(r => [r.fullName, r.employeeId, r.department, r.reason, r.status].join(' ').toLowerCase().includes(term))
  }, [revisions, term])

  const filteredBonuses = useMemo(() => {
    if (!term) return bonuses
    return bonuses.filter(b => [b.fullName, b.employeeId, b.department, b.bonusType, b.reason, b.status].join(' ').toLowerCase().includes(term))
  }, [bonuses, term])

  const filteredAdvances = useMemo(() => {
    if (!term) return advances
    return advances.filter(a => [a.fullName, a.employeeId, a.department, a.advanceType, a.reason, a.status].join(' ').toLowerCase().includes(term))
  }, [advances, term])

  const filteredSummary = useMemo(() => {
    if (!term) return summaryData
    const matching = scopedRecords.filter(r => [r.fullName, r.employeeId, r.department, r.status].join(' ').toLowerCase().includes(term))
    const totalGross = matching.reduce((s, r) => s + num(r.grossSalary), 0)
    const totalDeductions = matching.reduce((s, r) => s + num(r.deductions), 0)
    const totalNet = matching.reduce((s, r) => s + num(r.netSalary), 0)
    const deptMap = new Map()
    const statusMap = new Map()
    for (const r of matching) {
      const dept = r.department || 'General'
      const dEntry = deptMap.get(dept) || { department: dept, count: 0, gross: 0, deductions: 0, net: 0 }
      dEntry.count += 1; dEntry.gross += num(r.grossSalary); dEntry.deductions += num(r.deductions); dEntry.net += num(r.netSalary)
      deptMap.set(dept, dEntry)
      const st = r.status || 'Unknown'
      const sEntry = statusMap.get(st) || { status: st, count: 0, net: 0 }
      sEntry.count += 1; sEntry.net += num(r.netSalary)
      statusMap.set(st, sEntry)
    }
    return {
      totalCount: matching.length,
      totalGross,
      totalDeductions,
      totalNet,
      byDepartment: [...deptMap.values()].sort((a, b) => b.net - a.net),
      byStatus: [...statusMap.values()],
    }
  }, [summaryData, scopedRecords, term])

  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages)
  const fallbackOptions = {
    type: ['Teaching', 'Non-Teaching'],
    department: selectedCollegeId ? [...new Set(activeDepartments.map(row => row.departmentName || row.name).filter(Boolean))].sort((a, b) => a.localeCompare(b)) : [],
    status: isPayslips ? ['Paid'] : ['Draft', 'Processed', 'Paid', 'Hold'],
  }
  const noMatches = hasFilters && scopedRecords.length > 0
  const monthLabel = monthFormat.format(new Date(`${month}-01T00:00:00`))
  const summary = isPayslips ? [{ label: 'Released', value: ready ? scopedRecords.length : '—' }]
    : isStructures ? [{ label: 'Structures', value: ready ? structures.length : '—' }]
      : isAssignments ? [
          { label: 'Employees', value: ready ? assignments.length : '—' },
          { label: 'Assigned', value: ready ? assignments.filter(a => a.assignmentId).length : '—', tone: 'completed' },
        ]
        : [
            { label: 'Records', value: ready ? scopedRecords.length : '—' },
            { label: 'Paid', value: ready ? scopedRecords.filter(row => statusKey(row) === 'paid').length : '—', tone: 'completed' },
            { label: 'On hold', value: ready ? scopedRecords.filter(row => statusKey(row) === 'hold').length : '—', tone: 'warning' },
          ]

  const openSalary = (row = null) => {
    setSalaryError('')
    setSalary(row ? {
      payrollId: row.payrollRecordId || row.payrollId,
      revisionNo: row.revisionNo,
      collegeId: selectedCollegeId,
      payrollMonth: month,
      facultyId: String(row.facultyId || ''),
      grossSalary: String(row.grossSalary ?? ''),
      deductions: String(row.deductions ?? 0),
      payDate: String(row.payDate || '').slice(0, 10),
    } : { collegeId: selectedCollegeId, payrollMonth: month, facultyId: '', grossSalary: '', deductions: '0', payDate: '' })
  }
  const changeSalary = event => {
    const { name, value } = event.target
    setSalary(current => ({ ...current, [name]: value }))
  }
  const saveSalary = async () => {
    if (!creatingSalary || lock.current) return
    const facultyId = Number(salary.facultyId)
    const grossSalary = Number(salary.grossSalary)
    const deductions = Number(salary.deductions)
    lock.current = true
    setBusy(true)
    setSalaryError('')
    const version = generation.current
    try {
      const payload = { ...salary, collegeId: Number(salary.collegeId), facultyId, grossSalary, deductions }
      if (salary.payrollId && facultyPayrollApi.updateSalary) {
        await facultyPayrollApi.updateSalary(salary.payrollId, payload)
        setSalary(null)
        if (version !== generation.current) return
        setNotice('Salary record updated.')
      } else {
        await facultyPayrollApi.createSalary(payload)
        setSalary(null)
        if (version !== generation.current) return
        setNotice('Salary record created.')
      }
      clearFilters()
      await load()
    } catch (failure) {
      if (version === generation.current) setSalaryError(failure.message || 'Salary record could not be saved.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  const bulkGenerateMonth = async () => {
    if (!canCreate || !selectedCollegeId || lock.current || !facultyPayrollApi.generateBulk) return
    lock.current = true; setBusy(true); setApprovalError(''); setBulkConfirmOpen(false)
    try {
      const result = await facultyPayrollApi.generateBulk({ collegeId: Number(selectedCollegeId), payrollMonth: month })
      const created = result?.created ?? result?.data?.created
      const skipped = result?.skipped ?? result?.data?.skipped ?? 0
      setNotice(created != null
        ? `Generated ${created} payroll record(s)${skipped > 0 ? ` (${skipped} already existed for ${monthLabel}).` : ` for ${monthLabel}.`}`
        : result?.message || `Generated monthly payroll for ${monthLabel}.`)
      await load()
    } catch (failure) {
      setApprovalError(failure.message || 'Bulk payroll generation failed.')
    } finally {
      lock.current = false; setBusy(false)
    }
  }

  const saveStructure = async () => {
    if (!structureModal || lock.current) return
    lock.current = true; setBusy(true); setStructureError('')
    try {
      const payload = {
        collegeId: Number(selectedCollegeId),
        structureName: structureModal.structureName.trim(),
        staffType: structureModal.staffType,
        department: structureModal.department?.trim() || null,
        designation: structureModal.designation?.trim() || null,
        basicPay: num(structureModal.basicPay),
        hra: num(structureModal.hra),
        da: num(structureModal.da),
        conveyanceAllowance: num(structureModal.conveyanceAllowance),
        medicalAllowance: num(structureModal.medicalAllowance),
        otherAllowance: num(structureModal.otherAllowance),
        pf: num(structureModal.pf),
        professionalTax: num(structureModal.professionalTax),
        tds: num(structureModal.tds),
        esi: num(structureModal.esi),
        otherDeductions: num(structureModal.otherDeductions),
        isActive: structureModal.isActive !== false,
      }
      if (structureModal.structureId) {
        await facultyPayrollApi.updateSalaryStructure(structureModal.structureId, payload)
        setNotice('Salary structure updated.')
      } else {
        await facultyPayrollApi.createSalaryStructure(payload)
        setNotice('Salary structure created.')
      }
      setStructureModal(null)
      await load()
    } catch (failure) {
      setStructureError(failure.message || 'Salary structure could not be saved.')
    } finally {
      lock.current = false; setBusy(false)
    }
  }

  const removeStructure = async row => {
    if (!canCreate || !row?.structureId || lock.current) return
    lock.current = true; setBusy(true)
    try {
      await facultyPayrollApi.deleteSalaryStructure(row.structureId)
      setDeleteStructureTarget(null)
      setNotice('Salary structure deleted.')
      await load()
    } catch (failure) {
      setApprovalError(failure.message || 'Could not delete structure.')
    } finally {
      lock.current = false; setBusy(false)
    }
  }

  const pickAssignmentStructure = event => {
    const id = event.target.value
    const found = structures.find(s => String(s.structureId) === id)
    setAssignmentModal(curr => ({
      ...curr,
      structureId: id,
      ...(found ? {
        basicPay: String(found.basicPay ?? 0),
        hra: String(found.hra ?? 0),
        da: String(found.da ?? 0),
        conveyanceAllowance: String(found.conveyanceAllowance ?? 0),
        medicalAllowance: String(found.medicalAllowance ?? 0),
        otherAllowance: String(found.otherAllowance ?? 0),
        pf: String(found.pf ?? 0),
        professionalTax: String(found.professionalTax ?? 0),
        tds: String(found.tds ?? 0),
        esi: String(found.esi ?? 0),
        otherDeductions: String(found.otherDeductions ?? 0),
      } : {}),
    }))
  }

  const openAssignment = async row => {
    setAssignmentError('')
    const draft = emptyAssignmentDraft(selectedCollegeId, row)
    setAssignmentModal(draft)
    try {
      const profileResponse = await facultyProfileApi.get(row?.facultyId)
      const profile = profileResponse?.data || profileResponse || {}
      setAssignmentModal(current => current ? ({
        ...current,
        bankName: current.bankName || profile.bankName || '',
        bankAccountNo: current.bankAccountNo || profile.bankAccountNumber || '',
        ifscCode: current.ifscCode || profile.ifscCode || '',
        panNumber: current.panNumber || profile.panNumber || '',
        uanNumber: current.uanNumber || profile.uanNumber || '',
      }) : current)
    } catch {
      // Keep the assignment dialog usable when the optional profile endpoint is unavailable.
    }
  }

  const saveAssignment = async () => {
    if (!assignmentModal || lock.current) return
    lock.current = true; setBusy(true); setAssignmentError('')
    try {
      await facultyPayrollApi.saveSalaryAssignment({
        collegeId: Number(selectedCollegeId),
        facultyId: Number(assignmentModal.facultyId),
        structureId: assignmentModal.structureId ? Number(assignmentModal.structureId) : null,
        basicPay: num(assignmentModal.basicPay),
        hra: num(assignmentModal.hra),
        da: num(assignmentModal.da),
        conveyanceAllowance: num(assignmentModal.conveyanceAllowance),
        medicalAllowance: num(assignmentModal.medicalAllowance),
        otherAllowance: num(assignmentModal.otherAllowance),
        pf: num(assignmentModal.pf),
        professionalTax: num(assignmentModal.professionalTax),
        tds: num(assignmentModal.tds),
        esi: num(assignmentModal.esi),
        otherDeductions: num(assignmentModal.otherDeductions),
        bankName: assignmentModal.bankName?.trim() || null,
        bankAccountNo: assignmentModal.bankAccountNo?.trim() || null,
        ifscCode: assignmentModal.ifscCode?.trim() || null,
        panNumber: assignmentModal.panNumber?.trim() || null,
        uanNumber: assignmentModal.uanNumber?.trim() || null,
        status: assignmentModal.status,
      })
      setAssignmentModal(null)
      setNotice('Salary assignment saved.')
      await load()
    } catch (failure) {
      setAssignmentError(failure.message || 'Salary assignment could not be saved.')
    } finally {
      lock.current = false; setBusy(false)
    }
  }

  const toggleAssignmentStatus = async row => {
    if (!row.assignmentId || lock.current) return
    const nextStatus = row.status === 'Active' ? 'Inactive' : 'Active'
    lock.current = true; setBusy(true)
    try {
      await facultyPayrollApi.updateSalaryAssignmentStatus(row.assignmentId, nextStatus)
      setNotice(`Assignment marked ${nextStatus}.`)
      await load()
    } catch (failure) {
      setApprovalError(failure.message || 'Could not update assignment status.')
    } finally {
      lock.current = false; setBusy(false)
    }
  }

  const saveHold = async event => {
    event.preventDefault()
    if (!canHold || lock.current || !hold?.payrollRecordId || !reason.trim()) return
    lock.current = true; setBusy(true); setHoldError('')
    const version = generation.current
    try {
      await (hold.revisionNo
        ? facultyPayrollApi.hold(hold.payrollRecordId, reason.trim(), hold.revisionNo)
        : facultyPayrollApi.hold(hold.payrollRecordId, reason.trim()))
      setHold(null)
      if (version !== generation.current) return
      setNotice('Payroll placed on hold.')
      await load()
    } catch (failure) {
      if (version === generation.current) setHoldError(failure.message || 'Payroll hold failed.')
    }
    finally { lock.current = false; setBusy(false) }
  }

  const releaseHold = async row => {
    if (!canHold || !ready || !isProcessing || statusKey(row) !== 'hold' || !row.payrollRecordId || lock.current) return
    const revisionNo = Number(row.revisionNo)
    if (!Number.isInteger(revisionNo) || revisionNo < 1) {
      setApprovalError('Refresh payroll to load the record revision before releasing hold.')
      return
    }
    lock.current = true; setBusy(true); setApprovalError('')
    try {
      await facultyPayrollApi.releaseHold(row.payrollRecordId, revisionNo)
      setNotice('Payroll hold released.')
      await load()
    } catch (failure) {
      setApprovalError(failure.message || 'Could not release payroll hold.')
    } finally {
      lock.current = false; setBusy(false)
    }
  }

  const approvePayroll = async row => {
    if (!canHold || !ready || !isProcessing || statusKey(row) !== 'draft' || !row.payrollRecordId || lock.current) return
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
      await load()
    } catch (failure) {
      if (version === generation.current) setApprovalError(failure.message || 'Payroll approval failed.')
    } finally {
      lock.current = false
      setApprovingId(null)
      setBusy(false)
    }
  }

  const openPayment = row => {
    if (!canHold || !ready || !isProcessing || statusKey(row) !== 'processed' || !row.payrollRecordId || lock.current) return
    const revisionNo = Number(row.revisionNo)
    if (!Number.isInteger(revisionNo) || revisionNo < 1) {
      setApprovalError('Refresh payroll to load the record revision before confirming payment.')
      return
    }
    setApprovalError('')
    setPaymentError(null)
    setPayment({ row, revisionNo, scope, version: generation.current })
  }

  const confirmPayment = async reference => {
    if (!confirmingPayment || lock.current || paymentError?.needsRefresh) return
    const { row, revisionNo, version } = payment
    if (version !== generation.current) return
    lock.current = true
    setBusy(true)
    setPaymentError(null)
    try {
      const paid = await facultyPayrollApi.confirmPayment(row.payrollRecordId, revisionNo, reference)
      if (version !== generation.current) return
      if (statusKey(paid) !== 'paid') {
        setPaymentError({ message: 'The server could not confirm payment. Refresh payroll to check the current status.', needsRefresh: true })
        return
      }
      setPayment(null)
      setNotice('Payment confirmed.')
      await load()
    } catch (failure) {
      if (version === generation.current) setPaymentError({
        message: failure.message || 'Payment confirmation failed.',
        needsRefresh: failure.status === 409,
      })
    } finally {
      lock.current = false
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

  const downloadPayslip = async row => {
    if (!row.payrollRecordId) return
    try {
      const downloader = facultyPayrollApi.downloadPayslip || facultyPayrollApi.downloadPdf
      const response = await downloader(row.payrollRecordId)
      const blob = new Blob([response instanceof Blob ? response : response?.blob instanceof Blob ? response.blob : response], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `payslip-${row.employeeId || row.payrollRecordId}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (failure) { setApprovalError(failure.message || 'Payslip download failed.') }
  }

  const sendPayslipEmail = async row => {
    if (!row.payrollRecordId || !facultyPayrollApi.sendEmail || lock.current) return
    lock.current = true; setBusy(true); setApprovalError('')
    try {
      const res = await facultyPayrollApi.sendEmail(row.payrollRecordId)
      setNotice(res?.message || `Payslip email sent to ${row.fullName}.`)
    } catch (failure) {
      setApprovalError(failure.message || 'Payslip email failed.')
    } finally {
      lock.current = false; setBusy(false)
    }
  }

  const saveRevision = async event => {
    event.preventDefault()
    if (!revisionModal || lock.current) return
    const prev = Number(revisionModal.previousGross)
    const next = Number(revisionModal.newGross)
    if (!revisionModal.facultyId) { setRevisionError('Select an employee.'); return }
    if (!Number.isFinite(prev) || prev < 0) { setRevisionError('Previous gross must be 0 or greater.'); return }
    if (!Number.isFinite(next) || next <= 0) { setRevisionError('Enter a valid new gross salary greater than 0.'); return }
    if (next === prev) { setRevisionError('New gross salary must differ from previous gross salary.'); return }
    if (!revisionModal.effectiveFrom) { setRevisionError('Select an effective date.'); return }
    lock.current = true; setBusy(true); setRevisionError('')
    try {
      await facultyPayrollApi.createRevision({
        collegeId: Number(selectedCollegeId),
        facultyId: Number(revisionModal.facultyId),
        previousGross: prev,
        newGross: next,
        effectiveFrom: revisionModal.effectiveFrom,
        reason: revisionModal.reason?.trim() || null,
      })
      setRevisionModal(null)
      setNotice('Salary revision created.')
      await load()
    } catch (failure) {
      setRevisionError(failure.message || 'Could not save salary revision.')
    } finally { lock.current = false; setBusy(false) }
  }

  const approveRevision = async row => {
    if (!row.revisionId || lock.current) return
    lock.current = true; setBusy(true); setApprovalError('')
    try {
      await facultyPayrollApi.approveRevision(row.revisionId)
      setNotice('Salary revision approved.')
      await load()
    } catch (failure) {
      setApprovalError(failure.message || 'Could not approve salary revision.')
    } finally { lock.current = false; setBusy(false) }
  }

  const rejectRevision = async row => {
    if (!row.revisionId || !facultyPayrollApi.rejectRevision || lock.current) return
    lock.current = true; setBusy(true); setApprovalError('')
    try {
      await facultyPayrollApi.rejectRevision(row.revisionId)
      setNotice('Salary revision rejected.')
      await load()
    } catch (failure) {
      setApprovalError(failure.message || 'Could not reject salary revision.')
    } finally { lock.current = false; setBusy(false) }
  }

  const saveBonus = async event => {
    event.preventDefault()
    if (!bonusModal || lock.current) return
    const amt = Number(bonusModal.amount)
    if (!bonusModal.facultyId) { setBonusError('Select an employee.'); return }
    if (!Number.isFinite(amt) || amt <= 0) { setBonusError('Enter a bonus amount greater than 0.'); return }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bonusModal.payrollMonth || '')) { setBonusError('Select a valid payroll month.'); return }
    lock.current = true; setBusy(true); setBonusError('')
    try {
      await facultyPayrollApi.createBonus({
        collegeId: Number(selectedCollegeId),
        facultyId: Number(bonusModal.facultyId),
        bonusType: bonusModal.bonusType,
        amount: amt,
        payrollMonth: bonusModal.payrollMonth,
        reason: bonusModal.reason?.trim() || null,
      })
      setBonusModal(null)
      setNotice('Bonus added.')
      await load()
    } catch (failure) {
      setBonusError(failure.message || 'Could not save bonus.')
    } finally { lock.current = false; setBusy(false) }
  }

  const approveBonus = async row => {
    if (!row.bonusId || lock.current) return
    lock.current = true; setBusy(true); setApprovalError('')
    try {
      await facultyPayrollApi.approveBonus(row.bonusId)
      setNotice('Bonus approved.')
      await load()
    } catch (failure) {
      setApprovalError(failure.message || 'Could not approve bonus.')
    } finally { lock.current = false; setBusy(false) }
  }

  const rejectBonus = async row => {
    if (!row.bonusId || !facultyPayrollApi.rejectBonus || lock.current) return
    lock.current = true; setBusy(true); setApprovalError('')
    try {
      await facultyPayrollApi.rejectBonus(row.bonusId)
      setNotice('Bonus rejected.')
      await load()
    } catch (failure) {
      setApprovalError(failure.message || 'Could not reject bonus.')
    } finally { lock.current = false; setBusy(false) }
  }

  const saveAdvance = async event => {
    event.preventDefault()
    if (!advanceModal || lock.current) return
    const amt = Number(advanceModal.amount)
    const inst = Number(advanceModal.installments)
    if (!advanceModal.facultyId) { setAdvanceError('Select an employee.'); return }
    if (!Number.isFinite(amt) || amt <= 0) { setAdvanceError('Enter an advance amount greater than 0.'); return }
    if (!Number.isInteger(inst) || inst < 1 || inst > 60) { setAdvanceError('Installments must be between 1 and 60 months.'); return }
    lock.current = true; setBusy(true); setAdvanceError('')
    try {
      await facultyPayrollApi.createAdvance({
        collegeId: Number(selectedCollegeId),
        facultyId: Number(advanceModal.facultyId),
        advanceType: advanceModal.advanceType,
        amount: amt,
        installments: inst,
        reason: advanceModal.reason?.trim() || null,
      })
      setAdvanceModal(null)
      setNotice('Salary advance request created.')
      await load()
    } catch (failure) {
      setAdvanceError(failure.message || 'Could not save salary advance.')
    } finally { lock.current = false; setBusy(false) }
  }

  const approveAdvance = async row => {
    if (!row.advanceId || lock.current) return
    lock.current = true; setBusy(true); setApprovalError('')
    try {
      await facultyPayrollApi.approveAdvance(row.advanceId)
      setNotice('Salary advance approved.')
      await load()
    } catch (failure) {
      setApprovalError(failure.message || 'Could not approve salary advance.')
    } finally { lock.current = false; setBusy(false) }
  }

  const rejectAdvance = async row => {
    if (!row.advanceId || !facultyPayrollApi.rejectAdvance || lock.current) return
    lock.current = true; setBusy(true); setApprovalError('')
    try {
      await facultyPayrollApi.rejectAdvance(row.advanceId)
      setNotice('Salary advance rejected.')
      await load()
    } catch (failure) {
      setApprovalError(failure.message || 'Could not reject salary advance.')
    } finally { lock.current = false; setBusy(false) }
  }

  return <DashboardLayout><main className="faculty-payroll">
    <PageHeader title="Faculty Payroll" compactSummary={summary} />
    <section className="payroll-directory" aria-labelledby="payroll-directory-title">
      <nav className="payroll-navigation" aria-label="Payroll sections">
        {tabs.map(({ label, icon: Icon }) => (
          <button key={label} type="button" aria-pressed={tab === label} onClick={() => changeTab(label)}>
            <Icon aria-hidden="true" />{label}
          </button>
        ))}
      </nav>
      <header className="payroll-directory-heading">
        <div>
          <h2 id="payroll-directory-title">{isProcessing ? 'Payroll Directory' : tab}</h2>
          <p className="payroll-directory-count" role="status">
            {isStructures ? `${filteredStructures.length} structure(s)`
              : isAssignments ? `${filteredAssignments.length} employee(s)`
                : isRevisions ? `${filteredRevisions.length} revision(s)`
                  : isBonuses ? `${filteredBonuses.length} bonus(es) · ${monthLabel}`
                    : isAdvances ? `${filteredAdvances.length} advance(s)`
                      : isSummaryTab ? `${monthLabel} · ${filteredSummary?.totalCount ?? 0} record(s)`
                        : `${monthLabel}${ready ? ` · ${rows.length}${hasFilters ? ` of ${scopedRecords.length}` : ''} ${rows.length === 1 && !hasFilters ? 'record' : 'records'}` : ''}`}
          </p>
        </div>
        <div className="payroll-directory-actions">
          {!isExtraTab && (
            <ExportMenu rows={ready ? rows : noRecords} columns={exportColumns} screen="faculty-payroll" filename={`faculty-payroll-${month}`} title={`Faculty payroll ${month}`} scope="Filtered college records" loading={directoryLoading} />
          )}
          {isSalary && canCreate && selectedCollegeId && (
            <>
              <button type="button" className="erp-btn erp-btn--secondary" disabled={!ready || busy} onClick={() => setBulkConfirmOpen(true)}>
                <FiLayers aria-hidden="true" /> Bulk Generate Month
              </button>
              <button type="button" className="erp-btn erp-btn--primary" disabled={!ready || busy} onClick={() => openSalary()}>
                <FiPlus aria-hidden="true" /> Add Salary Record
              </button>
            </>
          )}
          {isProcessing && canHold && selectedPayrollIds.length > 0 && (
            <button type="button" className="erp-btn erp-btn--primary" disabled={!ready || busy} onClick={async () => {
              if (!facultyPayrollApi.confirmPaymentBulk) return
              setBusy(true); setNotice(''); setApprovalError('')
              try {
                const res = await facultyPayrollApi.confirmPaymentBulk(selectedPayrollIds)
                setSelectedPayrollIds([])
                await load()
                showSuccess(res?.message || 'Selected payroll records marked Paid.')
              } catch (err) {
                showError(payrollErrorText(err, 'Bulk payment confirmation failed.'))
              } finally { setBusy(false) }
            }}>
              <FiCheck aria-hidden="true" /> Mark Selected Paid ({selectedPayrollIds.length})
            </button>
          )}
          {isPayslips && canHold && selectedPayrollIds.length > 0 && (
            <button type="button" className="erp-btn erp-btn--secondary" disabled={!ready || busy} onClick={async () => {
              if (!facultyPayrollApi.sendEmailBulk) return
              setBusy(true); setNotice(''); setApprovalError('')
              try {
                const res = await facultyPayrollApi.sendEmailBulk(selectedPayrollIds)
                setSelectedPayrollIds([])
                showSuccess(res?.message || 'Payslip emails sent.')
              } catch (err) {
                showError(payrollErrorText(err, 'Bulk email delivery failed.'))
              } finally { setBusy(false) }
            }}>
              <FiMail aria-hidden="true" /> Email Selected ({selectedPayrollIds.length})
            </button>
          )}
          {isPayslips && canCreate && selectedCollegeId && (
            <button type="button" className="erp-btn erp-btn--primary" disabled={!ready || busy} onClick={() => { setTab('Salary Records'); openSalary() }}>
              <FiPlus aria-hidden="true" /> Create Payslip Manually
            </button>
          )}
          {isStructures && canCreate && selectedCollegeId && (
            <button type="button" className="erp-btn erp-btn--primary" disabled={!ready || busy} onClick={() => { setStructureError(''); setStructureModal(emptyStructureDraft(selectedCollegeId)) }}>
              <FiPlus aria-hidden="true" /> Add Salary Structure
            </button>
          )}
          {isAssignments && canCreate && selectedCollegeId && (
            <button type="button" className="erp-btn erp-btn--primary" disabled={!ready || busy} onClick={() => { setAssignmentError(''); setAssignmentModal(emptyAssignmentDraft(selectedCollegeId)) }}>
              <FiPlus aria-hidden="true" /> Assign Salary
            </button>
          )}
          {isRevisions && canCreate && selectedCollegeId && (
            <button type="button" className="erp-btn erp-btn--primary" disabled={!ready || busy} onClick={() => { setRevisionError(''); setRevisionModal({ facultyId: '', previousGross: '0', newGross: '', effectiveFrom: `${month}-01`, reason: '' }) }}>
              <FiPlus aria-hidden="true" /> New Revision
            </button>
          )}
          {isBonuses && canCreate && selectedCollegeId && (
            <button type="button" className="erp-btn erp-btn--primary" disabled={!ready || busy} onClick={() => { setBonusError(''); setBonusModal({ facultyId: '', bonusType: 'Festival', amount: '', payrollMonth: month, reason: '' }) }}>
              <FiPlus aria-hidden="true" /> Add Bonus
            </button>
          )}
          {isAdvances && canCreate && selectedCollegeId && (
            <button type="button" className="erp-btn erp-btn--primary" disabled={!ready || busy} onClick={() => { setAdvanceError(''); setAdvanceModal({ facultyId: '', advanceType: 'Salary Advance', amount: '', installments: '3', reason: '' }) }}>
              <FiPlus aria-hidden="true" /> Request Advance
            </button>
          )}
        </div>
      </header>

      <div className="payroll-filters" role="group" aria-label="Payroll filters">
        <label className="payroll-filter payroll-filter--search">
          <span>{isExtraTab ? `Search ${tab.toLowerCase()}` : 'Search payroll'}</span>
          <span className="payroll-search">
            <FiSearch aria-hidden="true" />
            <input type="search" placeholder={
              isStructures ? 'Structure name or department'
                : isRevisions ? 'Search employee, reason or status'
                  : isBonuses ? 'Search employee, bonus type or status'
                    : isAdvances ? 'Search employee, advance type or status'
                      : 'Employee, ID or department'
            } value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} />
          </span>
        </label>
        {(!isExtraTab || isBonuses || isSummaryTab) && (
          <label className="payroll-filter payroll-filter--month">
            <span>Payroll month</span>
            <input type="month" value={month} onChange={event => {
              const next = event.target.value
              if (/^\d{4}-(0[1-9]|1[0-2])$/.test(next) && next !== month) { clearFilters(); setNotice(''); setMonth(next) }
            }} />
          </label>
        )}
        {!isExtraTab && (
          <>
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
          </>
        )}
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
        : directoryLoading ? <p className="payroll-empty" role="status">{isExtraTab ? `Loading ${tab.toLowerCase()}…` : 'Loading payroll…'}</p>
          : isStructures ? (
            filteredStructures.length ? (
              <div className="payroll-table" role="region" aria-label="Salary structures" tabIndex={0}>
                <table>
                  <thead><tr>
                    <th>Structure Name</th><th>Staff Type</th><th className="payroll-number">Basic Pay</th>
                    <th className="payroll-number">Gross</th><th className="payroll-number">Deductions</th>
                    <th className="payroll-number">Net Salary</th><th className="payroll-number">Assigned</th>
                    <th className="payroll-actions-column">Actions</th>
                  </tr></thead>
                  <tbody>
                    {filteredStructures.map(s => (
                      <tr key={s.structureId}>
                        <td className="payroll-employee"><strong>{s.structureName}</strong>{s.department && <small>{s.department}</small>}</td>
                        <td>{display(s.staffType)}</td>
                        <td className="payroll-number">{amount(s.basicPay)}</td>
                        <td className="payroll-number">{amount(s.grossSalary)}</td>
                        <td className="payroll-number">{amount(s.totalDeductions)}</td>
                        <td className="payroll-number"><strong>{amount(s.netSalary)}</strong></td>
                        <td className="payroll-number">{s.assignedCount ?? 0}</td>
                        <td className="payroll-actions-column"><div className="payroll-table-actions">
                          <button type="button" className="erp-btn erp-btn--secondary" onClick={() => {
                            setStructureError('')
                            setStructureModal({
                              collegeId: selectedCollegeId,
                              structureId: s.structureId,
                              structureName: s.structureName || '',
                              staffType: s.staffType || 'Teaching',
                              department: s.department || '',
                              designation: s.designation || '',
                              basicPay: String(s.basicPay ?? 0),
                              hra: String(s.hra ?? 0),
                              da: String(s.da ?? 0),
                              conveyanceAllowance: String(s.conveyanceAllowance ?? 0),
                              medicalAllowance: String(s.medicalAllowance ?? 0),
                              otherAllowance: String(s.otherAllowance ?? 0),
                              pf: String(s.pf ?? 0),
                              professionalTax: String(s.professionalTax ?? 0),
                              tds: String(s.tds ?? 0),
                              esi: String(s.esi ?? 0),
                              otherDeductions: String(s.otherDeductions ?? 0),
                              isActive: s.isActive !== false && s.isActive !== 0,
                            })
                          }}><FiEdit2 aria-hidden="true" /> Edit</button>
                          <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => setDeleteStructureTarget(s)}><FiTrash2 aria-hidden="true" /> Delete</button>
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="payroll-empty"><span className="payroll-empty-icon"><FiLayers aria-hidden="true" /></span><h3>No salary structures</h3><p>Create a salary structure template to assign to faculty and staff.</p></div>
          )
            : isAssignments ? (
              filteredAssignments.length ? (
                <div className="payroll-table" role="region" aria-label="Salary assignments" tabIndex={0}>
                  <table>
                    <thead><tr>
                      <th>Employee</th><th>Department</th><th>Assigned Structure</th>
                      <th className="payroll-number">Gross</th><th className="payroll-number">Deductions</th>
                      <th className="payroll-number">Net Take-Home</th><th>Status</th>
                      <th className="payroll-actions-column">Actions</th>
                    </tr></thead>
                    <tbody>
                      {filteredAssignments.map(a => {
                        const matchedMember = members.find(m => String(m.facultyId || m.id) === String(a.facultyId))
                        const rawCode = matchedMember?.facultyCode || matchedMember?.employeeId || a.employeeId || ''
                        const displayCode = /^[a-f0-9]{32}$/i.test(rawCode) ? '' : rawCode
                        return (
                        <tr key={a.facultyId}>
                          <td className="payroll-employee"><strong>{a.fullName}</strong>{displayCode && <small>{displayCode}</small>}</td>
                          <td>{display(a.department)}</td>
                          <td>{a.structureName || (a.assignmentId ? 'Custom Breakdown' : 'Not Assigned')}</td>
                          <td className="payroll-number">{a.assignmentId ? amount(a.grossSalary) : '—'}</td>
                          <td className="payroll-number">{a.assignmentId ? amount(a.totalDeductions) : '—'}</td>
                          <td className="payroll-number"><strong>{a.assignmentId ? amount(a.netSalary) : '—'}</strong></td>
                          <td><StatusBadge value={a.status || 'Unassigned'} tone={a.status === 'Active' ? 'completed' : 'unknown'} /></td>
                          <td className="payroll-actions-column"><div className="payroll-table-actions">
                            <button type="button" className="erp-btn erp-btn--primary" onClick={() => openAssignment(a)}>
                              {a.assignmentId ? 'Edit Salary' : 'Assign Salary'}
                            </button>
                            {a.assignmentId && (
                              <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => toggleAssignmentStatus(a)}>
                                {a.status === 'Active' ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </div></td>
                        </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <div className="payroll-empty"><span className="payroll-empty-icon"><FiSliders aria-hidden="true" /></span><h3>No employees found</h3><p>Add faculty or staff first to assign salary structures.</p></div>
            )
            : isRevisions ? (
              filteredRevisions.length ? (
                <div className="payroll-table" role="region" aria-label="Salary revisions" tabIndex={0}>
                  <table>
                    <thead><tr>
                      <th>Employee</th><th>Department</th><th className="payroll-number">Previous Gross</th>
                      <th className="payroll-number">New Gross</th><th className="payroll-number">Increment</th>
                      <th>Effective From</th><th>Status</th><th className="payroll-actions-column">Actions</th>
                    </tr></thead>
                    <tbody>
                      {filteredRevisions.map(r => (
                        <tr key={r.revisionId}>
                          <td className="payroll-employee"><strong>{r.fullName}</strong>{r.employeeId && <small>{r.employeeId}</small>}</td>
                          <td>{display(r.department)}</td>
                          <td className="payroll-number">{amount(r.previousGross)}</td>
                          <td className="payroll-number"><strong>{amount(r.newGross)}</strong></td>
                          <td className="payroll-number">{amount(r.incrementAmount)} ({r.incrementPercent}%)</td>
                          <td>{display(r.effectiveFrom)}</td>
                          <td><StatusBadge value={r.status || 'Pending'} tone={r.status === 'Approved' ? 'completed' : r.status === 'Rejected' ? 'warning' : 'unknown'} /></td>
                          <td className="payroll-actions-column"><div className="payroll-table-actions">
                            {r.status === 'Pending' && canHold && (
                              <>
                                <button type="button" className="erp-btn erp-btn--primary" disabled={busy} onClick={() => approveRevision(r)}>
                                  <FiCheck aria-hidden="true" /> Approve
                                </button>
                                <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => rejectRevision(r)}>
                                  Reject
                                </button>
                              </>
                            )}
                          </div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <div className="payroll-empty"><span className="payroll-empty-icon"><FiTrendingUp aria-hidden="true" /></span><h3>No salary revisions</h3><p>{term ? 'No salary revisions match your search.' : 'Create a salary revision to track increments and update employee pay.'}</p></div>
            )
            : isBonuses ? (
              filteredBonuses.length ? (
                <div className="payroll-table" role="region" aria-label="Bonuses" tabIndex={0}>
                  <table>
                    <thead><tr>
                      <th>Employee</th><th>Department</th><th>Bonus Type</th><th>Month</th>
                      <th className="payroll-number">Amount</th><th>Reason</th><th>Status</th>
                      <th className="payroll-actions-column">Actions</th>
                    </tr></thead>
                    <tbody>
                      {filteredBonuses.map(b => (
                        <tr key={b.bonusId}>
                          <td className="payroll-employee"><strong>{b.fullName}</strong>{b.employeeId && <small>{b.employeeId}</small>}</td>
                          <td>{display(b.department)}</td>
                          <td>{display(b.bonusType)}</td>
                          <td>{display(b.payrollMonth)}</td>
                          <td className="payroll-number"><strong>{amount(b.amount)}</strong></td>
                          <td>{b.reason || '—'}</td>
                          <td><StatusBadge value={b.status || 'Pending'} tone={b.status === 'Approved' ? 'completed' : b.status === 'Rejected' ? 'warning' : 'unknown'} /></td>
                          <td className="payroll-actions-column"><div className="payroll-table-actions">
                            {b.status === 'Pending' && canHold && (
                              <>
                                <button type="button" className="erp-btn erp-btn--primary" disabled={busy} onClick={() => approveBonus(b)}>
                                  <FiCheck aria-hidden="true" /> Approve
                                </button>
                                <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => rejectBonus(b)}>
                                  Reject
                                </button>
                              </>
                            )}
                          </div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <div className="payroll-empty"><span className="payroll-empty-icon"><FiAward aria-hidden="true" /></span><h3>No bonuses for {monthLabel}</h3><p>{term ? 'No bonuses match your search.' : 'Add festival, performance, or exam-duty bonuses for faculty and staff.'}</p></div>
            )
            : isAdvances ? (
              filteredAdvances.length ? (
                <div className="payroll-table" role="region" aria-label="Salary advances" tabIndex={0}>
                  <table>
                    <thead><tr>
                      <th>Employee</th><th>Department</th><th>Advance Type</th><th className="payroll-number">Amount</th>
                      <th className="payroll-number">Installments</th><th className="payroll-number">Monthly EMI</th>
                      <th className="payroll-number">Balance</th><th>Status</th>
                      <th className="payroll-actions-column">Actions</th>
                    </tr></thead>
                    <tbody>
                      {filteredAdvances.map(a => (
                        <tr key={a.advanceId}>
                          <td className="payroll-employee"><strong>{a.fullName}</strong>{a.employeeId && <small>{a.employeeId}</small>}</td>
                          <td>{display(a.department)}</td>
                          <td>{display(a.advanceType)}</td>
                          <td className="payroll-number"><strong>{amount(a.amount)}</strong></td>
                          <td className="payroll-number">{a.installments}</td>
                          <td className="payroll-number">{amount(a.monthlyDeduction)}</td>
                          <td className="payroll-number">{amount(a.balanceAmount)}</td>
                          <td><StatusBadge value={a.status || 'Pending'} tone={a.status === 'Approved' ? 'completed' : a.status === 'Rejected' ? 'warning' : 'unknown'} /></td>
                          <td className="payroll-actions-column"><div className="payroll-table-actions">
                            {a.status === 'Pending' && canHold && (
                              <>
                                <button type="button" className="erp-btn erp-btn--primary" disabled={busy} onClick={() => approveAdvance(a)}>
                                  <FiCheck aria-hidden="true" /> Approve
                                </button>
                                <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => rejectAdvance(a)}>
                                  Reject
                                </button>
                              </>
                            )}
                          </div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <div className="payroll-empty"><span className="payroll-empty-icon"><FiDollarSign aria-hidden="true" /></span><h3>No salary advances</h3><p>{term ? 'No salary advances match your search.' : 'Track employee salary advances and monthly EMI recovery schedules here.'}</p></div>
            )
            : isSummaryTab ? (
              <div className="payroll-summary-view">
                <div className="payroll-summary-kpis">
                  <article className="payroll-summary-kpi"><span>Total Gross</span><strong>{amount(filteredSummary?.totalGross ?? 0)}</strong></article>
                  <article className="payroll-summary-kpi"><span>Total Deductions</span><strong>{amount(filteredSummary?.totalDeductions ?? 0)}</strong></article>
                  <article className="payroll-summary-kpi is-net"><span>Total Net Payout</span><strong>{amount(filteredSummary?.totalNet ?? 0)}</strong></article>
                </div>
                <div className="payroll-summary-charts">
                  <section className="payroll-chart-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                      <h3 style={{ margin: 0 }}>Department-wise Net Payout ({monthLabel})</h3>
                      <ExportMenu
                        rows={(filteredSummary?.byDepartment || []).map(d => ({
                          department: d.department,
                          employees: d.count,
                          gross: d.gross,
                          deductions: d.deductions,
                          net: d.net,
                        }))}
                        columns={[
                          { key: 'department', label: 'Department' },
                          { key: 'employees', label: 'Employees' },
                          { key: 'gross', label: 'Gross Salary' },
                          { key: 'deductions', label: 'Deductions' },
                          { key: 'net', label: 'Net Payout' },
                        ]}
                        title={`Monthly Payroll Summary (${monthLabel})`}
                        filename={`payroll-summary-${month}`}
                      />
                    </div>
                    {(filteredSummary?.byDepartment || []).length ? (
                      <div className="payroll-bar-list">
                        {(() => {
                          const maxNet = Math.max(1, ...(filteredSummary.byDepartment.map(d => Number(d.net) || 0)))
                          return filteredSummary.byDepartment.map(d => (
                            <div className="payroll-bar-row" key={d.department}>
                              <div className="payroll-bar-meta"><span>{d.department} ({d.count})</span><strong>{amount(d.net)}</strong></div>
                              <div className="payroll-bar-track"><div className="payroll-bar-fill" style={{ width: `${Math.round(((Number(d.net) || 0) / maxNet) * 100)}%` }} /></div>
                            </div>
                          ))
                        })()}
                      </div>
                    ) : <p className="payroll-chart-empty">No payroll records for {monthLabel}.</p>}
                  </section>
                  <section className="payroll-chart-card">
                    <h3>Status Breakdown</h3>
                    {(filteredSummary?.byStatus || []).length ? (
                      <div className="payroll-status-list">
                        {filteredSummary.byStatus.map(s => (
                          <div className="payroll-status-item" key={s.status}>
                            <div><StatusBadge value={s.status} /><small>{s.count} employee(s)</small></div>
                            <strong>{amount(s.net)}</strong>
                          </div>
                        ))}
                      </div>
                    ) : <p className="payroll-chart-empty">No status data for {monthLabel}.</p>}
                  </section>
                </div>
              </div>
            )
              : rows.length ? <>
                <div className="payroll-table" role="region" aria-label="Payroll records" tabIndex={0}>
                  <table>
                    <thead><tr>
                      {(isProcessing || isPayslips) && canHold && (
                        <th scope="col" style={{ width: '36px' }}>
                          <input type="checkbox" aria-label="Select all eligible rows"
                            checked={(() => {
                              const pageRows = rows.slice((current - 1) * pageSize, current * pageSize)
                              const elig = pageRows.filter(r => r.payrollRecordId && statusKey(r) === (isProcessing ? 'processed' : 'paid')).map(r => r.payrollRecordId)
                              return elig.length > 0 && elig.every(id => selectedPayrollIds.includes(id))
                            })()}
                            onChange={() => {
                              const pageRows = rows.slice((current - 1) * pageSize, current * pageSize)
                              const elig = pageRows.filter(r => r.payrollRecordId && statusKey(r) === (isProcessing ? 'processed' : 'paid')).map(r => r.payrollRecordId)
                              setSelectedPayrollIds(cur => elig.every(id => cur.includes(id)) ? cur.filter(id => !elig.includes(id)) : [...new Set([...cur, ...elig])])
                            }} />
                        </th>
                      )}
                      {['Employee', 'Department', 'Working days', 'LOP', 'Gross', 'Deductions', 'Net salary', 'Status'].map((label, index) => <th key={label} scope="col" className={index >= 2 && index <= 6 ? 'payroll-number' : undefined}>{label}</th>)}
                      <th scope="col" className="payroll-actions-column">Actions</th>
                    </tr></thead>
                    <tbody>{rows.slice((current - 1) * pageSize, current * pageSize).map((row, index) => {
                      const rowSelectable = (isProcessing || isPayslips) && canHold && row.payrollRecordId && statusKey(row) === (isProcessing ? 'processed' : 'paid')
                      return <tr key={row.payrollRecordId || row.employeeId || index}>
                      {(isProcessing || isPayslips) && canHold && (
                        <td>{rowSelectable ? <input type="checkbox" aria-label={`Select ${row.fullName || row.employeeId}`} checked={selectedPayrollIds.includes(row.payrollRecordId)} onChange={() => setSelectedPayrollIds(cur => cur.includes(row.payrollRecordId) ? cur.filter(id => id !== row.payrollRecordId) : [...cur, row.payrollRecordId])} /> : null}</td>
                      )}
                      <td className="payroll-employee"><strong>{row.fullName}</strong>{row.employeeId && <small title={row.employeeId}>{row.employeeId}</small>}</td>
                      <td>{display(row.department)}</td>
                      <td className="payroll-number">{display(row.working)}</td>
                      <td className="payroll-number">{display(row.lop)}</td>
                      <td className="payroll-number">{amount(row.grossSalary)}</td>
                      <td className="payroll-number">{amount(row.deductions)}</td>
                      <td className="payroll-number"><strong>{amount(row.netSalary)}</strong></td>
                      <td><StatusBadge value={display(row.status)} tone={row.status ? undefined : 'unknown'} /></td>
                      <td className="payroll-actions-column"><div className="payroll-table-actions">
                        {isPayslips ? (
                          <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setViewingPayslip(row)}>View payslip</button>
                        ) : (
                          <>
                            <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setSelected(row)}>View payroll</button>
                            {isSalary && canHold && statusKey(row) === 'draft' && (
                              <button type="button" className="erp-btn erp-btn--secondary" onClick={() => openSalary(row)}><FiEdit2 aria-hidden="true" /> Edit</button>
                            )}
                            {payslipReleased(row) && (
                              <button type="button" className="erp-btn erp-btn--secondary" onClick={() => setViewingPayslip(row)}><FiFileText aria-hidden="true" /> Payslip</button>
                            )}
                          </>
                        )}
                        {isPayslips && statusKey(row) === 'paid' && <button type="button" className="erp-btn erp-btn--primary" onClick={() => downloadPayslip(row)}><FiDownload aria-hidden="true" /> Download payslip</button>}
                        {isPayslips && statusKey(row) === 'paid' && facultyPayrollApi.sendEmail && <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => sendPayslipEmail(row)}><FiMail aria-hidden="true" /> Send Email</button>}
                        {isProcessing && canHold && row.payrollRecordId && statusKey(row) === 'draft' && <button type="button" className="erp-btn erp-btn--primary" disabled={busy} onClick={() => approvePayroll(row)}>
                          <FiCheck aria-hidden="true" /> {approvingId === row.payrollRecordId ? 'Approving…' : 'Approve'}
                        </button>}
                        {isProcessing && canHold && row.payrollRecordId && statusKey(row) === 'processed' && <button type="button" className="erp-btn erp-btn--primary" disabled={busy} onClick={() => openPayment(row)}><FiCheck aria-hidden="true" /> Confirm Payment</button>}
                        {isProcessing && canHold && row.payrollRecordId && statusKey(row) === 'hold' && <button type="button" className="erp-btn erp-btn--primary" disabled={busy} onClick={() => setReleaseHoldTarget(row)}><FiRotateCcw aria-hidden="true" /> Release Hold</button>}
                        {isProcessing && canHold && row.payrollRecordId && statusKey(row) !== 'hold' && <button type="button" className="erp-btn erp-btn--secondary" disabled={busy || statusKey(row) === 'paid'} onClick={() => { setHold(row); setReason(row.holdReason || ''); setHoldError('') }}>Place hold</button>}
                      </div></td>
                    </tr>})}</tbody>
                  </table>
                </div>
                {pages > 1 && <TablePagination page={current} totalPages={pages} onPageChange={setPage} />}
              </> : !directoryError && <div className="payroll-empty">
                <span className="payroll-empty-icon"><FiFileText aria-hidden="true" /></span>
                <h3>{noMatches ? 'No matching records' : isPayslips ? 'No released payslips' : 'No payroll records'}</h3>
                <p>{noMatches ? 'Try a different search or clear the filters.' : isPayslips
                  ? `Payslips for ${monthLabel} appear here once salary payment is confirmed.`
                  : `There are no saved salary records for ${monthLabel}.`}</p>
                {noMatches ? <button type="button" className="erp-btn erp-btn--secondary" onClick={clearFilters}>Clear all filters</button>
                  : canCreate && !isPayslips && !isSalary && <button type="button" className="erp-btn erp-btn--secondary" onClick={() => changeTab('Salary Records')}>Go to Salary Records</button>}
              </div>}
    </section>

    {creatingSalary && <SalaryRecordDialog salary={salary} members={members} monthLabel={monthLabel}
      busy={busy} error={salaryError} onChange={changeSalary} onSave={saveSalary} onClose={() => setSalary(null)} />}
    {structureModal && <SalaryStructureDialog draft={structureModal} editing={Boolean(structureModal.structureId)} busy={busy} error={structureError}
      onChange={e => setStructureModal(c => ({ ...c, [e.target.name]: e.target.value }))} onSave={saveStructure} onClose={() => setStructureModal(null)} />}
    {assignmentModal && <SalaryAssignmentDialog draft={assignmentModal} members={members} structures={structures} busy={busy} error={assignmentError}
      onChange={e => setAssignmentModal(c => ({ ...c, [e.target.name]: e.target.value }))} onPickStructure={pickAssignmentStructure} onSave={saveAssignment} onClose={() => setAssignmentModal(null)} />}
    {confirmingPayment && <PayrollPaymentDialog record={payment.row} monthLabel={monthLabel} busy={busy}
      error={paymentError} onConfirm={confirmPayment} onClose={() => setPayment(null)} onRefresh={() => { setPayment(null); load() }} />}
    {selected && <PayrollDetailsDialog record={selected} month={month} onClose={() => setSelected(null)} />}
    {viewingPayslip && (
      <InteractivePayslipModal
        record={viewingPayslip}
        collegeName={collegeName}
        collegeAddress={collegeAddress}
        month={month}
        busy={busy}
        onDownload={downloadPayslip}
        onSendEmail={sendPayslipEmail}
        onClose={() => setViewingPayslip(null)}
      />
    )}
    {deleteStructureTarget && (
      <ViewDialog
        title="Delete Salary Structure"
        subtitle={deleteStructureTarget.structureName}
        icon={FiTrash2}
        maxWidth="460px"
        onClose={() => setDeleteStructureTarget(null)}
        busy={busy}
        showExport={false}
        footerContent={
          <div className="payroll-salary-actions">
            <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => setDeleteStructureTarget(null)}>Cancel</button>
            <button type="button" className="erp-btn erp-btn--primary" disabled={busy} onClick={() => removeStructure(deleteStructureTarget)}>
              {busy ? 'Deleting…' : 'Confirm Delete'}
            </button>
          </div>
        }
      >
        <p style={{ margin: 0 }}>
          Are you sure you want to delete <strong>{deleteStructureTarget.structureName}</strong>?
          {Number(deleteStructureTarget.assignedCount) > 0
            ? ` Currently ${deleteStructureTarget.assignedCount} employee(s) reference this template.`
            : ''}
        </p>
      </ViewDialog>
    )}
    {bulkConfirmOpen && (
      <ViewDialog
        title="Bulk Generate Monthly Payroll"
        subtitle={monthLabel}
        icon={FiLayers}
        maxWidth="460px"
        onClose={() => setBulkConfirmOpen(false)}
        busy={busy}
        showExport={false}
        footerContent={
          <div className="payroll-salary-actions">
            <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => setBulkConfirmOpen(false)}>Cancel</button>
            <button type="button" className="erp-btn erp-btn--primary" disabled={busy} onClick={bulkGenerateMonth}>
              {busy ? 'Generating…' : 'Generate Payroll'}
            </button>
          </div>
        }
      >
        <p style={{ margin: 0 }}>
          Generate draft salary records for all employees with an active salary assignment for <strong>{monthLabel}</strong>? Employees who already have a record for this month will be skipped automatically.
        </p>
      </ViewDialog>
    )}
    {releaseHoldTarget && (
      <ViewDialog
        title="Release Payroll Hold"
        subtitle={`${releaseHoldTarget.fullName} (${releaseHoldTarget.employeeId || ''})`}
        icon={FiRotateCcw}
        maxWidth="460px"
        onClose={() => setReleaseHoldTarget(null)}
        busy={busy}
        showExport={false}
        footerContent={
          <div className="payroll-salary-actions">
            <button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => setReleaseHoldTarget(null)}>Cancel</button>
            <button type="button" className="erp-btn erp-btn--primary" disabled={busy} onClick={async () => { const target = releaseHoldTarget; setReleaseHoldTarget(null); await releaseHold(target) }}>
              {busy ? 'Releasing…' : 'Confirm Release'}
            </button>
          </div>
        }
      >
        <p style={{ margin: 0 }}>
          Release the hold on <strong>{releaseHoldTarget.fullName}</strong> so this payroll record can proceed to payment?
        </p>
      </ViewDialog>
    )}
    {hold && <ViewDialog title="Place payroll on hold" onClose={() => setHold(null)} busy={busy} showExport={false} hideFooter><form className="payroll-hold-form" onSubmit={saveHold}><label>Hold reason<textarea required value={reason} onChange={event => setReason(event.target.value)} /></label>{holdError && <p role="alert">{holdError}</p>}<div className="payroll-row-actions"><button type="button" className="erp-btn erp-btn--secondary" disabled={busy} onClick={() => setHold(null)}>Cancel</button><button type="submit" className="erp-btn erp-btn--primary" disabled={busy || !reason.trim()}>{busy ? 'Saving…' : 'Confirm hold'}</button></div></form></ViewDialog>}
    {revisionModal && (
      <ViewDialog title="New Salary Revision" subtitle="Propose an increment or pay revision" icon={FiTrendingUp} maxWidth="540px" onClose={() => setRevisionModal(null)} busy={busy} showExport={false} hideFooter>
        <form className="payroll-salary-form" noValidate onSubmit={saveRevision}>
          <div className="payroll-salary-field"><label>Employee *</label><select required value={revisionModal.facultyId} onChange={e => {
            const fid = e.target.value
            const assign = assignments.find(a => String(a.facultyId) === String(fid))
            setRevisionModal(c => ({ ...c, facultyId: fid, previousGross: assign?.grossSalary != null ? String(assign.grossSalary) : '0' }))
          }}><option value="" disabled>Select employee</option>{members.map(m => <option key={m.facultyId || m.id} value={m.facultyId || m.id}>{m.fullName || m.facultyName} ({m.facultyCode || m.employeeId})</option>)}</select></div>
          <div className="payroll-component-grid">
            <div className="payroll-salary-field"><label>Previous Gross (₹)</label><input type="number" min="0" step="0.01" required value={revisionModal.previousGross} onChange={e => setRevisionModal(c => ({ ...c, previousGross: e.target.value }))} /></div>
            <div className="payroll-salary-field"><label>New Gross (₹) *</label><input type="number" min="0.01" step="0.01" required value={revisionModal.newGross} onChange={e => setRevisionModal(c => ({ ...c, newGross: e.target.value }))} /></div>
          </div>
          {revisionModal.newGross !== '' && Number.isFinite(Number(revisionModal.newGross)) && (
            <div className="payroll-salary-preview">
              <div><label>Revision Delta</label><span>Change from previous gross</span></div>
              <output>
                {(() => {
                  const prev = Number(revisionModal.previousGross) || 0
                  const diff = Number(revisionModal.newGross) - prev
                  const pct = prev > 0 ? ((diff / prev) * 100).toFixed(2) : '0.00'
                  return `${diff >= 0 ? '+' : ''}${amount(diff)} (${diff >= 0 ? '+' : ''}${pct}%)`
                })()}
              </output>
            </div>
          )}
          <div className="payroll-salary-field"><label>Effective From *</label><input type="date" required value={revisionModal.effectiveFrom} onChange={e => setRevisionModal(c => ({ ...c, effectiveFrom: e.target.value }))} /></div>
          <div className="payroll-salary-field"><label>Reason</label><input type="text" value={revisionModal.reason} onChange={e => setRevisionModal(c => ({ ...c, reason: e.target.value }))} placeholder="e.g. Annual increment" /></div>
          {revisionError && <p className="payroll-salary-message payroll-salary-message--error" role="alert">{revisionError}</p>}
          <div className="payroll-salary-actions"><button type="button" className="erp-btn erp-btn--secondary" onClick={() => setRevisionModal(null)}>Cancel</button><button type="submit" className="erp-btn erp-btn--primary" disabled={busy || !revisionModal.facultyId}>{busy ? 'Saving…' : 'Save Revision'}</button></div>
        </form>
      </ViewDialog>
    )}
    {bonusModal && (
      <ViewDialog title="Add Bonus" subtitle={`Payroll month · ${bonusModal.payrollMonth}`} icon={FiAward} maxWidth="540px" onClose={() => setBonusModal(null)} busy={busy} showExport={false} hideFooter>
        <form className="payroll-salary-form" noValidate onSubmit={saveBonus}>
          <div className="payroll-salary-field"><label>Employee *</label><select required value={bonusModal.facultyId} onChange={e => setBonusModal(c => ({ ...c, facultyId: e.target.value }))}><option value="" disabled>Select employee</option>{members.map(m => <option key={m.facultyId || m.id} value={m.facultyId || m.id}>{m.fullName || m.facultyName} ({m.facultyCode || m.employeeId})</option>)}</select></div>
          <div className="payroll-component-grid">
            <div className="payroll-salary-field"><label>Bonus Type</label><select value={bonusModal.bonusType} onChange={e => setBonusModal(c => ({ ...c, bonusType: e.target.value }))}><option value="Festival">Festival</option><option value="Performance">Performance</option><option value="Exam Duty">Exam Duty</option><option value="Other">Other</option></select></div>
            <div className="payroll-salary-field"><label>Amount (₹) *</label><input type="number" min="1" step="0.01" required value={bonusModal.amount} onChange={e => setBonusModal(c => ({ ...c, amount: e.target.value }))} /></div>
          </div>
          <div className="payroll-salary-field"><label>Payroll Month *</label><input type="month" required value={bonusModal.payrollMonth} onChange={e => setBonusModal(c => ({ ...c, payrollMonth: e.target.value }))} /></div>
          <div className="payroll-salary-field"><label>Reason</label><input type="text" value={bonusModal.reason} onChange={e => setBonusModal(c => ({ ...c, reason: e.target.value }))} placeholder="Optional note" /></div>
          {bonusError && <p className="payroll-salary-message payroll-salary-message--error" role="alert">{bonusError}</p>}
          <div className="payroll-salary-actions"><button type="button" className="erp-btn erp-btn--secondary" onClick={() => setBonusModal(null)}>Cancel</button><button type="submit" className="erp-btn erp-btn--primary" disabled={busy || !bonusModal.facultyId}>{busy ? 'Saving…' : 'Save Bonus'}</button></div>
        </form>
      </ViewDialog>
    )}
    {advanceModal && (
      <ViewDialog title="Request Salary Advance" subtitle="Set advance amount and monthly EMI recovery" icon={FiDollarSign} maxWidth="540px" onClose={() => setAdvanceModal(null)} busy={busy} showExport={false} hideFooter>
        <form className="payroll-salary-form" noValidate onSubmit={saveAdvance}>
          <div className="payroll-salary-field"><label>Employee *</label><select required value={advanceModal.facultyId} onChange={e => setAdvanceModal(c => ({ ...c, facultyId: e.target.value }))}><option value="" disabled>Select employee</option>{members.map(m => <option key={m.facultyId || m.id} value={m.facultyId || m.id}>{m.fullName || m.facultyName} ({m.facultyCode || m.employeeId})</option>)}</select></div>
          <div className="payroll-component-grid">
            <div className="payroll-salary-field"><label>Advance Type</label><select value={advanceModal.advanceType} onChange={e => setAdvanceModal(c => ({ ...c, advanceType: e.target.value }))}><option value="Salary Advance">Salary Advance</option><option value="Medical Loan">Medical Loan</option><option value="Emergency">Emergency</option></select></div>
            <div className="payroll-salary-field"><label>Amount (₹) *</label><input type="number" min="1" step="0.01" required value={advanceModal.amount} onChange={e => setAdvanceModal(c => ({ ...c, amount: e.target.value }))} /></div>
          </div>
          <div className="payroll-salary-field"><label>Installments (Months) *</label><input type="number" min="1" max="60" required value={advanceModal.installments} onChange={e => setAdvanceModal(c => ({ ...c, installments: e.target.value }))} /></div>
          {Number(advanceModal.amount) > 0 && Number(advanceModal.installments) >= 1 && (
            <div className="payroll-salary-preview">
              <div><label>Monthly EMI Recovery</label><span>{advanceModal.installments} installment(s)</span></div>
              <output>{amount(Number(advanceModal.amount) / Math.max(1, Number(advanceModal.installments)))}</output>
            </div>
          )}
          <div className="payroll-salary-field"><label>Reason</label><input type="text" value={advanceModal.reason} onChange={e => setAdvanceModal(c => ({ ...c, reason: e.target.value }))} placeholder="Optional note" /></div>
          {advanceError && <p className="payroll-salary-message payroll-salary-message--error" role="alert">{advanceError}</p>}
          <div className="payroll-salary-actions"><button type="button" className="erp-btn erp-btn--secondary" onClick={() => setAdvanceModal(null)}>Cancel</button><button type="submit" className="erp-btn erp-btn--primary" disabled={busy || !advanceModal.facultyId}>{busy ? 'Saving…' : 'Save Advance'}</button></div>
        </form>
      </ViewDialog>
    )}
  </main></DashboardLayout>
}
