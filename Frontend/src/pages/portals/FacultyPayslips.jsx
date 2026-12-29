import { useCallback, useEffect, useMemo, useState } from 'react'
import { FiArrowDown, FiCalendar, FiCreditCard, FiDownload, FiEye, FiFileText, FiPrinter, FiSearch, FiTrendingUp } from 'react-icons/fi'
import { facultyPayrollApi, profileApi } from '../../api/apiEndpoints.js'
import { teachingService } from '../../services/portals/teachingService.js'
import { PortalDialog } from '../../components/portals/PortalUI.jsx'
import './faculty-payslips.css'

const today = new Date()
const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
const currentFinancialYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1
const money = value => value == null || value === '' || !Number.isFinite(Number(value)) ? 'Not available' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value))
const text = value => value == null || value === '' ? 'Not provided' : String(value)
const monthName = key => new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(`${key}-01T00:00:00`))
const dateLabel = value => {
  if (!value) return 'Not provided'
  const parsed = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? 'Not provided' : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(parsed)
}
const fyLabel = year => `${year}-${String(year + 1).slice(-2)}`
const fiscalMonths = year => Array.from({ length: 12 }, (_, index) => {
  const month = index < 9 ? index + 4 : index - 8
  return `${year + (month < 4 ? 1 : 0)}-${String(month).padStart(2, '0')}`
})
const list = result => Array.isArray(result) ? result : Array.isArray(result?.data) ? result.data : []

export function getPayslipTotals(row = {}) {
  const earnings = Number(row.grossSalary ?? row.gross ?? 0)
  const deductions = Number(row.deductions ?? row.totalDeductions ?? 0)
  const storedNet = row.netSalary ?? row.net
  return { earnings, deductions, net: storedNet == null && row.isSample ? earnings - deductions : storedNet == null ? null : Number(storedNet) }
}

const sampleBreakdown = Object.freeze({
  earnings: [
    { label: 'Basic Pay', amount: 52000 }, { label: 'Dearness Allowance', amount: 5200 },
    { label: 'House Rent Allowance', amount: 15600 }, { label: 'Academic Allowance', amount: 5000 },
    { label: 'Special Allowance', amount: 4000 }, { label: 'Transport Allowance', amount: 2400 },
    { label: 'Medical Allowance', amount: 1800 }, { label: 'Research / Professional Development', amount: 0 },
    { label: 'Other Allowances', amount: 0 },
  ],
  deductions: [
    { label: 'Provident Fund', amount: 6240 }, { label: 'Professional Tax', amount: 200 },
    { label: 'TDS', amount: 1800 }, { label: 'ESI', amount: 0 },
    { label: 'Loan / Advance Recovery', amount: 0 }, { label: 'Leave Without Pay', amount: 0 },
    { label: 'Other Deductions', amount: 0 },
  ],
})

export function createDevelopmentPayslips(financialYear) {
  const months = fiscalMonths(financialYear)
  const elapsed = months.filter(month => month <= currentMonthKey)
  const examples = elapsed.slice(-3)
  return examples.map((payrollMonth, index) => {
    const factor = 1 + index * 0.005
    const earnings = sampleBreakdown.earnings.map(row => ({ ...row, amount: Math.round(row.amount * factor) }))
    const deductions = sampleBreakdown.deductions.map(row => ({ ...row, amount: Math.round(row.amount * factor) }))
    const grossSalary = earnings.reduce((sum, row) => sum + row.amount, 0)
    const totalDeductions = deductions.reduce((sum, row) => sum + row.amount, 0)
    return {
      id: `development-${payrollMonth}`, payrollId: `development-${payrollMonth}`, payrollMonth,
      status: 'Paid', payDate: `${payrollMonth}-28`, paymentReference: `DEV-SAMPLE-${payrollMonth.replace('-', '')}`,
      grossSalary, deductions: totalDeductions, netSalary: grossSalary - totalDeductions,
      earnings, deductionComponents: deductions, basicSalary: earnings[0].amount,
      facultyName: 'Aarav Sharma', employeeId: 'FAC-DEMO-014', department: 'Computer Science & Engineering',
      designation: 'Assistant Professor', collegeName: 'B.Tech College Â· Development Sample',
      dateOfJoining: '2021-07-15', employmentType: 'Full-time', isSample: true,
    }
  })
}

