import { useEffect, useMemo, useState } from 'react'
import { FiCalendar, FiCheckCircle, FiClipboard, FiDownload, FiEye, FiFileText } from 'react-icons/fi'
import StaffAttendance from './StaffAttendance.jsx'
import StaffLeave from './StaffLeave.jsx'
import { facultyPayrollApi, profileApi } from '../../api/apiEndpoints.js'
import { printSingleRecord } from '../../utils/exportUtils.js'
import './staff-attendance-leave.css'

const currentMonthKey = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}
const monthLabel = value => {
  const date = new Date(`${value}-01T12:00:00`)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(date)
}
const money = value => value == null || value === '' || !Number.isFinite(Number(value))
  ? 'Unavailable'
  : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value))
const amountFrom = (row, ...keys) => {
  for (const key of keys) if (row?.[key] != null && row[key] !== '' && Number.isFinite(Number(row[key]))) return Number(row[key])
  return null
}
const sameValue = (left, right) => left != null && right != null && String(left).trim() !== '' && String(left) === String(right)
const payslipIsReleased = row => {
  if (String(row?.status || '').trim().toLowerCase() !== 'paid') return false
  const dateValue = row.payDate ?? row.paymentDate ?? row.paidAt
  if (!dateValue) return false
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(dateValue)) ? new Date(`${dateValue}T00:00:00`) : new Date(dateValue)
  return Number.isFinite(date.getTime()) && date <= new Date()
}
const financialYearOf = month => {
  const [year, monthNumber] = String(month).split('-').map(Number)
  const start = monthNumber >= 4 ? year : year - 1
  return `${start}-${String(start + 1).slice(-2)}`
}
const monthInFinancialYear = (financialYear, monthNumber) => {
  const startYear = Number(String(financialYear).split('-')[0])
  const monthYear = Number(monthNumber) >= 4 ? startYear : startYear + 1
  return `${monthYear}-${String(monthNumber).padStart(2, '0')}`
}
const demoPayslip = month => ({
  employeeName: 'Demonstration Employee', employeeId: 'DEMO-EMP-001', designation: 'Non-teaching staff (sample)',
  department: 'Demonstration Department', collegeName: 'Demonstration College', payPeriod: monthLabel(month), basicSalary: 35000, hra: 14000,
  da: 5000, otherAllowances: 6000, pfDeduction: 4200, professionalTax: 200, otherDeductions: 0,
  totalEarnings: 60000, totalDeductions: 4400, netSalary: 55600, isDemo: true,
})

