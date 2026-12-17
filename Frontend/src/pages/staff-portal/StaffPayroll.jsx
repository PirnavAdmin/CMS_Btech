import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDownToLine, Banknote, CalendarClock, CircleAlert, FileText, ReceiptText, RefreshCw, Wallet } from 'lucide-react'
import { facultyPayrollApi } from '../../api/apiEndpoints.js'
import './staff-payroll.css'

const now = new Date()
const currentYear = now.getFullYear()
const currentMonth = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`
const previousMonthDate = new Date(currentYear, now.getMonth() - 1, 1)
const previousMonth = `${previousMonthDate.getFullYear()}-${String(previousMonthDate.getMonth() + 1).padStart(2, '0')}`
const monthNames = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(2024, index, 1)))
const years = Array.from({ length: 12 }, (_, index) => currentYear - index)
const missing = 'Not provided by payroll API'
const display = value => value == null || String(value).trim() === '' ? '—' : String(value)
const formatMonth = value => {
  const [year, month] = String(value || '').split('-')
  return year && month ? new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(Number(year), Number(month) - 1, 1))) : '—'
}
const formatDate = value => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? display(value) : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(date)
}
const formatMoney = value => value == null || value === '' ? '—' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value))
const monthQuery = year => Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`)
const samplePayslips = [
  { payrollId: 'sample-current', payrollMonth: currentMonth, fullName: 'Sample Staff Member', employeeId: 'DEMO-001', designation: 'Laboratory Assistant', department: 'Laboratory Operations', status: 'Paid', basicSalary: 28000, hra: 8400, otherAllowances: 2500, grossSalary: 38900, pf: 1800, professionalTax: 200, otherDeductions: 0, deductions: 2000, netSalary: 36900, payDate: `${currentMonth}-05`, paidAt: `${currentMonth}-05T10:30:00.000Z`, isSample: true },
  { payrollId: 'sample-previous', payrollMonth: previousMonth, fullName: 'Sample Staff Member', employeeId: 'DEMO-001', designation: 'Laboratory Assistant', department: 'Laboratory Operations', status: 'Paid', basicSalary: 28000, hra: 8400, otherAllowances: 2200, grossSalary: 38600, pf: 1800, professionalTax: 200, otherDeductions: 300, deductions: 2300, netSalary: 36300, payDate: `${previousMonth}-05`, paidAt: `${previousMonth}-05T10:30:00.000Z`, isSample: true },
]

function errorText(error) {
  return error?.message || 'Payroll information could not be loaded. Please try again later.'
}

function pdfText(value) {
  return String(value ?? '—').replaceAll('₹', 'INR ').replace(/[–—·]/g, '-').replace(/[^\x20-\x7E]/g, '?').replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)')
}

function downloadPayslipPdf(row) {
  const fields = [
    ['Employee', row.fullName], ['Employee ID', row.employeeId], ['Designation', row.designation], ['Department', row.department],
    ['Pay period', formatMonth(row.payrollMonth)], ['Payment status', row.status], ['Payment date', row.paidAt ? formatDate(row.paidAt) : missing],
    ['Payment reference', row.paymentReference ?? missing],
    ['Basic salary', row.basicSalary ?? missing], ['HRA', row.hra ?? missing], ['Other allowances', row.otherAllowances ?? missing],
    ['Gross salary', row.grossSalary], ['PF', row.pf ?? missing], ['Professional tax', row.professionalTax ?? missing],
    ['Other deductions', row.otherDeductions ?? missing], ['Total deductions', row.deductions], ['Net pay', row.netSalary],
  ]
  const lines = [...(row.isSample ? ['SAMPLE DATA - NOT AN OFFICIAL PAYSLIP'] : []), 'PAYSLIP', ...fields.map(([label, value]) => `${label}: ${value === missing ? missing : label.toLowerCase().includes('salary') || label.toLowerCase().includes('deduction') || label === 'HRA' || label === 'PF' || label === 'Professional tax' || label === 'Other allowances' ? formatMoney(value) : display(value)}`)]
  const streamLines = ['BT', '/F1 18 Tf', '52 790 Td', `(${pdfText(lines[0])}) Tj`, '/F1 10 Tf', ...lines.slice(1).flatMap(line => ['0 -28 Td', `(${pdfText(line)}) Tj`]), 'ET']
  const stream = streamLines.join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n` })
  const xref = pdf.length
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  const blob = new Blob([pdf], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${row.isSample ? 'sample-' : ''}payslip-${row.payrollMonth || 'record'}.pdf`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1200)
}

