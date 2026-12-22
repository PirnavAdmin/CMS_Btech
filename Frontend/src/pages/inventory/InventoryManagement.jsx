import { Fragment, useContext, useEffect, useId, useMemo, useState } from 'react'
import { hasModuleAction } from '../../auth/collegeAuthorization.js'
import { Link, useLocation } from 'react-router-dom'
import { Activity, AlertTriangle, ArrowDownToLine, ArrowLeftRight, Boxes, Check, ChevronLeft, ChevronRight, ClipboardList, CreditCard, FilePlus2, PackageCheck, Pencil, Plus, Search, ShoppingCart, X } from 'lucide-react'
import AcademicContext from '../../context/AcademicContext.jsx'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import ViewDialog from '../../components/ViewDialog.jsx'
import Pagination from '../../components/common/Pagination.jsx'
import { CampusServiceHeader } from '../campus/CampusServiceUI.jsx'
import { loadInventory, saveInventory, inventoryTotals } from './inventoryDemoStore.js'
import { isRecordActive } from '../../services/academicService.js'
import { inventoryApi } from './inventoryApi.js'
import { emptyOperations, loadOperations, orderLines, saveOperation } from './inventoryOperations.js'
import { CAMPUS_SELECTION_EVENT, getCampusSelection } from '../../utils/campusSelection.js'
import './inventory.css'

function initialData(collegeId) {
  const { invoices, payments, paymentRequests } = loadInventory(collegeId)
  return { ...emptyOperations, items: [], catalog: [], movements: [], invoices, payments, paymentRequests }
}

const NAV = [
  { id: 'overview', label: 'Overview', path: '/inventory', icon: Activity },
  { id: 'inventory', label: 'Inventory', path: '/inventory/register', icon: Boxes },
  { id: 'procurement', label: 'Requests & Procurement', path: '/inventory/purchases', icon: ShoppingCart },
  { id: 'accounts', label: 'Accounts & Payments', path: '/inventory/accounts', icon: CreditCard },
  { id: 'reports', label: 'Reports', path: '/inventory/reports', icon: ClipboardList },
]
const WORKLISTS = {
  procurement: {
    label: 'Procurement views',
    views: [
      ['requests', '/inventory/purchases', 'Purchase requests'],
      ['orders', '/inventory/purchases?view=orders', 'Purchase orders'],
      ['maintenance', '/inventory/purchases?view=maintenance', 'Maintenance'],
      ['vendors', '/inventory/vendors', 'Vendors'],
    ],
  },
  accounts: {
    label: 'Accounts views',
    views: [
      ['invoices', '/inventory/accounts', 'Invoices'],
      ['payment-requests', '/inventory/accounts?view=payment-requests', 'Payment verification'],
      ['payments', '/inventory/accounts?view=payments', 'Payment history'],
    ],
  },
  reports: {
    label: 'Report views',
    views: [
      ['exports', '/inventory/reports', 'CSV exports'],
      ['movements', '/inventory/reports?view=movements', 'Stock movements'],
    ],
  },
}
const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const shortDate = value => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
const cls = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
const columns = {
  items: [['id', 'Item code'], ['name', 'Item'], ['category', 'Category'], ['stock', 'In stock'], ['minimum', 'Reorder level'], ['unit', 'Unit'], ['active', 'Record status']],
  catalog: [['id', 'Type code'], ['name', 'Asset type / model'], ['category', 'Category'], ['subcategory', 'Description'], ['unit', 'Unit'], ['active', 'Record status']],
  assets: [['id', 'Asset ID'], ['name', 'Asset'], ['serial', 'Serial number'], ['department', 'Department'], ['location', 'Location'], ['condition', 'Condition'], ['status', 'Availability'], ['warranty', 'Warranty until']],
  assignments: [['id', 'Assignment'], ['asset', 'Asset ID'], ['name', 'Equipment'], ['department', 'Department'], ['location', 'Location'], ['person', 'Responsible person'], ['date', 'Assigned'], ['returned', 'Returned'], ['condition', 'Handover condition'], ['returnCondition', 'Condition on return'], ['returnNotes', 'Return notes'], ['status', 'Allocation']],
  vendors: [['id', 'Vendor ID'], ['name', 'Vendor'], ['contact', 'Contact'], ['phone', 'Phone'], ['gstin', 'GSTIN'], ['active', 'Status']],
  maintenance: [['id', 'Request'], ['asset', 'Asset ID'], ['title', 'Issue / service'], ['reported', 'Reported'], ['assignedTo', 'Service provider'], ['cost', 'Repair cost'], ['status', 'Status']],
  invoices: [['id', 'Invoice'], ['po', 'Purchase order'], ['vendor', 'Vendor'], ['date', 'Invoice date'], ['total', 'Invoice total'], ['paid', 'Paid'], ['balance', 'Balance'], ['status', 'Status']],
  payments: [['id', 'Payment'], ['invoice', 'Invoice'], ['date', 'Payment date'], ['amount', 'Amount'], ['method', 'Method'], ['reference', 'Bank reference']],
  movements: [['id', 'Movement'], ['date', 'Date'], ['item', 'Item'], ['type', 'Movement type'], ['qty', 'Quantity'], ['reference', 'Reference'], ['department', 'Department / store']],
  paymentRequests: [['id', 'Payment'], ['invoice', 'Invoice'], ['vendor', 'Vendor'], ['requestedBy', 'Recorded by'], ['date', 'Recorded'], ['amount', 'Amount'], ['method', 'Method'], ['reference', 'Bank reference'], ['status', 'Status']],
  requests: [['id', 'Request'], ['department', 'Department'], ['requestedBy', 'Requested by'], ['date', 'Date'], ['purpose', 'Purpose'], ['lines', 'Requested items'], ['amount', 'Estimate'], ['status', 'Status']],
  orders: [['id', 'PO number'], ['request', 'Purchase request'], ['vendor', 'Vendor'], ['date', 'Order date'], ['expected', 'Expected'], ['received', 'Delivery / GRN'], ['gstRate', 'GST %'], ['gstAmount', 'GST value'], ['amount', 'Order value'], ['status', 'Status']],
}
const moneyKeys = new Set(['price', 'cost', 'amount', 'total', 'paid', 'balance', 'outstanding', 'gstAmount'])
const dateKeys = new Set(['date', 'expected', 'warranty', 'reported', 'purchased', 'due', 'returned'])
const wrappingKeys = new Set(['name', 'title', 'purpose', 'lines', 'returnNotes', 'supplier', 'vendor', 'location', 'department', 'assignedTo', 'item'])
const PAGE_SIZE = 10
const requestUuid = () => globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => { const random = Math.random() * 16 | 0; return (char === 'x' ? random : random & 3 | 8).toString(16) })
const summaryNumber = (summary, keys) => {
  const rows = summary?.summary || summary?.data || summary
  const entry = Object.entries(rows || {}).find(([key]) => keys.includes(key.replaceAll('_', '').toLowerCase()))
  return entry && Number.isFinite(Number(entry[1])) ? Number(entry[1]) : undefined
}
const labelMovements = (rows, locations, catalog) => {
  const names = new Map(catalog.map(item => [String(item.apiId), item.name]))
  const byId = new Map((locations || []).map(row => [String(row.id), row.name]))
  return rows.map(row => ({ ...row, item: row.item || names.get(String(row.itemId)), department: byId.get(String(row.toLocationId)) || byId.get(String(row.fromLocationId)) || row.department || '—' }))
}

function Status({ children }) { return <span className={`inv-status inv-status--${cls(children)}`}>{children}</span> }
function Empty({ title, detail }) { return <div className="inv-empty"><PackageCheck size={20} aria-hidden="true" /><div><strong>{title}</strong>{detail && <small>{detail}</small>}</div></div> }
function Metric({ label, value, note, icon: Icon, to }) {
  return <Link className="inv-metric" to={to}>
    <span className="inv-metric__icon"><Icon size={17} aria-hidden="true" /></span>
    <div><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>
    <ChevronRight className="inv-metric__arrow" size={15} aria-hidden="true" />
  </Link>
}

function SearchField({ label, value, onChange }) {
  return <label className="inv-search"><Search size={15} aria-hidden="true" />
    <input type="search" aria-label={label} placeholder={`${label}…`} value={value} onChange={event => onChange(event.target.value)} />
  </label>
}

function WorklistTabs({ worklist, current }) {
  return <nav className="inv-segmented inv-worklist-tabs" aria-label={worklist.label}>
    {worklist.views.map(([id, to, label]) => <Link key={id} to={to} aria-current={current === id ? 'page' : undefined}>{label}</Link>)}
  </nav>
}

