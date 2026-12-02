import { useEffect, useMemo, useState } from 'react'
import { FiAlertCircle, FiCalendar, FiCheckCircle, FiCreditCard, FiDownload, FiFileText, FiInfo, FiRefreshCw, FiShield, FiX } from 'react-icons/fi'
import { studentFeePortalApi } from '../../api/apiEndpoints'
import './student-fees.css'

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value) || 0)
const dateValue = value => { if (!value) return null; const d = new Date(value); return Number.isNaN(d.getTime()) ? null : d }
const dateLabel = value => { const d = dateValue(value); return d ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(d) : '—' }
const days = (a, b) => a ? new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime() < new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() : false
const statusFor = row => Number(row.balanceAmount) <= 0 ? 'Paid' : Number(row.paidAmount) > 0 ? (days(dateValue(row.dueDate), new Date()) ? 'Overdue' : 'Partially Paid') : days(dateValue(row.dueDate), new Date()) ? 'Overdue' : 'Pending'

function Metric({ icon: Icon, title, value, note, tone }) {
  return <article className={`sf-metric sf-metric--${tone}`}><span><Icon /></span><div><small>{title}</small><strong>{value}</strong><em>{note}</em></div></article>
}

function ReceiptDialog({ receipt, busy, error, onClose, onLoad }) {
  if (!receipt && !busy && !error) return null
  return <div className="sf-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="sf-receipt" role="dialog" aria-modal="true" aria-labelledby="sf-receipt-title">
    <header><div><small>Verified payment receipt</small><h2 id="sf-receipt-title">{receipt?.receiptNumber || 'Payment receipt'}</h2></div><button className="sf-icon-button" onClick={onClose} aria-label="Close receipt"><FiX /></button></header>
    {busy ? <p role="status">Loading receipt…</p> : error ? <div className="sf-inline-error" role="alert"><FiAlertCircle />{error}<button className="sf-button" onClick={onLoad}>Retry</button></div> : receipt && <>
      <div className="sf-receipt-mark"><FiCheckCircle /><strong>Payment recorded</strong></div>
      <dl className="sf-receipt-grid">{[['College', receipt.collegeName], ['Student', receipt.studentName], ['Registration Number', receipt.studentCode], ['Transaction ID', receipt.paymentCode], ['Payment Date', dateLabel(receipt.issuedAt)], ['Fee Head', receipt.feeCategory], ['Amount Paid', money(receipt.feeAmount)], ['Fine Amount', money(receipt.fineAmount)], ['Total', money(receipt.totalAmount)], ['Payment Mode', receipt.paymentMode], ['Reference', receipt.transactionReference], ['Status', 'Successful']].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{label.includes('Amount') || label === 'Total' ? value : value || '—'}</dd></div>)}</dl>
      <footer><p>This receipt was retrieved from the fee collection records.</p><button className="sf-button sf-button--primary" onClick={() => window.print()}><FiDownload /> Print / Save as PDF</button></footer>
    </>}
  </section></div>
}