function SummaryCard({ icon: Icon, label, value, note, loading }) {
  return <article className="sp-payroll-summary-card">
    <span className="sp-payroll-summary-card__icon"><Icon size={18} aria-hidden="true" /></span>
    <div><span>{label}</span><strong>{loading ? 'Loading…' : value}</strong><small>{note}</small></div>
  </article>
}

function PayslipDetails({ row, onClose }) {
  const groups = [
    ['Employee information', [['Employee', row.fullName], ['Employee ID', row.employeeId], ['Designation', row.designation], ['Department', row.department], ['Pay period', formatMonth(row.payrollMonth)]], false],
    ['Earnings', [['Basic salary', row.basicSalary], ['HRA', row.hra], ['Other allowances', row.otherAllowances], ['Gross salary', row.grossSalary]], true],
    ['Deductions and net pay', [['PF', row.pf], ['Professional tax', row.professionalTax], ['Other deductions', row.otherDeductions], ['Total deductions', row.deductions], ['Net pay', row.netSalary]], true],
    ['Payment', [['Payment status', row.status], ['Payment date', row.paidAt ? formatDate(row.paidAt) : null], ['Payment reference', row.paymentReference]], false],
  ]
  return <div className="sp-payroll-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="sp-payroll-dialog" role="dialog" aria-modal="true" aria-labelledby="sp-payroll-dialog-title">
      <header><div><span className="sp-payroll-eyebrow">PAYSLIP DETAILS</span><h2 id="sp-payroll-dialog-title">{formatMonth(row.payrollMonth)}</h2></div><button type="button" aria-label="Close payslip details" className="sp-payroll-icon-button" onClick={onClose}>×</button></header>
      <div className="sp-payroll-detail-groups">{groups.map(([title, entries, monetary]) => <section key={title}>
        <h3>{title}</h3><dl>{entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value == null || value === '' ? <span className="sp-payroll-unavailable">{missing}</span> : monetary ? formatMoney(value) : display(value)}</dd></div>)}</dl>
      </section>)}</div>
      <p className="sp-payroll-integration-note">{row.isSample ? 'Sample data only. These illustrative figures are fictional and are not an official payroll record.' : 'This payslip shows the fields supplied by your payroll service. Individual earning and deduction components are not available in the current API.'}</p>
      <footer><button type="button" className="sp-payroll-button sp-payroll-button--secondary" onClick={onClose}>Close</button><button type="button" className="sp-payroll-button sp-payroll-button--primary" onClick={() => downloadPayslipPdf(row)}><ArrowDownToLine size={15} /> Download PDF</button></footer>
    </section>
  </div>
}

