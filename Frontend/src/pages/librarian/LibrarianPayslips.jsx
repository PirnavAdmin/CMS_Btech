import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  FiAlertCircle,
  FiCalendar,
  FiCreditCard,
  FiDownload,
  FiEye,
  FiFileText,
  FiInfo,
  FiRefreshCw,
} from 'react-icons/fi'
import { facultyPayrollApi } from '../../api/apiEndpoints.js'
import { useAcademic } from '../../context/AcademicContext.jsx'
import ViewDialog from '../../components/ViewDialog.jsx'
import './LibrarianPayslips.css'

const now = new Date()
const currentYear = now.getFullYear()
const currentMonth = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`
const monthNames = Array.from({ length: 12 }, (_, idx) =>
  new Intl.DateTimeFormat('en-IN', { month: 'long' }).format(new Date(2024, idx, 1)),
)
const years = Array.from({ length: 8 }, (_, idx) => currentYear - idx)

const formatMonth = value => {
  const [y, m] = String(value || '').split('-')
  return y && m
    ? new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(Date.UTC(Number(y), Number(m) - 1, 1)),
      )
    : '—'
}

const formatDate = value => {
  if (!value) return '—'
  const dt = new Date(value)
  return Number.isNaN(dt.getTime())
    ? String(value).slice(0, 10)
    : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(dt)
}

const formatMoney = value => {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—'
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value))
}

const display = value => value == null || String(value).trim() === '' ? '—' : String(value)

const breakdownFor = row => {
  const gross = Number(row.grossSalary) || 0
  const hra = Number(row.hra) || 0
  const otherAllowBase = Number(row.otherAllowances) || 0
  const basic = Number(row.basicSalary) || (hra + otherAllowBase === 0 ? gross : 0)
  const otherAllow = otherAllowBase + Math.max(0, gross - (basic + hra + otherAllowBase))
  const totalDed = Number(row.deductions) || 0
  const pf = Number(row.pf) || 0
  const pt = Number(row.professionalTax) || 0
  const otherDed = (Number(row.otherDeductions) || 0) + Math.max(0, totalDed - (pf + pt + (Number(row.otherDeductions) || 0)))
  return {
    earnings: [
      ['Basic Salary', basic],
      ['House Rent Allowance (HRA)', hra],
      ['Other Allowances', otherAllow],
      ['Gross Salary', gross],
    ],
    deductions: [
      ['Provident Fund (PF)', pf],
      ['Professional Tax', pt],
      ['Other Deductions', otherDed],
      ['Total Deductions', totalDed],
    ],
  }
}

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c])

function printFallbackPdf(row, collegeName) {
  const popup = window.open('', '_blank', 'width=900,height=720')
  if (!popup) throw new Error('Allow pop-ups to print or save the payslip as PDF.')
  const { earnings, deductions } = breakdownFor(row)
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Payslip ${escapeHtml(row.payrollMonth)}</title>
    <style>body{font:13px Arial,sans-serif;color:#211c16;margin:32px}h1{margin:0 0 4px;font-size:20px}p{color:#65594a;margin:0}
    header{border-bottom:3px solid #524433;padding-bottom:12px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:flex-end}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;margin-bottom:18px}.item{padding:6px 0;border-bottom:1px solid #e3d8c7}
    .item span{display:block;font-size:10px;text-transform:uppercase;color:#7c7162}.cols{display:grid;grid-template-columns:1fr 1fr;gap:18px}
    table{width:100%;border-collapse:collapse;border:1px solid #e3d8c7}th,td{padding:8px;border-bottom:1px solid #e3d8c7;font-size:12px;text-align:left}
    th{background:#f5efe6}td:last-child{text-align:right}.net{margin-top:16px;padding:12px 14px;background:#eefaf3;border:1px solid #b7e3c9;display:flex;justify-content:space-between;font-size:16px;font-weight:700}
    @media print{body{margin:15mm}}</style></head><body>
    <header><div><h1>${escapeHtml(collegeName || 'College Payroll')}</h1><p>Salary Statement &middot; ${escapeHtml(formatMonth(row.payrollMonth))}</p></div><div><strong>${escapeHtml(display(row.status))}</strong></div></header>
    <div class="grid">
      <div class="item"><span>Employee Name</span><strong>${escapeHtml(display(row.fullName))}</strong></div>
      <div class="item"><span>Employee ID</span><strong>${escapeHtml(display(row.employeeId))}</strong></div>
      <div class="item"><span>Designation</span><strong>${escapeHtml(display(row.designation))}</strong></div>
      <div class="item"><span>Department</span><strong>${escapeHtml(display(row.department))}</strong></div>
      <div class="item"><span>Payment Date</span><strong>${escapeHtml(row.paidAt ? formatDate(row.paidAt) : formatDate(row.scheduledPayday))}</strong></div>
      <div class="item"><span>Payment Reference</span><strong>${escapeHtml(display(row.paymentReference))}</strong></div>
    </div>
    <div class="cols">
      <table><thead><tr><th colspan="2">Earnings</th></tr></thead><tbody>${earnings.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(formatMoney(v))}</td></tr>`).join('')}</tbody></table>
      <table><thead><tr><th colspan="2">Deductions</th></tr></thead><tbody>${deductions.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(formatMoney(v))}</td></tr>`).join('')}</tbody></table>
    </div>
    <div class="net"><span>NET TAKE-HOME PAY</span><span>${escapeHtml(formatMoney(row.netSalary))}</span></div>
    <p style="margin-top:18px;font-size:11px">Confidential employee payroll document generated from the college payroll register.</p>
    <script>window.onload=()=>window.print()</script></body></html>`)
  popup.document.close()
}