export function PayslipSection() {
  const [month, setMonth] = useState(currentMonthKey)
  const [financialYear, setFinancialYear] = useState(() => financialYearOf(currentMonthKey()))
  const [employee, setEmployee] = useState(null)
  const [record, setRecord] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showDetails, setShowDetails] = useState(false)
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setRecord(null)
    setShowDetails(false)
    setFeedback('')
    Promise.allSettled([profileApi.getProfile(), facultyPayrollApi.getPayslips({ month })]).then(([profileResult, payslipsResult]) => {
      if (!active) return
      const profile = profileResult.status === 'fulfilled' ? profileResult.value : null
      setEmployee(profile)
      const rows = payslipsResult.status === 'fulfilled' && Array.isArray(payslipsResult.value) ? payslipsResult.value : []
      const matchingRecord = rows.find(row => {
        const identityMatches = sameValue(row.facultyId ?? row.FacultyId, profile?.facultyId)
          || sameValue(row.userId ?? row.UserId, profile?.id)
          || sameValue(row.employeeId ?? row.employeeCode ?? row.facultyCode, profile?.identifier)
        const rowMonth = String(row.payrollMonth ?? row.month ?? '').slice(0, 7)
        return identityMatches && rowMonth === month && payslipIsReleased(row)
      })
      setRecord(matchingRecord || null)
    }).catch(() => {
      if (active) { setEmployee(null); setRecord(null) }
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [month])

  const payslip = useMemo(() => {
    if (!record) return demoPayslip(month)
    const basicSalary = amountFrom(record, 'basicSalary', 'basic', 'BasicSalary')
    const hra = amountFrom(record, 'hra', 'houseRentAllowance', 'Hra')
    const da = amountFrom(record, 'da', 'dearnessAllowance', 'Da')
    const otherAllowances = amountFrom(record, 'otherAllowances', 'allowances', 'OtherAllowances')
    const totalEarnings = amountFrom(record, 'totalEarnings', 'grossSalary', 'gross', 'GrossSalary')
    const totalDeductions = amountFrom(record, 'totalDeductions', 'deductions', 'Deductions')
    return {
      employeeName: record.fullName || record.employeeName || employee?.fullName || 'Employee',
      employeeId: record.employeeId || record.employeeCode || employee?.identifier || 'Unavailable',
      designation: record.designation || employee?.designation || 'Unavailable',
      department: record.department || employee?.department || 'Unavailable',
      collegeName: record.collegeName || employee?.collegeName || 'Unavailable',
      payPeriod: monthLabel(month), basicSalary, hra, da, otherAllowances,
      pfDeduction: amountFrom(record, 'pfDeduction', 'providentFundDeduction', 'pf'),
      professionalTax: amountFrom(record, 'professionalTax', 'professionalTaxDeduction'),
      otherDeductions: amountFrom(record, 'otherDeductions', 'otherDeduction'),
      totalEarnings, totalDeductions,
      netSalary: amountFrom(record, 'netSalary', 'net', 'NetSalary'), isDemo: false,
    }
  }, [record, employee, month])

  const allowanceTotal = payslip.isDemo
    ? payslip.hra + payslip.da + payslip.otherAllowances
    : [payslip.hra, payslip.da, payslip.otherAllowances].every(value => value != null)
      ? payslip.hra + payslip.da + payslip.otherAllowances
      : null
  const detailRows = [
    ['Employee Name', payslip.employeeName], ['Employee ID', payslip.employeeId],
    ['Designation', payslip.designation], ['Department', payslip.department], ['College Name', payslip.collegeName], ['Pay Period', payslip.payPeriod],
    ['Basic Salary', money(payslip.basicSalary)], ['HRA', money(payslip.hra)], ['DA', money(payslip.da)],
    ['Other Allowances', money(payslip.otherAllowances)], ['PF Deduction', money(payslip.pfDeduction)],
    ['Professional Tax', money(payslip.professionalTax)], ['Other Deductions', money(payslip.otherDeductions)], ['Gross Salary', money(payslip.totalEarnings)], ['Total Earnings', money(payslip.totalEarnings)],
    ['Total Deductions', money(payslip.totalDeductions)], ['Net Salary', money(payslip.netSalary)],
  ]
  const printPayslip = (forDownload = false) => {
    try {
      printSingleRecord({
        title: `Payslip · ${payslip.employeeName}`,
        sections: [{ title: `${payslip.payPeriod}${payslip.isDemo ? ' · Fictional demonstration data' : ''}`, rows: detailRows }],
      })
      if (forDownload) setFeedback('In the print dialog, choose Save as PDF to download this payslip.')
    } catch (error) {
      setFeedback(error.message || 'The payslip could not be prepared for download.')
    }
  }
  const financialYears = useMemo(() => {
    const currentStartYear = Number(financialYearOf(currentMonthKey()).split('-')[0])
    return Array.from({ length: 7 }, (_, index) => {
      const year = currentStartYear - index
      return `${year}-${String(year + 1).slice(-2)}`
    })
  }, [])

  return <section id="sla-panel-payslip" className="sla-payslip" role="tabpanel" aria-labelledby="sla-tab-payslip" tabIndex={0}>
    <header className="sla-payslip-heading">
      <div><p className="sla-payslip-eyebrow">SALARY &amp; BENEFITS</p><h2 id="sla-payslip-title">Payslip</h2><p>View and download your salary slips.</p></div>
      <div className="sla-payslip-controls">
        <label><span>Salary month</span><input type="month" value={month} max={currentMonthKey()} onChange={event => { if (event.target.value) { setMonth(event.target.value); setFinancialYear(financialYearOf(event.target.value)) } }} /></label>
        <label><span>Financial year</span><select value={financialYear} onChange={event => { setFinancialYear(event.target.value); setMonth(monthInFinancialYear(event.target.value, month.split('-')[1])) }}>{financialYears.map(year => <option key={year} value={year}>{year}</option>)}</select></label>
        <button type="button" className="sla-payslip-primary" onClick={() => printPayslip(true)} disabled={loading}><FiDownload aria-hidden="true" /> Download Payslip</button>
      </div>
    </header>

    {payslip.isDemo && !loading && <p className="sla-payslip-demo" role="note">Fictional demonstration figures only. No released payroll record is available for {monthLabel(month)}; these figures are not an actual salary record or payment.</p>}
    {!payslip.isDemo && <p className="sla-payslip-released" role="status"><FiCheckCircle aria-hidden="true" /> Released payslip for {monthLabel(month)}</p>}

    <section className="sla-payslip-employee" aria-label="Employee information">
      <h3>Employee Information</h3>
      <dl>{[['Employee Name', payslip.employeeName], ['Employee ID', payslip.employeeId], ['Designation', payslip.designation], ['Department', payslip.department], ['College Name', payslip.collegeName]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{loading ? 'Loading…' : value}</dd></div>)}</dl>
    </section>

    <section className="sla-payslip-summary" aria-label="Salary summary">
      {[
        ['Net Salary', payslip.netSalary, 'net'], ['Basic Salary', payslip.basicSalary, 'basic'],
        ['Allowances', allowanceTotal, 'allowances'], ['Deductions', payslip.totalDeductions, 'deductions'],
        ['Total Earnings', payslip.totalEarnings, 'earnings'],
      ].map(([label, value, tone]) => <article className={`sla-payslip-stat sla-payslip-stat--${tone}`} key={label}><span>{label}</span><strong>{loading ? 'Loading…' : money(value)}</strong></article>)}
    </section>

    <section className="sla-payslip-actions" aria-label="Payslip actions">
      <div><span className="sla-payslip-icon"><FiFileText aria-hidden="true" /></span><div><h3>{monthLabel(month)} payslip</h3><p>{loading ? 'Loading payroll record…' : payslip.isDemo ? 'Fictional demonstration payslip' : `${payslip.employeeName} · ${payslip.employeeId}`}</p></div></div>
      <div className="sla-payslip-buttons">
        <button type="button" onClick={() => setShowDetails(value => !value)} disabled={loading}><FiEye aria-hidden="true" /> {showDetails ? 'Hide Payslip' : 'View Payslip'}</button>
        <button type="button" className="sla-payslip-primary" onClick={() => printPayslip(true)} disabled={loading}><FiDownload aria-hidden="true" /> Download PDF</button>
        <button type="button" onClick={() => printPayslip()} disabled={loading}><FiFileText aria-hidden="true" /> Print Payslip</button>
      </div>
    </section>

    {feedback && <p className="sla-payslip-feedback" role="status">{feedback}</p>}
    {showDetails && <section className="sla-payslip-detail" aria-label="Detailed salary slip">
      <header><div><span className="sla-payslip-icon"><FiClipboard aria-hidden="true" /></span><div><h3>Salary slip details</h3><p>{payslip.payPeriod}</p></div></div><strong>{money(payslip.netSalary)}</strong></header>
      <dl>{detailRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {payslip.isDemo && <p>Fictional demonstration data. This is not an official payslip.</p>}
    </section>}
  </section>
}

export default function StaffAttendanceLeave() {
  const [activeTab, setActiveTab] = useState('attendance')
  const tabs = [
    { id: 'attendance', label: 'Attendance', icon: FiCalendar },
    { id: 'leave', label: 'Leave', icon: FiClipboard },
    { id: 'payslip', label: 'Payslip', icon: FiFileText },
  ]

  return <main className="sla-page">
    <header className="sla-heading">
      <div>
        <p className="sla-eyebrow">DIGITAL CAMPUS / NON-TEACHING STAFF</p>
        <h1>Attendance &amp; Leave</h1>
        <p>Track today's workday, review attendance history, and manage leave requests.</p>
      </div>
    </header>

    <nav className="sla-tabs" aria-label="Attendance, leave, and payslip sections" role="tablist">
      {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" role="tab" id={`sla-tab-${id}`} aria-selected={activeTab === id} aria-controls={`sla-panel-${id}`} className={activeTab === id ? 'is-active' : ''} onClick={() => setActiveTab(id)}><Icon aria-hidden="true" />{label}</button>)}
    </nav>

    <section id="sla-panel-attendance" role="tabpanel" aria-labelledby="sla-tab-attendance" hidden={activeTab !== 'attendance'}>
      <StaffAttendance embedded />
    </section>
    <section id="sla-panel-leave" role="tabpanel" aria-labelledby="sla-tab-leave" hidden={activeTab !== 'leave'}>
      <StaffLeave embedded />
    </section>
    {activeTab === 'payslip' && <PayslipSection />}
  </main>
}
