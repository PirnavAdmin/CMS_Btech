import { useMemo, useState } from 'react'
import { Banknote, CircleAlert, Download, Eye, FileText, Send, Wallet, X } from 'lucide-react'
import TablePagination from '../../components/TablePagination.jsx'
import './librarian-payroll.css'

const PAGE_SIZE = 5
const payslips = [
  { id: 'demo-2026-12', month: 'December 2026', gross: 42000, deductions: 3000, net: 39000, paid: '05 Dec 2026', basic: 30000, allowance: 12000, tax: 1000, retirement: 2000 },
  { id: 'demo-2026-11', month: 'November 2026', gross: 42000, deductions: 3000, net: 39000, paid: '05 Nov 2026', basic: 30000, allowance: 12000, tax: 1000, retirement: 2000 },
  { id: 'demo-2026-10', month: 'October 2026', gross: 41500, deductions: 2900, net: 38600, paid: '05 Oct 2026', basic: 30000, allowance: 11500, tax: 900, retirement: 2000 },
]
const initialRequests = [
  { id: 2, code: 'DEMO-SAL-002', type: 'PAYSLIP_COPY', subject: 'Payslip copy for September', amount: null, submitted: '08 Oct 2026', status: 'Completed' },
  { id: 1, code: 'DEMO-SAL-001', type: 'SALARY_CERTIFICATE', subject: 'Salary certificate for loan application', amount: null, submitted: '22 Sep 2026', status: 'In review' },
]
const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value)
const requestLabel = type => ({ SALARY_CERTIFICATE: 'Salary certificate', PAYSLIP_COPY: 'Payslip copy', SALARY_ADVANCE: 'Salary advance', PAYROLL_QUERY: 'Payroll query' })[type] || type
const pdfText = value => String(value ?? '').replace(/[^\x20-\x7E]/g, '?').replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)')

function downloadPayslipPdf(item) {
  const lines = [
    'DEMO SAMPLE - NOT AN OFFICIAL PAYSLIP', 'SALARY STATEMENT', `Pay period: ${item.month}`,
    'Employee: Demo Librarian', 'Employee ID: DEMO-LIB-001', `Payment date: ${item.paid}`,
    `Basic salary: INR ${item.basic}`, `Allowances: INR ${item.allowance}`, `Gross salary: INR ${item.gross}`,
    `Tax: INR ${item.tax}`, `Retirement contribution: INR ${item.retirement}`,
    `Total deductions: INR ${item.deductions}`, `Net salary: INR ${item.net}`,
  ]
  const stream = ['BT', '/F1 18 Tf', '52 790 Td', `(${pdfText(lines[0])}) Tj`, '/F1 12 Tf',
    ...lines.slice(1).flatMap(line => ['0 -30 Td', `(${pdfText(line)}) Tj`]), 'ET'].join('\n')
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
  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `demo-payslip-${item.id.replaceAll('/', '-')}.pdf`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1200)
}

function DemoNotice() {
  return <div className="librarian-payroll-demo" role="note"><CircleAlert size={17} /><div><strong>Interactive demo data</strong><span>These figures and requests are examples only. New requests stay in this browser session and are not sent to your accountant.</span></div></div>
}

