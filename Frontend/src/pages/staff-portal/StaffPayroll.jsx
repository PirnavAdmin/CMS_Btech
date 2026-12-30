import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDownToLine, Banknote, CalendarClock, CircleAlert, FileText, Landmark, ReceiptText, RefreshCw, Wallet } from 'lucide-react'
import { facultyPayrollApi } from '../../api/apiEndpoints.js'
import { accountantPreviewData } from './accountantPreviewData.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
import Pagination, { DEFAULT_PAGE_SIZE as PAGE_SIZE } from '../../components/common/Pagination.jsx'
import { useStaffCollegeInfo } from './StaffPortalLayout.jsx'
import './staff-payroll.css'

const now = new Date()
const currentYear = now.getFullYear()
const currentMonth = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`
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
function errorText(error) {
  if (error?.status === 404) return error?.message || 'This payroll record was not found for your staff account. Refresh the list and try again.'
  return error?.message || 'Payroll information could not be loaded. Please try again later.'
}

function pdfText(value) {
  return String(value ?? '—').replaceAll('₹', 'INR ').replace(/[–—·]/g, '-').replace(/[^\x20-\x7E]/g, '?').replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)')
}

function downloadPayslipPdf(row, collegeName = '') {
  const commands = []
  const rect = (x, y, width, height, color) => commands.push(`${color} rg ${x} ${y} ${width} ${height} re f`)
  const strokeRect = (x, y, width, height, color) => commands.push(`${color} RG 0.7 w ${x} ${y} ${width} ${height} re S`)
  const rule = (x1, y1, x2, y2, color = '0.84 0.88 0.92') => commands.push(`${color} RG 0.6 w ${x1} ${y1} m ${x2} ${y2} l S`)
  const text = (x, y, size, value, { bold = false, color = '0.12 0.18 0.26' } = {}) => commands.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${color} rg ${x} ${y} Td (${pdfText(value)}) Tj ET`)
  const amount = value => value == null || value === '' ? missing : formatMoney(value)

  rect(0, 728, 595, 114, '0.09 0.20 0.34')
  text(48, 805, 9, 'PAYROLL STATEMENT', { bold: true, color: '0.76 0.87 0.95' })
  text(48, 778, 17, display(collegeName || 'Staff Payroll').toLocaleUpperCase('en-IN').slice(0, 34), { bold: true, color: '1 1 1' })
  text(48, 754, 10, 'Confidential employee document', { color: '0.84 0.89 0.94' })
  text(390, 800, 8, 'PAY PERIOD', { bold: true, color: '0.76 0.87 0.95' })
  text(390, 778, 13, formatMonth(row.payrollMonth), { bold: true, color: '1 1 1' })
  text(390, 754, 9, `Status: ${display(row.status)}`, { color: '0.9 0.94 0.98' })

  text(48, 699, 11, 'EMPLOYEE INFORMATION', { bold: true })
  const employeeFields = [
    ['Employee name', row.fullName], ['Employee ID', row.employeeId],
    ['Designation', row.designation], ['Department', row.department],
  ]
  employeeFields.forEach(([label, value], index) => {
    const column = index % 2
    const line = Math.floor(index / 2)
    const x = column ? 316 : 48
    const y = 674 - line * 27
    text(x, y, 8, label.toUpperCase(), { color: '0.38 0.45 0.54' })
    text(x, y - 13, 10, display(value).slice(0, 42), { bold: true })
  })
  rule(48, 615, 547, 615)

  const drawTable = (x, title, rows, totalLabel, totalValue) => {
    const width = 241
    const top = 594
    rect(x, top - 25, width, 25, '0.91 0.95 0.97')
    strokeRect(x, top - 181, width, 181, '0.82 0.87 0.91')
    text(x + 10, top - 17, 10, title, { bold: true })
    let y = top - 44
    rows.forEach(([label, value], index) => {
      if (index) rule(x + 9, y + 12, x + width - 9, y + 12, '0.9 0.92 0.94')
      text(x + 10, y, 8, label, { color: '0.31 0.39 0.48' })
      const formatted = amount(value)
      text(x + 10, y - 12, 8, formatted === missing ? 'Not provided by payroll API' : formatted, { bold: true })
      y -= 34
    })
    rule(x + 9, top - 151, x + width - 9, top - 151, '0.7 0.77 0.84')
    text(x + 10, top - 169, 8, totalLabel.toUpperCase(), { bold: true })
    text(x + width - 110, top - 169, 9, amount(totalValue), { bold: true, color: '0.08 0.35 0.59' })
  }
  const gross = Number(row.grossSalary) || 0
  const hra = Number(row.hra) || 0
  const otherAllowBase = Number(row.otherAllowances) || 0
  const basic = Number(row.basicSalary) || (hra + otherAllowBase === 0 ? gross : 0)
  const otherAllow = otherAllowBase + Math.max(0, gross - (basic + hra + otherAllowBase))
  const totalDed = Number(row.deductions) || 0
  const pf = Number(row.pf) || 0
  const pt = Number(row.professionalTax) || 0
  const otherDed = (Number(row.otherDeductions) || 0) + Math.max(0, totalDed - (pf + pt + (Number(row.otherDeductions) || 0)))
  drawTable(48, 'Earnings', [
    ['Basic salary', basic], ['House rent allowance', hra], ['Other allowances', otherAllow],
  ], 'Gross salary', row.grossSalary)
  drawTable(306, 'Deductions', [
    ['Provident fund', pf], ['Professional tax', pt], ['Other deductions', otherDed],
  ], 'Total deductions', row.deductions)

  rect(48, 322, 499, 51, '0.91 0.96 0.94')
  strokeRect(48, 322, 499, 51, '0.75 0.85 0.81')
  text(64, 352, 9, 'NET PAY', { bold: true, color: '0.13 0.42 0.34' })
  text(64, 333, 8, 'Take-home pay for this period', { color: '0.35 0.44 0.43' })
  text(414, 341, 16, amount(row.netSalary), { bold: true, color: '0.08 0.38 0.29' })

  text(48, 294, 10, 'PAYMENT INFORMATION', { bold: true })
  const paymentFields = [
    ['Payment date', row.paidAt ? formatDate(row.paidAt) : missing],
    ['Payment status', display(row.status)],
    ['Payment reference', row.paymentReference || missing],
  ]
  paymentFields.forEach(([label, value], index) => {
    const x = 48 + index * 170
    text(x, 273, 8, label.toUpperCase(), { color: '0.38 0.45 0.54' })
    text(x, 257, 9, String(value).slice(0, 28), { bold: true })
  })
  rule(48, 237, 547, 237)
  text(48, 216, 8, 'This statement contains confidential payroll information for the named employee.', { color: '0.4 0.46 0.53' })

  const stream = commands.join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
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
  anchor.download = `payslip-${row.payrollMonth || 'record'}.pdf`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1200)
}

