import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, CircleAlert, CreditCard, Eye, FileText, PackageCheck, Plus, RefreshCw, Search, X } from 'lucide-react'
import { inventoryApi } from '../inventory/inventoryApi.js'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import { accountantPreviewData } from './accountantPreviewData.js'
import { isPortalPreview } from '../../auth/portalPreview.js'

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(value) || 0)
const dateText = value => {
  if (!value) return '—'
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(d.getTime()) ? String(value).slice(0, 10) : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(d)
}
const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const validMoney = value => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 && n <= 9999999999999999.99 && Math.round(n * 100) / 100 === n
}
const statusLabel = raw => ({
  PENDING: 'Pending verification',
  VERIFIED: 'Verified',
  PARTIALLY_PAID: 'Partially paid',
  PAID: 'Paid',
  REJECTED: 'Rejected',
  ORDERED: 'Ordered',
  PARTIALLY_RECEIVED: 'Partially received',
  RECEIVED: 'Received',
}[String(raw || '').toUpperCase()] || String(raw || '—'))

const PAYMENT_METHODS = ['NEFT', 'RTGS', 'IMPS', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CASH']

function StatusBadge({ value }) {
  const key = String(value || '').toUpperCase()
  const tone = ['VERIFIED', 'PAID', 'RECEIVED'].includes(key) ? 'acct-status--good'
    : key === 'REJECTED' ? 'acct-status--bad'
      : 'acct-status--warn'
  return <span className={`acct-status ${tone}`}>{statusLabel(value)}</span>
}

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return <div className="acct-modal-scrim" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="acct-modal" role="dialog" aria-modal="true" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="acct-icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button>
      </header>
      {children}
    </section>
  </div>
}