export default function StaffPayroll({ employee }) {
  const [selectedYear, setSelectedYear] = useState(currentYear)
  const [selectedMonth, setSelectedMonth] = useState('all')
  const sampleMode = false
  const [recordsByYear, setRecordsByYear] = useState({})
  const [summaryData, setSummaryData] = useState(null)
  const [loadingYears, setLoadingYears] = useState({})
  const [errorsByYear, setErrorsByYear] = useState({})
  const [selectedPayslip, setSelectedPayslip] = useState(null)
  const [detailError, setDetailError] = useState('')
  const [detailLoading, setDetailLoading] = useState(false)
  const [downloadError, setDownloadError] = useState('')

  const loadYear = useCallback(async year => {
    setLoadingYears(previous => ({ ...previous, [year]: true }))
    setErrorsByYear(previous => ({ ...previous, [year]: '' }))
    try {
      const summary = await facultyPayrollApi.getMySummary({ year })
      const records = Array.isArray(summary?.payslips) ? summary.payslips : []
      const unique = [...new Map(records.map(row => [String(row.payrollId ?? row.id), row])).values()]
        .sort((left, right) => String(right.payrollMonth || '').localeCompare(String(left.payrollMonth || '')))
      setRecordsByYear(previous => ({ ...previous, [year]: unique }))
      if (year === currentYear) setSummaryData(summary)
      else setSummaryData(prev => prev ?? summary)
    } catch (error) {
      setRecordsByYear(previous => ({ ...previous, [year]: [] }))
      setErrorsByYear(previous => ({ ...previous, [year]: errorText(error) }))
    } finally {
      setLoadingYears(previous => ({ ...previous, [year]: false }))
    }
  }, [])

  useEffect(() => { loadYear(currentYear) }, [loadYear])
  useEffect(() => { if (selectedYear !== currentYear && !recordsByYear[selectedYear] && !loadingYears[selectedYear]) loadYear(selectedYear) }, [loadYear, selectedYear, recordsByYear, loadingYears])

  const currentYearRows = recordsByYear[currentYear] || []
  const dashboardRows = sampleMode ? samplePayslips : currentYearRows
  const currentMonthRecord = summaryData?.currentMonthSalary || dashboardRows.find(row => String(row.payrollMonth) === currentMonth)
  const lastPaidRecord = summaryData?.lastPaidSalary || dashboardRows[0]
  const nextExpectedSalaryDate = summaryData?.nextExpectedSalaryDate || null
  const selectedRows = sampleMode ? samplePayslips.filter(row => String(row.payrollMonth).startsWith(`${selectedYear}-`)) : recordsByYear[selectedYear] || []
  const visibleRows = useMemo(() => selectedRows.filter(row => selectedMonth === 'all' || String(row.payrollMonth).endsWith(`-${selectedMonth}`)), [selectedRows, selectedMonth])

  const openDetails = async row => {
    setSelectedPayslip(null)
    setDetailError('')
    setDetailLoading(true)
    try {
      const detail = await facultyPayrollApi.getById(row.payrollId ?? row.id)
      setSelectedPayslip(detail)
    } catch (error) {
      setDetailError(errorText(error))
    } finally {
      setDetailLoading(false)
    }
  }

  const download = row => {
    setDownloadError('')
    try { downloadPayslipPdf(row) } catch (error) { setDownloadError(errorText(error)) }
  }

  const refresh = () => {
    setRecordsByYear(previous => { const next = { ...previous }; delete next[selectedYear]; return next })
    loadYear(selectedYear)
    if (selectedYear !== currentYear) loadYear(currentYear)
  }

  return <main className="sp-payroll-page">
    <header className="sp-payroll-heading"><div className="sp-payroll-heading__title"><span className="sp-payroll-heading__icon"><ReceiptText size={21} aria-hidden="true" /></span><div><span className="sp-payroll-eyebrow">STAFF PORTAL / MY EMPLOYMENT</span><h1>Payroll &amp; Payslips</h1><p>Your personal salary statements and payment history.</p></div></div>
      {!sampleMode && <div className="sp-payroll-heading__actions"><button type="button" className="sp-payroll-button sp-payroll-button--secondary" onClick={refresh} disabled={Boolean(loadingYears[selectedYear])}><RefreshCw size={15} /> Refresh</button></div>}
    </header>

    {sampleMode && <div className="sp-payroll-sample-banner" role="status"><strong>Sample preview</strong><span>These fabricated figures are for preview only. They are not official salary records and are separate from your actual payroll data.</span></div>}
    <section className="sp-payroll-summary" aria-label="Payroll summary">
      <SummaryCard icon={Wallet} label="Current Month Salary" value={formatMoney(currentMonthRecord?.netSalary)} note={currentMonthRecord ? `${sampleMode ? 'Sample net pay' : 'Net pay'} · ${formatMonth(currentMonthRecord.payrollMonth)}` : 'No released payslip for this month'} loading={!sampleMode && Boolean(loadingYears[currentYear])} />
      <SummaryCard icon={Banknote} label="Last Paid Salary" value={formatMoney(lastPaidRecord?.netSalary)} note={lastPaidRecord ? `${sampleMode ? 'Sample net pay' : 'Net pay'} · ${formatMonth(lastPaidRecord.payrollMonth)}` : `No paid payslip returned for ${currentYear}`} loading={!sampleMode && Boolean(loadingYears[currentYear])} />
      <SummaryCard icon={FileText} label="Payment Status" value={summaryData?.paymentStatus || currentMonthRecord?.status || 'No payment record'} note={sampleMode ? 'Sample status' : 'Latest released payroll status'} loading={!sampleMode && Boolean(loadingYears[currentYear])} />
      <SummaryCard icon={CalendarClock} label="Next Expected Salary Date" value={nextExpectedSalaryDate ? formatDate(nextExpectedSalaryDate) : 'Not scheduled'} note={nextExpectedSalaryDate ? 'Scheduled payday from payroll' : 'No upcoming payday scheduled yet'} loading={!sampleMode && Boolean(loadingYears[currentYear])} />
    </section>

    <section className="sp-payroll-panel" aria-labelledby="sp-payslips-title">
      <header className="sp-payroll-panel__heading"><div><h2 id="sp-payslips-title">My Payslips</h2><p>Released salary statements and payment history.</p></div>
        <div className="sp-payroll-filters"><label>Month<select value={selectedMonth} onChange={event => setSelectedMonth(event.target.value)}><option value="all">All months</option>{monthNames.map((month, index) => <option value={String(index + 1).padStart(2, '0')} key={month}>{month}</option>)}</select></label>
          <label>Year<select value={selectedYear} onChange={event => setSelectedYear(Number(event.target.value))}>{years.map(year => <option key={year} value={year}>{year}</option>)}</select></label></div>
      </header>
      <p className="sp-payroll-integration-note">{sampleMode ? 'Sample payslips are shown for layout preview only. Turn off sample preview to return to official employee payroll records.' : 'Only payslips returned by the authorized employee payroll service are shown. Pending payroll and future payment dates are not exposed by the current service.'}</p>
      {!sampleMode && errorsByYear[selectedYear] && <div className={`sp-payroll-alert${selectedRows.length ? ' sp-payroll-alert--warning' : ''}`} role={selectedRows.length ? 'status' : 'alert'}><CircleAlert size={16} />{errorsByYear[selectedYear]}</div>}
      {detailError && <div className="sp-payroll-alert" role="alert"><CircleAlert size={16} />Payslip details could not be opened: {detailError}</div>}
      {downloadError && <div className="sp-payroll-alert" role="alert"><CircleAlert size={16} />PDF could not be downloaded: {downloadError}</div>}
      {!sampleMode && loadingYears[selectedYear] && <div className="sp-payroll-state" role="status"><span className="sp-payroll-spinner" />Loading your payslips…</div>}
      {sampleMode && !selectedRows.length && <div className="sp-payroll-state"><FileText size={22} /><strong>No sample records for this year</strong><span>Select {currentYear} to preview the included sample payslips.</span></div>}
      {!sampleMode && !loadingYears[selectedYear] && !errorsByYear[selectedYear] && !selectedRows.length && <div className="sp-payroll-state"><FileText size={22} /><strong>No payslips available</strong><span>No released salary records were returned for {selectedYear}. If payroll is not connected for your account, ask your administrator to enable the employee payroll service.</span></div>}
      {(sampleMode || !loadingYears[selectedYear]) && selectedRows.length > 0 && <div className="sp-payroll-table-wrap"><table className="sp-payroll-table"><thead><tr><th>Month and year</th><th>Gross salary</th><th>Total deductions</th><th>Net salary</th><th>Payment status</th><th>Payment date</th><th>Actions</th></tr></thead><tbody>
        {visibleRows.map(row => <tr key={row.payrollId ?? row.id}><td><strong>{formatMonth(row.payrollMonth)}</strong>{row.isSample && <span className="sp-payroll-sample-tag">Sample</span>}</td><td>{formatMoney(row.grossSalary)}</td><td>{formatMoney(row.deductions)}</td><td><strong>{formatMoney(row.netSalary)}</strong></td><td><span className="sp-payroll-status">{display(row.status)}</span></td><td>{formatDate(row.paidAt)}</td><td><div className="sp-payroll-row-actions"><button type="button" onClick={() => row.isSample ? setSelectedPayslip(row) : openDetails(row)} disabled={detailLoading} title="View payslip details">View Payslip</button><button type="button" onClick={() => download(row)} title="Download payslip PDF" aria-label={`Download payslip PDF for ${formatMonth(row.payrollMonth)}`}><ArrowDownToLine size={14} /></button></div></td></tr>)}
      </tbody></table>{visibleRows.length === 0 && <div className="sp-payroll-filter-empty">No payslips for {monthNames[Number(selectedMonth) - 1]} {selectedYear}.</div>}</div>}
    </section>

    {detailLoading && <div className="sp-payroll-toast" role="status"><span className="sp-payroll-spinner" />Loading payslip details…</div>}
    {selectedPayslip && <PayslipDetails row={selectedPayslip} onClose={() => setSelectedPayslip(null)} />}
    <span className="sp-payroll-employee-context">Signed in as {display(employee?.name)} · {display(employee?.employeeId || employee?.designation)}</span>
  </main>
}