function DetailDialog({ item, onClose, kind }) {
  const [downloadMessage, setDownloadMessage] = useState('')
  if (!item) return null
  const payslip = kind === 'payslip'
  return <div className="librarian-payroll-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="librarian-payroll-dialog" role="dialog" aria-modal="true" aria-labelledby="librarian-payroll-dialog-title">
      <header className="librarian-payroll-dialog-header"><div><p className="librarian-eyebrow">{payslip ? 'PAYSLIP DETAILS' : 'REQUEST DETAILS'}</p><h2 id="librarian-payroll-dialog-title">{payslip ? item.month : item.code}</h2>{payslip && <span className="librarian-payroll-dialog-subtitle">Salary statement <span>·</span> {item.paid}</span>}</div><button type="button" className="librarian-payroll-close" onClick={onClose} aria-label="Close details"><X size={18} /></button></header>
      {payslip ? <>
        <div className="librarian-payroll-net-card"><div><span>NET PAY</span><strong>{money(item.net)}</strong><small>Paid on {item.paid}</small></div><span className="librarian-payroll-paid-badge">Paid</span></div>
        <div className="librarian-payroll-detail-groups">
          <section><h3>Earnings</h3><dl><div><dt>Basic salary</dt><dd>{money(item.basic)}</dd></div><div><dt>Allowances</dt><dd>{money(item.allowance)}</dd></div><div className="is-subtotal"><dt>Gross salary</dt><dd>{money(item.gross)}</dd></div></dl></section>
          <section><h3>Deductions</h3><dl><div><dt>Tax</dt><dd>{money(item.tax)}</dd></div><div><dt>Retirement contribution</dt><dd>{money(item.retirement)}</dd></div><div className="is-subtotal"><dt>Total deductions</dt><dd>{money(item.deductions)}</dd></div></dl></section>
        </div>
        <div className="librarian-payroll-employee-card"><span>EMPLOYEE</span><strong>Demo Librarian</strong><small>DEMO-LIB-001 <i>·</i> Library Services</small></div>
        <p className="librarian-payroll-dialog-note">Sample statement for preview only. It is not an official payroll record.</p>
      </> : <dl className="librarian-payroll-detail-list">
        <div><dt>Request type</dt><dd>{requestLabel(item.type)}</dd></div><div><dt>Subject</dt><dd>{item.subject}</dd></div>{item.amount != null && <div><dt>Amount</dt><dd>{money(item.amount)}</dd></div>}<div><dt>Submitted</dt><dd>{item.submitted}</dd></div><div><dt>Status</dt><dd>{item.status}</dd></div>
      </dl>}
      {!payslip && <p className="librarian-payroll-dialog-note">Example request for demonstrating the screen. It was not sent to finance.</p>}
      {downloadMessage && <div className="librarian-payroll-download-feedback" role="status">{downloadMessage}</div>}
      <footer><button type="button" className="librarian-payroll-secondary-button" onClick={onClose}>Close</button>{payslip && <button type="button" className="librarian-primary-button" onClick={() => { try { downloadPayslipPdf(item); setDownloadMessage('Sample PDF downloaded. This file is marked as demo data.') } catch { setDownloadMessage('The sample PDF could not be created. Please try again.') } }}><Download size={15} />Download sample PDF</button>}</footer>
    </section>
  </div>
}

