import { useEffect, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { accountantApi } from './accountantApi.js'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import { accountantPreviewData } from './accountantPreviewData.js'
import { isPortalPreview } from '../../auth/portalPreview.js'
import './accountant-workspace.css'

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(value) || 0)
const blank = { structureName: '', staffType: 'Teaching', department: '', designation: '', basicPay: '', hra: '', da: '', conveyanceAllowance: '', medicalAllowance: '', otherAllowance: '', pf: '', professionalTax: '', tds: '', esi: '', otherDeductions: '' }

export default function AccountantSalaryStructures({ rights }) {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let active = true
    setLoading(true)
    if (isPortalPreview()) {
      setRows(accountantPreviewData.salaryStructures)
      setError('')
      setLoading(false)
      return () => { active = false }
    }
    accountantApi.salaryStructures({ includeInactive: true }).then(data => {
      if (active) { setRows(data); setError('') }
    }).catch(reason => { if (active) setError(reason?.message || 'Salary structures could not be loaded.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh])
  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await accountantApi.createSalaryStructure(Object.fromEntries(new FormData(event.currentTarget)))
      setEditing(false)
      setForm(blank)
      setRefresh(value => value + 1)
    } catch (reason) { setError(reason?.message || 'Salary structure could not be saved.') }
    finally { setBusy(false) }
  }
  if (!rights.payroll) return <section className="acct-panel"><p role="alert">Payroll access is unavailable for this college.</p></section>
  const field = (name, label, type = 'number') => {
    const examples = { structureName: 'e.g. Teaching Staff 2026', staffType: 'e.g. Teaching', department: 'e.g. Computer Science', designation: 'e.g. Assistant Professor' }
    return <label className="acct-field" key={name}>{label}<input name={name} type={type} min={type === 'number' ? '0' : undefined} step={type === 'number' ? '0.01' : undefined} required={name === 'structureName'} value={form[name]} placeholder={examples[name] || 'e.g. 25000'} onChange={event => setForm(current => ({ ...current, [name]: event.target.value }))} /></label>
  }
  return <section className="acct-panel">
    <header className="acct-panel__head"><div><h2>Salary Structure</h2><p>Configure salary components and deductions for staff roles.</p></div><div className="acct-toolbar"><button type="button" className="acct-button acct-button--secondary" onClick={() => setRefresh(value => value + 1)}><RefreshCw size={15} />Refresh</button><button type="button" className="acct-button acct-button--primary" disabled={!rights.salaryCreate} title={!rights.salaryCreate ? 'Salary structure creation permission is unavailable.' : undefined} onClick={() => { setForm(blank); setEditing(true); setError('') }}><Plus size={15} />Add structure</button></div></header>
    {error && <p className="acct-toast" role="alert">{error}</p>}
    {loading ? <p role="status">Loading salary structures…</p> : <PaginatedTableRows rows={rows} recordLabel="salary structures"><div className="acct-table-wrap"><table className="acct-table"><thead><tr>{['Structure','Staff type','Department','Designation','Gross','Deductions','Net','Status'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.structureId}><td><strong>{row.structureName}</strong></td><td>{row.staffType || '—'}</td><td>{row.department || '—'}</td><td>{row.designation || '—'}</td><td>{money(row.grossSalary)}</td><td>{money(row.totalDeductions)}</td><td><strong>{money(row.netSalary)}</strong></td><td>{row.isActive ? 'Active' : 'Inactive'}</td></tr>)}</tbody></table>{!rows.length && !error && <p className="acct-empty">No salary structures are configured.</p>}</div></PaginatedTableRows>}
    {editing && <div className="acct-modal-scrim"><section className="acct-modal" role="dialog" aria-modal="true" aria-label="Add salary structure"><header><h2>Add salary structure</h2><button type="button" className="acct-icon-button" onClick={() => setEditing(false)} aria-label="Close">×</button></header><form className="acct-form" onSubmit={submit}><div className="acct-form-grid">{field('structureName', 'Structure name', 'text')}{field('staffType', 'Staff type', 'text')}{field('department', 'Department', 'text')}{field('designation', 'Designation', 'text')}{[['basicPay','Basic pay'],['hra','HRA'],['da','DA'],['conveyanceAllowance','Conveyance'],['medicalAllowance','Medical'],['otherAllowance','Other allowance'],['pf','PF'],['professionalTax','Professional tax'],['tds','TDS'],['esi','ESI'],['otherDeductions','Other deductions']].map(([name,label]) => field(name,label))}</div>{error && <p role="alert">{error}</p>}<div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" disabled={busy} onClick={() => setEditing(false)}>Cancel</button><button className="acct-button acct-button--primary" disabled={busy || !rights.salaryCreate}>{busy ? 'Saving…' : 'Save structure'}</button></div></form></section></div>}
  </section>
}