const amountWords = amount => {
  const n = Math.round(Number(amount))
  if (!Number.isFinite(n) || n < 0) return 'Not available'
  if (n === 0) return 'Zero rupees only'
  const small = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  const under100 = value => value < 20 ? small[value] : `${tens[Math.floor(value / 10)]}${value % 10 ? ` ${small[value % 10]}` : ''}`
  const under1000 = value => `${value >= 100 ? `${small[Math.floor(value / 100)]} Hundred${value % 100 ? ' ' : ''}` : ''}${value % 100 ? under100(value % 100) : ''}`
  let remaining = n, words = ''
  for (const [size, label] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand'], [1, '']]) {
    const count = Math.floor(remaining / size)
    if (count) words += `${words ? ' ' : ''}${under1000(count)}${label ? ` ${label}` : ''}`
    remaining %= size
  }
  return `${words} rupees only`
}
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

function Card({ icon: Icon, label, value, note, tone }) {
  return <article className={`fp-kpi fp-kpi--${tone}`}><span className="fp-kpi-icon"><Icon aria-hidden="true" /></span><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div></article>
}

export default function FacultyPayslips() {
  const [financialYear, setFinancialYear] = useState(currentFinancialYear)
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey)
  const [records, setRecords] = useState([])
  const [identity, setIdentity] = useState({})
  const [profileDetails, setProfileDetails] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sampleMode, setSampleMode] = useState(false)
  const [search, setSearch] = useState('')
  const [filterMonth, setFilterMonth] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [page, setPage] = useState(1)
  const [selectedPayslip, setSelectedPayslip] = useState(null)
  const [activeOverview, setActiveOverview] = useState('annual')

  const loadPayslips = useCallback(async () => {
    setLoading(true)
    setError('')
    setSampleMode(false)
    try {
      const response = await Promise.all(fiscalMonths(financialYear).map(month => facultyPayrollApi.getPayslips({ month })))
      const unique = new Map()
      response.flatMap(list).forEach(row => {
        const key = String(row.payrollId ?? row.id ?? `${row.facultyId}-${row.payrollMonth}`)
        unique.set(key, row)
      })
      setRecords([...unique.values()].sort((a, b) => String(b.payrollMonth).localeCompare(String(a.payrollMonth))))
    } catch (failure) {
      if (import.meta.env.DEV) {
        setRecords(createDevelopmentPayslips(financialYear))
        setSampleMode(true)
        setError('The payroll service is unavailable. The records shown are development samples and are not real salary data.')
      } else {
        setRecords([])
        setError(failure?.message || 'Payslips could not be loaded. Please retry.')
      }
    } finally { setLoading(false) }
  }, [financialYear])

  useEffect(() => { loadPayslips() }, [loadPayslips])
  useEffect(() => {
    let active = true
    teachingService.getAuthenticatedIdentity().then(value => { if (active) setIdentity(value || {}) }).catch(() => { /* Payroll access remains independent of optional profile details. */ })
    profileApi.getProfile().then(value => { if (active) setProfileDetails(value || {}) }).catch(() => { /* Optional payroll identity details. */ })
    return () => { active = false }
  }, [])

  const selectedRecord = records.find(row => String(row.payrollMonth).slice(0, 7) === selectedMonth)
  const filtered = useMemo(() => records.filter(row => {
    const matchesSearch = !search || `${row.payrollMonth || ''} ${row.paymentReference || ''} ${row.facultyName || row.fullName || ''}`.toLowerCase().includes(search.trim().toLowerCase())
    return matchesSearch && (!filterMonth || String(row.payrollMonth).slice(0, 7) === filterMonth) && (!filterStatus || String(row.status || '').toLowerCase() === filterStatus.toLowerCase())
  }), [records, search, filterMonth, filterStatus])
  const pageCount = Math.max(1, Math.ceil(filtered.length / 10))
  const visibleRows = filtered.slice((Math.min(page, pageCount) - 1) * 10, Math.min(page, pageCount) * 10)
  const totals = getPayslipTotals(selectedRecord || {})
  const sum = key => records.reduce((total, row) => total + getPayslipTotals(row)[key], 0)
  const paidMonths = new Set(records.map(row => String(row.payrollMonth).slice(0, 7))).size
  const monthsElapsed = Math.max(0, Math.min(12, (today.getFullYear() - financialYear) * 12 + today.getMonth() - 2))
  const pendingMonths = Math.max(0, monthsElapsed - paidMonths)
  const maxAnnual = Math.max(sum('earnings'), sum('deductions'), 1)
  const profile = {
    name: identity.fullName || identity.facultyName || selectedRecord?.facultyName || selectedRecord?.fullName,
    id: identity.facultyCode || identity.employeeId || selectedRecord?.employeeId,
    department: identity.departmentName || identity.department || selectedRecord?.department,
    designation: identity.designation || selectedRecord?.designation,
    college: identity.collegeName || selectedRecord?.collegeName,
    joined: identity.dateOfJoining || selectedRecord?.dateOfJoining,
    employment: identity.employmentType || selectedRecord?.employmentType,
    panNumber: profileDetails.panNumber || identity.panNumber || selectedRecord?.panNumber,
    bankAccountNumber: profileDetails.bankAccountNumber || identity.bankAccountNumber || selectedRecord?.bankAccountNumber,
  }
  const latestRecord = records[0]

  const downloadPdf = row => {
    if (!row) return
    const popup = window.open('', '_blank', 'width=900,height=750')
    if (!popup) { window.alert('Allow pop-ups to print or save this payslip as a PDF.'); return }
    const month = String(row.payrollMonth).slice(0, 7)
    const rows = [
      ['Payslip month', monthName(month)], ['Faculty name', row.facultyName || row.fullName || profile.name],
      ['Faculty ID', row.employeeId || row.facultyCode || profile.id], ['Department', row.department || profile.department],
      ['Designation', row.designation || profile.designation], ['Payment date', dateLabel(row.paidAt || row.payDate)],
      ['Payment reference', row.paymentReference], ['Payment status', row.status],
    ]
    const earnings = row.earnings || []
    const deductions = row.deductionComponents || row.deductionsBreakdown || []
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Payslip ${escapeHtml(month)}</title><style>body{font:14px Arial,sans-serif;color:#17324c;margin:36px}header{border-bottom:2px solid #285779;padding:0 0 16px}h1{margin:0 0 6px;font-size:22px}p{color:#526a80}.grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 20px;margin:22px 0}.item{padding:9px 0;border-bottom:1px solid #dce4eb}.item span{display:block;color:#667b8e;font-size:10px;text-transform:uppercase;margin-bottom:5px}.total{background:#f3f7fa;padding:14px;margin-top:18px}.total div{display:flex;justify-content:space-between;padding:6px}.items{display:grid;grid-template-columns:1fr 1fr;gap:24px}.signature{margin:55px 0 0 auto;border-top:1px solid #8294a4;width:220px;text-align:center;padding-top:8px;color:#53677d}@media print{body{margin:17mm}}</style></head><body><header><h1>${escapeHtml(row.collegeName || profile.college || 'College Payslip')}</h1><p>Salary statement Â· ${escapeHtml(monthName(month))}${row.isSample ? ' Â· DEVELOPMENT SAMPLE' : ''}</p></header><div class="grid">${rows.map(([label, value]) => `<div class="item"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || 'Not provided')}</strong></div>`).join('')}</div>${earnings.length || deductions.length ? `<div class="items"><section><h2>Earnings</h2>${earnings.map(item => `<div class="item">${escapeHtml(item.label)} <strong>${escapeHtml(money(item.amount))}</strong></div>`).join('')}</section><section><h2>Deductions</h2>${deductions.map(item => `<div class="item">${escapeHtml(item.label)} <strong>${escapeHtml(money(item.amount))}</strong></div>`).join('')}</section></div>` : ''}<div class="total"><div><span>Gross salary</span><strong>${escapeHtml(money(getPayslipTotals(row).earnings))}</strong></div><div><span>Total deductions</span><strong>${escapeHtml(money(getPayslipTotals(row).deductions))}</strong></div><div><span>Net take home</span><strong>${escapeHtml(money(getPayslipTotals(row).net))}</strong></div><p>Amount in words: ${escapeHtml(amountWords(getPayslipTotals(row).net))}</p></div><div class="signature">Authorized signatory</div><script>window.onload=()=>window.print()</script></body></html>`)
    popup.document.close()
  }

  const years = Array.from({ length: 5 }, (_, index) => currentFinancialYear - index)
  const updateFinancialYear = value => {
    const next = Number(value)
    setFinancialYear(next)
    setFilterMonth('')
    if (!fiscalMonths(next).includes(selectedMonth)) setSelectedMonth(fiscalMonths(next).at(-1))
    setPage(1)
  }
  const earnings = selectedRecord?.earnings || []
  const deductions = selectedRecord?.deductionComponents || selectedRecord?.deductionsBreakdown || []
  const basic = selectedRecord?.basicSalary ?? earnings.find(item => /basic/i.test(item.label || item.name || ''))?.amount

  return <div className="fw-payslips">
    <header className="fw-heading fp-heading"><div><p className="portal-eyebrow">PAYROLL &amp; COMPENSATION</p><h1>My Payslips</h1><p>View your monthly salary statements.</p></div><div className="fp-heading-controls"><label>Financial year<select aria-label="Financial year" value={financialYear} onChange={event => updateFinancialYear(event.target.value)}>{years.map(year => <option key={year} value={year}>{fyLabel(year)}</option>)}</select></label><button type="button" className="fw-button fw-button-primary fp-latest-pdf-button" disabled={!latestRecord} onClick={() => downloadPdf(latestRecord)}><FiDownload aria-hidden="true" />Download latest PDF</button></div></header>
    {sampleMode && <aside className="fp-sample-banner" role="status"><FiFileText aria-hidden="true" /><div><strong>Development sample data</strong><span>These example payslips are illustrative only. They are not actual payroll records or salary calculations.</span></div></aside>}
    {error && <div className={`fp-feedback${sampleMode ? ' is-sample' : ''}`} role={sampleMode ? 'status' : 'alert'}><span>{error}</span><button type="button" className="fw-button" onClick={loadPayslips} disabled={loading}>Retry</button></div>}
    <label className="fp-month-select"><FiCalendar aria-hidden="true" /><span>Selected month</span><select aria-label="Payslip month" value={selectedMonth} onChange={event => setSelectedMonth(event.target.value)}>{fiscalMonths(financialYear).map(month => <option key={month} value={month}>{monthName(month)}</option>)}</select></label>

    <section className="fp-kpis" aria-label="Salary overview">
      <Card icon={FiCreditCard} label="Current Month Net Salary" value={loading ? 'Loadingâ€¦' : money(selectedRecord ? totals.net : null)} note={selectedRecord ? monthName(selectedMonth) : 'No published payslip for this month'} tone="blue" />
      <Card icon={FiCreditCard} label="Basic Salary" value={money(basic)} note={basic == null ? 'Not itemized by payroll service' : 'Basic pay for selected month'} tone="violet" />
      <Card icon={FiTrendingUp} label="Total Earnings" value={loading ? 'Loadingâ€¦' : money(selectedRecord ? totals.earnings : null)} note="Gross salary for selected month" tone="green" />
      <Card icon={FiArrowDown} label="Total Deductions" value={loading ? 'Loadingâ€¦' : money(selectedRecord ? totals.deductions : null)} note="All deductions for selected month" tone="amber" />
    </section>

    <div className="fp-overview-options" role="tablist" aria-label="Payslip details">
      {[
        ['employment', 'Faculty Employment Information'], ['annual', 'Annual Salary Summary'],
        ['earnings', 'Earnings Breakdown'], ['deductions', 'Deductions Breakdown'],
      ].map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={activeOverview === key} className={activeOverview === key ? 'is-active' : ''} onClick={() => setActiveOverview(key)}>{label}</button>)}
    </div>

    <div className="fp-main-grid" hidden={activeOverview === 'earnings' || activeOverview === 'deductions'}>
      <section className="fw-card fp-employment" hidden={activeOverview !== 'employment'}><header className="fp-section-title"><div><p className="portal-eyebrow">EMPLOYMENT</p><h2>Faculty Employment Information</h2></div></header><dl className="fp-info-grid">{[['Faculty Name', profile.name], ['Faculty ID', profile.id], ['Department', profile.department], ['Designation', profile.designation], ['College Name', profile.college], ['Date of Joining', profile.joined ? dateLabel(profile.joined) : 'Not available from profile service'], ['Employment Type', profile.employment], ['PAN Number', profile.panNumber], ['Bank Account', profile.bankAccountNumber]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{text(value)}</dd></div>)}</dl></section>
      <section className="fw-card fp-annual" hidden={activeOverview !== 'annual'}><header className="fp-section-title"><div><p className="portal-eyebrow">FINANCIAL YEAR {fyLabel(financialYear)}</p><h2>Annual Salary Summary</h2></div><span>{paidMonths} months paid</span></header><div className="fp-annual-kpis"><div><span>Annual Gross</span><strong>{loading ? 'Loadingâ€¦' : money(sum('earnings'))}</strong></div><div><span>Annual Deductions</span><strong>{loading ? 'Loadingâ€¦' : money(sum('deductions'))}</strong></div><div><span>Annual Net</span><strong>{loading ? 'Loadingâ€¦' : money(sum('net'))}</strong></div><div><span>Pending Salary Months</span><strong>{loading ? 'â€”' : pendingMonths}</strong></div></div><div className="fp-chart" role="img" aria-label={`Gross earnings ${money(sum('earnings'))}; deductions ${money(sum('deductions'))}`}><span>Gross earnings</span><div><i className="fp-bar-earnings" style={{ width: `${sum('earnings') / maxAnnual * 100}%` }} /></div><strong>{money(sum('earnings'))}</strong><span>Deductions</span><div><i className="fp-bar-deductions" style={{ width: `${sum('deductions') / maxAnnual * 100}%` }} /></div><strong>{money(sum('deductions'))}</strong></div><small className="fp-note">Totals use published records returned for this financial year. {sampleMode ? 'Sample data is illustrative.' : 'Pending months count elapsed months without a published record.'}</small></section>
    </div>

    <div className="fp-main-grid fp-breakdowns" hidden={activeOverview !== 'earnings' && activeOverview !== 'deductions'}>
      <section className="fw-card" hidden={activeOverview !== 'earnings'}><header className="fp-section-title"><div><p className="portal-eyebrow">MONTHLY BREAKDOWN · {monthName(selectedMonth)}</p><h2>Earnings Breakdown</h2></div></header>{earnings.length ? <Breakdown rows={earnings} totalLabel="Gross Salary" total={totals.earnings} /> : <UnavailableBreakdown label="Earnings components" totalLabel="Gross Salary" total={selectedRecord ? totals.earnings : null} sampleMode={sampleMode} />}</section>
      <section className="fw-card" hidden={activeOverview !== 'deductions'}><header className="fp-section-title"><div><p className="portal-eyebrow">MONTHLY BREAKDOWN · {monthName(selectedMonth)}</p><h2>Deductions Breakdown</h2></div></header>{deductions.length ? <Breakdown rows={deductions} totalLabel="Total Deductions" total={totals.deductions} /> : <UnavailableBreakdown label="PF, Professional Tax, TDS, ESI, loan recovery, LOP and other deductions" totalLabel="Total Deductions" total={selectedRecord ? totals.deductions : null} sampleMode={sampleMode} />}</section>
    </div>

    <section className="fw-card fp-history"><header className="fp-section-title"><div><p className="portal-eyebrow">PAYROLL RECORDS</p><h2>Monthly Payslip History</h2></div><span>{filtered.length} record{filtered.length === 1 ? '' : 's'}</span></header><div className="fp-filters"><label className="fp-search"><FiSearch aria-hidden="true" /><input type="search" aria-label="Search payslips" placeholder="Search month, name or payment reference" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} /></label><label>Month<select aria-label="Filter by month" value={filterMonth} onChange={event => { setFilterMonth(event.target.value); setPage(1) }}><option value="">All months</option>{fiscalMonths(financialYear).map(month => <option key={month} value={month}>{monthName(month)}</option>)}</select></label><label>Status<select aria-label="Filter by status" value={filterStatus} onChange={event => { setFilterStatus(event.target.value); setPage(1) }}><option value="">All statuses</option>{[...new Set(records.map(row => row.status).filter(Boolean))].map(value => <option key={value}>{value}</option>)}</select></label></div>
      {loading ? <p className="fp-empty" role="status" aria-busy="true">Loading published payslipsâ€¦</p> : visibleRows.length ? <><div className="fp-table-wrap"><table><thead><tr><th>Month</th><th>Financial Year</th><th>Gross Salary</th><th>Total Deductions</th><th>Net Salary</th><th>Payment Date</th><th>Payment Status</th><th>Actions</th></tr></thead><tbody>{visibleRows.map(row => { const rowTotals = getPayslipTotals(row); const month = monthName(String(row.payrollMonth).slice(0, 7)); return <tr key={row.payrollId || row.id}><td>{month}{row.isSample && <small className="fp-sample-tag">Sample</small>}</td><td>{fyLabel(Number(String(row.payrollMonth).slice(0, 4)) - (Number(String(row.payrollMonth).slice(5, 7)) < 4 ? 1 : 0))}</td><td>{money(rowTotals.earnings)}</td><td>{money(rowTotals.deductions)}</td><td><strong>{money(rowTotals.net)}</strong></td><td>{dateLabel(row.paidAt || row.payDate)}</td><td><span className="fp-status">{row.status || 'Paid'}</span></td><td><div className="fp-row-actions"><button type="button" title={`View payslip for ${month}`} aria-label={`View payslip for ${month}`} onClick={() => setSelectedPayslip(row)}><FiEye aria-hidden="true" /></button><button type="button" title={`Download PDF for ${month}`} aria-label={`Download PDF for ${month}`} onClick={() => downloadPdf(row)}><FiDownload aria-hidden="true" /></button><button type="button" title={`Print payslip for ${month}`} aria-label={`Print payslip for ${month}`} onClick={() => downloadPdf(row)}><FiPrinter aria-hidden="true" /></button></div></td></tr> })}</tbody></table></div>{pageCount > 1 && <div className="fw-pager"><span>Page {Math.min(page, pageCount)} of {pageCount}</span><div><button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><button type="button" disabled={page >= pageCount} onClick={() => setPage(value => value + 1)}>Next</button></div></div>}</> : <div className="fp-empty"><FiFileText aria-hidden="true" /><strong>{search || filterMonth || filterStatus ? 'No matching payslips' : 'No published payslips'}</strong><p>{search || filterMonth || filterStatus ? 'Change your search or filters and try again.' : 'Published payslips appear here after payroll confirms payment.'}</p></div>}
    </section>

    {selectedPayslip && <PortalDialog title="Detailed Payslip View" className="fp-detail-dialog" onClose={() => setSelectedPayslip(null)} headerIcon={FiFileText}><article className="fp-print-card"><header><p className="portal-eyebrow">{selectedPayslip.collegeName || profile.college || 'COLLEGE PAYROLL'}</p><h2>Salary Statement</h2><span>{monthName(String(selectedPayslip.payrollMonth).slice(0, 7))}{selectedPayslip.isSample ? ' Â· DEVELOPMENT SAMPLE' : ''}</span></header><dl className="fp-info-grid fp-detail-info">{[['Faculty Name', selectedPayslip.facultyName || selectedPayslip.fullName || profile.name], ['Faculty ID', selectedPayslip.employeeId || selectedPayslip.facultyCode || profile.id], ['Department', selectedPayslip.department || profile.department], ['Designation', selectedPayslip.designation || profile.designation], ['Payment Date', dateLabel(selectedPayslip.paidAt || selectedPayslip.payDate)], ['Payment Mode', selectedPayslip.paymentMode], ['Transaction Reference', selectedPayslip.paymentReference], ['Payment Status', selectedPayslip.status]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{text(value)}</dd></div>)}</dl>{(selectedPayslip.earnings || []).length > 0 && <Breakdown rows={selectedPayslip.earnings} totalLabel="Gross Salary" total={getPayslipTotals(selectedPayslip).earnings} />}{(selectedPayslip.deductionComponents || []).length > 0 && <Breakdown rows={selectedPayslip.deductionComponents} totalLabel="Total Deductions" total={getPayslipTotals(selectedPayslip).deductions} />}<div className="fp-detail-total"><span>Net Take Home Salary</span><strong>{money(getPayslipTotals(selectedPayslip).net)}</strong></div><p className="fp-words">Salary in words: <strong>{amountWords(getPayslipTotals(selectedPayslip).net)}</strong></p><div className="fp-signature">Authorized Signature</div></article><div className="fp-dialog-actions"><button type="button" className="fw-button fw-button-primary" onClick={() => downloadPdf(selectedPayslip)}><FiDownload aria-hidden="true" />Download PDF</button><button type="button" className="fw-button" onClick={() => downloadPdf(selectedPayslip)}><FiPrinter aria-hidden="true" />Print</button></div></PortalDialog>}
  </div>
}

function Breakdown({ rows, totalLabel, total }) {
  return <><dl className="fp-breakdown-list">{rows.map((row, index) => <div key={`${row.label || row.name}-${index}`}><dt>{row.label || row.name}</dt><dd>{money(row.amount ?? row.value)}</dd></div>)}</dl><div className="fp-detail-total"><span>{totalLabel}</span><strong>{money(total)}</strong></div></>
}

function UnavailableBreakdown({ label, totalLabel, total, sampleMode }) {
  return <><div className="fp-breakdown-unavailable"><strong>{sampleMode ? 'Sample components are unavailable.' : 'Component-level data is unavailable.'}</strong><span>{label} are not included in the current payroll response.</span></div><div className="fp-detail-total"><span>{totalLabel}</span><strong>{money(total)}</strong></div></>
}