export default function LibrarianPayroll() {
  const [tab, setTab] = useState('payslips')
  const [selectedPayslip, setSelectedPayslip] = useState(null)
  const [selectedRequest, setSelectedRequest] = useState(null)
  const [requests, setRequests] = useState(initialRequests)
  const [page, setPage] = useState(1)
  const [type, setType] = useState('SALARY_CERTIFICATE')
  const [subject, setSubject] = useState('')
  const [amount, setAmount] = useState('')
  const [feedback, setFeedback] = useState('')
  const [feedbackError, setFeedbackError] = useState('')
  const requestRows = useMemo(() => requests.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [requests, page])

  const submitRequest = event => {
    event.preventDefault()
    setFeedback('')
    setFeedbackError('')
    if (!subject.trim()) { setFeedbackError('Enter a short description for your request.'); return }
    if (type === 'SALARY_ADVANCE' && (!Number(amount) || Number(amount) <= 0)) { setFeedbackError('Enter a valid advance amount.'); return }
    const now = new Date()
    const request = {
      id: Date.now(), code: `DEMO-SAL-${String(requests.length + 1).padStart(3, '0')}`,
      type, subject: subject.trim(), amount: type === 'SALARY_ADVANCE' ? Number(amount) : null,
      submitted: new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(now), status: 'Demo submitted',
    }
    setRequests(current => [request, ...current])
    setPage(1)
    setSubject('')
    setAmount('')
    setFeedback(`Demo request ${request.code} was added to the history below. It was not sent to finance.`)
  }

  const totalPages = Math.max(1, Math.ceil(requests.length / PAGE_SIZE))

  return <main className="librarian-payroll-page">
    <div className="librarian-payroll-tabs" role="tablist" aria-label="My salary">
      <button type="button" role="tab" aria-selected={tab === 'payslips'} className={tab === 'payslips' ? 'is-active' : ''} onClick={() => setTab('payslips')}><FileText size={15} />Payslips</button>
      <button type="button" role="tab" aria-selected={tab === 'requests'} className={tab === 'requests' ? 'is-active' : ''} onClick={() => setTab('requests')}><Send size={15} />Requests</button>
    </div>

    {tab === 'payslips' ? <>
      <header className="librarian-content-heading"><div><p className="librarian-eyebrow">MY EMPLOYMENT</p><h1>Salary &amp; Payslips</h1><p>Your personal salary information and payment statements.</p></div></header>
      <DemoNotice />
      <section className="librarian-payroll-summary" aria-label="Payroll overview">
        <article className="librarian-card"><span><Wallet size={17} /></span><div><small>Latest net salary</small><strong>{money(payslips[0].net)}</strong><p>{payslips[0].month} · demo only</p></div></article>
        <article className="librarian-card"><span><Banknote size={17} /></span><div><small>Available payslips</small><strong>{payslips.length}</strong><p>Example records for layout preview</p></div></article>
      </section>
      <section className="librarian-card librarian-payroll-panel">
        <header><div><h2>My payslips</h2><p>Open a statement to review its example earnings and deductions.</p></div></header>
        <div className="librarian-payroll-table-wrap"><table className="librarian-payroll-table"><thead><tr><th>Pay period</th><th>Gross salary</th><th>Deductions</th><th>Net salary</th><th>Payment date</th><th>Actions</th></tr></thead><tbody>{payslips.map(item => <tr key={item.id}><td><strong>{item.month}</strong></td><td>{money(item.gross)}</td><td>{money(item.deductions)}</td><td><strong>{money(item.net)}</strong></td><td>{item.paid}</td><td><div className="librarian-payroll-row-actions"><button type="button" className="librarian-payroll-view" onClick={() => setSelectedPayslip(item)}><Eye size={14} />View</button><button type="button" className="librarian-payroll-icon-action" onClick={() => { try { downloadPayslipPdf(item) } catch { setFeedbackError('The sample PDF could not be created. Please try again.') } }} aria-label={`Download sample payslip for ${item.month}`} title="Download sample PDF"><Download size={15} /></button></div></td></tr>)}</tbody></table></div>
      </section>
    </> : <>
      <header className="librarian-content-heading"><div><p className="librarian-eyebrow">MY EMPLOYMENT</p><h1>Salary requests</h1><p>Try the request form and see how submitted requests appear in your history.</p></div></header>
      <DemoNotice />
      {feedback && <div className="librarian-payroll-feedback" role="status">{feedback}</div>}
      {feedbackError && <div className="librarian-inline-error" role="alert">{feedbackError}</div>}
      <section className="librarian-card librarian-payroll-panel">
        <header><div><h2>New request</h2><p>Demo submission only; the request will not reach the finance team.</p></div></header>
        <form className="librarian-payroll-form" onSubmit={submitRequest}>
          <label>Request type<select value={type} onChange={event => setType(event.target.value)}><option value="SALARY_CERTIFICATE">Salary certificate</option><option value="PAYSLIP_COPY">Payslip copy</option><option value="SALARY_ADVANCE">Salary advance</option><option value="PAYROLL_QUERY">Payroll query</option></select></label>
          {type === 'SALARY_ADVANCE' && <label>Requested amount (₹)<input type="number" min="1" step="1" value={amount} onChange={event => setAmount(event.target.value)} placeholder="Enter amount" required /></label>}
          <label className="librarian-payroll-form-subject">Description<textarea rows="3" maxLength="500" value={subject} onChange={event => setSubject(event.target.value)} placeholder="Add details for the accountant" required /></label>
          <div className="librarian-payroll-form-actions"><button type="submit" className="librarian-primary-button"><Send size={14} />Add demo request</button></div>
        </form>
      </section>
      <section className="librarian-card librarian-payroll-panel">
        <header><div><h2>Request history</h2><p>Example records plus requests added during this session.</p></div><span className="librarian-payroll-count">{requests.length} requests</span></header>
        <div className="librarian-payroll-table-wrap"><table className="librarian-payroll-table"><thead><tr><th>Request ID</th><th>Request type</th><th>Description</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead><tbody>{requestRows.map(item => <tr key={item.id}><td><strong>{item.code}</strong></td><td>{requestLabel(item.type)}</td><td>{item.subject}</td><td>{item.submitted}</td><td><span className="librarian-payroll-request-status">{item.status}</span></td><td><button type="button" className="librarian-payroll-view" onClick={() => setSelectedRequest(item)}><Eye size={14} />View</button></td></tr>)}</tbody></table></div>
        <TablePagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </section>
    </>}
    <DetailDialog key={selectedPayslip?.id || 'payslip'} item={selectedPayslip} kind="payslip" onClose={() => setSelectedPayslip(null)} />
    <DetailDialog key={selectedRequest?.id || 'request'} item={selectedRequest} kind="request" onClose={() => setSelectedRequest(null)} />
  </main>
}
