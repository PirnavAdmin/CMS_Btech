import { useEffect, useState } from 'react'
import { accountantApi } from './accountantApi.js'
import Pagination from '../../components/common/Pagination.jsx'
import { accountantPreviewData } from './accountantPreviewData.js'
import { isPortalPreview } from '../../auth/portalPreview.js'

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const timestamp = value => value?.replace('T', ' ').slice(0, 19)
const common = { recordedAt: 'Recorded', source: 'Source', recordCode: 'Record', actorId: 'User ID' }
const states = { previousStatus: 'From', currentStatus: 'To' }
const columns = {
  requestAudit: { ...common, eventType: 'Action', ...states },
  payrollAudit: { ...common, revisionNo: 'Revision', ...states },
  documents: { recordedAt: 'Date', source: 'Source', recordCode: 'Related record', label: 'Document', documentType: 'Type', referenceCode: 'Reference' },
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
    if (isPortalPreview()) {
      const sampleRows = report === 'paymentReferences'
        ? accountantPreviewData.history.filter(row => row.paymentMode === mode).map(row => ({ ...row, paymentDate: `${row.paymentDate}T10:30:00`, transactionReference: row.transactionReference }))
        : [{ eventId: 'preview-audit-1', source: report === 'payrollAudit' ? 'Payroll' : 'Fee', recordCode: report === 'payrollAudit' ? 'PAY-2026-0412' : 'PAY-2026-0412', actorId: 'STF-1088', recordedAt: `${accountantPreviewData.payroll[0].payDate}T11:40:00`, eventType: 'PAYMENT_RECORDED', previousStatus: 'PENDING', currentStatus: 'PAID', revisionNo: 1, label: 'Invoice and payment receipt', documentType: 'Receipt', referenceCode: 'RCPT-2026-0412' }]
      const start = (page - 1) * 25
      const items = sampleRows.slice(start, start + 25)
      setResult({ key, data: { items, page, pageSize: 25, totalCount: sampleRows.length, totalPages: Math.max(1, Math.ceil(sampleRows.length / 25)) } })
      return () => { active = false }
    }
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
      : <div className="acct-table-wrap"><table className="acct-table">
        <thead><tr>{Object.entries(fields).map(([field, label]) => <th key={field}>{label}</th>)}</tr></thead>
        <tbody>{data.items.length ? data.items.map((row, index) => <tr key={row.documentMetadataId || row.eventId || row.paymentId || row.id || `${row.source}-${index}`}>
          {Object.keys(fields).map(field => <td key={field}>{display(field, row[field])}</td>)}
        </tr>) : <tr><td colSpan={Object.keys(fields).length}>{report === 'documents' ? 'No finance document references were found.' : 'No records match this selection.'}</td></tr>}</tbody>
      </table></div>}
    {data && <Pagination currentPage={page} totalPages={data.totalPages} pageSize={25} onPageChange={setPage}
      recordCount={data.totalCount} firstRecord={(page - 1) * 25 + 1} lastRecord={Math.min(page * 25, data.totalCount)} />}
    <div className="acct-actions"><button type="button" className="acct-button acct-button--secondary" onClick={() => setRefresh(refresh + 1)}>Refresh register</button></div>
  </>
}