const FORM_FIELDS = {
  item: [['id', 'Item code', 'text', true], ['name', 'Item name', 'text', true], ['categoryId', 'Category', 'select:categories', true], ['subcategory', 'Description', 'text', false], ['unit', 'Unit', 'text', true], ['stock', 'Opening quantity', 'number', true], ['minimum', 'Reorder level', 'number', true], ['locationId', 'Opening stock location', 'select:sites', true]],
  asset: [['id', 'Asset ID', 'text', true], ['itemId', 'Asset catalog item', 'select:catalog', true], ['serial', 'Serial number', 'text', true], ['locationId', 'Location', 'select:sites', true], ['warranty', 'Warranty until', 'date', false], ['condition', 'Condition', 'select:Good|Fair|Needs service|Damaged', true]],
  category: [['code', 'Category code', 'text', true], ['name', 'Category name', 'text', true]],
  location: [['code', 'Location code', 'text', true], ['name', 'Location name', 'text', true]],
  vendor: [['id', 'Vendor ID', 'text', true], ['name', 'Vendor name', 'text', true], ['contact', 'Contact person', 'text', true], ['phone', 'Phone', 'tel', true], ['email', 'Email', 'email', false], ['gstin', 'GSTIN', 'text', false]],
  maintenanceResult: [['provider', 'Service provider', 'text', false], ['condition', 'Condition after service', 'select:Good|Fair|Needs service|Damaged', true], ['cost', 'Final repair cost (INR)', 'number', true], ['resolution', 'Work completed / notes', 'text', true]],
  request: [['id', 'Request number', 'text', true], ['department', 'Department', 'select:departments', true], ['purpose', 'Purpose', 'text', true]],
  reject: [['notes', 'Reason for rejection', 'text', true]],
  purchaseOrder: [['orderNumber', 'Order number', 'text', true], ['vendorId', 'Choose supplier', 'select:suppliers', true], ['expected', 'Expected delivery date', 'date', false], ['gstRate', 'GST rate (%)', 'select:0|5|12|18|28', true]],
  assetReturn: [['condition', 'Condition on return', 'select:Good|Fair|Needs service|Damaged', true], ['returnNotes', 'Return notes', 'text', false]],
  maintenance: [['asset', 'Asset ID', 'text', true], ['title', 'Issue / service details', 'text', true], ['priority', 'Priority', 'select:LOW|NORMAL|HIGH|URGENT', true], ['description', 'Description', 'text', false]],
  invoice: [['id', 'Invoice number', 'text', true], ['po', 'Purchase order', 'select:purchaseOrders', true], ['vendor', 'Vendor', 'text', true], ['date', 'Invoice date', 'date', true], ['total', 'Invoice total (₹)', 'number', true]],
  payment: [['invoice', 'Supplier invoice', 'select:invoices', true], ['date', 'Payment date', 'date', true], ['amount', 'Payment amount (₹)', 'number', true], ['method', 'Payment method', 'select:NEFT|RTGS|Bank transfer|UPI|Cheque', true], ['reference', 'Bank / UTR reference', 'text', true], ['recordedBy', 'Recorded by', 'text', true]],
  assignment: [['asset', 'Asset', 'text', true], ['department', 'Department', 'select:departments', true], ['locationId', 'Location', 'select:sites', true], ['person', 'Responsible staff member', 'select:employees', true]],
  issue: [['item', 'Stock item', 'text', true], ['sourceId', 'From location', 'select:balances', true], ['locationId', 'Destination', 'select:sites', true], ['qty', 'Quantity issued', 'number', true], ['reference', 'Issue reference', 'text', true]],
  stockReceipt: [['item', 'Stock item', 'text', true], ['qty', 'Quantity received', 'number', true], ['locationId', 'Receiving location', 'select:sites', true], ['reference', 'Receipt reference', 'text', true]],
  receipt: [['reference', 'Goods receipt note (GRN)', 'text', true], ['locationId', 'Receiving location', 'select:sites', true]],
}

function EditDialog({ kind, initial, original, data, onClose, onSave }) {
  const fields = kind === 'catalog' || (kind === 'item' && original)
    ? FORM_FIELDS.item.filter(([key]) => key !== 'locationId' && (kind !== 'catalog' || !['stock', 'minimum'].includes(key)))
    : FORM_FIELDS[kind]
  const formId = useId()
  const [form, setForm] = useState(() => ({ ...initial }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [lines, setLines] = useState(() => initial?.lines?.length ? initial.lines.map(line => { const remaining = Math.max(0, Number(line.qty) - Number(line.receivedQty || 0) - Number(line.damagedQty || 0)); return kind === 'receipt' ? ({ itemId: line.itemId, item: line.item, qty: String(remaining ? '' : 0), damagedQty: '', remaining }) : ({ item: line.item || '', qty: String(line.qty || ''), price: String(line.price || ''), unit: line.unit || 'piece' }) }) : [{ item: '', qty: '', price: '', unit: 'piece' }])
  const [balances, setBalances] = useState({ rows: [], message: 'Select an item first.' })
  useEffect(() => {
    if (kind !== 'issue' || !form.item) return
    let current = true
    inventoryApi.getItem(form.item).then(({ locations, unit }) => {
      if (!current) return
      const rows = locations.filter(row => Number(row.quantity) > 0).map(row => ({
        id: String(row.locationId), quantity: Number(row.quantity), name: `${row.locationName} · ${row.quantity} ${unit}`,
      }))
      setBalances({ rows, message: rows.length ? '' : 'This item has no available balance at any location. Receive stock first.' })
    }).catch(error => {
      if (current) setBalances({ rows: [], message: error.message || 'Failed to load balances.' })
    })
    return () => { current = false }
  }, [kind, form.item])
  const update = (key, value) => {
    if (kind === 'issue' && key === 'item') {
      setBalances({ rows: [], message: value ? 'Loading balances…' : 'Select an item first.' })
      setForm(prev => ({ ...prev, item: value, sourceId: '', locationId: '' }))
    } else setForm(prev => ({ ...prev, [key]: value, ...(key === 'sourceId' ? { locationId: '' } : {}) }))
  }
  if (!fields) return null
  const title = kind === 'reject' ? 'Reject purchase request' : kind === 'catalog' ? 'Add asset type' : kind === 'issue' ? 'Issue stock to a location' : kind === 'stockReceipt' ? 'Receive stock into a location' : kind === 'category' ? 'Add inventory category' : kind === 'location' ? 'Add stock location' : kind === 'receipt' ? 'Record goods receipt' : kind === 'maintenanceResult' ? 'Complete maintenance work order' : kind === 'purchaseOrder' ? 'Create purchase order' : kind === 'assetReturn' ? 'Record asset return' : `${original ? 'Edit' : 'Add'} ${({ item: 'stock item', asset: 'fixed asset', vendor: 'vendor', request: 'purchase request', maintenance: 'maintenance request', invoice: 'supplier invoice', assignment: 'asset assignment' })[kind] || kind}`
  const examples = { code: kind === 'category' ? 'e.g. LAB-CHEM' : 'e.g. STORE-01', name: kind === 'category' ? 'e.g. Laboratory chemicals' : kind === 'location' ? 'e.g. Central Store' : 'e.g. A4 copier paper', subcategory: 'e.g. Lab glassware', serial: 'e.g. DELL-OPT-7-1842', unit: 'e.g. piece, box, ream, kg', stock: 'e.g. 25', minimum: 'e.g. 5', reorder: 'e.g. 10', price: 'e.g. 285', cost: 'e.g. 68400', location: 'e.g. Main Block, CSE Lab 2', title: 'e.g. Projector shows a blue screen', assignedTo: kind === 'maintenance' ? 'e.g. Campus IT or approved vendor' : 'e.g. CSE Programming Lab 2', purpose: 'e.g. Replace 10 keyboards for the Data Structures lab', reference: 'e.g. ISS-2026-014', resolution: 'e.g. Replaced HDMI cable; display tested successfully', returnNotes: 'e.g. Returned with power cable; minor casing mark', contact: 'e.g. Ravi Kumar', phone: 'e.g. 98765 43210', email: 'e.g. orders@example.in', gstin: 'e.g. 37AABCS4567L1Z2', city: 'e.g. Vijayawada', qty: 'e.g. 10', total: 'e.g. 25000', requestedBy: 'Choose the employee who submitted this request', person: 'Choose the employee responsible for this asset' }
  const helper = { categoryId: 'Group similar items together, for example Furniture or Stationery.', itemId: 'This is the reusable asset type or model. Each physical unit gets its own asset tag and serial number below.', id: 'A unique reference suggested for this college workspace.', unit: 'Enter the unit used to count this consumable; fractional quantities are supported for units such as kg and metre.', stock: original && kind === 'item' ? 'Opening stock is locked after setup. Use receipts and issues to keep quantity changes in movement history.' : 'Enter the opening quantity available in the central store.', minimum: 'The overview flags items when on hand is at or below this quantity.', reorder: 'Suggested replenishment quantity when stock reaches the alert threshold.', assignedTo: 'Choose a location already configured for this college. Locations are shared across departments; select the department separately.', assignmentDepartment: 'Choose an active department from the college Admin setup.', locationId: 'Choose an existing college location. Create a new location only when the physical room or store does not exist yet.', due: 'Leave empty if the asset has no planned return date.', department: 'Choose an active department configured for this college.', requestedBy: 'Selected from the active employee directory for this college.', person: 'Selected from the active employee directory for this college.' }
  const saveLabel = { issue: 'Record issue', receipt: 'Save receipt', maintenanceResult: 'Complete work order', purchaseOrder: 'Create purchase order', assetReturn: 'Record return' }[kind] || (original ? 'Save changes' : 'Save')
  return <ViewDialog title={title} icon={Boxes} className="inv-dialog" maxWidth="680px" onClose={onClose} busy={saving} showExport={false}
    footerContent={<>
      <button type="button" className="inv-button" onClick={onClose} disabled={saving}>Cancel</button>
      <button type="submit" form={formId} className="inv-button inv-button--primary" disabled={saving}>{saving ? 'Saving…' : saveLabel}</button>
    </>}>
      <form id={formId} onSubmit={async event => {
        event.preventDefault()
        if (saving) return
        setSaving(true)
        setError('')
        try {
          if (kind === 'issue') {
            const source = balances.rows.find(row => row.id === form.sourceId)
            if (!source || Number(form.qty) > source.quantity) {
              setError('Choose a source with sufficient stock.')
              return
            }
          }
          setError(await onSave(kind === 'request' || kind === 'receipt' ? { ...form, lines } : form) || '')
        } finally { setSaving(false) }
      }}>
        <div className="inv-form-grid">{fields.map(([key, label, type, required]) => {
          const fieldRequired = required && !(kind === 'item' && key === 'locationId' && Number(form.stock) === 0)
          const locationSelect = type === 'select:locations' || kind === 'assignment' && key === 'assignedTo' && data.locations?.length > 0
          const select = type.startsWith('select:') || Boolean(locationSelect)
          const poSelect = kind === 'invoice' && key === 'po'
          const invoiceSelect = kind === 'payment' && key === 'invoice'
          const vendorSelect = key === 'vendor' && ['invoice', 'request'].includes(kind)
          const assetSelect = ['assignment', 'maintenance'].includes(kind) && key === 'asset'
          const itemSelect = ['issue', 'stockReceipt'].includes(kind) && key === 'item'
          const categorySelect = type === 'select:categories'
          const choices = {
            'select:catalog': data.catalog.filter(i => i.recordKind === 'asset' && i.active).map(i => ({ id: i.apiId, name: i.id + ' · ' + i.name })),
            'select:sites': data.locations.filter(site => String(site.id) !== form.sourceId),
            'select:balances': balances.rows,
            'select:suppliers': data.vendors.filter(v => v.active !== false).map(v => ({ id: v.apiId ?? v.name, name: v.name })),
            'select:purchaseOrders': data.orders.filter(order => order.status === 'Received').map(order => ({ id: order.id, name: [order.id, order.vendor, INR.format(order.amount)].join(' · ') })),
            'select:invoices': data.invoices.filter(invoice => invoice.status !== 'Pending owner verification' && Number(invoice.total) > Number(invoice.paid)).map(invoice => ({ id: invoice.id, name: `${invoice.id} · ${invoice.vendor} · balance ${INR.format(Number(invoice.total) - Number(invoice.paid))}` })),
          }[type]
          const dynamic = Boolean(choices) || ['select:departments', 'select:employees', 'select:vendors'].includes(type) || poSelect || invoiceSelect || vendorSelect || assetSelect || itemSelect || categorySelect || locationSelect
          const directoryField = ['select:departments', 'select:employees'].includes(type)
          const options = choices || (type === 'select:departments' ? data.departments : type === 'select:employees' ? data.employees : type === 'select:vendors' || vendorSelect ? data.vendors.map(vendor => ({ id: vendor.name, name: vendor.name })) : poSelect ? data.orders.filter(order => order.status === 'Received').map(order => ({ id: order.id, name: `${order.id} · ${order.vendor} · ${INR.format(order.amount)}`, vendor: order.vendor })) : assetSelect ? (kind === 'assignment' ? data.assets.filter(asset => !['Assigned', 'Maintenance', 'Archived'].includes(asset.status)) : data.assets.filter(asset => asset.status !== 'Assigned' && !data.maintenance.some(row => row.asset === asset.id && !['Resolved', 'Cancelled'].includes(row.status)))) : itemSelect ? data.items.filter(item => item.active) : [])
          if (categorySelect) options.push(...data.categories)
          if (locationSelect) options.push(...data.locations)
          const optionValue = option => type === 'select:employees' ? option.employeeProfileId : ['assignmentDepartment', 'catalogCategoryId'].includes(key) ? option.id : type === 'select:departments' || locationSelect ? option.name : itemSelect ? option.apiId : option.id
          const optionLabel = option => type === 'select:employees' ? `${option.fullName}${option.designation ? ` · ${option.designation}` : ''}${option.department ? ` · ${option.department}` : ''}` : itemSelect ? `${option.id} · ${option.name} · ${option.stock} ${option.unit} available` : assetSelect ? `${option.id} · ${option.name}` : option.code ? option.code + ' · ' + option.name : option.name
          return <Fragment key={key}><label className={key === 'purpose' || key === 'title' || key === 'resolution' ? 'inv-span-2' : ''}><span>{label}{fieldRequired && ' *'}</span>
            {select || itemSelect || assetSelect || poSelect || invoiceSelect || vendorSelect ? <><select disabled={key === "itemId" && Boolean(original)} required={fieldRequired} value={form[key] || ''} onChange={event => { update(key, event.target.value); if (poSelect) update('vendor', data.orders.find(order => order.id === event.target.value)?.vendor || '') }}><option value="">{dynamic ? `Select ${label.toLowerCase()}` : 'Select an option'}</option>{dynamic && form[key] && !options.some(option => String(optionValue(option)) === String(form[key])) && <option value={form[key]}>Current value: {form[key]} (not in active directory)</option>}{dynamic ? options.map(option => <option key={optionValue(option)} value={optionValue(option)}>{optionLabel(option)}</option>) : select ? type.slice(7).split('|').map(value => <option key={value}>{value}</option>) : options.map(option => <option key={optionValue(option)} value={optionValue(option)}>{optionLabel(option)}</option>)}</select>{dynamic && !options.length && <small className="inv-field-help">{type === 'select:balances' ? balances.message : categorySelect ? 'Use + Category in the register to create a group first.' : type === 'select:sites' ? 'Add a different location in the inventory register.' : type === 'select:catalog' ? 'Add an asset catalog item first.' : poSelect ? 'No fully received purchase orders are available for invoicing.' : invoiceSelect ? 'No unpaid supplier invoices are available.' : itemSelect ? 'No active stock items are available to issue.' : assetSelect ? 'No eligible fixed assets are available for this action.' : directoryField && data.directoryLoading ? 'Loading this college’s directory…' : directoryField && data.directoryError ? data.directoryError : type === 'select:suppliers' || type === 'select:vendors' || vendorSelect ? 'No vendors are registered yet. Add a vendor in Requests & Procurement first.' : `No active ${label.toLowerCase()} are available. Check this college’s Admin directory.`}</small>}</> : ['purpose', 'title', 'resolution', 'returnNotes'].includes(key) ? <textarea required={fieldRequired} placeholder={examples[key] || 'Add a short note'} value={form[key] ?? ''} onChange={event => update(key, event.target.value)} /> : <input required={fieldRequired} readOnly={(key === 'id' && Boolean(original)) || (kind === 'item' && ['stock', 'unit'].includes(key) && Boolean(original))} max={key === 'qty' && kind === 'issue' ? balances.rows.find(row => row.id === form.sourceId)?.quantity : undefined} type={type} placeholder={examples[key] || ''} min={type === 'number' ? (key === 'qty' ? '0.01' : '0') : undefined} step={type === 'number' ? (key === 'qty' ? '0.01' : '0.01') : undefined} value={form[key] ?? ''} onChange={event => update(key, event.target.value)} />}
            {helper[key] && <small className="inv-field-help">{helper[key]}</small>}
          </label></Fragment>
        })}</div>
        {kind === 'request' && <div className="inv-request-lines"><div className="inv-request-lines__heading"><strong>Requested items</strong><button type="button" className="inv-link-button" onClick={() => setLines(current => [...current, { item: '', qty: '', price: '', unit: 'piece' }])}><Plus size={13} /> Add line</button></div>
          {lines.map((line, index) => <div className="inv-line-row" key={index}>
            <label><span>Item / specification *</span><select required value={line.item} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, item: event.target.value } : entry))}><option value="">Select item</option>{data.catalog.filter(i => i.active).map(i => <option key={i.apiId} value={i.apiId}>{i.id} · {i.name} ({i.unit})</option>)}</select></label>
            <label><span>Quantity *</span><input required type="number" min="0.01" step="0.01" placeholder="e.g. 10" value={line.qty} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, qty: event.target.value } : entry))} /></label>

            <label><span>Unit price (INR) *</span><input required type="number" min="0" step="0.01" placeholder="e.g. 540" value={line.price} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, price: event.target.value } : entry))} /></label>
            {lines.length > 1 && <button type="button" className="inv-icon-button" aria-label="Remove line" onClick={() => setLines(current => current.filter((_, i) => i !== index))}><X size={14} /></button>}
          </div>)}
        </div>}
        {kind === 'receipt' && <div className="inv-request-lines"><div className="inv-request-lines__heading"><strong>Order lines and delivered quantities</strong></div>{lines.map((line, index) => <div className="inv-line-row inv-receipt-row" key={`${line.item}-${index}`}><div><strong>{line.item}</strong><small>{line.remaining} units remaining</small></div><label><span>Accepted *</span><input required type="number" min="0" max={line.remaining} step="0.01" placeholder="e.g. 10" value={line.qty} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, qty: event.target.value } : entry))} /></label><label><span>Damaged / rejected</span><input type="number" min="0" max={line.remaining} step="0.01" placeholder="e.g. 1" value={line.damagedQty} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, damagedQty: event.target.value } : entry))} /></label></div>)}</div>}
        {error && <p className="inv-form-error" role="alert">{error}</p>}
      </form>
  </ViewDialog>
}