export default function LibrarianPayslips({ onRegisterRefresh, showRefreshButton = true }) {
  const { selectedCollege } = useAcademic()
  const collegeName = selectedCollege?.name || selectedCollege?.collegeName || 'College Library'
  const [selectedYear, setSelectedYear] = useState(currentYear)
  const [selectedMonth, setSelectedMonth] = useState('all')
  const [summaryData, setSummaryData] = useState(null)
  const [recordsByYear, setRecordsByYear] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [downloadingId, setDownloadingId] = useState(null)

  const loadYear = useCallback(async year => {
    setLoading(true)
    setError('')
    try {
      const summary = await facultyPayrollApi.getMySummary({ year })
      const list = Array.isArray(summary?.payslips) ? summary.payslips : []
      const unique = [...new Map(list.map(row => [String(row.payrollId ?? row.id), row])).values()]
        .sort((a, b) => String(b.payrollMonth || '').localeCompare(String(a.payrollMonth || '')))
      setRecordsByYear(prev => ({ ...prev, [year]: unique }))
      if (year === currentYear) setSummaryData(summary)
    } catch (err) {
      setError(err?.message || 'Unable to load payslips from the payroll API right now.')
      setRecordsByYear(prev => ({ ...prev, [year]: [] }))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadYear(selectedYear)
  }, [loadYear, selectedYear])

  useEffect(() => {
    if (onRegisterRefresh) return onRegisterRefresh(() => loadYear(selectedYear))
    return undefined
  }, [onRegisterRefresh, loadYear, selectedYear])

  const yearRows = recordsByYear[selectedYear] || []
  const visibleRows = useMemo(
    () => yearRows.filter(row => selectedMonth === 'all' || String(row.payrollMonth || '').endsWith(`-${selectedMonth}`)),
    [yearRows, selectedMonth],
  )
  const currentMonthRecord = summaryData?.currentMonthSalary || (recordsByYear[currentYear] || []).find(row => String(row.payrollMonth) === currentMonth)
  const lastPaidRecord = summaryData?.lastPaidSalary || (recordsByYear[currentYear] || []).find(row => String(row.status || '').toLowerCase() === 'paid')

  const openDetails = async row => {
    const id = row.payrollId ?? row.id
    setDetailLoading(true)
    setError('')
    try {
      const full = await facultyPayrollApi.getById(id)
      setDetail(full || row)
    } catch {
      // Fall back to the already-returned owner-scoped row if detail endpoint is unavailable.
      setDetail(row)
    } finally {
      setDetailLoading(false)
    }
  }

  const downloadPdf = async row => {
    const id = row.payrollId ?? row.id
    setDownloadingId(id)
    setError('')
    try {
      const blob = await facultyPayrollApi.downloadPayslip(id)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `payslip-${row.payrollMonth || id}.pdf`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1200)
    } catch {
      try {
        printFallbackPdf(row, collegeName)
      } catch (fallbackErr) {
        setError(fallbackErr?.message || 'Unable to download payslip PDF.')
      }
    } finally {
      setDownloadingId(null)
    }
  }

  return <div className="lib-payslips">
    <div className="lib-payslips__note" role="note">
      <FiInfo aria-hidden="true" />
      <span><strong>Synced with Admin &amp; Accountant Payroll:</strong> Released salary statements generated for your account appear here automatically. PDF downloads unlock once payment is confirmed.</span>
    </div>

    <section className="lib-payslips__kpis" aria-label="Salary summary">
      <article className="lib-payslips__kpi">
        <span><FiCreditCard aria-hidden="true" /> Current Month Salary</span>
        <strong>{loading ? 'Loading…' : formatMoney(currentMonthRecord?.netSalary)}</strong>
        <small>{currentMonthRecord ? `Net pay · ${formatMonth(currentMonthRecord.payrollMonth)}` : 'No released payslip for this month'}</small>
      </article>
      <article className="lib-payslips__kpi">
        <span><FiCreditCard aria-hidden="true" /> Last Paid Salary</span>
        <strong>{loading ? 'Loading…' : formatMoney(lastPaidRecord?.netSalary)}</strong>
        <small>{lastPaidRecord ? `Net pay · ${formatMonth(lastPaidRecord.payrollMonth)}` : `No paid payslip in ${currentYear}`}</small>
      </article>
      <article className="lib-payslips__kpi">
        <span><FiFileText aria-hidden="true" /> Payment Status</span>
        <strong>{loading ? 'Loading…' : (currentMonthRecord?.status || summaryData?.paymentStatus || 'No record')}</strong>
        <small>From college payroll register</small>
      </article>
      <article className="lib-payslips__kpi">
        <span><FiCalendar aria-hidden="true" /> Next Payday</span>
        <strong>{loading ? 'Loading…' : (summaryData?.nextExpectedSalaryDate ? formatDate(summaryData.nextExpectedSalaryDate) : 'Not scheduled')}</strong>
        <small>Scheduled by payroll</small>
      </article>
    </section>

    {error && <p className="lib-payslips__alert" role="alert"><FiAlertCircle aria-hidden="true" /> {error}</p>}

    <section className="lib-payslips__card" aria-labelledby="lib-payslips-heading">
      <header>
        <div>
          <h2 id="lib-payslips-heading">My Payslips</h2>
          <p>Monthly salary records and downloadable statements</p>
        </div>
        <div className="lib-payslips__tools">
          <label htmlFor="lib-payslip-month">Month
            <select id="lib-payslip-month" name="payslipMonth" aria-label="Filter payslips by month" value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)}>
              <option value="all">All months</option>
              {monthNames.map((label, idx) => <option key={label} value={String(idx + 1).padStart(2, '0')}>{label}</option>)}
            </select>
          </label>
          <label htmlFor="lib-payslip-year">Year
            <select id="lib-payslip-year" name="payslipYear" aria-label="Filter payslips by year" value={selectedYear} onChange={e => setSelectedYear(Number(e.target.value))}>
              {years.map(year => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          {showRefreshButton && <button type="button" className="lib-payslips__btn" disabled={loading} onClick={() => loadYear(selectedYear)}>
            <FiRefreshCw aria-hidden="true" /> Refresh
          </button>}
        </div>
      </header>

      {loading ? <div className="lib-payslips__empty"><strong>Loading your payslips…</strong></div>
        : visibleRows.length ? <div className="lib-payslips__table-wrap">
          <table className="lib-payslips__table">
            <thead>
              <tr>
                <th>Month &amp; Year</th>
                <th className="is-num">Gross Salary</th>
                <th className="is-num">Deductions</th>
                <th className="is-num">Net Salary</th>
                <th>Status</th>
                <th>Payment Date</th>
                <th className="is-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map(row => {
                const id = row.payrollId ?? row.id
                const isPaid = String(row.status || '').toUpperCase() === 'PAID'
                return <tr key={id}>
                  <td><strong>{formatMonth(row.payrollMonth)}</strong></td>
                  <td className="is-num">{formatMoney(row.grossSalary)}</td>
                  <td className="is-num">{formatMoney(row.deductions)}</td>
                  <td className="is-num"><strong>{formatMoney(row.netSalary)}</strong></td>
                  <td><span className={`lib-payslips__status${isPaid ? '' : ' is-warn'}`}>{display(row.status)}</span></td>
                  <td>{formatDate(row.paidAt || row.scheduledPayday)}</td>
                  <td className="is-actions">
                    <div className="lib-payslips__row-actions">
                      <button type="button" className="lib-payslips__btn lib-payslips__btn--sm" disabled={detailLoading} onClick={() => openDetails(row)}>
                        <FiEye aria-hidden="true" /> View
                      </button>
                      <button type="button" className="lib-payslips__btn lib-payslips__btn--sm lib-payslips__btn--primary" disabled={!isPaid || downloadingId === id} title={isPaid ? 'Download payslip PDF' : 'Available once salary is paid'} onClick={() => downloadPdf(row)}>
                        <FiDownload aria-hidden="true" /> {downloadingId === id ? 'Saving…' : 'PDF'}
                      </button>
                    </div>
                  </td>
                </tr>
              })}
            </tbody>
          </table>
        </div>
          : <div className="lib-payslips__empty">
            <FiFileText aria-hidden="true" />
            <strong>No payslips available for {selectedMonth === 'all' ? selectedYear : `${monthNames[Number(selectedMonth) - 1]} ${selectedYear}`}</strong>
            <span>Released payslips will appear here once Admin or Accountant confirms your salary payment.</span>
          </div>}
    </section>

    {detail && (() => {
      const { earnings, deductions } = breakdownFor(detail)
      const isPaid = String(detail.status || '').toUpperCase() === 'PAID'
      return <ViewDialog title={`Payslip · ${formatMonth(detail.payrollMonth)}`} subtitle={collegeName} icon={FiFileText} onClose={() => setDetail(null)} showExport={false} hideFooter>
        <div className="lib-payslips__doc">
          <div className="lib-payslips__doc-head">
            <div>
              <strong>{collegeName}</strong>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Payroll &amp; Compensation Statement</div>
            </div>
            <span className={`lib-payslips__status${isPaid ? '' : ' is-warn'}`}>{display(detail.status)}</span>
          </div>
          <dl className="lib-payslips__doc-grid">
            <div><dt>Employee Name</dt><dd>{display(detail.fullName)}</dd></div>
            <div><dt>Employee ID</dt><dd>{display(detail.employeeId)}</dd></div>
            <div><dt>Designation</dt><dd>{display(detail.designation)}</dd></div>
            <div><dt>Department</dt><dd>{display(detail.department)}</dd></div>
            <div><dt>Payment Date</dt><dd>{formatDate(detail.paidAt || detail.scheduledPayday)}</dd></div>
            <div><dt>Payment Reference</dt><dd>{display(detail.paymentReference)}</dd></div>
          </dl>
          <div className="lib-payslips__breakdowns">
            <section>
              <h3>Earnings</h3>
              <table><tbody>{earnings.map(([label, amount]) => <tr key={label}><td>{label}</td><td>{formatMoney(amount)}</td></tr>)}</tbody></table>
            </section>
            <section>
              <h3>Deductions</h3>
              <table><tbody>{deductions.map(([label, amount]) => <tr key={label}><td>{label}</td><td>{formatMoney(amount)}</td></tr>)}</tbody></table>
            </section>
          </div>
          <div className="lib-payslips__net">
            <span>NET TAKE-HOME PAY</span>
            <strong>{formatMoney(detail.netSalary)}</strong>
          </div>
          <div className="lib-payslips__doc-actions">
            <button type="button" className="lib-payslips__btn" onClick={() => setDetail(null)}>Close</button>
            <button type="button" className="lib-payslips__btn lib-payslips__btn--primary" disabled={!isPaid || downloadingId === (detail.payrollId ?? detail.id)} onClick={() => downloadPdf(detail)}>
              <FiDownload aria-hidden="true" /> Download PDF
            </button>
          </div>
        </div>
      </ViewDialog>
    })()}
  </div>
}
