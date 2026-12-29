import { useEffect, useState } from 'react'
import { accountantApi } from './accountantApi.js'

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const timestamp = value => value?.replace('T', ' ').slice(0, 19)
const common = { recordedAt: 'Recorded', source: 'Source', recordCode: 'Record', actorId: 'User ID' }
const states = { previousStatus: 'From', currentStatus: 'To' }
const columns = {
  requestAudit: { ...common, eventType: 'Action', ...states },
  payrollAudit: { ...common, revisionNo: 'Revision', ...states },
  documents: { ...common, label: 'Label', documentType: 'Type', referenceCode: 'Reference' },
  paymentReferences: { paymentDate: 'Payment date', paymentMode: 'Mode', transactionReference: 'Transaction reference',
    receiptNumber: 'Receipt', totalAmount: 'Amount' },
}
function display(field, value) {
  if (value == null || value === '') return '—'
  if (field === 'totalAmount') return money.format(value)
  if (field === 'recordedAt' || field === 'paymentDate') return timestamp(value)
  return value
}

export default function AccountantReport({ report }) {
  const [page, setPage] = useState(1)
  const [mode, setMode] = useState('BANK_TRANSFER')
  const [refresh, setRefresh] = useState(0)
  const [result, setResult] = useState(null)
  const payments = report === 'paymentReferences'
  const fields = columns[report]
  const key = [report, page, mode, refresh].join('/')
  useEffect(() => {
    let active = true
    accountantApi[report]({ page, pageSize: 25, ...(payments ? { paymentMode: mode } : {}) })
      .then(data => { if (active) setResult({ key, data }) })
      .catch(() => { if (active) setResult({ key, failed: true }) })
    return () => { active = false }
  }, [report, key, page, payments, mode])

  const data = result?.key === key && result.data
  return <>
    {payments && <label>Payment mode <select value={mode} onChange={e => { setPage(1); setMode(e.target.value) }}>
      <option value="BANK_TRANSFER">Bank transfer</option><option value="UPI">UPI</option>
      <option value="CARD">Card</option><option value="CHEQUE">Cheque</option>
    </select></label>}
    {result?.key !== key ? <p role="status">Loading records…</p> : result.failed
      ? <p role="alert">Unable to load this register.</p>
      : !data.items.length ? <p>No records on this page.</p>
      : <div className="acct-table-wrap"><table className="acct-table">
        <thead><tr>{Object.entries(fields).map(([field, label]) => <th key={field}>{label}</th>)}</tr></thead>
        <tbody>{data.items.map(row => <tr key={payments ? row.paymentId : row.source + '-' + row.eventId}>
          {Object.keys(fields).map(field => <td key={field}>{display(field, row[field])}</td>)}
        </tr>)}</tbody>
      </table></div>}
    <div className="acct-actions">
      <button type="button" className="acct-button acct-button--secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      {data && <span>Page {page} · {data.totalCount} records</span>}
      <button type="button" className="acct-button acct-button--secondary" disabled={!data || page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
      <button type="button" className="acct-button acct-button--secondary" onClick={() => setRefresh(refresh + 1)}>Refresh register</button>
    </div>
  </>
}