function cellContent(row, key) {
  const value = row[key]
  if (['status', 'type', 'receiptStatus'].includes(key)) return value ? <Status>{value}</Status> : '—'
  if (key === 'active') return <Status>{value ? 'Active' : 'Inactive'}</Status>
  if (key === 'stock') return <span className={value <= row.minimum ? 'inv-stock--low' : ''}>{value} {row.unit}</span>
  if (key === 'lines') return row.lines?.length ? row.lines.map(line => [line.item, '×', line.qty, line.unit].filter(part => part != null).join(' ')).join(', ') : '—'
  if (value == null && ['amount', 'cost'].includes(key)) return '—'
  if (moneyKeys.has(key)) return INR.format(key === 'balance' ? Math.max(0, row.total - row.paid) : Number(value || 0))
  if (dateKeys.has(key)) return shortDate(value)
  return value === '' || value == null ? '—' : value
}

function columnClass(key) {
  if (moneyKeys.has(key)) return 'inv-cell-money'
  if (wrappingKeys.has(key)) return 'inv-cell-wrap'
  if (key === 'id') return 'inv-cell-id'
  return undefined
}

function Table({ title, rows, fields, onAction, onReject, onEdit, actionLabel, page = 1, setPage, query, onQuery, filter, onFilter, filterOptions = [], toolbarActions, emptyTitle = 'No records yet', emptyDetail, action, tabs }) {
  const headingId = useId()
  const [sort, setSort] = useState({ key: '', direction: 1 })
  const sortedRows = useMemo(() => {
    if (!sort.key) return rows
    return [...rows].sort((a, b) => {
      const av = a[sort.key] ?? ''
      const bv = b[sort.key] ?? ''
      const comparison = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv), 'en', { numeric: true, sensitivity: 'base' })
      return comparison * sort.direction
    })
  }, [rows, sort])
  const totalPages = setPage ? Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE)) : 1
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * PAGE_SIZE
  const shown = setPage ? sortedRows.slice(start, start + PAGE_SIZE) : sortedRows
  const labelFor = row => typeof actionLabel === 'function' ? actionLabel(row) : actionLabel
  const hasActions = rows.length > 0 && Boolean(onEdit || onAction && rows.some(row => labelFor(row)) || onReject && rows.some(row => row.status === 'Pending approval'))
  const filtered = Boolean(query?.trim() || filter)
  const sortBy = key => {
    setSort(current => ({ key, direction: current.key === key ? -current.direction : 1 }))
    setPage?.(1)
  }

  return <section className="inv-panel inv-records" aria-labelledby={headingId}>
    <header className="inv-panel__heading inv-records__toolbar">
      <h2 id={headingId} className={tabs ? 'inv-visually-hidden' : undefined}>{title}</h2>
      {tabs}
      <div className="inv-table-tools">
        {onQuery && <SearchField label={'Search ' + title.toLowerCase()} value={query} onChange={onQuery} />}
        {filterOptions.length > 0 && <select className="inv-filter" aria-label={'Filter ' + title.toLowerCase() + ' by status'} value={filter} onChange={event => onFilter(event.target.value)}>
          <option value="">All statuses</option>
          {filterOptions.map(option => <option key={option}>{option}</option>)}
        </select>}
        {toolbarActions}{action}
      </div>
    </header>
    {shown.length ? <div className="inv-table-scroll" role="group" aria-label="Scrollable table" tabIndex={0}>
      <table className="inv-table">
        <thead><tr>
          {fields.map(([key, label]) => <th key={key} scope="col" className={columnClass(key)} aria-sort={sort.key === key ? (sort.direction > 0 ? 'ascending' : 'descending') : undefined}>
            <button type="button" className="inv-sort" onClick={() => sortBy(key)}>{label}{sort.key === key && <span aria-hidden="true">{sort.direction > 0 ? ' ↑' : ' ↓'}</span>}</button>
          </th>)}
          {hasActions && <th scope="col" className="inv-cell-actions">Actions</th>}
        </tr></thead>
        <tbody>{shown.map(row => <tr key={row.id}>
          {fields.map(([key]) => <td key={key} className={columnClass(key)}>{cellContent(row, key)}</td>)}
          {hasActions && <td className="inv-cell-actions">
            <div className="inv-row-actions">
              {row.vendorId && row.code && <Link className="inv-link-button" to={'/inventory/purchases?view=orders&search=' + encodeURIComponent(row.name)}>Purchase history</Link>}
              {onEdit && (!row.assetTag || row.status === 'In store') && <button type="button" onClick={() => onEdit(row)} className="inv-icon-button" title={'Edit ' + (row.name || row.id)} aria-label={'Edit ' + (row.name || row.id)}><Pencil size={14} /></button>}
              {onReject && row.status === 'Pending approval' ? <select className="inv-filter inv-action-menu" aria-label={'Actions for ' + row.id} value="" onChange={event => {
                if (event.target.value === 'approve') onAction(row)
                if (event.target.value === 'reject') onReject(row)
              }}>
                <option value="">More actions</option><option value="approve">{labelFor(row)}</option><option value="reject">Reject</option>
              </select> : onAction && labelFor(row) && <button type="button" onClick={() => onAction(row)} className="inv-link-button">{labelFor(row)}</button>}
            </div>
          </td>}
        </tr>)}</tbody>
      </table>
    </div> : <Empty title={filtered ? 'No matching records' : emptyTitle} detail={filtered ? 'Try a different search or status.' : emptyDetail} />}
    {setPage && shown.length > 0 && <Pagination
      currentPage={currentPage}
      totalPages={totalPages}
      pageSize={PAGE_SIZE}
      onPageChange={setPage}
      recordCount={sortedRows.length}
      firstRecord={start + 1}
      lastRecord={start + shown.length}
      recordLabel="records"
    />}
  </section>
}

