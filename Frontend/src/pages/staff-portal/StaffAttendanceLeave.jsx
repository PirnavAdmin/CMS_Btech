import { useEffect, useMemo, useState } from 'react'
import { FiCalendar, FiCheckCircle, FiChevronLeft, FiChevronRight, FiClipboard, FiDownload, FiEye, FiFileText } from 'react-icons/fi'
import StaffAttendance from './StaffAttendance.jsx'
import StaffLeave from './StaffLeave.jsx'
import { facultyPayrollApi, profileApi } from '../../api/apiEndpoints.js'
import { printSingleRecord } from '../../utils/exportUtils.js'
import './staff-attendance-leave.css'

const pirnavLogo = `${import.meta.env.BASE_URL}pirnav.png`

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
  employeeName: 'Manisha', employeeId: 'DEMO-EMP-001', designation: 'Accountant (demonstration)',
  department: 'Finance (demonstration)', collegeName: 'Pirnav Engineering College', payPeriod: monthLabel(month), basicSalary: 35000, hra: 14000,
  da: 5000, otherAllowances: 6000, pfDeduction: 4200, professionalTax: 200, tds: 0, otherDeductions: 0,
  totalEarnings: 60000, totalDeductions: 4400, netSalary: 55600, isDemo: true,
})

const escapeHtml = value => String(value ?? '').replace(/[&<>\"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' })[character])
const pdfText = value => String(value ?? '').normalize('NFKD').replace(/₹/g, 'INR ').replace(/[^\x20-\x7E]/g, '').replace(/([\\()])/g, '\\$1')

function createPayslipPdf(payslip, month, financialYear, detailRows) {
  const left = 54
  const commands = ['0.06 0.53 0.50 rg', '0 770 504 72 re f', '1 1 1 rg', `BT /F1 20 Tf ${left} 813 Td (${pdfText(payslip.collegeName)}) Tj ET`, 'BT /F1 12 Tf 54 789 Td (EMPLOYEE SALARY SLIP) Tj ET', '0 0 0 rg']
  commands.push(`BT /F1 10 Tf ${left} 744 Td (Financial year: ${pdfText(financialYear)}     Salary month: ${pdfText(monthLabel(month))}) Tj ET`)
  commands.push('0.91 0.94 0.97 rg 54 704 504 22 re f', '0 0 0 rg', 'BT /F1 11 Tf 64 711 Td (EMPLOYEE DETAILS) Tj ET')
  const employeeRows = [['Employee Name', payslip.employeeName], ['Employee ID', payslip.employeeId], ['Designation', payslip.designation], ['Department', payslip.department]]
  let y = 687
  for (const [label, value] of employeeRows) { commands.push(`BT /F1 10 Tf 62 ${y} Td (${pdfText(label)}: ${pdfText(value)}) Tj ET`); y -= 19 }
  commands.push('0.91 0.94 0.97 rg 54 596 244 22 re f 314 596 244 22 re f', '0 0 0 rg', 'BT /F1 11 Tf 64 603 Td (EARNINGS) Tj ET', 'BT /F1 11 Tf 324 603 Td (DEDUCTIONS) Tj ET')
  const earnings = detailRows.filter(([label]) => ['Basic Salary', 'House Rent Allowance (HRA)', 'Dearness Allowance (DA)', 'Other Allowances', 'Gross Salary'].includes(label))
  const deductions = detailRows.filter(([label]) => ['Provident Fund (PF)', 'Professional Tax', 'TDS', 'Other Deductions', 'Total Deductions'].includes(label))
  y = 577
  for (let index = 0; index < Math.max(earnings.length, deductions.length); index += 1) {
    const earning = earnings[index]
    const deduction = deductions[index]
    if (earning) commands.push(`BT /F1 9 Tf 60 ${y} Td (${pdfText(earning[0])}) Tj ET`, `BT /F1 9 Tf 205 ${y} Td (${pdfText(earning[1])}) Tj ET`)
    if (deduction) commands.push(`BT /F1 9 Tf 320 ${y} Td (${pdfText(deduction[0])}) Tj ET`, `BT /F1 9 Tf 495 ${y} Td (${pdfText(deduction[1])}) Tj ET`)
    commands.push(`0.82 0.86 0.90 RG 54 ${y - 6} m 298 ${y - 6} l S 314 ${y - 6} m 558 ${y - 6} l S`)
    y -= 20
  }
  commands.push('0.06 0.53 0.50 rg 54 125 504 38 re f', '1 1 1 rg', `BT /F1 13 Tf 66 139 Td (NET TAKE-HOME SALARY     ${pdfText(money(payslip.netSalary))}) Tj ET`, '0 0 0 rg', `BT /F1 9 Tf 54 98 Td (Payment date: ${pdfText(payslip.paymentDate || 'Not issued - demonstration preview')}) Tj ET`, `BT /F1 9 Tf 54 82 Td (Payment status: ${pdfText(payslip.paymentStatus || 'Preview only - no payment made')}) Tj ET`)
  if (payslip.isDemo) commands.push('BT /F1 9 Tf 54 56 Td (FICTIONAL DEMONSTRATION DATA - NOT AN OFFICIAL PAYSLIP OR PAYMENT RECORD) Tj ET')
  const content = commands.join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 864] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${new TextEncoder().encode(content).length} >>\nstream\n${content}\nendstream`,
  ]
  let document = '%PDF-1.4\n'
  const offsets = [0]
  for (let index = 0; index < objects.length; index += 1) { offsets.push(new TextEncoder().encode(document).length); document += `${index + 1} 0 obj\n${objects[index]}\nendobj\n` }
  const xrefOffset = new TextEncoder().encode(document).length
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  return new Blob([document], { type: 'application/pdf' })
}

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
    if (!record && String(employee?.fullName || '').trim().toLowerCase() === 'manisha') return demoPayslip(month)
    if (!record) return {
      employeeName: employee?.fullName || 'Signed-in employee', employeeId: employee?.identifier || 'Unavailable',
      designation: employee?.designation || 'Unavailable', department: employee?.department || 'Unavailable',
      collegeName: employee?.collegeName || 'Unavailable', payPeriod: monthLabel(month), isDemo: false, unavailable: true,
      basicSalary: null, hra: null, da: null, otherAllowances: null, pfDeduction: null, professionalTax: null,
      tds: null, otherDeductions: null, totalEarnings: null, totalDeductions: null, netSalary: null,
    }
    const basicSalary = amountFrom(record, 'basicSalary', 'basic', 'BasicSalary')
    const hra = amountFrom(record, 'hra', 'houseRentAllowance', 'Hra')
    const da = amountFrom(record, 'da', 'dearnessAllowance', 'Da')
    const otherAllowances = amountFrom(record, 'otherAllowances', 'allowances', 'OtherAllowances')
    const totalEarnings = amountFrom(record, 'totalEarnings', 'grossSalary', 'gross', 'GrossSalary')
    const totalDeductions = amountFrom(record, 'totalDeductions', 'deductions', 'Deductions')
    return {
      employeeName: record.fullName || record.employeeName || employee?.fullName || 'Manisha',
      employeeId: record.employeeId || record.employeeCode || employee?.identifier || 'Unavailable',
      designation: record.designation || employee?.designation || 'Unavailable',
      department: record.department || employee?.department || 'Unavailable',
      collegeName: record.collegeName || employee?.collegeName || 'Unavailable',
      payPeriod: monthLabel(month), basicSalary, hra, da, otherAllowances,
      pfDeduction: amountFrom(record, 'pfDeduction', 'providentFundDeduction', 'pf'),
      professionalTax: amountFrom(record, 'professionalTax', 'professionalTaxDeduction'),
      tds: amountFrom(record, 'tds', 'tdsDeduction', 'incomeTaxDeduction'),
      otherDeductions: amountFrom(record, 'otherDeductions', 'otherDeduction'),
      totalEarnings, totalDeductions,
      netSalary: amountFrom(record, 'netSalary', 'net', 'NetSalary'),
      paymentDate: record.payDate || record.paymentDate || record.paidAt || '',
      paymentStatus: record.status || 'Paid', isDemo: false,
    }
  }, [record, employee, month])

  const allowanceTotal = payslip.isDemo
    ? payslip.hra + payslip.da + payslip.otherAllowances
    : [payslip.hra, payslip.da, payslip.otherAllowances].every(value => value != null)
      ? payslip.hra + payslip.da + payslip.otherAllowances
      : null
  const detailRows = [
    ['Employee Name', payslip.employeeName], ['Employee ID', payslip.employeeId],
    ['Designation', payslip.designation], ['Department', payslip.department], ['Financial Year', financialYear], ['Salary Month', monthLabel(month)],
    ['Basic Salary', money(payslip.basicSalary)], ['House Rent Allowance (HRA)', money(payslip.hra)], ['Dearness Allowance (DA)', money(payslip.da)],
    ['Other Allowances', money(payslip.otherAllowances)], ['Gross Salary', money(payslip.totalEarnings)], ['Provident Fund (PF)', money(payslip.pfDeduction)],
    ['Professional Tax', money(payslip.professionalTax)], ['TDS', money(payslip.tds)], ['Other Deductions', money(payslip.otherDeductions)],
    ['Total Deductions', money(payslip.totalDeductions)], ['Net Salary / Take-home Salary', money(payslip.netSalary)],
    ['Payment Date', payslip.paymentDate || 'Not issued'], ['Payment Status', payslip.paymentStatus || (payslip.isDemo ? 'Preview only - no payment made' : 'Unavailable')],
  ]
  const printPayslip = () => {
    try {
      printSingleRecord({
        title: `EMPLOYEE SALARY SLIP · ${payslip.employeeName}`,
        sections: [{ title: `${payslip.payPeriod}${payslip.isDemo ? ' · Fictional demonstration data' : ''}`, rows: detailRows }],
      })
    } catch (error) {
      setFeedback(error.message || 'The payslip could not be printed.')
    }
  }
  const downloadPayslip = () => {
    try {
      const blob = createPayslipPdf(payslip, month, financialYear, detailRows)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `payslip-${month}-${String(payslip.employeeName).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setFeedback(`PDF downloaded for ${monthLabel(month)}.`)
    } catch (error) {
      setFeedback(error.message || 'The PDF could not be downloaded.')
    }
  }
  const changeMonth = offset => {
    const date = new Date(`${month}-01T12:00:00`)
    date.setMonth(date.getMonth() + offset)
    const next = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    if (next <= currentMonthKey()) { setMonth(next); setFinancialYear(financialYearOf(next)) }
  }
  const financialYears = useMemo(() => {
    const currentStartYear = Number(financialYearOf(currentMonthKey()).split('-')[0])
    return Array.from({ length: 7 }, (_, index) => {
      const year = currentStartYear - index
      return `${year}-${String(year + 1).slice(-2)}`
    })
  }, [])

  return <section className="sla-payslip" aria-label="My Payslip">
    <header className="sla-payslip-heading">
      <div className="sla-payslip-brand"><img src={pirnavLogo} alt="Pirnav Engineering College logo" /><div><p className="sla-payslip-eyebrow">SALARY &amp; BENEFITS</p><h2 id="sla-payslip-title">My Payslip</h2><p>View and download your salary slips.</p></div></div>
      <div className="sla-payslip-controls">
        <label><span>Salary month</span><input type="month" value={month} max={currentMonthKey()} onChange={event => { if (event.target.value) { setMonth(event.target.value); setFinancialYear(financialYearOf(event.target.value)) } }} /></label>
        <label><span>Financial year</span><select value={financialYear} onChange={event => { setFinancialYear(event.target.value); setMonth(monthInFinancialYear(event.target.value, month.split('-')[1])) }}>{financialYears.map(year => <option key={year} value={year}>{year}</option>)}</select></label>
      </div>
    </header>

    {payslip.isDemo && !loading && <p className="sla-payslip-demo" role="note">No released payslip is available for {monthLabel(month)}. The figures below are fictional demonstration data for preview only and do not represent an actual salary record or payment.</p>}
    {payslip.unavailable && !loading && <p className="sla-payslip-demo" role="status">No payslip is available for {payslip.employeeName} in {monthLabel(month)}. A demonstration preview is available only for the Manisha employee profile.</p>}
    {!payslip.isDemo && !payslip.unavailable && <p className="sla-payslip-released" role="status"><FiCheckCircle aria-hidden="true" /> Released payslip for {monthLabel(month)}</p>}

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
        <button type="button" onClick={() => changeMonth(-1)} disabled={loading}><FiChevronLeft aria-hidden="true" /> Previous Month</button>
        <button type="button" onClick={() => changeMonth(1)} disabled={loading || month >= currentMonthKey()}>Next Month <FiChevronRight aria-hidden="true" /></button>
        <button type="button" onClick={() => setShowDetails(value => !value)} disabled={loading}><FiEye aria-hidden="true" /> {showDetails ? 'Hide Payslip' : 'View Payslip'}</button>
        <button type="button" className="sla-payslip-primary" onClick={downloadPayslip} disabled={loading}><FiDownload aria-hidden="true" /> Download PDF</button>
        <button type="button" onClick={() => printPayslip()} disabled={loading}><FiFileText aria-hidden="true" /> Print Payslip</button>
      </div>
    </section>

    {feedback && <p className="sla-payslip-feedback" role="status">{feedback}</p>}
    {showDetails && <section className="sla-payslip-detail" aria-label="Detailed salary slip">
      <header><div className="sla-slip-title"><img src={pirnavLogo} alt="" /><div><h3>EMPLOYEE SALARY SLIP</h3><p>{payslip.collegeName} · {payslip.payPeriod}</p></div></div><strong>{money(payslip.netSalary)}</strong></header>
      <div className="sla-slip-tables">
        <section><h4>Earnings</h4><dl>{detailRows.filter(([label]) => ['Basic Salary', 'House Rent Allowance (HRA)', 'Dearness Allowance (DA)', 'Other Allowances', 'Gross Salary'].includes(label)).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>
        <section><h4>Deductions</h4><dl>{detailRows.filter(([label]) => ['Provident Fund (PF)', 'Professional Tax', 'TDS', 'Other Deductions', 'Total Deductions'].includes(label)).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>
      </div>
      <p className="sla-slip-net"><span>Net Salary / Take-home Salary</span><strong>{money(payslip.netSalary)}</strong></p>
      <dl className="sla-slip-payment">{detailRows.filter(([label]) => ['Payment Date', 'Payment Status'].includes(label)).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {payslip.isDemo && <p>Fictional demonstration data. This is not an official payslip.</p>}
    </section>}
  </section>
}

export default function StaffAttendanceLeave() {
  const [activeTab, setActiveTab] = useState('attendance')
  const tabs = [
    { id: 'attendance', label: 'Attendance', icon: FiCalendar },
    { id: 'leave', label: 'Leave', icon: FiClipboard },
    { id: 'payslip', label: 'My Payslip', icon: FiFileText },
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
    <section id="sla-panel-payslip" role="tabpanel" aria-labelledby="sla-tab-payslip" hidden={activeTab !== 'payslip'}>{activeTab === 'payslip' && <PayslipSection />}</section>
  </main>
}