export default function InventoryPayablesPanel({ rights = {}, collegeId, adminView = false }) {
  const canView = Boolean(rights.fees)
  const canCreateInvoice = !adminView && Boolean(rights.create)
  const canRecordPayment = !adminView && Boolean(rights.recordPayment)

  const [tab, setTab] = useState('invoices') // 'invoices' | 'payments' | 'history'
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [poWarning, setPoWarning] = useState('')
  const [search, setSearch] = useState('')

  const [invoices, setInvoices] = useState([])
  const [paymentRequests, setPaymentRequests] = useState([])
  const [payments, setPayments] = useState([])
  const [orders, setOrders] = useState([])
  const [receipts, setReceipts] = useState([])
  const [vendors, setVendors] = useState([])

  const [invoiceModal, setInvoiceModal] = useState(null)
  const [invoiceForm, setInvoiceForm] = useState({ purchaseOrderId: '', invoiceNumber: '', invoiceDate: todayKey(), total: '', goodsReceiptIds: [] })
  const [paymentModal, setPaymentModal] = useState(null)
  const [paymentForm, setPaymentForm] = useState({ invoiceId: '', amount: '', paymentDate: todayKey(), method: 'NEFT', reference: '' })
  const [detailInvoice, setDetailInvoice] = useState(null)

  const loadAll = useCallback(async () => {
    if (!canView) return
    setLoading(true)
    setError('')
    setPoWarning('')
    if (isPortalPreview()) {
      setInvoices(accountantPreviewData.inventory.invoices)
      setPaymentRequests(accountantPreviewData.inventory.paymentRequests)
      setPayments(accountantPreviewData.inventory.payments)
      setOrders(accountantPreviewData.inventory.orders)
      setReceipts(accountantPreviewData.inventory.receipts)
      setVendors(accountantPreviewData.inventory.vendors)
      setLoading(false)
      return
    }
    const [invRes, payReqRes, payRes, poRes, grnRes, vendorRes] = await Promise.allSettled([
      inventoryApi.pages('supplier-invoices'),
      inventoryApi.pages('payment-requests'),
      inventoryApi.pages('payments'),
      inventoryApi.pages('purchase-orders'),
      inventoryApi.pages('goods-receipts'),
      inventoryApi.pages('vendors'),
    ])
    const financeErrors = []
    const describe = (label, reason) => {
      const status = Number(reason?.status)
      if (status === 503 || status === 500) return `${label} unavailable on the running backend (ensure the inventory finance database migration is applied and the API is restarted).`
      if (status === 403) return `${label}: access denied.`
      return `${label}: ${reason?.message || 'Unable to load.'}`
    }
    if (invRes.status === 'fulfilled') setInvoices(invRes.value)
    else financeErrors.push(describe('Supplier invoices', invRes.reason))
    if (payReqRes.status === 'fulfilled') setPaymentRequests(payReqRes.value)
    else financeErrors.push(describe('Payment requests', payReqRes.reason))
    if (payRes.status === 'fulfilled') setPayments(payRes.value)
    else financeErrors.push(describe('Payment history', payRes.reason))

    if (poRes.status === 'fulfilled') setOrders(poRes.value)
    else setOrders([])
    if (grnRes.status === 'fulfilled') setReceipts(grnRes.value)
    else setReceipts([])
    if (vendorRes.status === 'fulfilled') setVendors(vendorRes.value)
    else setVendors([])

    if (poRes.status === 'rejected' || grnRes.status === 'rejected') {
      const reason = poRes.reason || grnRes.reason
      setPoWarning(
        Number(reason?.status) === 403
          ? 'Read-only access to received Purchase Orders & GRNs requires restarting/redeploying the updated backend API.'
          : `Could not load received purchase orders: ${reason?.message || 'Unavailable.'}`,
      )
    }
    if (financeErrors.length) setError(financeErrors[0] + (financeErrors.length > 1 ? ` (+${financeErrors.length - 1} more)` : ''))
    setLoading(false)
  }, [canView])

  useEffect(() => { loadAll() }, [loadAll, collegeId])

  const vendorById = useMemo(() => new Map(vendors.map(v => [Number(v.vendorId), v])), [vendors])
  const billedByOrder = useMemo(() => {
    const map = new Map()
    for (const inv of invoices) {
      if (String(inv.status || '').toUpperCase() === 'REJECTED') continue
      const key = Number(inv.purchaseOrderId)
      map.set(key, (map.get(key) || 0) + Number(inv.total || 0))
    }
    return map
  }, [invoices])

  const receivableOrders = useMemo(() => orders.filter(order => {
    const status = String(order.status || '').toUpperCase()
    return status === 'RECEIVED' || status === 'PARTIALLY_RECEIVED'
  }).map(order => {
    const billed = billedByOrder.get(Number(order.purchaseOrderId)) || 0
    const remaining = Math.max(0, Math.round((Number(order.totalAmount || 0) - billed) * 100) / 100)
    const orderReceipts = receipts.filter(r => Number(r.purchaseOrderId) === Number(order.purchaseOrderId))
    return {
      ...order,
      vendorName: vendorById.get(Number(order.vendorId))?.name || `Vendor #${order.vendorId}`,
      billed,
      remaining,
      receiptCount: orderReceipts.length,
    }
  }), [orders, billedByOrder, receipts, vendorById])

  const payableInvoices = useMemo(
    () => invoices.filter(inv => ['VERIFIED', 'PARTIALLY_PAID'].includes(String(inv.status || '').toUpperCase()) && Number(inv.balance ?? (Number(inv.total || 0) - Number(inv.paid || 0))) > 0),
    [invoices],
  )

  const selectedOrderReceipts = useMemo(
    () => receipts.filter(r => Number(r.purchaseOrderId) === Number(invoiceForm.purchaseOrderId)),
    [receipts, invoiceForm.purchaseOrderId],
  )
  const selectedOrder = useMemo(
    () => receivableOrders.find(o => Number(o.purchaseOrderId) === Number(invoiceForm.purchaseOrderId)) || null,
    [receivableOrders, invoiceForm.purchaseOrderId],
  )
  const selectedPayInvoice = useMemo(
    () => payableInvoices.find(i => Number(i.invoiceId) === Number(paymentForm.invoiceId)) || null,
    [payableInvoices, paymentForm.invoiceId],
  )

  const filterMatch = (...vals) => {
    const q = search.trim().toLowerCase()
    return !q || vals.some(v => String(v ?? '').toLowerCase().includes(q))
  }

  const openInvoiceModal = order => {
    const fallbackOrder = receivableOrders.find(o => o.remaining > 0)
    const poId = order ? String(order.purchaseOrderId) : (fallbackOrder ? String(fallbackOrder.purchaseOrderId) : '')
    const linked = receipts.filter(r => String(r.purchaseOrderId) === poId).map(r => Number(r.receiptId))
    const target = receivableOrders.find(o => String(o.purchaseOrderId) === poId)
    setError('')
    setInvoiceForm({
      purchaseOrderId: poId,
      invoiceNumber: '',
      invoiceDate: todayKey(),
      total: target && target.remaining > 0 ? String(target.remaining) : '',
      goodsReceiptIds: linked,
    })
    setInvoiceModal({ purchaseOrderId: poId })
  }

  const openPaymentModal = inv => {
    const id = inv ? String(inv.invoiceId) : (payableInvoices[0]?.invoiceId ? String(payableInvoices[0].invoiceId) : '')
    const target = payableInvoices.find(i => String(i.invoiceId) === id)
    const balance = target ? Number(target.balance ?? (Number(target.total || 0) - Number(target.paid || 0))) : 0
    setError('')
    setPaymentForm({
      invoiceId: id,
      amount: balance > 0 ? String(Math.round(balance * 100) / 100) : '',
      paymentDate: todayKey(),
      method: 'NEFT',
      reference: '',
    })
    setPaymentModal({ invoiceId: id })
  }

  const submitInvoice = async event => {
    event.preventDefault()
    setError('')
    setNotice('')
    const poId = Number(invoiceForm.purchaseOrderId)
    const grnIds = invoiceForm.goodsReceiptIds.map(Number).filter(id => id > 0)
    const total = Number(invoiceForm.total)
    const invoiceNumber = invoiceForm.invoiceNumber.trim()
    if (!poId) return setError('Select a received purchase order.')
    if (!grnIds.length) return setError('Select at least one goods receipt (GRN) for this purchase order.')
    if (!invoiceNumber) return setError('Enter the supplier invoice number.')
    if (!validMoney(total)) return setError('Enter a positive invoice total with at most two decimal places.')
    if (selectedOrder && total > selectedOrder.remaining + 0.0001) {
      return setError(`Invoice total cannot exceed the unbilled PO balance (${money(selectedOrder.remaining)}).`)
    }
    setBusy(true)
    try {
      await inventoryApi.operation('supplier-invoices', 'POST', {
        purchaseOrderId: poId,
        goodsReceiptIds: grnIds,
        invoiceNumber,
        invoiceDate: invoiceForm.invoiceDate,
        total,
      })
      setInvoiceModal(null)
      setNotice(`Supplier invoice ${invoiceNumber} submitted to Admin Inventory for verification.`)
      await loadAll()
    } catch (err) {
      setError(err?.message || 'Could not submit supplier invoice.')
    } finally {
      setBusy(false)
    }
  }

  const submitPayment = async event => {
    event.preventDefault()
    setError('')
    setNotice('')
    const invoiceId = Number(paymentForm.invoiceId)
    const amount = Number(paymentForm.amount)
    const balance = selectedPayInvoice ? Number(selectedPayInvoice.balance ?? (Number(selectedPayInvoice.total || 0) - Number(selectedPayInvoice.paid || 0))) : 0
    if (!invoiceId || !selectedPayInvoice) return setError('Select a verified supplier invoice with an unpaid balance.')
    if (!validMoney(amount)) return setError('Enter a positive payment amount with at most two decimal places.')
    if (amount > balance + 0.0001) return setError(`Payment amount cannot exceed the remaining invoice balance (${money(balance)}).`)
    if (paymentForm.method !== 'CASH' && !paymentForm.reference.trim()) return setError('Enter the bank/UTR transaction reference for non-cash payments.')
    setBusy(true)
    try {
      const created = await inventoryApi.operation('payment-requests', 'POST', {
        invoiceId,
        amount,
        paymentDate: paymentForm.paymentDate,
        method: paymentForm.method,
        reference: paymentForm.reference.trim() || null,
      })
      setPaymentModal(null)
      setNotice(`Payment request PAY-${created?.paymentRequestId || ''} submitted for ${selectedPayInvoice.invoiceNumber}. Admin Inventory will verify and apply it.`)
      setTab('payments')
      await loadAll()
    } catch (err) {
      setError(err?.message || 'Could not submit payment request.')
    } finally {
      setBusy(false)
    }
  }

  const openInvoiceDetail = async row => {
    setError('')
    if (isPortalPreview()) {
      setDetailInvoice({ ...row, payments: accountantPreviewData.inventory.payments.filter(payment => payment.invoiceId === row.invoiceId) })
      return
    }
    try {
      const res = await inventoryApi.operation(`supplier-invoices/${row.invoiceId}`)
      setDetailInvoice(res)
    } catch (err) {
      setError(err?.message || 'Could not load invoice details.')
    }
  }

  if (!canView) return null

  const pendingInvoiceCount = invoices.filter(r => String(r.status || '').toUpperCase() === 'PENDING').length
  const pendingPaymentCount = paymentRequests.filter(r => String(r.status || '').toUpperCase() === 'PENDING').length
  const filteredReceivable = receivableOrders.filter(o => o.remaining > 0 && filterMatch(o.orderNumber, o.vendorName, o.requestNumber))
  const filteredInvoices = invoices.filter(r => filterMatch(r.invoiceNumber, r.orderNumber, r.vendorName, r.status))
  const filteredPaymentReqs = paymentRequests.filter(r => filterMatch(`PAY-${r.paymentRequestId}`, r.invoiceNumber, r.vendorName, r.reference, r.status))
  const filteredPayments = payments.filter(r => filterMatch(`PAY-${r.paymentId || r.paymentRequestId}`, r.invoiceNumber, r.vendorName, r.reference))

  return <section className="acct-panel acct-inventory-payables" aria-label="Supplier invoices and payments">
    <header className="acct-panel__head">
      <div className="acct-panel__title">
        <span className="acct-panel__icon"><PackageCheck size={18} /></span>
        <div>
          <h2>Supplier invoices</h2>
          <p>Record invoices for received purchase orders and track payments.</p>
        </div>
      </div>
      <div className="acct-toolbar">
        <button type="button" className="acct-button acct-button--secondary" onClick={loadAll} disabled={loading || busy}>
          <RefreshCw size={15} /> Refresh
        </button>
        {canCreateInvoice && <button type="button" className="acct-button acct-button--primary" disabled={busy || !receivableOrders.some(o => o.remaining > 0)} title={!receivableOrders.some(o => o.remaining > 0) ? 'No received purchase orders with unbilled balance.' : undefined} onClick={() => openInvoiceModal(null)}>
          <Plus size={15} /> Record invoice
        </button>}
        {canRecordPayment && <button type="button" className="acct-button acct-button--primary" disabled={busy || !payableInvoices.length} title={!payableInvoices.length ? 'No verified supplier invoices with remaining balance.' : undefined} onClick={() => openPaymentModal(null)}>
          <CreditCard size={15} /> Record payment
        </button>}
      </div>
    </header>

    {error && <div className="acct-toast acct-toast--warn" role="alert"><CircleAlert size={16} /><span>{error}</span><button type="button" onClick={loadAll}>Retry</button></div>}
    {poWarning && <div className="acct-toast acct-toast--warn" role="status"><CircleAlert size={16} /><span>{poWarning}</span></div>}
    {notice && <div className="acct-toast acct-toast--good" role="status"><CheckCircle2 size={16} /><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}

    <div className="acct-payables-summary" aria-label="Payables summary">
      <button type="button" className={`acct-payables-summary__card ${tab === 'invoices' ? 'is-active' : ''}`} aria-pressed={tab === 'invoices'} onClick={() => { setTab('invoices'); setSearch('') }}>
        <span className="acct-payables-summary__icon"><FileText size={17} /></span><span className="acct-payables-summary__label">Invoices</span><strong>{invoices.length}</strong><small>{pendingInvoiceCount} pending</small>
      </button>
      <button type="button" className={`acct-payables-summary__card ${tab === 'payments' ? 'is-active' : ''}`} aria-pressed={tab === 'payments'} onClick={() => { setTab('payments'); setSearch('') }}>
        <span className="acct-payables-summary__icon"><CircleAlert size={17} /></span><span className="acct-payables-summary__label">Payment requests</span><strong>{paymentRequests.length}</strong><small>{pendingPaymentCount} pending</small>
      </button>
      <button type="button" className={`acct-payables-summary__card ${tab === 'history' ? 'is-active' : ''}`} aria-pressed={tab === 'history'} onClick={() => { setTab('history'); setSearch('') }}>
        <span className="acct-payables-summary__icon"><CreditCard size={17} /></span><span className="acct-payables-summary__label">Payments</span><strong>{payments.length}</strong><small>Recorded transactions</small>
      </button>
    </div>

    <div className="acct-toolbar acct-toolbar--split">
      <label className="acct-search">
        <Search size={15} aria-hidden="true" />
        <input
          id="acct-inv-finance-search"
          name="inventoryFinanceSearch"
          type="search"
          autoComplete="off"
          aria-label="Search inventory invoices and payments"
          placeholder="e.g. Search invoice or PO"
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
      </label>
    </div>

    {loading && <div className="acct-empty" role="status">Loading inventory invoices and payments…</div>}

    {!loading && tab === 'invoices' && <>
      {filteredReceivable.length > 0 && <div className="acct-subblock">
        <h3 className="acct-subheading">Received purchase orders ready to bill</h3>
        <PaginatedTableRows rows={filteredReceivable} recordLabel="purchase orders"><div className="acct-table-wrap"><table className="acct-table">
          <thead><tr><th>PO No.</th><th>Vendor</th><th>Status</th><th className="is-num">GRNs</th><th className="is-num">PO Total</th><th className="is-num">Billed</th><th className="is-num">Unbilled</th><th>Action</th></tr></thead>
          <tbody>{filteredReceivable.map(order => <tr key={order.purchaseOrderId}>
            <td><strong>{order.orderNumber}</strong></td>
            <td>{order.vendorName}</td>
            <td><StatusBadge value={order.status} /></td>
            <td className="is-num">{order.receiptCount}</td>
            <td className="is-num">{money(order.totalAmount)}</td>
            <td className="is-num">{money(order.billed)}</td>
            <td className="is-num"><strong>{money(order.remaining)}</strong></td>
            <td>{canCreateInvoice ? <button type="button" className="acct-inline-button" onClick={() => openInvoiceModal(order)}>Enter invoice</button> : '—'}</td>
          </tr>)}</tbody>
        </table></div></PaginatedTableRows>
      </div>}

      {filteredInvoices.length > 0 ? <PaginatedTableRows rows={filteredInvoices} recordLabel="invoices"><div className="acct-table-wrap"><table className="acct-table">
        <thead><tr><th>Invoice</th><th>PO</th><th>Vendor</th><th>Date</th><th className="is-num">Total</th><th className="is-num">Paid</th><th className="is-num">Balance</th><th>Status</th><th>Admin notes</th><th>Actions</th></tr></thead>
        <tbody>{filteredInvoices.map(inv => {
          const bal = Number(inv.balance ?? Math.max(0, Number(inv.total || 0) - Number(inv.paid || 0)))
          const canPay = canRecordPayment && ['VERIFIED', 'PARTIALLY_PAID'].includes(String(inv.status || '').toUpperCase()) && bal > 0
          return <tr key={inv.invoiceId}>
            <td><strong>{inv.invoiceNumber}</strong></td>
            <td>{inv.orderNumber || `PO #${inv.purchaseOrderId}`}</td>
            <td>{inv.vendorName || `Vendor #${inv.vendorId}`}</td>
            <td>{dateText(inv.invoiceDate)}</td>
            <td className="is-num">{money(inv.total)}</td>
            <td className="is-num">{money(inv.paid)}</td>
            <td className="is-num"><strong>{money(bal)}</strong></td>
            <td><StatusBadge value={inv.status} /></td>
            <td>{inv.notes || '—'}</td>
            <td>
              <div className="acct-inline-actions">
                <button type="button" onClick={() => openInvoiceDetail(inv)}><Eye size={13} /> View</button>
                {canPay && <button type="button" onClick={() => openPaymentModal(inv)}>Pay</button>}
              </div>
            </td>
          </tr>
        })}</tbody>
      </table></div></PaginatedTableRows> : <div className="acct-empty"><FileText size={20} /><span>No PO-linked supplier invoices submitted yet.</span></div>}
    </>}

    {!loading && tab === 'payments' && (filteredPaymentReqs.length ? <PaginatedTableRows rows={filteredPaymentReqs} recordLabel="payment requests"><div className="acct-table-wrap"><table className="acct-table">
      <thead><tr><th>Payment ID</th><th>Invoice</th><th>Vendor</th><th>Date</th><th className="is-num">Amount</th><th>Method</th><th>Reference</th><th>Status</th><th>Admin notes</th></tr></thead>
      <tbody>{filteredPaymentReqs.map(row => <tr key={row.paymentRequestId}>
        <td><strong>PAY-{row.paymentRequestId}</strong></td>
        <td>{row.invoiceNumber || `INV #${row.invoiceId}`}</td>
        <td>{row.vendorName || '—'}</td>
        <td>{dateText(row.paymentDate)}</td>
        <td className="is-num"><strong>{money(row.amount)}</strong></td>
        <td>{row.method || '—'}</td>
        <td>{row.reference || '—'}</td>
        <td><StatusBadge value={row.status} /></td>
        <td>{row.notes || '—'}</td>
      </tr>)}</tbody>
    </table></div></PaginatedTableRows> : <div className="acct-empty"><CreditCard size={20} /><span>No supplier payment requests submitted yet.</span></div>)}

    {!loading && tab === 'history' && (filteredPayments.length ? <PaginatedTableRows rows={filteredPayments} recordLabel="payments"><div className="acct-table-wrap"><table className="acct-table">
      <thead><tr><th>Payment ID</th><th>Invoice</th><th>Vendor</th><th>Date</th><th className="is-num">Amount</th><th>Method</th><th>Bank / UTR reference</th></tr></thead>
      <tbody>{filteredPayments.map(row => <tr key={row.paymentId || row.paymentRequestId}>
        <td><strong>PAY-{row.paymentId || row.paymentRequestId}</strong></td>
        <td>{row.invoiceNumber || `INV #${row.invoiceId}`}</td>
        <td>{row.vendorName || '—'}</td>
        <td>{dateText(row.paymentDate)}</td>
        <td className="is-num"><strong>{money(row.amount)}</strong></td>
        <td>{row.method || '—'}</td>
        <td>{row.reference || '—'}</td>
      </tr>)}</tbody>
    </table></div></PaginatedTableRows> : <div className="acct-empty"><CreditCard size={20} /><span>No verified supplier payments yet.</span></div>)}

    {invoiceModal && <Modal title="Record supplier invoice" onClose={() => !busy && setInvoiceModal(null)}>
      <form className="acct-form" onSubmit={submitInvoice}>
        <label className="acct-field"><span>Received purchase order *</span>
          <select id="acct-inv-po" name="purchaseOrderId" required value={invoiceForm.purchaseOrderId} onChange={event => {
            const poId = event.target.value
            const target = receivableOrders.find(o => String(o.purchaseOrderId) === poId)
            const grns = receipts.filter(r => String(r.purchaseOrderId) === poId).map(r => Number(r.receiptId))
            setInvoiceForm(f => ({ ...f, purchaseOrderId: poId, total: target && target.remaining > 0 ? String(target.remaining) : '', goodsReceiptIds: grns }))
          }}>
            <option value="">Select purchase order</option>
            {receivableOrders.filter(o => o.remaining > 0).map(o => <option key={o.purchaseOrderId} value={o.purchaseOrderId}>{o.orderNumber} · {o.vendorName} · unbilled {money(o.remaining)}</option>)}
          </select>
        </label>
        {selectedOrderReceipts.length > 0 && <fieldset className="acct-fieldset">
          <legend>Goods receipts (GRNs) included *</legend>
          {selectedOrderReceipts.map(grn => {
            const checked = invoiceForm.goodsReceiptIds.includes(Number(grn.receiptId))
            return <label key={grn.receiptId} className="acct-check-row">
              <input type="checkbox" checked={checked} onChange={event => setInvoiceForm(f => ({
                ...f,
                goodsReceiptIds: event.target.checked
                  ? [...new Set([...f.goodsReceiptIds, Number(grn.receiptId)])]
                  : f.goodsReceiptIds.filter(id => id !== Number(grn.receiptId)),
              }))} />
              <span>GRN #{grn.receiptId}{grn.referenceNumber ? ` · ${grn.referenceNumber}` : ''} ({dateText(grn.createdAtUtc)})</span>
            </label>
          })}
        </fieldset>}
        <div className="acct-form-grid">
          <label className="acct-field"><span>Supplier invoice number *</span><input id="acct-inv-number" name="invoiceNumber" required maxLength={80} value={invoiceForm.invoiceNumber} onChange={e => setInvoiceForm(f => ({ ...f, invoiceNumber: e.target.value }))} placeholder="e.g. INV-2026-041" /></label>
          <label className="acct-field"><span>Invoice date *</span><input id="acct-inv-date" name="invoiceDate" type="date" required value={invoiceForm.invoiceDate} onChange={e => setInvoiceForm(f => ({ ...f, invoiceDate: e.target.value }))} /></label>
        </div>
        <label className="acct-field"><span>Invoice total (₹) *</span><input id="acct-inv-total" name="invoiceTotal" type="number" required min="0.01" step="0.01" max={selectedOrder?.remaining || undefined} value={invoiceForm.total} onChange={e => setInvoiceForm(f => ({ ...f, total: e.target.value }))} placeholder="e.g. 15000" /></label>
        <p className="acct-form-footnote">Sent to Admin Inventory → Accounts &amp; Payments → Invoice verification. Payment unlocks after Admin verification.</p>
        <div className="acct-modal-actions">
          <button type="button" className="acct-button acct-button--secondary" disabled={busy} onClick={() => setInvoiceModal(null)}>Cancel</button>
          <button type="submit" className="acct-button acct-button--primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit for verification'}</button>
        </div>
      </form>
    </Modal>}

    {paymentModal && <Modal title="Record supplier payment" onClose={() => !busy && setPaymentModal(null)}>
      <form className="acct-form" onSubmit={submitPayment}>
        <label className="acct-field"><span>Verified supplier invoice *</span>
          <select id="acct-pay-invoice" name="invoiceId" required value={paymentForm.invoiceId} onChange={event => {
            const id = event.target.value
            const target = payableInvoices.find(i => String(i.invoiceId) === id)
            const bal = target ? Number(target.balance ?? (Number(target.total || 0) - Number(target.paid || 0))) : 0
            setPaymentForm(f => ({ ...f, invoiceId: id, amount: bal > 0 ? String(Math.round(bal * 100) / 100) : '' }))
          }}>
            <option value="">Select verified invoice</option>
            {payableInvoices.map(inv => {
              const bal = Number(inv.balance ?? (Number(inv.total || 0) - Number(inv.paid || 0)))
              return <option key={inv.invoiceId} value={inv.invoiceId}>{inv.invoiceNumber} · {inv.vendorName} · balance {money(bal)}</option>
            })}
          </select>
        </label>
        <div className="acct-form-grid">
          <label className="acct-field"><span>Amount (₹) *</span><input id="acct-pay-amount" name="paymentAmount" type="number" required min="0.01" step="0.01" max={selectedPayInvoice ? Number(selectedPayInvoice.balance ?? (Number(selectedPayInvoice.total || 0) - Number(selectedPayInvoice.paid || 0))) : undefined} value={paymentForm.amount} onChange={e => setPaymentForm(f => ({ ...f, amount: e.target.value }))} placeholder="e.g. 15000" /></label>
          <label className="acct-field"><span>Payment date *</span><input id="acct-pay-date" name="paymentDate" type="date" required value={paymentForm.paymentDate} onChange={e => setPaymentForm(f => ({ ...f, paymentDate: e.target.value }))} /></label>
        </div>
        <div className="acct-form-grid">
          <label className="acct-field"><span>Payment method *</span><select id="acct-pay-method" name="paymentMethod" value={paymentForm.method} onChange={e => setPaymentForm(f => ({ ...f, method: e.target.value }))}>{PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}</select></label>
          <label className="acct-field"><span>Bank / UTR reference{paymentForm.method !== 'CASH' ? ' *' : ''}</span><input id="acct-pay-ref" name="paymentReference" maxLength={120} required={paymentForm.method !== 'CASH'} value={paymentForm.reference} onChange={e => setPaymentForm(f => ({ ...f, reference: e.target.value }))} placeholder="e.g. UTR20261229001" /></label>
        </div>
        <p className="acct-form-footnote">Sent to Admin Inventory → Accounts &amp; Payments → Payment verification. Verification applies the payment to the invoice balance.</p>
        <div className="acct-modal-actions">
          <button type="button" className="acct-button acct-button--secondary" disabled={busy} onClick={() => setPaymentModal(null)}>Cancel</button>
          <button type="submit" className="acct-button acct-button--primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit payment'}</button>
        </div>
      </form>
    </Modal>}

    {detailInvoice && <Modal title={`Invoice ${detailInvoice.invoice?.invoiceNumber || ''}`} onClose={() => setDetailInvoice(null)}>
      <div className="acct-receipt">
        <dl>
          <div><dt>Purchase order</dt><dd>{detailInvoice.invoice?.orderNumber || '—'}</dd></div>
          <div><dt>Vendor</dt><dd>{detailInvoice.invoice?.vendorName || '—'}</dd></div>
          <div><dt>Invoice date</dt><dd>{dateText(detailInvoice.invoice?.invoiceDate)}</dd></div>
          <div><dt>Status</dt><dd>{statusLabel(detailInvoice.invoice?.status)}</dd></div>
          <div><dt>Total</dt><dd>{money(detailInvoice.invoice?.total)}</dd></div>
          <div><dt>Paid</dt><dd>{money(detailInvoice.invoice?.paid)}</dd></div>
          <div><dt>Balance</dt><dd>{money(detailInvoice.invoice?.balance)}</dd></div>
          <div><dt>Linked GRNs</dt><dd>{(detailInvoice.goodsReceiptIds || []).length ? detailInvoice.goodsReceiptIds.map(id => `#${id}`).join(', ') : '—'}</dd></div>
          {detailInvoice.invoice?.notes && <div style={{ gridColumn: '1 / -1' }}><dt>Admin decision notes</dt><dd>{detailInvoice.invoice.notes}</dd></div>}
        </dl>
        {(detailInvoice.payments || []).length > 0 && <>
          <h3 className="acct-subheading" style={{ textAlign: 'left', margin: '14px 0 8px' }}>Payments</h3>
          <div className="acct-table-wrap"><table className="acct-table">
            <thead><tr><th>ID</th><th>Date</th><th>Method</th><th>Reference</th><th className="is-num">Amount</th><th>Status</th></tr></thead>
            <tbody>{detailInvoice.payments.map(p => <tr key={p.paymentRequestId}>
              <td>PAY-{p.paymentRequestId}</td><td>{dateText(p.paymentDate)}</td><td>{p.method}</td><td>{p.reference || '—'}</td><td className="is-num">{money(p.amount)}</td><td><StatusBadge value={p.status} /></td>
            </tr>)}</tbody>
          </table></div>
        </>}
      </div>
      <div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={() => setDetailInvoice(null)}>Close</button></div>
    </Modal>}
  </section>
}