export default function InventoryManagement({ access }) {
  const academic = useContext(AcademicContext)
  const collegeId = academic?.selectedCollegeId || 'unselected'
  const [, updateCampus] = useState(0)
  useEffect(() => {
    const changed = () => updateCampus(n => n + 1)
    window.addEventListener(CAMPUS_SELECTION_EVENT, changed)
    return () => window.removeEventListener(CAMPUS_SELECTION_EVENT, changed)
  }, [])
  if (!hasModuleAction(access, 'inventory_management')) return null
  return <InventoryWorkspace access={access} key={collegeId + '/' + getCampusSelection(collegeId)} academic={academic} collegeId={collegeId} />
}

// Keep the lists stable so unrelated context renders do not trigger network requests.
const stockResources = ['items', 'categories', 'locations']
const viewResources = {
  overview: ['items', 'movements', 'summary', 'assets', 'assignments', 'requests', 'orders', 'vendors'],
  stock: stockResources,
  'low-stock': stockResources,
  assets: [...stockResources, 'assets', 'assignments'],
  all: [...stockResources, 'assets', 'assignments'],
  assignments: ['assets', 'assignments', 'locations'],
  vendors: ['vendors'],
  maintenance: ['assets', 'maintenance'],
  requests: ['items', 'requests', 'vendors'],
  orders: ['items', 'orders', 'vendors', 'receipts', 'locations'],
  invoices: ['vendors', 'orders'],
  payments: [],
  'payment-requests': [],
  movements: ['movements', 'locations'],
  exports: ['items', 'assets', 'assignments', 'orders', 'vendors', 'receipts', 'maintenance', 'movements', 'locations'],
}