export default function StudentFeeManagement() {
  const [state, setState] = useState({ loading: true, error: '', data: null })
  const [retry, setRetry] = useState(0), [tab, setTab] = useState('details'), [year, setYear] = useState('all')
  const [receipt, setReceipt] = useState({ busy: false, error: '', data: null, paymentId: null })

  useEffect(() => {
    let active = true
    setState(current => ({ ...current, loading: true, error: '' }))
    studentFeePortalApi.getMyFees().then(data => { if (active) setState({ loading: false, error: '', data }) })
      .catch(error => { if (active) setState({ loading: false, error: error.message || 'Fee information could not be loaded.', data: null }) })
    return () => { active = false }
  }, [retry])

  const data = state.data
  const items = data?.items || [], payments = data?.payments || []
  const years = [...new Map([...items, ...payments].map(row => [String(row.academicYearId), row.academicYearName]).filter(([id, label]) => id !== 'undefined' && label)).entries()]
  const visibleItems = items.filter(row => year === 'all' || String(row.academicYearId) === year)
  const visiblePayments = payments.filter(row => year === 'all' || String(row.academicYearId) === year)
  const totals = useMemo(() => ({
    allocated: visibleItems.reduce((sum, row) => sum + Number(row.totalAmount || 0), 0),
    paid: visibleItems.reduce((sum, row) => sum + Number(row.paidAmount || 0), 0),
    fines: visibleItems.reduce((sum, row) => sum + Number(row.finePending || 0), 0),
    balance: visibleItems.reduce((sum, row) => sum + Number(row.balanceAmount || 0), 0),
  }), [visibleItems])
  const lastPayment = visiblePayments[0]
  const nextDue = visibleItems.filter(row => Number(row.balanceAmount) > 0).map(row => dateValue(row.dueDate)).filter(Boolean).sort((a, b) => a - b)[0]
  const paidPercent = totals.allocated > 0 ? Math.min(100, totals.paid / totals.allocated * 100) : 0
  const overallStatus = !items.length ? 'No fee allocated' : totals.balance <= 0 ? 'Fully Paid' : items.some(row => statusFor(row) === 'Overdue' && (year === 'all' || String(row.academicYearId) === year)) ? 'Overdue' : totals.paid > 0 ? 'Partially Paid' : 'Pending'

  const loadReceipt = async receiptId => {
    setReceipt({ busy: true, error: '', data: null, paymentId: receiptId })
    try {
      const record = await studentFeePortalApi.receipt(receiptId)
      if (!record || Number(record.receiptId) !== Number(receiptId)) throw new Error('Receipt did not match this transaction.')
      setReceipt({ busy: false, error: '', data: record, paymentId: receiptId })
    } catch (error) { setReceipt({ busy: false, error: error.message || 'Receipt could not be loaded.', data: null, paymentId: receiptId }) }
  }

  return <main className="portal-page student-fees">
    <header className="sf-heading"><span className="sf-heading-icon"><FiCreditCard /></span><div><h1>Fee Management</h1><p>View your fee details, payment history and outstanding balance.</p></div><label className="sf-year">Academic Year<select value={year} onChange={event => setYear(event.target.value)}><option value="all">All Years</option>{years.map(([id, label]) => <option value={id} key={id}>{label}</option>)}</select></label></header>
    {state.loading ? <section className="sf-state" role="status">Loading your fee information…</section> : state.error ? <section className="sf-state sf-state--error" role="alert"><div><strong>Fee details unavailable</strong><p>{state.error}</p></div><button className="sf-button" onClick={() => setRetry(value => value + 1)}><FiRefreshCw /> Retry</button></section> : <>
      <section className="sf-metrics" aria-label="Fee summary">
        <Metric icon={FiFileText} title="Total Fee" value={money(totals.allocated)} note={year === 'all' ? `${years.length} academic year${years.length === 1 ? '' : 's'}` : years.find(([id]) => id === year)?.[1] || 'Selected year'} tone="blue" />
        <Metric icon={FiCheckCircle} title="Paid Amount" value={money(totals.paid)} note={`${paidPercent.toFixed(1)}% of allocated fees`} tone="green" />
        <Metric icon={FiAlertCircle} title="Balance Amount" value={money(Math.max(0, totals.balance))} note={totals.fines > 0 ? `Includes ${money(totals.fines)} in pending fines` : `${Math.max(0, 100 - paidPercent).toFixed(1)}% pending`} tone="red" />
        <Metric icon={FiCalendar} title="Fee Status" value={overallStatus} note={lastPayment ? `Last payment ${dateLabel(lastPayment.paymentDate)}` : 'No successful payments'} tone="purple" />
      </section>
      {!items.length && !payments.length ? <section className="sf-empty"><FiInfo /><div><strong>No fee has been allocated to your student account.</strong><p>Admin fee allocations will appear here when assigned. This page does not create or duplicate fee records.</p></div></section> : <>
        <nav className="sf-tabs" aria-label="Fee views"><button className={tab === 'details' ? 'active' : ''} onClick={() => setTab('details')}><FiFileText /> Fee Details</button><button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}><FiCalendar /> Payment History</button></nav>
        {tab === 'details' ? <div className="sf-layout"><section className="sf-table-card"><header><div><h2>Allocated Fee Breakdown</h2><p>Fee heads and installment allocations configured by your college</p></div></header><div className="sf-table-scroll"><table><thead><tr><th>#</th><th>Fee Head</th><th>Total Amount</th><th>Paid Amount</th><th>Pending Fine</th><th>Balance Amount</th><th>Due Date</th><th>Status</th></tr></thead><tbody>{visibleItems.map((row, index) => <tr key={row.studentFeeId}><td>{index + 1}</td><td><strong>{row.feeHead || 'Fee'}</strong><small className="sf-subline">{row.installmentNumber ? `Installment ${row.installmentNumber}` : row.feeCode}</small></td><td>{money(row.totalAmount)}</td><td>{money(row.paidAmount)}</td><td>{money(row.finePending)}</td><td>{money(row.balanceAmount)}</td><td>{dateLabel(row.dueDate)}</td><td><span className={`sf-status sf-status--${statusFor(row).toLowerCase().replace(' ', '-')}`}>{statusFor(row)}</span></td></tr>)}</tbody></table></div>{!visibleItems.length && <p className="sf-empty-inline">No fee allocations exist for this academic year.</p>}</section>
          <aside className="sf-payment-summary"><h2>Payment Summary</h2><dl><div><dt>Outstanding Balance</dt><dd>{money(totals.balance)}</dd></div><div><dt>Total Fee</dt><dd>{money(totals.allocated)}</dd></div><div><dt>Total Paid</dt><dd>{money(totals.paid)}</dd></div><div><dt>Pending Fines</dt><dd>{money(totals.fines)}</dd></div><div><dt>Next Due Date</dt><dd>{nextDue ? dateLabel(nextDue) : 'No pending due date'}</dd></div><div><dt>Last Payment Date</dt><dd>{lastPayment ? dateLabel(lastPayment.paymentDate) : '—'}</dd></div><div><dt>Last Payment Amount</dt><dd>{lastPayment ? money(lastPayment.totalAmount) : '—'}</dd></div><div><dt>Payment Mode</dt><dd>{lastPayment?.paymentMode || '—'}</dd></div></dl>{totals.balance > 0 && <div className="sf-gateway-note"><FiShield /><span>Online payment is not available in this portal yet. Contact the accounts department to pay; no payment has been simulated.</span></div>}</aside>
        </div> : <section className="sf-table-card"><header><div><h2>Verified Payment History</h2><p>Receipted payments recorded in the Admin Fee Management ledger</p></div></header><div className="sf-table-scroll"><table><thead><tr><th>#</th><th>Transaction ID</th><th>Payment Date</th><th>Fee Head</th><th>Amount Paid</th><th>Payment Mode</th><th>Reference</th><th>Status</th><th>Receipt</th></tr></thead><tbody>{visiblePayments.map((payment, index) => <tr key={payment.paymentId}><td>{index + 1}</td><td>{payment.transactionId || payment.paymentCode || '—'}</td><td>{dateLabel(payment.paymentDate)}</td><td>{payment.feeHead || '—'}</td><td>{money(payment.totalAmount)}</td><td>{payment.paymentMode || '—'}</td><td>{payment.transactionReference || '—'}</td><td><span className="sf-status sf-status--paid">Successful</span></td><td><button className="sf-button sf-button--small" disabled={!payment.receiptId} onClick={() => loadReceipt(payment.receiptId)}><FiDownload /> Receipt</button></td></tr>)}</tbody></table></div>{!visiblePayments.length && <p className="sf-empty-inline">No successful payment transactions are available for this year.</p>}</section>}
        <aside className="sf-info"><FiInfo /><div><strong>Important Information</strong><ul><li>Please pay outstanding fees before the due date.</li><li>Late fees apply only according to college rules.</li><li>Contact the accounts department for fee-related queries.</li><li>Keep payment receipts for future reference.</li></ul></div></aside>
      </>}
    </>}
    <ReceiptDialog receipt={receipt.data} busy={receipt.busy} error={receipt.error} onClose={() => setReceipt({ busy: false, error: '', data: null, paymentId: null })} onLoad={() => receipt.paymentId && loadReceipt(receipt.paymentId)} />
  </main>
}