function SummaryCard({ icon: Icon, label, value, note, loading }) {
  return <article className="sp-payroll-summary-card">
    <span className="sp-payroll-summary-card__icon"><Icon size={18} aria-hidden="true" /></span>
    <div><span>{label}</span><strong>{loading ? 'Loading…' : value}</strong><small>{note}</small></div>
  </article>
}

function PayslipDetails({ row, onClose, collegeName, collegeLogo }) {
  const detail = (label, value) => <div key={label}><dt>{label}</dt><dd>{display(value)}</dd></div>
  const moneyRow = (label, value, total = false) => <tr key={label} className={total ? 'sp-payslip-total-row' : undefined}><td>{label}</td><td>{value == null || value === '' ? <span className="sp-payroll-unavailable">{missing}</span> : formatMoney(value)}</td></tr>
  return <div className="sp-payroll-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="sp-payroll-dialog" role="dialog" aria-modal="true" aria-labelledby="sp-payroll-dialog-title">
      <header className="sp-payroll-dialog-toolbar"><span className="sp-payroll-eyebrow">PAYSLIP DOCUMENT</span><button type="button" aria-label="Close payslip details" className="sp-payroll-icon-button" onClick={onClose}>×</button></header>
      <article className="sp-payslip-document">
        <header className="sp-payslip-document__header"><div className="sp-payslip-employer">{collegeLogo ? <img src={collegeLogo} alt="" /> : <span><Landmark size={21} aria-hidden="true" /></span>}<div><strong>{display(collegeName || 'Staff Payroll')}</strong><small>Payroll &amp; Human Resources</small></div></div><div className="sp-payslip-period"><span>SALARY SLIP</span><h2 id="sp-payroll-dialog-title">{formatMonth(row.payrollMonth)}</h2><span className="sp-payroll-status">{display(row.status)}</span></div></header>
        <section className="sp-payslip-employee"><h3>Employee details</h3><dl>{[
          ['Employee name', row.fullName], ['Employee ID', row.employeeId], ['Designation', row.designation], ['Department', row.department], ['Pay period', formatMonth(row.payrollMonth)],
        ].map(([label, value]) => detail(label, value))}</dl></section>
        <div className="sp-payslip-breakdown">
          {(() => {
            const gross = Number(row.grossSalary) || 0
            const hra = Number(row.hra) || 0
            const otherAllowBase = Number(row.otherAllowances) || 0
            const basic = Number(row.basicSalary) || (hra + otherAllowBase === 0 ? gross : 0)
            const otherAllow = otherAllowBase + Math.max(0, gross - (basic + hra + otherAllowBase))
            const totalDed = Number(row.deductions) || 0
            const pf = Number(row.pf) || 0
            const pt = Number(row.professionalTax) || 0
            const otherDed = (Number(row.otherDeductions) || 0) + Math.max(0, totalDed - (pf + pt + (Number(row.otherDeductions) || 0)))
            return <>
              <section><header><span>01</span><h3>Earnings</h3></header><table><tbody>{[
                moneyRow('Basic salary', basic), moneyRow('HRA', hra), moneyRow('Other allowances', otherAllow), moneyRow('Gross salary', row.grossSalary, true),
              ]}</tbody></table></section>
              <section><header><span>02</span><h3>Deductions</h3></header><table><tbody>{[
                moneyRow('Provident fund', pf), moneyRow('Professional tax', pt), moneyRow('Other deductions', otherDed), moneyRow('Total deductions', row.deductions, true),
              ]}</tbody></table></section>
            </>
          })()}
        </div>
        <section className="sp-payslip-net"><div><span>NET PAY</span><small>Take-home pay for this period</small></div><strong>{formatMoney(row.netSalary)}</strong></section>
        <section className="sp-payslip-payment"><h3>Payment information</h3><dl>{[
          ['Payment status', row.status], ['Payment date', row.paidAt ? formatDate(row.paidAt) : missing], ['Payment reference', row.paymentReference || missing],
        ].map(([label, value]) => detail(label, value))}</dl></section>
        <p className="sp-payslip-footnote">Confidential payroll information for the named employee. Individual earning and deduction components are shown only when supplied by the payroll service.</p>
      </article>
      <footer><button type="button" className="sp-payroll-button sp-payroll-button--secondary" onClick={onClose}>Close</button><button type="button" className="sp-payroll-button sp-payroll-button--primary" onClick={() => downloadPayslipPdf(row, collegeName)} disabled={!row.releaseEligible} title={row.releaseEligible ? 'Download released payslip' : 'Payslip available after payment and release'}><ArrowDownToLine size={15} /> Download PDF</button></footer>
    </section>
  </div>
}