function InventoryWorkspace({ academic, collegeId, access }) {
  const canCreate = hasModuleAction(access, 'inventory_management', 'create')
  const canEdit = hasModuleAction(access, 'inventory_management', 'edit')
  const canExport = hasModuleAction(access, 'inventory_management', 'export')
  const [revision, reload] = useState(0)
  const refreshInventoryCore = () => reload(n => n + 1)
  const departmentOptions = useMemo(() => (academic?.activeDepartments || academic?.departments || []).filter(isRecordActive).map(row => ({ id: row.departmentId ?? row.id, name: row.name || row.departmentName || row.title, collegeId: row.collegeId })).filter(row => row.id && row.name), [academic?.activeDepartments, academic?.departments])
  const location = useLocation()

  const searchParams = new URLSearchParams(location.search)
  const legacyMaintenanceRoute = location.pathname.startsWith('/inventory/maintenance')
  const legacyVendorRoute = location.pathname.startsWith('/inventory/vendors')
  const legacyAssignmentRoute = location.pathname.startsWith('/inventory/assignments')
  const legacyInventoryPath = location.pathname.startsWith('/inventory/items') ? 'stock' : location.pathname.startsWith('/inventory/assets') ? 'assets' : ''
  const requestedView = searchParams.get('view')
  const procurementTab = legacyVendorRoute ? 'vendors'
    : legacyMaintenanceRoute || requestedView === 'maintenance' ? 'maintenance'
      : requestedView === 'orders' ? 'orders' : 'requests'
  const inventoryView = legacyAssignmentRoute ? 'assets' : legacyInventoryPath || (['stock', 'assets', 'low-stock'].includes(searchParams.get('type')) ? searchParams.get('type') : 'all')
  const assetView = legacyAssignmentRoute ? 'assignments' : ['types', 'assignments'].includes(searchParams.get('assetView')) ? searchParams.get('assetView') : 'physical'
  const pageKey = (legacyInventoryPath || legacyAssignmentRoute || location.pathname.startsWith('/inventory/register')) ? 'inventory' : (NAV.find(item => item.path === '/inventory' ? location.pathname.replace(/\/$/, '') === item.path : location.pathname.startsWith(item.path))?.id || (legacyMaintenanceRoute || legacyVendorRoute ? 'procurement' : 'overview'))
  const worklist = WORKLISTS[pageKey]
  const activeView = pageKey === 'procurement' ? procurementTab : worklist?.views.find(([id]) => id === requestedView)?.[0] ?? worklist?.views[0][0]
  const view = pageKey === 'inventory' ? inventoryView : activeView || pageKey
  const needed = viewResources[view]
  const includeRequestLines = view === 'requests'
  const routeViewKey = `${location.pathname}|${searchParams.get('view') || ''}|${searchParams.get('type') || ''}|${searchParams.get('assetView') || ''}|${searchParams.get('search') || ''}`
  const [collegeData, setCollegeData] = useState(() => ({ [collegeId]: initialData(collegeId) }))
  const data = collegeData[collegeId] || initialData(collegeId)
  const [dialog, setDialog] = useState(null)
  const [tableState, setTableState] = useState({})
  const initialQuery = searchParams.get('search') || ''
  const registerKey = `${collegeId}:register`
  const register = tableState[registerKey] || {}
  const registerQuery = register.query ?? initialQuery
  const showInactive = Boolean(register.showInactive)
  const updateControls = (key, patch) => setTableState(current => ({ ...current, [key]: { ...current[key], ...patch } }))
  const tableKey = key => `${collegeId}:${routeViewKey}:${key}`
  const updateRegister = patch => setTableState(current => ({
    ...current,
    [registerKey]: { ...current[registerKey], ...patch },
    [tableKey('items')]: { page: 1 },
    [tableKey('assets')]: { page: 1 },
  }))
  const [notice, setNotice] = useState('')
  const [employeeDirectory, setEmployeeDirectory] = useState({ collegeId: '', loading: false, error: '', rows: [] })
  const [apiState, setApiState] = useState({ collegeId: '', status: 'loading', error: '' })
  const [apiLookups, setApiLookups] = useState({ collegeId: '', categories: [], locations: [], summary: null })
  const setData = updater => setCollegeData(current => {
    const next = typeof updater === 'function' ? updater(current[collegeId] || initialData(collegeId)) : updater
    try { saveInventory(collegeId, { ...loadInventory(collegeId), ...next }) } catch { setNotice('Browser storage is unavailable; demo changes may not persist after you leave this page.') }
    return { ...current, [collegeId]: next }
  })
  useEffect(() => { if (!notice) return undefined; const timer = setTimeout(() => setNotice(''), 4500); return () => clearTimeout(timer) }, [notice])
  useEffect(() => {
    if (!collegeId || collegeId === 'unselected') return undefined
    let active = true
    setApiState({ collegeId, status: 'loading', error: '' })
    Promise.allSettled([
      needed.includes('items') ? inventoryApi.listItems() : [],
      needed.includes('categories') ? inventoryApi.listCategories() : [],
      needed.includes('locations') ? inventoryApi.listLocations() : [],
      needed.includes('movements') ? inventoryApi.listMovements() : [],
      needed.includes('summary') ? inventoryApi.dashboardSummary() : null,
    ]).then(async ([itemsResult, categoriesResult, locationsResult, movementsResult, summaryResult]) => {
      if (!active) return
      const itemsOk = itemsResult.status === 'fulfilled'
      const movementsOk = movementsResult.status === 'fulfilled'
      const items = itemsOk ? itemsResult.value : []
      const locations = locationsResult.status === 'fulfilled' ? locationsResult.value : []
      const operations = await loadOperations(items, includeRequestLines, () => active, needed)
      if (!active) return
      // Keep the review screens inspectable in a fresh college workspace. Live
      // records always win; demo rows only fill an otherwise empty API list.
      const demo = loadInventory(collegeId)
      for (const key of ['vendors', 'assets', 'assignments', 'maintenance', 'requests', 'orders', 'receipts']) {
        if (needed.includes(key) && !operations.data[key]?.length) operations.data[key] = (demo[key] || []).map(row => ({ ...row, isDemo: true }))
      }
      const stockRows = items.filter(row => row.recordKind !== 'asset')
      const stockCatalog = items.length ? items : demo.items.map((row, index) => ({
        ...row, apiId: undefined, recordKind: 'consumable', active: row.active !== false,
        minimum: row.minimum, stock: row.stock, isDemo: true, demoIndex: index,
      }))
      const demoCatalog = [...stockCatalog, ...demo.assets.map(row => ({
        id: row.id, name: row.name, category: row.category, subcategory: row.serial,
        unit: 'piece', active: true, recordKind: 'asset', isDemo: true,
      }))]
      setCollegeData(current => ({ ...current, [collegeId]: {
        ...current[collegeId], ...operations.data,
        catalog: items.length ? items : demoCatalog,
        items: stockRows.length ? stockRows : stockCatalog,
        movements: movementsOk && movementsResult.value.length ? labelMovements(movementsResult.value, locations, items) : demo.movements,
      } }))
      const failures = [itemsResult, categoriesResult, locationsResult, movementsResult, summaryResult].filter(result => result.status === 'rejected')
      for (const message of operations.failures) failures.push({ reason: { message } })
      const firstError = failures[0]?.reason?.message || 'Some Inventory API data could not be loaded.'
      setApiState({ collegeId, requestsUnavailable: operations.failures.some(message => message.startsWith('purchase-requests ')), status: itemsOk && movementsOk && categoriesResult.status === 'fulfilled' && locationsResult.status === 'fulfilled' ? 'connected' : 'partial', error: failures.length ? firstError : '' })
      setApiLookups({
        collegeId,
        categories: categoriesResult.status === 'fulfilled' ? categoriesResult.value : [],
        locations: locationsResult.status === 'fulfilled' && locationsResult.value.length ? locationsResult.value : [{ id: 'DEMO-STORE', code: 'STORE-01', name: 'Central Store' }, { id: 'DEMO-CSE', code: 'CSE-LAB-2', name: 'CSE Lab 2' }],
        summary: summaryResult.status === 'fulfilled' ? summaryResult.value : null,
      })
      if (!itemsOk) setNotice(`Inventory API could not load stock records: ${firstError}`)
      else if (failures.length) setNotice(`Inventory data loaded with some unavailable API sections: ${firstError}`)
    }).catch(error => {
      if (active) setApiState({ collegeId, status: 'unavailable', error: error?.message || 'Inventory API could not be reached.' })
    })
    return () => { active = false }
  }, [collegeId, revision, includeRequestLines, needed])
  const needsDirectory = dialog?.kind === 'assignment' || dialog?.kind === 'asset'
  useEffect(() => {
    if (!needsDirectory || !collegeId || collegeId === 'unselected') return undefined
    setEmployeeDirectory({ collegeId, loading: true, error: '', rows: [] })
    let active = true
    inventoryApi.pages('employee-directory').then(rows => {
      if (!active) return
      const employees = rows.map(row => ({
        id: String(row.employeeProfileId), employeeProfileId: Number(row.employeeProfileId),
        fullName: String(row.fullName || '').trim(), departmentId: row.departmentId ?? '',
        department: row.departmentName ?? '', designation: row.designation ?? '',
        employmentStatus: row.employmentStatus ?? 'Active',
      })).filter(row => Number.isSafeInteger(row.employeeProfileId) && row.employeeProfileId > 0 && row.fullName && isRecordActive({ status: row.employmentStatus }))
      setEmployeeDirectory({ collegeId, loading: false, error: '', rows: employees })
    }).catch(error => {
      if (active) setEmployeeDirectory({ collegeId, loading: false, error: error?.message || 'Employee directory could not be loaded.', rows: [] })
    })
    return () => { active = false }
  }, [collegeId, needsDirectory])

  const worklistTabs = worklist && <WorklistTabs worklist={worklist} current={activeView} />
  const section = NAV.find(item => item.id === pageKey) || NAV[0]
  const currentApiStatus = !collegeId || collegeId === 'unselected' ? 'unavailable' : apiState.collegeId === collegeId ? apiState.status : 'loading'
  const currentApiError = apiState.collegeId === collegeId ? apiState.error : (collegeId === 'unselected' ? 'Select a college to load Inventory records.' : '')
  const totals = useMemo(() => {
    const local = inventoryTotals(data)
    const summary = apiLookups.collegeId === collegeId ? apiLookups.summary : null
    const liveCoreLoaded = ['connected', 'partial', 'loading'].includes(currentApiStatus)
    return {
      ...local,
      totalInventory: local.itemCount + local.assetCount,
      itemCount: local.itemCount,
      assetCount: local.assetCount,
      lowStock: local.lowStock,
      outOfStock: local.outOfStock,
      pendingRequests: summaryNumber(summary, ['pendingrequestcount', 'pendingrequests']) ?? (currentApiStatus === 'connected' && !apiState.requestsUnavailable ? local.pendingRequests : null),
      pendingInvoices: summaryNumber(summary, ['pendinginvoicecount', 'pendinginvoices']) ?? (liveCoreLoaded ? null : local.pendingInvoices),
      outstanding: summaryNumber(summary, ['outstandingamount', 'outstandingbalance']) ?? (liveCoreLoaded ? null : local.outstanding),
    }
  }, [data, apiLookups, currentApiStatus, collegeId, apiState.requestsUnavailable])
  const formData = { ...data, apiConnected: currentApiStatus === 'connected', categories: apiLookups.collegeId === collegeId ? apiLookups.categories : [], locations: apiLookups.collegeId === collegeId ? apiLookups.locations : [], departments: departmentOptions, employees: employeeDirectory.collegeId === collegeId ? employeeDirectory.rows : [], directoryLoading: employeeDirectory.loading || (Boolean(collegeId && collegeId !== 'unselected') && employeeDirectory.collegeId !== collegeId), directoryError: employeeDirectory.error || (collegeId === 'unselected' ? 'Select a college to load its employee directory.' : '') }

  const recentData = useMemo(() => [...data.movements].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5), [data.movements])
  const departmentAllocation = useMemo(() => data.assets.filter(asset => asset.status === 'Assigned').reduce((acc, asset) => { acc[asset.department] = (acc[asset.department] || 0) + 1; return acc }, {}), [data.assets])

  const saveRecord = async form => {
    const { kind, original } = dialog
    const editing = ['reject', 'maintenanceResult', 'assetReturn'].includes(kind) || (original && ['item', 'asset', 'vendor'].includes(kind))
    if (!(editing ? canEdit : canCreate)) return 'You do not have permission to save this record.'
    const normalized = { ...form }
    if (collegeId === 'unselected') return 'Select a college first.'
    if (original?.isDemo && kind === 'purchaseOrder') {
      const vendor = data.vendors.find(row => String(row.apiId ?? row.name) === String(form.vendorId))
      if (!vendor) return 'Choose a supplier.'
      const request = original
      const subtotal = Number(request.amount || request.lines?.reduce((sum, line) => sum + Number(line.qty) * Number(line.price), 0) || 0)
      const gstRate = Number(form.gstRate || 0)
      const order = { id: form.orderNumber, request: request.id, vendor: vendor.name, date: new Date().toISOString().slice(0, 10), expected: form.expected || '', status: 'Ordered', received: '', amount: Math.round(subtotal * (1 + gstRate / 100)), gstRate, gstAmount: Math.round(subtotal * gstRate / 100), lines: request.lines.map(line => ({ ...line, unit: data.items.find(item => item.name === line.item)?.unit || 'piece', receivedQty: 0, damagedQty: 0 })), isDemo: true }
      setData(current => ({ ...current, requests: current.requests.map(row => row.id === request.id ? { ...row, status: 'Ordered' } : row), orders: [order, ...current.orders] }))
      setNotice(`${order.id} created from ${request.id}.`)
      setDialog(null)
      return
    }
    if (original?.isDemo && kind === 'receipt') {
      const accepted = form.lines.reduce((sum, line) => sum + Number(line.qty || 0), 0)
      if (!(accepted > 0)) return 'Enter at least one accepted quantity.'
      const receivedLines = original.lines.map((line, index) => ({ ...line, receivedQty: Number(line.receivedQty || 0) + Number(form.lines[index]?.qty || 0), damagedQty: Number(line.damagedQty || 0) + Number(form.lines[index]?.damagedQty || 0) }))
      const complete = receivedLines.every(line => Number(line.receivedQty) + Number(line.damagedQty) >= Number(line.qty))
      const receipt = { id: form.reference, referenceNumber: form.reference, purchaseOrder: original.id, location: data.locations.find(row => String(row.id) === String(form.locationId))?.name || 'Central Store', date: new Date().toISOString().slice(0, 10), isDemo: true }
      setData(current => ({ ...current, orders: current.orders.map(row => row.id === original.id ? { ...row, lines: receivedLines, status: complete ? 'Received' : 'Partially received', received: receipt.id } : row), receipts: [receipt, ...current.receipts], movements: [...form.lines.filter(line => Number(line.qty) > 0).map(line => ({ id: `MOV-${Date.now()}-${line.item}`, date: receipt.date, item: line.item, type: 'Receipt', qty: Number(line.qty), reference: receipt.id, department: receipt.location })), ...current.movements] }))
      setNotice(`${receipt.id} saved. Stock received into ${receipt.location}.`)
      setDialog(null)
      return
    }
    if (original?.isDemo && kind === 'maintenanceResult') {
      setData(current => ({ ...current, maintenance: current.maintenance.map(row => row.id === original.id ? { ...row, status: 'Resolved', assignedTo: form.provider, cost: Number(form.cost || 0), resolution: form.resolution } : row) }))
      setNotice(`${original.id} marked resolved.`)
      setDialog(null)
      return
    }
    if (original?.isDemo && kind === 'assetReturn') {
      setData(current => ({ ...current, assignments: current.assignments.map(row => row.id === original.id ? { ...row, status: 'Returned', returnCondition: form.condition, returnNotes: form.returnNotes, returned: new Date().toISOString().slice(0, 10) } : row), assets: current.assets.map(row => row.id === original.asset ? { ...row, status: 'In store', condition: form.condition } : row) }))
      setNotice(`${original.asset} return recorded.`)
      setDialog(null)
      return
    }
    if (!['category', 'location', 'item', 'catalog', 'issue', 'stockReceipt', 'invoice', 'payment'].includes(kind)) {
      try {
        await saveOperation(kind, form, original, formData)
        setDialog(null)
        refreshInventoryCore()
        setNotice('Saved to Inventory.')
      } catch (error) {
        return error.message || 'Inventory could not save this record.'
      }
      return
    }
    if (kind === 'item') { for (const key of ['stock', 'minimum']) normalized[key] = Number(form[key] || 0); normalized.active = original ? original.active !== false : true }

    if (kind === 'invoice') { normalized.total = Number(form.total || 0); normalized.paid = 0; normalized.status = 'Pending owner verification' }

    if (kind === 'invoice' && !original) {
      const order = data.orders.find(row => row.id === normalized.po)
      if (!order) return 'Select a purchase order that exists in this college workspace.'
      if (order.status !== 'Received') return 'Record the complete goods receipt before submitting its invoice to Accounts.'
      if (order.vendor !== normalized.vendor) return 'Invoice vendor must match the selected purchase order.'
      if (!(normalized.total > 0)) return 'Invoice total must be greater than ₹0.'
      const invoiced = data.invoices.filter(row => row.po === order.id).reduce((sum, row) => sum + Number(row.total || 0), 0)
      if (Number(normalized.total) + invoiced > Number(order.amount || 0)) return `Invoice total is above the remaining purchase order value of ${INR.format(Math.max(0, Number(order.amount || 0) - invoiced))}.`
    }
    const key = { item: 'items', asset: 'assets', vendor: 'vendors', request: 'requests', maintenance: 'maintenance', invoice: 'invoices', assignment: 'assignments' }[kind]
    if (key && data[key].some(row => String(row.id).toLowerCase() === String(normalized.id).toLowerCase() && row.id !== original?.id)) return `A ${kind} with this record number already exists.`

    if (kind === 'category' || kind === 'location') {
      const payload = { code: String(normalized.code || '').trim(), name: String(normalized.name || '').trim() }
      try {
        if (kind === 'category') await inventoryApi.createCategory(payload)
        else await inventoryApi.createLocation(payload)
        refreshInventoryCore()
        setDialog(null)
        setNotice(`${kind === 'category' ? 'Inventory category' : 'Stock location'} added to the Inventory API.`)
      } catch (error) { return `Could not add the ${kind}: ${error?.message || 'Inventory API request failed.'}` }
      return
    }
    if (kind === 'item' || kind === 'catalog') {
      const categories = apiLookups.collegeId === collegeId ? apiLookups.categories : []
      const category = categories.find(row => String(row.id) === String(normalized.categoryId))
      const locations = apiLookups.collegeId === collegeId ? apiLookups.locations : []
      const openingLocation = locations.find(row => String(row.id) === String(normalized.locationId))
      if (!category?.id) return 'Choose a category that exists in the Inventory API before saving this item.'
      if (!original && Number(normalized.stock) > 0 && !openingLocation?.id) return 'Choose an active stock location before recording the opening quantity.'
      const payload = {
        itemCode: String(normalized.id || ''), name: String(normalized.name || '').trim(), itemType: kind === 'catalog' ? 'ASSET' : 'CONSUMABLE',
        categoryId: Number(category.id), unit: normalized.unit, reorderLevel: Number(normalized.minimum || 0), description: normalized.subcategory || '',
      }
      let itemCreated = false
      try {
        if (original) await inventoryApi.updateItem(original.apiId || original.id, payload)
        else {
          const created = await inventoryApi.createItem(payload)
          itemCreated = true
          const itemId = Number(created?.itemId ?? created?.id)
          if (!Number.isSafeInteger(itemId) || itemId <= 0) throw new Error('The API did not return the new item ID.')
          if (Number(normalized.stock) > 0) await inventoryApi.createMovement({ requestId: requestUuid(), itemId, movementType: 'RECEIVE', quantity: Number(normalized.stock), fromLocationId: null, toLocationId: Number(openingLocation.id), referenceNumber: `OPEN-${normalized.id}`, remarks: 'Opening balance' })
        }
        refreshInventoryCore()
        setDialog(null)
        setNotice(`Stock item ${original ? 'updated' : 'created'} in the college Inventory API.`)
      } catch (error) {
        if (itemCreated) {
          refreshInventoryCore()
          setDialog(null)
          setNotice('Item created. Check the balance before receiving more stock. ' + (error.message || ''))
          return
        }
        return error.message || 'Could not save the item.'
      }
      return
    }
    if (kind === 'issue' || kind === 'stockReceipt') {
      const item = data.items.find(row => row.active && String(row.apiId) === normalized.item)
      const qty = Number(normalized.qty)
      if (!item) return 'Choose an active stock item from Items & Stock.'
      if (!Number.isFinite(qty) || qty <= 0 || kind === 'issue' && qty > Number(item.stock)) return kind === 'issue' ? `Enter a positive quantity up to ${item.stock} ${item.unit}.` : 'Enter a positive quantity greater than zero.'
      const locations = apiLookups.collegeId === collegeId ? apiLookups.locations : []
      const targetLocation = locations.find(row => String(row.id) === normalized.locationId)
      const source = locations.find(row => String(row.id) === normalized.sourceId)
      if (!targetLocation || (kind === 'issue' && (!source || source.id === targetLocation.id))) return 'Choose valid, distinct locations.'
      const isIssue = kind === 'issue'
      try {
        await inventoryApi.createMovement({ requestId: normalized.requestId, itemId: Number(item.apiId), movementType: isIssue ? 'TRANSFER' : 'RECEIVE', quantity: qty, fromLocationId: isIssue ? Number(source.id) : null, toLocationId: Number(targetLocation.id), referenceNumber: normalized.reference, remarks: '', })
        refreshInventoryCore()
        setDialog(null)
        setNotice(`${qty} ${item.unit} of ${item.name} ${isIssue ? 'issued' : 'received'} through the Inventory API.`)
        return
      } catch (error) {
        return `Could not record the stock movement: ${error?.message || 'Inventory API request failed.'}`
      }
    }
    if (kind === 'payment') {
      const invoice = data.invoices.find(row => row.id === form.invoice)
      const amount = Number(form.amount)
      if (!invoice || invoice.status === 'Pending owner verification') return 'Choose an owner-verified invoice with an outstanding balance.'
      if (!(amount > 0) || amount > Number(invoice.total) - Number(invoice.paid)) return `Enter a payment up to the remaining balance of ${INR.format(Math.max(0, Number(invoice.total) - Number(invoice.paid)))}.`
      const payment = {
        id: `PAY-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`,
        invoice: invoice.id, vendor: invoice.vendor, requestedBy: String(form.recordedBy || '').trim(),
        date: form.date, amount, method: form.method, reference: String(form.reference || '').trim(), status: 'Pending owner verification',
      }
      setData(current => ({ ...current, paymentRequests: [payment, ...current.paymentRequests] }))
      setNotice(`${payment.id} recorded by Accounts and queued for owner verification.`)
      setDialog(null)
      return
    }
    if (kind !== 'invoice') return 'Unsupported action.'
    setData(current => ({ ...current, invoices: [normalized, ...current.invoices] }))
    setNotice('Invoice saved in the Accounts demo only.')
    setDialog(null)
  }
  const editRecord = (kind, row) => setDialog({ kind, original: row })
  const createRecord = kind => {
    const year = new Date().getFullYear()
    const prefix = { catalog: 'CATALOG', item: 'ITM', asset: `AST-${year}`, vendor: 'VEN', request: `PR-${year}`, maintenance: 'MNT', invoice: `INV-${String(year).slice(-2)}`, assignment: 'ASN' }[kind]
    if (kind === 'payment') {
      setDialog({ kind, initial: { date: new Date().toISOString().slice(0, 10), amount: '', method: 'NEFT', reference: '', recordedBy: '' } })
      return
    }
    if (kind === 'category' || kind === 'location') {
      const code = `${kind === 'category' ? 'CAT' : 'LOC'}-${Date.now().toString().slice(-6)}`
      setDialog({ kind, initial: { code, name: '' } })
      return
    }
    if (kind === 'issue' || kind === 'stockReceipt') {
      const locations = apiLookups.collegeId === collegeId ? apiLookups.locations : []
      const centralStore = locations.find(row => /central store/i.test(row.name))
      setDialog({ kind, initial: { qty: '1', requestId: requestUuid(), locationId: kind === 'stockReceipt' ? (centralStore?.id || locations[0]?.id || '') : '', date: new Date().toISOString().slice(0, 10), reference: `${kind === 'stockReceipt' ? 'RCV' : 'ISS'}-${Date.now().toString().slice(-6)}` } })
      return
    }
    const list = data[{ catalog: 'catalog', item: 'items', asset: 'assets', vendor: 'vendors', request: 'requests', maintenance: 'maintenance', invoice: 'invoices', assignment: 'assignments' }[kind]]
    const next = String(list.length + 1).padStart(3, '0')
    const id = `${prefix}-${next}`
    setDialog({ kind, initial: { id, priority: 'NORMAL', stock: '0', minimum: '0', locationId: (apiLookups.collegeId === collegeId ? apiLookups.locations.find(row => /central store/i.test(row.name))?.id : '') || '', date: new Date().toISOString().slice(0, 10), reported: new Date().toISOString().slice(0, 10), purchased: new Date().toISOString().slice(0, 10), condition: 'Good', department: kind === 'assignment' ? (departmentOptions[0]?.name || '') : undefined, assignedTo: '', gstRate: '18', vendor: data.vendors[0]?.name || '', supplier: data.vendors[0]?.name || '' } })
  }
  const changeStatus = async (path, body) => {
    try {
      await inventoryApi.operation(path, 'PATCH', body)
      refreshInventoryCore()
      setNotice('Status updated.')
    } catch (error) { setNotice(error.message || 'Status update failed.') }
  }
  const handleRequest = request => {
    if (request.status === 'Pending approval' && request.isDemo) {
      setData(current => ({ ...current, requests: current.requests.map(row => row.id === request.id ? { ...row, status: 'Approved' } : row) }))
      setNotice(`${request.id} approved. Create its purchase order from this row.`)
      return
    }
    if (request.status === 'Pending approval') return changeStatus('purchase-requests/' + request.apiId + '/decision', { status: 'APPROVED' })
    if (request.status === 'Approved') setDialog({ kind: 'purchaseOrder', original: request, initial: { orderNumber: 'PO-' + request.id, gstRate: '18' } })
  }
  const rejectRequest = original => setDialog({ kind: 'reject', original, initial: { notes: '' } })
  const receiveOrder = async order => {
    if (order.isDemo) {
      const lines = order.lines.map(line => ({ ...line, qty: '', damagedQty: '', remaining: Math.max(0, Number(line.qty) - Number(line.receivedQty || 0) - Number(line.damagedQty || 0)) })).filter(line => line.remaining > 0)
      if (!lines.length) return setNotice('No remaining items to receive.')
      const locations = apiLookups.collegeId === collegeId ? apiLookups.locations : []
      const location = locations.find(row => /central store/i.test(row.name)) || locations[0]
      setDialog({ kind: 'receipt', original: order, initial: { reference: `GRN-${Date.now()}`, requestId: requestUuid(), locationId: location?.id || '', lines } })
      return
    }
    try {
      const lines = await orderLines(order, data.catalog)
      if (!lines.length) return setNotice('No remaining items to receive.')
      setDialog({ kind: 'receipt', original: order, initial: {
        reference: 'GRN-' + Date.now(), requestId: requestUuid(), lines,
      } })
    } catch (error) { setNotice(error.message || 'Could not load order lines.') }
  }
  const assignmentAction = original => setDialog({ kind: 'assetReturn', original, initial: { condition: 'Good' } })
  const maintenanceAction = original => setDialog({ kind: 'maintenanceResult', original,
    initial: { condition: 'Good', provider: original.assignedTo || '', cost: String(original.cost || 0) } })
  const verifyInvoice = original => {
    if (!canEdit || original.status !== 'Pending owner verification') return
    setData(current => ({ ...current, invoices: current.invoices.map(row => row.id === original.id ? { ...row, status: 'Verified' } : row) }))
    setNotice(`${original.id} verified.`)
  }
  const verifyPayment = row => {
    if (!canEdit || !['Payment requested', 'Pending owner verification'].includes(row.status)) return
    const invoice = data.invoices.find(item => item.id === row.invoice)
    if (!invoice) return setNotice(`Cannot verify ${row.id}: its invoice was not found.`)
    const amount = Number(row.amount)
    const balance = Math.max(0, Number(invoice.total) - Number(invoice.paid))
    if (!(amount > 0) || amount > balance) return setNotice(`Cannot verify ${row.id}: payment must be positive and no greater than the invoice balance (${INR.format(balance)}).`)
    setData(current => ({ ...current,
      paymentRequests: current.paymentRequests.map(payment => payment.id === row.id ? { ...payment, status: 'Verified' } : payment),
      payments: current.payments.some(payment => payment.id === row.id) ? current.payments : [
        { id: row.id, invoice: row.invoice, date: row.date, amount, method: row.method || 'Not recorded', reference: row.reference || '' },
        ...current.payments,
      ],
      invoices: current.invoices.map(item => item.id === row.invoice ? {
        ...item,
        paid: Number(item.paid) + amount,
        status: Number(item.paid) + amount >= Number(item.total) ? 'Paid' : 'Partially paid',
      } : item),
    }))
    setNotice(`${row.id} verified and applied to ${invoice.id}.`)
  }
  const exportRows = (rows, label) => {
    if (!canExport) return
    if (!rows.length) { setNotice('There are no rows to export.'); return }
    const headers = Object.keys(rows[0]); const csv = [headers.join(','), ...rows.map(row => headers.map(key => { const value = row[key] && typeof row[key] === 'object' ? JSON.stringify(row[key]) : String(row[key] ?? ''); return `"${value.replaceAll('"', '""')}"` }).join(','))].join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `inventory-${cls(label)}-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url); setNotice('Report exported as CSV.')
  }

  const actionFor = {
    items: async row => {
      try {
        await inventoryApi.setItemStatus(row.apiId || row.id, { isActive: !row.active })
        refreshInventoryCore()
        setNotice(`${row.name} ${row.active ? 'deactivated' : 'reactivated'} in the Inventory API.`)
      } catch (error) { setNotice(`Could not change item status: ${error?.message || 'Inventory API request failed.'}`) }
    },
    vendors: row => changeStatus('vendors/' + row.apiId + '/status', { isActive: !row.active }),
    requests: handleRequest,
    orders: row => row.status === 'Received' ? setNotice(`${row.id} has already been received.`) : receiveOrder(row),
    assignments: assignmentAction,
    maintenance: maintenanceAction,
    invoices: verifyInvoice,
    paymentRequests: verifyPayment,
  }
  const actionsLabel = {
    items: row => row.active ? 'Deactivate' : 'Reactivate', vendors: row => row.active ? 'Deactivate' : 'Reactivate', requests: row => canEdit && row.status === 'Pending approval' ? 'Approve' : canCreate && row.status === 'Approved' && !String(row.purpose || '').startsWith('LAB STOCK REQUEST:') ? 'Create purchase order' : '',

    orders: row => row.status === 'Received' ? '' : 'Receive goods',
    assignments: row => row.status === 'Assigned' ? 'Record return' : '',
    maintenance: row => ['Resolved', 'Cancelled'].includes(row.status) ? '' : 'Resolve',
    invoices: row => row.status === 'Pending owner verification' ? 'Verify invoice' : '',
    paymentRequests: row => ['Payment requested', 'Pending owner verification'].includes(row.status) ? 'Verify payment' : '',
  }
  const recordTable = (key, { rows = data[key] || [], sharedSearch = false, onEdit, toolbarActions, ...options }) => {
    const stateKey = tableKey(key)
    const controls = tableState[stateKey] || {}
    const query = sharedSearch ? registerQuery : controls.query ?? initialQuery
    const filter = controls.filter || ''
    const term = query.trim().toLowerCase()
    const matches = rows.filter(row => {
      if (filter && row.status !== filter) return false
      if (!term) return true
      return Object.values(row).some(value => (Array.isArray(value)
        ? value.map(line => line.item || '').join(' ')
        : String(value ?? '')).toLowerCase().includes(term))
    })
    return <Table key={stateKey} {...options} rows={matches} fields={columns[key]} query={query} filter={filter} tabs={worklistTabs}
      toolbarActions={typeof toolbarActions === 'function' ? toolbarActions({ rows: matches }) : toolbarActions}
      onQuery={sharedSearch ? undefined : value => updateControls(stateKey, { query: value, page: 1 })}
      onFilter={value => updateControls(stateKey, { filter: value, page: 1 })}
      page={controls.page || 1} setPage={value => updateControls(stateKey, { page: value })}
      onEdit={canEdit ? onEdit : undefined}
      onAction={(key === 'orders' ? canCreate : key === 'requests' ? canEdit || canCreate : canEdit) ? actionFor[key] : undefined} actionLabel={actionsLabel[key]} />
  }

  const addButton = (kind, label) => canCreate && <button type="button" className="inv-button inv-button--primary" disabled={currentApiStatus !== 'connected'} onClick={() => createRecord(kind)}><Plus size={16} aria-hidden="true" />{label}</button>
  const panelLink = (to, label) => <Link className="inv-panel-link" to={to}>{label}<ChevronRight size={14} aria-hidden="true" /></Link>
  const showStock = inventoryView !== 'assets'
  const showAssets = inventoryView === 'all' || inventoryView === 'assets'

  const content = () => {
    if (pageKey === 'overview') {
      const activeStock = data.items.filter(row => row.active).sort((a, b) => (a.stock - a.minimum) - (b.stock - b.minimum)).slice(0, 5)
      const departments = Object.entries(departmentAllocation).sort((a, b) => b[1] - a[1])
      const recentOrders = [...data.orders].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 4)
      return <div className="inv-overview-grid">
          <div className="inv-overview-column">
            <section className="inv-panel">
              <header className="inv-panel__heading"><h2>Stock health</h2>{panelLink('/inventory/items', 'View stock')}</header>
              {activeStock.length ? <ul className="inv-overview-list">
                {activeStock.map(item => <li key={item.id}>
                  <div><strong>{item.name}</strong><small>{item.category} · Min. {item.minimum}</small></div>
                  <div className="inv-overview-list__values"><strong>{item.stock} {item.unit}</strong>
                    <Status>{item.stock <= 0 ? 'Out of stock' : item.stock <= item.minimum ? 'Reorder' : 'Healthy'}</Status>
                  </div>
                </li>)}
              </ul> : <Empty title="No active stock items" />}
            </section>
            <Table title="Recent stock movements" rows={recentData} fields={columns.movements.filter(([key]) => ['date', 'item', 'type', 'qty'].includes(key))}
              action={panelLink('/inventory/reports?view=movements', 'View history')} emptyTitle="No stock movements yet" />
          </div>
          <div className="inv-overview-column">
            <section className="inv-panel">
              <header className="inv-panel__heading"><h2>Assets by department</h2>{panelLink('/inventory/assignments', 'View assignments')}</header>
              {departments.length ? <ul className="inv-overview-list inv-department-list">
                {departments.map(([name, count]) => <li key={name}>
                  <span>{name || 'Unspecified department'}</span>
                  <span className="inv-department-track" aria-hidden="true"><i style={{ width: (count / Math.max(1, totals.assetCount) * 100) + '%' }} /></span>
                  <strong>{count}</strong>
                </li>)}
              </ul> : <Empty title="No allocated assets" />}
            </section>
            <Table title="Recent purchase orders" rows={recentOrders} fields={columns.orders.filter(([key]) => ['id', 'vendor', 'amount', 'status'].includes(key))}
              action={panelLink('/inventory/purchases?view=orders', 'View orders')} emptyTitle="No purchase orders yet" />
          </div>
      </div>
    }

    if (pageKey === 'inventory') {
      const stockRows = data.items.filter(row => (showInactive || row.active) && (inventoryView !== 'low-stock' || row.stock <= row.minimum))
      const assetRows = data.assets.filter(row => showInactive || row.status !== 'Archived')
      return <div className="inv-panel inv-register">
        <div className="inv-register-toolbar">
          <nav className="inv-segmented" aria-label="Inventory register views">
            {[['all', 'All'], ['stock', 'Stock'], ['assets', 'Assets'], ['low-stock', 'Low stock']].map(([value, label]) =>
              <Link key={value} to={'/inventory/register' + (value === 'all' ? '' : '?type=' + value)} aria-current={inventoryView === value ? 'page' : undefined}>{label}</Link>)}
          </nav>
          <SearchField label="Search inventory" value={registerQuery} onChange={value => updateRegister({ query: value })} />
          <select className="inv-filter" aria-label="Record activity" value={showInactive ? 'all' : 'active'} onChange={event => updateRegister({ showInactive: event.target.value === 'all' })}>
            <option value="active">Active only</option><option value="all">Include archived / inactive</option>
          </select>
        </div>
        {inventoryView === 'assets' && <div className="inv-register-subtoolbar">
          <nav className="inv-segmented" aria-label="Asset views">
            {[
              ['types', 'Asset types', '/inventory/register?type=assets&assetView=types'],
              ['physical', 'Physical assets', '/inventory/register?type=assets'],
              ['assignments', 'Assignments', '/inventory/register?type=assets&assetView=assignments'],
            ].map(([key, label, to]) => <Link key={key} to={to} aria-current={assetView === key ? 'page' : undefined}>{label}</Link>)}
          </nav>
          <div className="inv-register-actions">
            {assetView === 'types' && addButton('catalog', 'Add asset type')}
            {assetView === 'physical' && <>{addButton('asset', 'Add asset')}{canCreate && <button type="button" className="inv-button" disabled={currentApiStatus !== 'connected'} onClick={() => createRecord('assignment')}><ArrowLeftRight size={15} /> Assign asset</button>}</>}
            {assetView === 'assignments' && canCreate && <button type="button" className="inv-button inv-button--primary" disabled={currentApiStatus !== 'connected'} onClick={() => createRecord('assignment')}><Plus size={15} /> Assign asset</button>}
          </div>
        </div>}
        {inventoryView === 'stock' && <div className="inv-register-actions inv-register-actions--full">
          {addButton('item', 'Add stock')}
          {canCreate && <><button type="button" className="inv-button" disabled={currentApiStatus !== 'connected'} onClick={() => createRecord('stockReceipt')}><PackageCheck size={14} /> Receive stock</button>
            <button type="button" className="inv-button" disabled={currentApiStatus !== 'connected'} onClick={() => createRecord('issue')}><ArrowLeftRight size={15} /> Issue stock</button>
            <button type="button" className="inv-button" disabled={currentApiStatus !== 'connected'} onClick={() => createRecord('category')}><Plus size={14} /> Category</button>
            <button type="button" className="inv-button" disabled={currentApiStatus !== 'connected'} onClick={() => createRecord('location')}><Plus size={14} /> Location</button></>}
        </div>}
        {inventoryView === 'all' && <div className="inv-register-actions inv-register-actions--full">
          {addButton('item', 'Add stock')}{addButton('asset', 'Add asset')}
        </div>}
        {showStock && recordTable('items', {
          title: inventoryView === 'low-stock' ? 'Low stock' : 'Consumable stock', rows: stockRows, sharedSearch: true,
          onEdit: row => editRecord('item', row), emptyTitle: inventoryView === 'low-stock' ? 'No items at or below minimum stock' : 'No stock items yet',
        })}
        {showAssets && inventoryView !== 'assets' && recordTable('assets', {
          title: 'Fixed assets', rows: assetRows, sharedSearch: true, onEdit: row => editRecord('asset', row),
          emptyTitle: 'No fixed assets yet',
        })}
        {inventoryView === 'assets' && assetView === 'types' && recordTable('catalog', {
          title: 'Asset types and models', rows: data.catalog.filter(row => row.recordKind === 'asset' && (showInactive || row.active)),
          sharedSearch: true, onEdit: row => editRecord('catalog', row), emptyTitle: 'No asset types registered yet',
        })}
        {inventoryView === 'assets' && assetView === 'physical' && recordTable('assets', {
          title: 'Fixed assets', rows: assetRows, sharedSearch: true, onEdit: row => editRecord('asset', row), emptyTitle: 'No fixed assets yet',
        })}
        {inventoryView === 'assets' && assetView === 'assignments' && recordTable('assignments', {
          title: 'Asset assignment history', sharedSearch: true, emptyTitle: 'No asset assignments yet', filterOptions: ['Assigned', 'Returned'],
        })}
      </div>
    }

    if (pageKey === 'procurement') {
      if (procurementTab === 'requests') return recordTable('requests', {
        title: 'Department purchase requests', emptyTitle: 'No purchase requests yet', onReject: canEdit ? rejectRequest : undefined,
        filterOptions: ['Pending approval', 'Approved', 'Ordered', 'Rejected'],
      })
      if (procurementTab === 'orders') return recordTable('orders', {
        title: 'Purchase orders', emptyTitle: 'No purchase orders yet', filterOptions: ['Ordered', 'Partially received', 'Received'],
      })
      if (procurementTab === 'maintenance') return recordTable('maintenance', {
        title: 'Maintenance work orders', emptyTitle: 'No maintenance work orders yet', filterOptions: ['Open', 'In progress', 'Resolved', 'Cancelled'],
      })
      const vendorRows = data.vendors
      return recordTable('vendors', {
        title: 'Vendor directory', rows: vendorRows, onEdit: row => editRecord('vendor', row), emptyTitle: 'No vendors yet',
      })
    }

    if (pageKey === 'accounts') {
      if (activeView === 'payments') return recordTable('payments', {
        title: 'Payment history', emptyTitle: 'No payments recorded yet',
      })
      if (activeView === 'payment-requests') return recordTable('paymentRequests', {
        title: 'Payments awaiting owner verification', emptyTitle: 'No payments are awaiting verification',
        filterOptions: ['Payment requested', 'Pending owner verification', 'Verified', 'Paid', 'Rejected'],
      })
      return recordTable('invoices', {
        title: 'Supplier invoices for verification', emptyTitle: 'No supplier invoices have been submitted by Accounts yet',
        filterOptions: ['Pending owner verification', 'Verified', 'Partially paid', 'Paid'],
      })
    }

    if (activeView === 'movements') return recordTable('movements', {
      title: 'Stock movement history', emptyTitle: 'No stock movements yet',
      toolbarActions: ({ rows }) => canExport && <button type="button" className="inv-button" onClick={() => exportRows(rows, 'Stock movement history')} disabled={!rows.length}><ArrowDownToLine size={15} aria-hidden="true" />Export CSV</button>,
    })
    const reports = [
      ['Stock on hand', data.items],
      ['Fixed asset register', data.assets],
      ['Department allocation', Object.entries(departmentAllocation).map(([department, assetCount]) => ({ department, assetCount }))],
      ['Purchase orders', data.orders],
      ['Vendor directory', data.vendors],
      ['Goods receipts', data.receipts],
      ['Expenditure & invoices (demo)', data.invoices.map(row => ({ ...row, balance: Math.max(0, Number(row.total) - Number(row.paid)) }))],
      ['Low stock items', data.items.filter(row => row.active && row.stock <= row.minimum)],
      ['Maintenance log', data.maintenance],
      ['Stock movements', data.movements],
    ]
    return <section className="inv-panel inv-exports">
        {worklistTabs}
        <h2 className="inv-visually-hidden">CSV exports</h2>
        <div className="inv-report-cards">{canExport ? reports.map(([label, rows]) => <button type="button" key={label} onClick={() => exportRows(rows, label)} disabled={!rows.length} aria-label={'Download ' + label.toLowerCase() + ' CSV'}>
          <span><strong>{label}</strong><small>{rows.length} {rows.length === 1 ? 'record' : 'records'}</small></span><ArrowDownToLine size={17} aria-hidden="true" />
        </button>) : <p>Export permission is required to download CSV reports.</p>}</div>
    </section>
  }

  const pageTitle = {
    overview: 'Inventory Management',
    inventory: 'Inventory Register',
    procurement: 'Requests & Procurement',
  }[pageKey] || section.label
  const accountMetrics = pageKey === 'accounts' ? [
    ['Awaiting verification', totals.pendingInvoices ?? 'Not connected', ClipboardList],
    ['Outstanding balance', totals.outstanding == null ? 'Not connected' : INR.format(totals.outstanding), CreditCard],
    ['Paid invoices', data.invoices.filter(row => row.status === 'Paid').length, Check],
    ['Payments awaiting verification', totals.pendingPaymentRequests, FilePlus2],
  ] : undefined
  const primaryActions = {
    inventory: undefined,
    assignments: addButton('assignment', 'Assign asset'),
    procurement: {
      requests: undefined,
      orders: canCreate && <Link className="inv-button inv-button--primary" to="/inventory/purchases">Purchase requests</Link>,
      maintenance: undefined,
      vendors: addButton('vendor', 'Add vendor'),
    }[procurementTab],
    accounts: activeView === 'invoices' ? <><Link className="inv-button" to="/inventory/purchases?view=orders">Purchase orders</Link>{addButton('invoice', 'Record supplier invoice')}</> : activeView === 'payment-requests' && addButton('payment', 'Record supplier payment'),
  }[pageKey]

  return <DashboardLayout><div className={`campus-service inventory-page inventory-page--${pageKey}`}>
    <CampusServiceHeader title={pageTitle} icon={pageKey === 'overview' ? Boxes : section.icon} metrics={accountMetrics}
      actions={pageKey !== 'inventory' && collegeId !== 'unselected' && canCreate ? primaryActions : undefined}>
      {pageKey === 'overview' && <nav className="inv-metrics-grid" aria-label="Inventory summary">
        <Metric label="Total inventory" value={totals.totalInventory} note={totals.itemCount + ' stock items · ' + totals.assetCount + ' fixed assets'} icon={Boxes} to="/inventory/register" />
        <Metric label="Reorder alerts" value={totals.lowStock} note={totals.outOfStock + ' out of stock'} icon={AlertTriangle} to="/inventory/register?type=low-stock" />
        <Metric label="Requests awaiting review" value={totals.pendingRequests ?? 'Not connected'} icon={FilePlus2} to="/inventory/purchases" />
        <Metric label="Outstanding invoices" value={totals.outstanding == null ? 'Not connected' : INR.format(totals.outstanding)} note={totals.pendingInvoices == null ? 'Payment API not supplied' : `${totals.pendingInvoices} awaiting owner verification`} icon={CreditCard} to="/inventory/accounts" />
      </nav>}
    </CampusServiceHeader>
    <nav className="inv-nav" aria-label="Inventory sections">
      {NAV.map(({ id, label, path, icon: Icon }) => <Link key={id} to={id === 'inventory' ? path + '?type=stock' : path} aria-current={section.id === id ? 'page' : undefined}><Icon size={16} aria-hidden="true" />{label}</Link>)}
    </nav>
    {currentApiError && <div role="alert" className="inv-form-error">{currentApiError} {collegeId !== 'unselected' && <button type="button" className="inv-link-button" onClick={refreshInventoryCore}>Retry</button>}</div>}
    <div className="inv-content">{content()}</div>
    {notice && <div className="inv-toast" role="status"><Check size={16} aria-hidden="true" />{notice}<button type="button" className="inv-icon-button" onClick={() => setNotice('')} aria-label="Dismiss message"><X size={15} /></button></div>}
    {dialog && <EditDialog key={dialog.kind} kind={dialog.kind} initial={dialog.initial || dialog.original} original={dialog.original} data={formData} onClose={() => setDialog(null)} onSave={saveRecord} />}
  </div></DashboardLayout>
}
