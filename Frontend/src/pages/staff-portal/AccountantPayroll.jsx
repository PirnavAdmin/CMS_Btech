import React, { useEffect, useRef, useState } from 'react'
import { Download, Eye, Printer } from 'lucide-react'
import { FiSearch } from 'react-icons/fi'
import { accountantApi as api } from './accountantApi.js'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import { accountantPreviewData } from './accountantPreviewData.js'
import { isPortalPreview } from '../../auth/portalPreview.js'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const actions = { create: 'New salary', edit: 'Edit draft', process: 'Process', hold: 'Hold',
  release: 'Release hold', pay: 'Confirm payment', detail: 'Details' }
const allowed = (action, row, rights) => {
  if (!rights.payroll) return false
  switch (action) {
    case 'create': return rights.salaryCreate
    case 'edit': return rights.salaryEdit && row.status === 'Draft'
    case 'process': return rights.salaryCreate && row.status === 'Draft'
    case 'hold': return rights.salaryEdit && ['Draft', 'Processed'].includes(row.status)
    case 'release': return rights.salaryEdit && row.status === 'Hold'
    case 'pay': return rights.salaryCreate && row.status === 'Processed'
    case 'detail': return true
    default: return false
  }
}

export default function AccountantPayroll({ collegeId, rights, initialPayslips = false, initialCreate = false, view = 'register' }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [payslips, setPayslips] = useState(initialPayslips)
  const [result, setResult] = useState(null)
  const [employees, setEmployees] = useState([])
  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const scope = JSON.stringify([collegeId, month, payslips, refresh])
  const loading = Boolean(month) && result?.scope !== scope
  const rows = !loading && month ? result?.rows ?? [] : []
  const lock = useRef(false)
  const initialCreateStarted = useRef(false)
  const reload = () => setRefresh(value => value + 1)
  const inScope = row => String(row.collegeId) === String(collegeId) && row.payrollMonth === month
  useEffect(() => {
    let active = true
    if (!rights.payroll || !month) return
    if (isPortalPreview()) {
      const previewRows = accountantPreviewData.currentPayroll.filter(row => row.payrollMonth === month)
      setResult({ scope, rows: payslips ? previewRows.filter(row => String(row.status).toUpperCase() === 'PAID') : previewRows })
      return () => { active = false }
    }
    const read = payslips ? api.payslips : api.payroll
    read({ month }).then(data => {
      if (!active) return
      if (!Array.isArray(data) || data.some(row => String(row.collegeId) !== String(collegeId) ||
        row.payrollMonth !== month || !(row.payrollId > 0) || !(row.revisionNo > 0)))
        throw new Error('Payroll results are incomplete or outside the selected scope.')
      setResult({ scope, rows: data })
    }).catch(e => {
      if (active) { setResult({ scope, rows: [] }); setError(e.message) }
    })
    return () => { active = false }
  }, [collegeId, month, payslips, scope, rights.payroll])

  async function run(task) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try { await task() }
    catch (e) {
      if (e.status === 409) { setDialog(null); reload() }
      setError(e.message || 'Payroll operation failed. Refresh before retrying.')
    } finally { lock.current = false; setBusy(false) }
  }
  function open(action, row) {
    if (!month || !allowed(action, row, rights)) return
    run(async () => {
      if (action === 'detail' && isPortalPreview()) {
        setDialog({ action, row })
        return
      }
      if (action === 'create') setEmployees(await api.payrollEmployees())
      if (action === 'detail') {
        const details = await api.payrollDetail(row.payrollId)
        if (!inScope(details) || details.payrollId !== row.payrollId) throw new Error('Payroll detail does not match the selection.')
        row = details
      }
      setDialog({ action, row })
    })
  }
  useEffect(() => {
    if (!initialCreate || initialCreateStarted.current || !rights.payroll) return
    initialCreateStarted.current = true
    if (!rights.salaryCreate) {
      setError('Your accountant access does not include permission to add a salary record.')
      return
    }
    open('create')
  }, [initialCreate, rights.payroll, rights.salaryCreate])
  function submit(event) {
    event.preventDefault()
    const { action, row } = dialog
    if (!allowed(action, row, rights) || (row && !inScope(row))) return
    const form = Object.fromEntries(new FormData(event.currentTarget))
    run(async () => {
      if (action === 'create' || action === 'edit') await api.saveSalary(row, form, month)
      else await api.payrollTransition(row, action, form.input)
      setDialog(null)
      setNotice(action === 'pay' ? 'Payment confirmation recorded.' : 'Payroll updated.')
      reload()
    })
  }
  function download() {
    if (!rights.payrollExport || !month) return
    run(async () => {
      const { blob } = await api.payrollExport(month)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'released-payslips-' + month + '.xlsx'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    })
  }
  function downloadPayslip(row) {
    if (!payslips || !rights.payroll || !inScope(row)) return
    run(async () => {
      const { blob } = await api.downloadPayslip(row.payrollId)
      if (!(blob instanceof Blob) || !blob.size) throw new Error('The payslip PDF was empty.')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `payslip-${row.employeeId || row.payrollId}-${row.payrollMonth}.pdf`.replace(/[^a-z\d._-]+/gi, '-')
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    })
  }
  function printPayslip(row) {
    if (!payslips || !rights.payroll || !inScope(row)) return
    run(async () => {
      const { blob } = await api.downloadPayslip(row.payrollId)
      if (!(blob instanceof Blob) || !blob.size) throw new Error('The payslip PDF was empty.')
      const url = URL.createObjectURL(blob)
      const frame = document.createElement('iframe')
      frame.title = `Payslip print preview for ${row.fullName}`
      frame.style.cssText = 'position:fixed;width:0;height:0;right:0;bottom:0;border:0;visibility:hidden'
      frame.onload = () => setTimeout(() => {
        try {
          frame.contentWindow?.focus()
          frame.contentWindow?.print()
        } finally {
          setTimeout(() => { URL.revokeObjectURL(url); frame.remove() }, 60000)
        }
      }, 500)
      frame.src = url
      document.body.appendChild(frame)
    })
  }
  if (!rights.payroll) return <p role="alert">Payroll register access is unavailable for this college.</p>
  const filtered = rows.filter(row => [row.fullName, row.employeeId, row.department, row.status]
    .some(value => String(value || '').toLowerCase().includes(query.toLowerCase().trim())))
  const { action, row } = dialog || {}
  const message = error && <p role="alert" className="acct-toast">{error}</p>
  return <section className={`acct-panel ${view === 'deductions' ? 'acct-payroll-deductions' : ''}`}>
    <header className="acct-panel__head"><div><h2>{payslips ? 'Payslips' : view === 'deductions' ? 'Tax & Salary Deductions' : 'Payroll'}</h2>{view === 'deductions' && <p>Review payroll deductions for the selected month. Statutory calculations are not performed here.</p>}</div>
      <label className="acct-field">Payroll month<input type="month" value={month} disabled={busy}
        onChange={e => { setMonth(e.target.value); setDialog(null); reload(); setNotice(''); setError('') }} /></label></header>
    <div className={`acct-workflow-tabs acct-payroll-controls ${view === 'deductions' ? 'acct-payroll-controls--deductions' : ''}`}>
      {view !== 'deductions' && <div className="acct-payroll-views" role="tablist" aria-label="Payroll views">
        <button type="button" role="tab" aria-selected={!payslips} className={!payslips ? 'is-active' : ''} disabled={busy} onClick={() => { setPayslips(false); setDialog(null); reload(); setError(''); setNotice('') }}>Payroll</button>
        <button type="button" role="tab" aria-selected={payslips} className={payslips ? 'is-active' : ''} disabled={busy} onClick={() => { setPayslips(true); setDialog(null); reload(); setError(''); setNotice('') }}>Payslips</button>
      </div>}
      {view !== 'deductions' && rights.payrollExport && <button disabled={!month || busy} onClick={download}>Export released payslips</button>}
      <div className="global-search acct-payroll-search">
        <FiSearch aria-hidden="true" />
        <input type="search" aria-label="Search payroll" placeholder="Search employee or payroll records..." value={query} onChange={e => setQuery(e.target.value)} />
      </div>
    </div>
    {!dialog && message}
    {notice && <p role="status" className="acct-toast">{notice}</p>}
    {loading ? <p role="status">Loading payroll…</p> : <>
      <div className="acct-summary-strip acct-summary-cards">{[['Gross', 'grossSalary'], ['Deductions', 'deductions'], ['Net', 'netSalary']].map(([label,key]) =>
        <span key={key}>{label}<strong>{currency.format(filtered.reduce((sum, r) => sum + Number(r[key]), 0))}</strong></span>)}</div>
      <PaginatedTableRows rows={filtered} recordLabel="payroll records"><div className="acct-table-wrap"><table className="acct-table"><thead><tr>
        {(view === 'deductions' ? ['Employee','Payday','Gross salary','Deductions','Net salary','Status','Actions'] : ['Employee','Payday','Gross','Deductions','Net','Status','Actions']).map(label => <th key={label}>{label}</th>)}
      </tr></thead><tbody>{filtered.map(r => <tr key={r.payrollId}>
        <td>{r.fullName}<small>{r.employeeId} · {r.department}</small></td><td>{r.payDate}</td>
        <td>{currency.format(r.grossSalary)}</td><td>{currency.format(r.deductions)}</td><td>{currency.format(r.netSalary)}</td>
        <td>{r.status}<small>{r.holdReason || r.paymentReference}</small></td>
        <td><div className="acct-inline-actions">
          {!payslips && <button type="button" className="acct-inline-button" disabled={busy} onClick={() => open('detail', r)}>Details</button>}
          {(payslips || /paid|released/i.test(String(r.status))) ? <>
            <button type="button" className="acct-inline-button" aria-label={`View payslip for ${r.fullName}`} disabled={busy || loading} onClick={() => open('detail', r)}><Eye size={13} /> View payslip</button>
            <button type="button" className="acct-inline-button" aria-label={`Download payslip for ${r.fullName}`} disabled={busy || loading} onClick={() => downloadPayslip(r)}><Download size={13} /> Download payslip</button>
            <button type="button" className="acct-inline-button" aria-label={`Print payslip for ${r.fullName}`} disabled={busy || loading} onClick={() => printPayslip(r)}><Printer size={13} /> Print payslip</button>
          </> : Object.keys(actions).filter(key => key !== 'create' && key !== 'detail' && allowed(key,r,rights))
            .map(key => <button className="acct-inline-button" key={key} disabled={busy} onClick={() => open(key,r)}>{actions[key]}</button>)}
        </div></td>
      </tr>)}</tbody></table></div></PaginatedTableRows>
      {!filtered.length && !error && <p className="acct-empty">No matching payroll records.</p>}
    </>}
    {dialog && <div className="acct-modal-scrim"><section className="acct-modal" role="dialog" aria-modal="true" aria-label={actions[action]}>
      <h2>{payslips && action === 'detail' ? 'Payslip details' : actions[action]}</h2>
      <form className="acct-form" onSubmit={submit}>
        {row && <p>{row.fullName} · {row.employeeId} · {month} · {row.status} · Net {currency.format(row.netSalary)}</p>}
        {action === 'detail' && <p>Payday {row.payDate} · Revision {row.revisionNo} · {row.holdReason || row.paymentReference || 'No reference'} {row.paidAt}</p>}
        {action === 'create' && <label className="acct-field">Employee<select name="facultyId" required defaultValue="">
          <option value="">Select employee</option>{employees.map(e => <option key={e.facultyId} value={e.facultyId}>{e.fullName} · {e.employeeId} · {e.designation}</option>)}</select></label>}
        {['create','edit'].includes(action) && <>
          <label className="acct-field">Gross salary<input name="grossSalary" type="number" required min="0" step="0.01" max="9999999999.99" defaultValue={row?.grossSalary} placeholder="e.g. 45000" /></label>
          <label className="acct-field">Deductions<input name="deductions" type="number" required min="0" step="0.01" max="9999999999.99" defaultValue={row?.deductions ?? 0} /></label>
          <label className="acct-field">Payday<input name="payDate" type="date" min={month + '-01'} required defaultValue={row?.payDate} /></label>
        </>}
        {action === 'hold' && <label className="acct-field">Hold reason<textarea name="input" required maxLength={1000} placeholder="e.g. Awaiting verified bank details" /></label>}
        {action === 'pay' && <label className="acct-field">Payment reference<input name="input" required maxLength={120} placeholder="e.g. UTR20261229001" />
          <small>Confirm only after the payment has been made. This records the reference and marks the salary paid.</small></label>}
        {message}
        <div className="acct-modal-actions"><button type="button" disabled={busy} onClick={() => { setDialog(null); setError('') }}>Close</button>
          {action !== 'detail' && <button className="acct-button acct-button--primary" disabled={busy}>{busy ? 'Saving…' : actions[action]}</button>}</div>
      </form>
    </section></div>}
  </section>
}