export default function StaffPayroll({ employee, personalOnly = false }) {
  const { collegeName, collegeLogo } = useStaffCollegeInfo()
  const [selectedYear, setSelectedYear] = useState(currentYear)
  const [selectedMonth, setSelectedMonth] = useState('all')
  const [page, setPage] = useState(1)
  const pageSize = PAGE_SIZE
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
      if (isPortalPreview()) {
        const candidates = [...accountantPreviewData.currentPayroll, ...accountantPreviewData.payroll]
          .filter(row => Number(String(row.payrollMonth).slice(0, 4)) === Number(year))
          .filter(row => !personalOnly || String(row.employeeId) === String(employee?.employeeId))
          .map(row => ({ ...row, id: row.payrollId, paidAt: row.payDate, scheduledPayday: row.payDate, basicSalary: Math.round(row.grossSalary * 0.65), hra: Math.round(row.grossSalary * 0.2), otherAllowances: Math.round(row.grossSalary * 0.15), pf: Math.round(row.deductions * 0.7), professionalTax: Math.round(row.deductions * 0.3), releaseEligible: row.status === 'PAID' }))
        setRecordsByYear(previous => ({ ...previous, [year]: candidates }))
        if (year === currentYear) setSummaryData({ payslips: candidates, currentMonthSalary: candidates.find(row => row.payrollMonth === currentMonth), lastPaidSalary: candidates.find(row => String(row.status).toUpperCase() === 'PAID') })
        setErrorsByYear(previous => ({ ...previous, [year]: '' }))
        return
      }
      const summary = await facultyPayrollApi.getMySummary({ year })
      if (personalOnly && !Array.isArray(summary?.payslips)) throw new Error('Payroll summary unavailable')
      const records = Array.isArray(summary?.payslips) ? summary.payslips : []
      const unique = [...new Map(records.map(row => [String(row.payrollId ?? row.id), row])).values()]
        .sort((left, right) => String(right.payrollMonth || '').localeCompare(String(left.payrollMonth || '')))
      setRecordsByYear(previous => ({ ...previous, [year]: unique }))
      if (year === currentYear) setSummaryData(summary)
      setErrorsByYear(previous => ({ ...previous, [year]: '' }))
    } catch (error) {
      setRecordsByYear(previous => ({ ...previous, [year]: [] }))
      setErrorsByYear(previous => ({ ...previous, [year]: errorText(error) }))
    } finally {
      setLoadingYears(previous => ({ ...previous, [year]: false }))
    }
  }, [employee?.employeeId, personalOnly])

  useEffect(() => { loadYear(currentYear) }, [loadYear])
  useEffect(() => { if (selectedYear !== currentYear && !recordsByYear[selectedYear] && !loadingYears[selectedYear]) loadYear(selectedYear) }, [loadYear, selectedYear, recordsByYear, loadingYears])

  const currentYearRows = recordsByYear[currentYear] || []
  const currentYearChecked = Object.prototype.hasOwnProperty.call(recordsByYear, currentYear)
  const currentYearError = errorsByYear[currentYear] || ''
  const currentYearRestricted = /403|forbidden|permission|access denied/i.test(currentYearError)
  const currentYearBackendOutdated = /employee payroll endpoint|payroll migration/i.test(currentYearError)
  const integrationStatus = loadingYears[currentYear] ? 'Checking payroll API'
      : currentYearError ? currentYearRows.length ? 'Partially connected' : currentYearRestricted ? 'Access restricted' : currentYearBackendOutdated ? 'Backend update required' : 'API unavailable'
        : currentYearChecked ? currentYearRows.length ? 'Payroll API connected' : 'API connected · no payroll records returned' : 'API not checked'
  const integrationTone = loadingYears[currentYear] ? 'loading' : currentYearError ? currentYearRows.length ? 'partial' : currentYearRestricted ? 'restricted' : 'error' : currentYearChecked ? 'connected' : 'idle'
  const currentMonthRecord = summaryData?.currentMonthSalary || currentYearRows.find(row => String(row.payrollMonth) === currentMonth)
  const lastPaidRecord = summaryData?.lastPaidSalary || currentYearRows.find(row => String(row.status).toLowerCase() === 'paid')
  const selectedRows = recordsByYear[selectedYear] || []
  const visibleRows = useMemo(() => selectedRows.filter(row => selectedMonth === 'all' || String(row.payrollMonth).endsWith(`-${selectedMonth}`)), [selectedRows, selectedMonth])
  useEffect(() => { setPage(1) }, [selectedYear, selectedMonth])
  const pageCount = Math.max(1, Math.ceil(visibleRows.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const firstRecord = visibleRows.length ? (currentPage - 1) * pageSize + 1 : 0
  const lastRecord = Math.min(currentPage * pageSize, visibleRows.length)
  const pageRows = visibleRows.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const openDetails = async row => {
    setSelectedPayslip(null)
    setDetailError('')
    if (isPortalPreview()) {
      setSelectedPayslip(row)
      return
    }
    setDetailLoading(true)
    try {
      const detail = await (personalOnly ? facultyPayrollApi.getMyPayslip : facultyPayrollApi.getById)(row.payrollId ?? row.id)
      setSelectedPayslip(detail)
    } catch (error) {
      setDetailError(errorText(error))
    } finally {
      setDetailLoading(false)
    }
  }

  const download = row => {
    setDownloadError('')
    try { downloadPayslipPdf(row, collegeName) } catch (error) { setDownloadError(errorText(error)) }
  }

  const refresh = () => {
    setRecordsByYear(previous => { const next = { ...previous }; delete next[selectedYear]; return next })
    loadYear(selectedYear)
    if (selectedYear !== currentYear) loadYear(currentYear)
  }

  return <main className="sp-payroll-page">
    <header className="sp-payroll-heading"><div className="sp-payroll-heading__title"><span className="sp-payroll-heading__icon"><ReceiptText size={21} aria-hidden="true" /></span><div><span className="sp-payroll-eyebrow">STAFF PORTAL / MY EMPLOYMENT</span><h1>Payroll &amp; Payslips</h1><p>Your personal salary statements and payment history.</p><span className={`sp-payroll-integration-status sp-payroll-integration-status--${integrationTone}`} role="status"><i aria-hidden="true" />{integrationStatus}</span></div></div>
      <div className="sp-payroll-heading__actions"><button type="button" className="sp-payroll-button sp-payroll-button--secondary" onClick={refresh} disabled={Boolean(loadingYears[selectedYear])}><RefreshCw size={15} /> Refresh</button></div>
    </header>

    <section className="sp-payroll-summary" aria-label="Payroll summary">
      <SummaryCard icon={Wallet} label="Current Month Salary" value={formatMoney(currentMonthRecord?.netSalary)} note={currentMonthRecord ? `Net pay · ${formatMonth(currentMonthRecord.payrollMonth)}` : 'No released payslip for this month'} loading={Boolean(loadingYears[currentYear])} />
      <SummaryCard icon={Banknote} label="Last Paid Salary" value={formatMoney(lastPaidRecord?.netSalary)} note={lastPaidRecord ? `Net pay · ${formatMonth(lastPaidRecord.payrollMonth)}` : `No paid payslip returned for ${currentYear}`} loading={Boolean(loadingYears[currentYear])} />
      <SummaryCard icon={FileText} label="Payment Status" value={currentMonthRecord?.status || 'No payment record'} note="Status from your Admin payroll record" loading={Boolean(loadingYears[currentYear])} />
      <SummaryCard icon={CalendarClock} label="Next Expected Salary Date" value={summaryData?.nextExpectedSalaryDate ? formatDate(summaryData.nextExpectedSalaryDate) : currentMonthRecord?.scheduledPayday ? formatDate(currentMonthRecord.scheduledPayday) : 'Not available'} note={summaryData?.nextExpectedSalaryDate ? 'Scheduled by payroll' : currentMonthRecord?.scheduledPayday ? 'Scheduled by payroll' : 'Not provided by payroll API'} loading={Boolean(loadingYears[currentYear])} />
    </section>

    <section className="sp-payroll-panel" aria-labelledby="sp-payslips-title">
      <header className="sp-payroll-panel__heading"><div><h2 id="sp-payslips-title">My Payroll &amp; Payslips</h2><p>Salary records and released payment statements.</p></div>
        <div className="sp-payroll-filters"><label>Month<select value={selectedMonth} onChange={event => setSelectedMonth(event.target.value)}><option value="all">All months</option>{monthNames.map((month, index) => <option value={String(index + 1).padStart(2, '0')} key={month}>{month}</option>)}</select></label>
          <label>Year<select value={selectedYear} onChange={event => setSelectedYear(Number(event.target.value))}>{years.map(year => <option key={year} value={year}>{year}</option>)}</select></label></div>
      </header>
      <p className="sp-payroll-integration-note">Admin-created payroll records appear here with their current status. A PDF payslip is available after payroll is paid and released.</p>
      {errorsByYear[selectedYear] && <div className={`sp-payroll-alert${selectedRows.length ? ' sp-payroll-alert--warning' : ''}`} role={selectedRows.length ? 'status' : 'alert'}><CircleAlert size={16} />{errorsByYear[selectedYear]}</div>}
      {detailError && <div className="sp-payroll-alert" role="alert"><CircleAlert size={16} />Payslip details could not be opened: {detailError}</div>}
      {downloadError && <div className="sp-payroll-alert" role="alert"><CircleAlert size={16} />PDF could not be downloaded: {downloadError}</div>}
      {loadingYears[selectedYear] && <div className="sp-payroll-state" role="status"><span className="sp-payroll-spinner" />Loading your payslips…</div>}
      {!loadingYears[selectedYear] && !errorsByYear[selectedYear] && !selectedRows.length && <div className="sp-payroll-state"><FileText size={22} /><strong>No payroll records available</strong><span>No salary records were returned for {selectedYear}. Ask your administrator to confirm the salary record is assigned to your staff account.</span></div>}
      {!loadingYears[selectedYear] && selectedRows.length > 0 && <div className="sp-payroll-table-wrap"><table className="sp-payroll-table"><thead><tr><th>Month and year</th><th>Gross salary</th><th>Total deductions</th><th>Net salary</th><th>Payment status</th><th>Payment date</th><th>Actions</th></tr></thead><tbody>
        {pageRows.map(row => <tr key={row.payrollId ?? row.id}><td><strong>{formatMonth(row.payrollMonth)}</strong></td><td>{formatMoney(row.grossSalary)}</td><td>{formatMoney(row.deductions)}</td><td><strong>{formatMoney(row.netSalary)}</strong></td><td><span className="sp-payroll-status">{display(row.status)}</span></td><td>{formatDate(row.paidAt || row.scheduledPayday)}</td><td><div className="sp-payroll-row-actions"><button type="button" onClick={() => openDetails(row)} disabled={detailLoading} title="View payroll details">{personalOnly ? 'View Payslip' : 'View Details'}</button><button type="button" onClick={() => download(row)} disabled={!row.releaseEligible} title={row.releaseEligible ? 'Download payslip PDF' : 'Payslip available after payment and release'} aria-label={`Download payslip PDF for ${formatMonth(row.payrollMonth)}`}><ArrowDownToLine size={14} /></button></div></td></tr>)}
      </tbody></table>{visibleRows.length === 0 ? <div className="sp-payroll-filter-empty">No payslips for {monthNames[Number(selectedMonth) - 1]} {selectedYear}.</div> : <Pagination currentPage={currentPage} totalPages={pageCount} pageSize={pageSize} onPageChange={setPage} recordCount={visibleRows.length} firstRecord={firstRecord} lastRecord={lastRecord} recordLabel="payslips" showStepButtons={false} />}</div>}
    </section>

    {detailLoading && <div className="sp-payroll-toast" role="status"><span className="sp-payroll-spinner" />Loading payslip details…</div>}
    {selectedPayslip && <PayslipDetails row={selectedPayslip} collegeName={collegeName} collegeLogo={collegeLogo} onClose={() => setSelectedPayslip(null)} />}
    <span className="sp-payroll-employee-context">Signed in as {display(employee?.name)} · {display(employee?.employeeId || employee?.designation)}</span>
  </main>
}
