import { Fragment, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { hasModuleAction } from '../../auth/collegeAuthorization.js'
import { Link, useLocation } from 'react-router-dom'
import {
  Activity, AlertTriangle, ArrowDownToLine, ArrowLeftRight, Boxes, Check,
  ChevronDown, ChevronRight, ClipboardList, CreditCard, Eye, FilePlus2, Info,
  PackageCheck, Pencil, Plus, RefreshCw, Search, ShoppingCart, X,
} from 'lucide-react'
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

function initialData() {
  return {
    ...emptyOperations,
    items: [],
    catalog: [],
    movements: [],
    expenseRequests: [],
    staffFinanceRequests: [],
    invoices: [],
    payments: [],
    paymentRequests: [],
  }
}

const formatInvFinanceStatus = raw => ({
  PENDING: 'Pending verification',
  VERIFIED: 'Verified',
  PARTIALLY_PAID: 'Partially paid',
  PAID: 'Paid',
  REJECTED: 'Rejected',
}[String(raw || '').toUpperCase()] || formatStatusLabel(raw))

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
      ['expense-requests', '/inventory/accounts', 'Expense requests'],
      ['staff-claims', '/inventory/accounts?view=staff-claims', 'Staff claims'],
      ['invoices', '/inventory/accounts?view=invoices', 'Invoice verification'],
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
const INR_EXACT = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const plural = (count, singular, many = singular + 's') => `${count} ${count === 1 ? singular : many}`
const shortDate = value => {
  if (!value) return '—'
  const iso = String(value).slice(0, 10)
  const parsed = new Date(`${iso}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}
const cls = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
const formatStatusLabel = value => value ? value[0] + value.slice(1).toLowerCase().replaceAll('_', ' ') : '—'
const isDemoRows = rows => Array.isArray(rows) && rows.length > 0 && rows.every(row => row?.isDemo)

const columns = {
  items: [['id', 'Code'], ['name', 'Item'], ['category', 'Category'], ['stock', 'In stock'], ['minimum', 'Reorder level'], ['active', 'Status']],
  catalog: [['id', 'Code'], ['name', 'Asset type / model'], ['category', 'Category'], ['unitCount', 'Registered qty'], ['subcategory', 'Description'], ['active', 'Status']],
  assets: [['id', 'Asset ID'], ['name', 'Asset'], ['serial', 'Serial number'], ['department', 'Department'], ['location', 'Location'], ['condition', 'Condition'], ['status', 'Availability'], ['warranty', 'Warranty']],
  assignments: [['id', 'ID'], ['asset', 'Asset'], ['name', 'Equipment'], ['department', 'Department'], ['location', 'Location'], ['person', 'Person'], ['date', 'Assigned'], ['returned', 'Returned'], ['condition', 'Handover'], ['returnCondition', 'Return cond.'], ['returnNotes', 'Notes'], ['status', 'Status']],
  returnRequests: [['id', 'Request'], ['asset', 'Asset ID'], ['person', 'Requested by'], ['date', 'Requested'], ['reason', 'Reason'], ['status', 'Status']],
  vendors: [['id', 'Code'], ['name', 'Vendor'], ['contact', 'Contact'], ['phone', 'Phone'], ['gstin', 'GSTIN'], ['active', 'Status']],
  maintenance: [['id', 'Request'], ['asset', 'Asset ID'], ['title', 'Issue / service'], ['origin', 'From / location'], ['reportedBy', 'Requested by'], ['priority', 'Priority'], ['reported', 'Reported'], ['assignedTo', 'Provider'], ['cost', 'Cost'], ['status', 'Status']],
  expenseRequests: [['id', 'Request code'], ['category', 'Category'], ['vendor', 'Vendor'], ['description', 'Description'], ['date', 'Submitted'], ['amount', 'Amount'], ['status', 'Status']],
  staffFinanceRequests: [['id', 'Request code'], ['requestType', 'Type'], ['requesterName', 'Requested by'], ['category', 'Category'], ['description', 'Description'], ['date', 'Submitted'], ['amount', 'Amount'], ['status', 'Status']],
  invoices: [['id', 'Invoice'], ['po', 'PO'], ['vendor', 'Vendor'], ['date', 'Date'], ['total', 'Total'], ['paid', 'Paid'], ['balance', 'Balance'], ['status', 'Status']],
  payments: [['id', 'Payment'], ['invoice', 'Invoice'], ['date', 'Date'], ['amount', 'Amount'], ['method', 'Method'], ['reference', 'Bank reference']],
  movements: [['id', 'Movement'], ['date', 'Date'], ['item', 'Item'], ['type', 'Type'], ['qty', 'Qty'], ['reference', 'Reference'], ['department', 'Location']],
  paymentRequests: [['id', 'Payment'], ['invoice', 'Invoice'], ['vendor', 'Vendor'], ['requestedBy', 'Recorded by'], ['date', 'Date'], ['amount', 'Amount'], ['method', 'Method'], ['reference', 'Reference'], ['status', 'Status']],
  requests: [['id', 'Request'], ['department', 'Department'], ['requestedBy', 'Requested by'], ['date', 'Date'], ['purpose', 'Purpose'], ['lines', 'Items'], ['amount', 'Estimate'], ['status', 'Status']],
  orders: [['id', 'PO'], ['request', 'PR'], ['vendor', 'Vendor'], ['date', 'Date'], ['expected', 'Expected'], ['received', 'GRN'], ['gstRate', 'GST %'], ['gstAmount', 'GST'], ['amount', 'Total'], ['status', 'Status']],
}

const moneyKeys = new Set(['price', 'cost', 'amount', 'total', 'paid', 'balance', 'outstanding', 'gstAmount'])
const dateKeys = new Set(['date', 'expected', 'warranty', 'reported', 'purchased', 'due', 'returned'])
const wrappingKeys = new Set(['name', 'title', 'purpose', 'lines', 'returnNotes', 'reason', 'description', 'supplier', 'vendor', 'location', 'department', 'assignedTo', 'item', 'requesterName', 'origin', 'reportedBy'])
const PAGE_SIZE = 10
const INTERNAL_EXPORT_KEYS = new Set([
  'apiId', 'isDemo', 'demoIndex', 'fromLocationId', 'toLocationId', 'employeeProfileId',
  'departmentId', 'locationId', 'itemId', 'vendorId', 'purchaseRequestId', 'purchaseOrderId',
  'assetId', 'assignmentId', 'maintenanceId', 'categoryId', 'createdBy', 'payloadHash', 'requestId',
  'supportingDocuments', 'history', 'collegeId',
])

const requestUuid = () => globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
  const random = Math.random() * 16 | 0
  return (char === 'x' ? random : random & 3 | 8).toString(16)
})

const labelMovements = (rows, locations, catalog) => {
  const names = new Map(catalog.map(item => [String(item.apiId), item.name]))
  const byId = new Map((locations || []).map(row => [String(row.id), row.name]))
  return rows.map(row => ({
    ...row,
    item: row.item || names.get(String(row.itemId)),
    type: row.type ? formatStatusLabel(String(row.type)) : '',
    department: byId.get(String(row.toLocationId)) || byId.get(String(row.fromLocationId)) || row.department || '—',
  }))
}

function Status({ children }) {
  return <span className={`inv-status inv-status--${cls(children)}`}>{children}</span>
}

function SourcePill({ live, children }) {
  return <span className={`inv-source-pill inv-source-pill--${live ? 'live' : 'preview'}`}>{children || (live ? 'Live API' : 'Demo preview')}</span>
}

function Empty({ title, detail }) {
  return <div className="inv-empty"><PackageCheck size={20} aria-hidden="true" /><div><strong>{title}</strong>{detail && <small>{detail}</small>}</div></div>
}

function LoadingState({ label = 'Loading inventory records…' }) {
  return <div className="inv-loading" role="status"><RefreshCw size={15} className="inv-spin" aria-hidden="true" /><span>{label}</span></div>
}

function Metric({ label, value, note, icon: Icon, to }) {
  return <Link className="inv-metric" to={to}>
    <span className="inv-metric__icon"><Icon size={18} aria-hidden="true" /></span>
    <div><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>
    <ChevronRight className="inv-metric__arrow" size={16} aria-hidden="true" />
  </Link>
}

const CONSUMABLE_UNIT_OPTIONS = ['piece', 'box', 'pack', 'ream', 'sheet', 'bottle', 'can', 'kg', 'g', 'litre', 'ml', 'metre', 'roll', 'set', 'pair', 'cartridge', 'bundle']
const ASSET_UNIT_OPTIONS = ['piece', 'unit', 'set', 'pair', 'kit']
const DECIMAL_UNIT_OPTIONS = new Set(['kg', 'g', 'litre', 'ml', 'metre'])
const isDecimalUnit = unit => DECIMAL_UNIT_OPTIONS.has(String(unit || '').trim().toLowerCase())

function UnitPicker({ id, name, value, onChange, required, readOnly, options = CONSUMABLE_UNIT_OPTIONS }) {
  const normalizedValue = String(value || '').trim().toLowerCase()
  const allowedOptions = normalizedValue && !options.includes(normalizedValue)
    ? [...options, normalizedValue]
    : options
  return <select
    id={id}
    name={name}
    required={required}
    disabled={readOnly}
    value={normalizedValue}
    onChange={event => onChange(event.target.value)}
  >
    <option value="">Select unit</option>
    {allowedOptions.map(option => <option key={option} value={option}>{option}</option>)}
  </select>
}

function SearchField({ label, placeholder, value, onChange }) {
  const fieldId = useId()
  return <label className="inv-search" htmlFor={fieldId}><Search size={15} aria-hidden="true" />
    <input id={fieldId} name={fieldId} type="search" autoComplete="off" aria-label={label} placeholder={placeholder || `${label}…`} value={value} onChange={event => onChange(event.target.value)} />
  </label>
}

function WorklistTabs({ worklist, current, counts = {} }) {
  return <nav className="inv-segmented inv-worklist-tabs" aria-label={worklist.label}>
    {worklist.views.map(([id, to, label]) => <Link key={id} to={to} aria-current={current === id ? 'page' : undefined}>
      {label}{counts[id] > 0 && <span className="inv-nav__badge">{counts[id]}</span>}
    </Link>)}
  </nav>
}

const FORM_FIELDS = {
  item: [['id', 'Item code', 'text', true], ['name', 'Item name', 'text', true], ['categoryId', 'Category', 'select:categories', true], ['subcategory', 'Description', 'text', false], ['unit', 'Unit', 'text', true], ['stock', 'Stock currently on hand', 'number', true], ['minimum', 'Reorder level', 'number', true], ['locationId', 'Store location', 'select:sites', true]],
  asset: [['id', 'Asset ID (or starting ID)', 'text', true], ['itemId', 'Asset type / model', 'select:catalog', true], ['quantity', 'Quantity', 'number', true], ['locationId', 'Store location', 'select:sites', true], ['serial', 'Serial number (optional)', 'text', false], ['warranty', 'Warranty until (optional)', 'date', false], ['condition', 'Condition', 'select:Good|Fair|Needs service|Damaged', true]],
  category: [['code', 'Category code', 'text', true], ['name', 'Category name', 'text', true]],
  location: [['code', 'Location code', 'text', true], ['name', 'Location name', 'text', true]],
  vendor: [['id', 'Vendor ID', 'text', true], ['name', 'Vendor name', 'text', true], ['contact', 'Contact person', 'text', false], ['phone', 'Phone', 'tel', false], ['email', 'Email', 'email', false], ['gstin', 'GSTIN', 'text', false]],
  maintenanceStart: [['provider', 'Service provider', 'text', false]],
  maintenanceResult: [['provider', 'Service provider', 'text', false], ['condition', 'Condition after service', 'select:Good|Fair|Needs service|Damaged', true], ['cost', 'Final repair cost (INR)', 'number', true], ['resolution', 'Work completed / notes', 'text', true]],
  maintenanceCancel: [['resolution', 'Reason for cancellation', 'text', true]],
  purchaseOrder: [['orderNumber', 'Order number', 'text', true], ['vendorId', 'Choose supplier', 'select:suppliers', true], ['expected', 'Expected delivery date', 'date', false], ['gstRate', 'GST rate (%)', 'select:0|5|12|18|28', true]],
  assetReturn: [['condition', 'Condition on return', 'select:Good|Fair|Needs service|Damaged', true], ['returnNotes', 'Return notes', 'text', false]],
  reject: [['notes', 'Reason for rejection', 'text', true]],
  rejectInvoice: [['notes', 'Reason for rejection', 'text', true]],
  rejectPayment: [['notes', 'Reason for rejection', 'text', true]],
  assignment: [['asset', 'Asset', 'text', true], ['department', 'Department', 'select:departments', true], ['locationId', 'Location', 'select:sites', true], ['person', 'Responsible staff member', 'select:employees', true]],
  issue: [['item', 'Stock item (consumable)', 'text', true], ['sourceId', 'From store location', 'select:balances', true], ['locationId', 'Destination location', 'select:sites', true], ['person', 'Received by (staff / faculty)', 'select:employees', false], ['qty', 'Quantity issued', 'number', true], ['reference', 'Issue reference', 'text', true], ['remarks', 'Note (optional)', 'text', false]],
  stockReceipt: [['item', 'Stock item', 'text', true], ['qty', 'Quantity received', 'number', true], ['locationId', 'Receiving location', 'select:sites', true], ['reference', 'Receipt reference', 'text', true]],
  receipt: [['reference', 'Goods receipt note (GRN)', 'text', true], ['locationId', 'Receiving location', 'select:sites', true]],
}

function EditDialog({ kind, initial, original, data, onClose, onSave, onRetryLookups }) {
  const fields = kind === 'catalog' || (kind === 'item' && original)
    ? FORM_FIELDS.item.filter(([key]) => key !== 'locationId' && (kind !== 'catalog' || !['stock', 'minimum'].includes(key)))
    : kind === 'asset' && original
      ? FORM_FIELDS.asset.filter(([key]) => key !== 'quantity')
      : FORM_FIELDS[kind]
  const formId = useId()
  const [form, setForm] = useState(() => ({ ...initial }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [lines, setLines] = useState(() => initial?.lines?.length ? initial.lines.map(line => {
    const remaining = line.remaining != null ? Math.max(0, Number(line.remaining)) : Math.max(0, Number(line.qty) - Number(line.receivedQty || 0) - Number(line.damagedQty || 0))
    return kind === 'receipt'
      ? { itemId: line.itemId, item: line.item, qty: remaining ? '' : '0', damagedQty: '0', remaining }
      : { item: line.item || '', qty: String(line.qty || ''), price: String(line.price || ''), unit: line.unit || 'piece' }
  }) : [])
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
    }).catch(err => {
      if (current) setBalances({ rows: [], message: err.message || 'Failed to load balances.' })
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

  const title = {
    reject: 'Reject purchase request',
    rejectInvoice: `Reject invoice ${original?.id || ''}`.trim(),
    rejectPayment: `Reject payment ${original?.id || ''}`.trim(),
    catalog: 'Add asset type',
    issue: 'Issue stock to a location',
    stockReceipt: 'Receive stock into a location',
    category: 'Add inventory category',
    location: 'Add stock location',
    receipt: 'Record goods receipt (GRN)',
    maintenanceStart: 'Start maintenance work order',
    maintenanceResult: 'Complete maintenance work order',
    maintenanceCancel: 'Cancel maintenance work order',
    purchaseOrder: 'Create purchase order',
    assetReturn: 'Record physical asset return',
  }[kind] || `${original ? 'Edit' : 'Add'} ${({ item: 'stock item', asset: 'fixed asset', vendor: 'vendor', assignment: 'asset assignment' })[kind] || kind}`

  const selectedStockItem = ['issue', 'stockReceipt'].includes(kind) ? data.items.find(i => String(i.apiId) === String(form.item)) : null
  const nameExample = {
    category: 'e.g. Laboratory chemicals',
    location: 'e.g. Central Store',
    vendor: 'e.g. Sri Lakshmi Enterprises',
    catalog: 'e.g. Dell OptiPlex 7010',
  }[kind] || 'e.g. A4 copier paper'

  const examples = {
    code: kind === 'category' ? 'e.g. LAB-CHEM' : 'e.g. STORE-01',
    name: nameExample,
    subcategory: 'e.g. Lab glassware', serial: 'e.g. DELL-OPT-7-1842', unit: 'e.g. piece, box, ream, kg',
    stock: 'e.g. 25', minimum: 'e.g. 5', cost: 'e.g. 1800', reference: kind === 'stockReceipt' ? 'e.g. RCV-2026-014' : 'e.g. ISS-2026-014',
    resolution: kind === 'maintenanceCancel' ? 'e.g. Duplicate report or no repair required' : 'e.g. Replaced HDMI cable; display tested successfully',
    returnNotes: 'e.g. Returned with power cable; minor casing mark',
    remarks: 'e.g. Issue desk stationery or Mid-exam booklet batch',
    provider: 'e.g. Campus IT or approved vendor',
    contact: 'e.g. Ravi Kumar', phone: 'e.g. 98765 43210', email: 'e.g. orders@example.in',
    gstin: 'e.g. 37AABCS4567L1Z2', qty: 'e.g. 10', notes: 'Provide a clear reason for audit history',
  }
  const helper = {
    categoryId: 'Group similar items together, e.g. Furniture, Stationery, Lab Consumables.',
    itemId: 'Reusable model/type (e.g. Student Bench, Dell OptiPlex).',
    quantity: 'Enter 1 for a single asset or up to 100 to bulk-add identical units (auto-numbered Asset IDs).',
    id: kind === 'asset' && Number(form.quantity || 1) > 1 ? 'Starting ID — subsequent units auto-increment (e.g. AST-2026-011, 012…).' : 'Unique reference code in this college workspace.',
    serial: Number(form.quantity || 1) > 1 ? 'Disabled for bulk add. Leave blank for furniture (benches, chairs, desks).' : 'Optional — leave blank for furniture (benches, chairs, tables). Use for electronics & lab instruments.',
    warranty: 'Optional — mainly for computers, projectors & lab instruments.',
    unit: kind === 'catalog' ? 'Standardized asset unit (piece, unit, set, pair, kit).' : 'Choose a standard unit. Decimals apply only to weight/volume/length (kg, g, litre, ml, metre).',
    stock: original && kind === 'item' ? 'Initial count is locked after setup. Use Receive / Issue stock to keep movement history.' : 'How many units are already in store today. Enter 0 if not purchased yet.',
    minimum: 'Flags items for reorder when stock drops to or below this level.',
    locationId: kind === 'item' ? 'Choose where stock is kept. Required only when stock on hand is above 0.' : 'Choose the room or store where this stock/asset is kept.',
    department: 'Active department configured in Admin setup.',
    person: kind === 'issue' ? 'Optional — select the librarian, faculty, or lab assistant receiving this stock.' : 'Active employee from this college directory.',
    remarks: 'Optional extra context (e.g. Issue desk stationery, Mid-exam booklet batch).',
  }
  const flowHint = {
    issue: 'Consumable stock flow — moves quantity (papers, pens, markers, labels) from Central Store to a department location (e.g. Library, CSE Lab). For tables, chairs, PCs, or scanners, use Assign asset.',
    stockReceipt: 'Consumable stock flow — adds delivered quantity (papers, pens, markers, chemicals) to a store location.',
    item: 'Consumable stock item — tracked by quantity (ream, box, piece, litre). Use Receive / Issue stock after creation.',
    catalog: 'Fixed asset type (model) — e.g. Reading Room Table, Barcode Scanner, Dell OptiPlex. Add individual units under Assets → Add asset.',
    asset: 'Fixed asset flow — registers reusable tagged units (tables, chairs, PCs, scanners). Serial number is optional for furniture.',
    assignment: 'Fixed asset flow — assigns an individual tagged asset (table, chair, PC, scanner) to a department, location, and responsible staff member. For consumables (papers, pens), use Issue stock.',
  }[kind]
  const saveLabel = {
    issue: 'Record issue',
    stockReceipt: 'Record receipt',
    receipt: 'Save goods receipt',
    maintenanceStart: 'Start work order',
    maintenanceResult: 'Complete work order',
    maintenanceCancel: 'Cancel work order',
    purchaseOrder: 'Create purchase order',
    assetReturn: 'Record return',
    reject: 'Reject request',
    rejectInvoice: 'Reject invoice',
    rejectPayment: 'Reject payment',
  }[kind] || (original ? 'Save changes' : 'Save')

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
        if (kind === 'asset' && !original) {
          const qtyVal = Number(form.quantity)
          if (!Number.isInteger(qtyVal) || qtyVal < 1 || qtyVal > 100) {
            setError('Asset quantity must be a whole number between 1 and 100.')
            return
          }
        }
        if (['item', 'catalog'].includes(kind)) {
          const allowedUnits = kind === 'catalog' ? ASSET_UNIT_OPTIONS : CONSUMABLE_UNIT_OPTIONS
          const chosenUnit = String(form.unit || '').trim().toLowerCase()
          if (!allowedUnits.includes(chosenUnit) && !(original && chosenUnit === String(original.unit || '').trim().toLowerCase())) {
            setError(`Choose a standard unit from the list (${allowedUnits.join(', ')}).`)
            return
          }
          if (kind === 'item' && !isDecimalUnit(chosenUnit)) {
            if (!Number.isInteger(Number(form.stock || 0))) {
              setError(`Stock on hand for "${chosenUnit}" must be a whole number.`)
              return
            }
            if (!Number.isInteger(Number(form.minimum || 0))) {
              setError(`Reorder level for "${chosenUnit}" must be a whole number.`)
              return
            }
          }
        }
        if (kind === 'issue' || kind === 'stockReceipt') {
          const unitToCheck = selectedStockItem?.unit || ''
          const qtyVal = Number(form.qty)
          if (!Number.isFinite(qtyVal) || qtyVal <= 0) {
            setError('Enter a valid quantity greater than 0.')
            return
          }
          if (!isDecimalUnit(unitToCheck) && !Number.isInteger(qtyVal)) {
            setError(`Quantity for "${unitToCheck || 'this item'}" must be a whole number.`)
            return
          }
        }
        if (kind === 'issue') {
          const source = balances.rows.find(row => row.id === form.sourceId)
          if (!source || Number(form.qty) > source.quantity) {
            setError('Choose a source location with sufficient available stock.')
            return
          }
        }
        if (kind === 'receipt') {
          const invalidLine = lines.find(line => (Number(line.qty || 0) + Number(line.damagedQty || 0)) > Number(line.remaining))
          if (invalidLine) {
            setError(`Accepted plus damaged quantity for ${invalidLine.item} cannot exceed ${invalidLine.remaining}.`)
            return
          }
        }
        setError(await onSave(kind === 'receipt' ? { ...form, lines } : form) || '')
      } finally { setSaving(false) }
    }}>
      {flowHint && <div className="inv-role-banner" style={{ marginBottom: 12 }} role="note">{flowHint}</div>}
      <div className="inv-form-grid">{fields.map(([key, label, type, required]) => {
        const inputId = `${formId}-${key}`
        const displayLabel = key === 'qty' && selectedStockItem ? `${label} (${selectedStockItem.unit})` : label
        const fieldRequired = required && !(kind === 'item' && key === 'locationId' && Number(form.stock) === 0)
        const select = type.startsWith('select:')
        const assetSelect = kind === 'assignment' && key === 'asset'
        const itemSelect = ['issue', 'stockReceipt'].includes(kind) && key === 'item'
        const categorySelect = type === 'select:categories'
        const choices = {
          'select:catalog': data.catalog.filter(i => i.recordKind === 'asset' && i.active).map(i => ({ id: i.apiId, name: i.id + ' · ' + i.name })),
          'select:sites': data.locations.filter(site => String(site.id) !== form.sourceId),
          'select:balances': balances.rows,
          'select:suppliers': data.vendors.filter(v => v.active !== false && !v.isDemo).map(v => ({ id: v.apiId ?? v.name, name: v.name })).concat(original?.isDemo ? data.vendors.filter(v => v.isDemo).map(v => ({ id: v.apiId ?? v.name, name: v.name })) : []),
        }[type]
        const dynamic = Boolean(choices) || ['select:departments', 'select:employees'].includes(type) || assetSelect || itemSelect || categorySelect
        const directoryField = ['select:departments', 'select:employees'].includes(type)
        const options = choices || (type === 'select:departments' ? data.departments : type === 'select:employees' ? data.employees : assetSelect ? data.assets.filter(asset => !['Assigned', 'Maintenance', 'Archived'].includes(asset.status) && !asset.isDemo) : itemSelect ? data.items.filter(item => item.active && !item.isDemo) : [])
        if (categorySelect) options.push(...data.categories)
        const optionValue = option => type === 'select:employees' ? option.employeeProfileId : type === 'select:departments' ? option.name : itemSelect ? option.apiId : option.id
        const optionLabel = option => type === 'select:employees' ? `${option.fullName}${option.designation ? ` · ${option.designation}` : ''}${option.department ? ` · ${option.department}` : ''}` : itemSelect ? `${option.id} · ${option.name} · ${option.stock} ${String(option.unit || '').toLowerCase()} available` : assetSelect ? `${option.id} · ${option.name}` : type === 'select:sites' ? option.name : (option.code ? option.code + ' · ' + option.name : option.name)
        const isBulkSerial = kind === 'asset' && key === 'serial' && Number(form.quantity || 1) > 1
        const activeUnit = ['issue', 'stockReceipt'].includes(kind) ? selectedStockItem?.unit : form.unit
        const allowDecimals = isDecimalUnit(activeUnit) && !['quantity'].includes(key)
        const numberStep = type === 'number'
          ? (key === 'quantity' ? '1' : ['qty', 'stock', 'minimum'].includes(key) ? (allowDecimals ? '0.001' : '1') : '0.01')
          : undefined
        const numberMin = type === 'number'
          ? (key === 'qty' ? (allowDecimals ? '0.001' : '1') : key === 'quantity' ? '1' : '0')
          : undefined
        const isTextarea = ['resolution', 'returnNotes', 'notes'].includes(key)
        const totalPhysicalAssets = (data.assets || []).filter(asset => !asset.isDemo).length
        const retryable = directoryField && ((type === 'select:employees' && data.directoryError) || (type === 'select:departments' && data.departmentsError))
        const emptyHelp = dynamic && !options.length
          ? (type === 'select:balances' ? balances.message
            : categorySelect ? 'Use + Category in the Stock register first.'
              : type === 'select:sites' ? 'Add a location in the Stock register first.'
                : type === 'select:catalog' ? 'Add an asset type first.'
                  : itemSelect ? 'No active live consumable stock items are available.'
                    : assetSelect ? (totalPhysicalAssets > 0 ? `All ${totalPhysicalAssets} physical assets are currently assigned or in maintenance. Add a new asset or record a return first.` : 'No available physical assets are ready to assign. Add an asset first.')
                      : directoryField && type === 'select:employees' && data.directoryLoading ? 'Loading this college’s employee directory…'
                        : directoryField && type === 'select:employees' && data.directoryError ? data.directoryError
                          : directoryField && type === 'select:departments' && data.departmentsLoading ? 'Loading this college’s departments…'
                            : directoryField && type === 'select:departments' && data.departmentsError ? data.departmentsError
                              : type === 'select:suppliers' ? 'Add an active vendor in Requests & Procurement → Vendors first.'
                                : `No active ${label.toLowerCase()} are available.`)
          : ''
        return <Fragment key={key}><label htmlFor={inputId} className={isTextarea ? 'inv-span-2' : ''}><span>{displayLabel}{fieldRequired && ' *'}</span>
          {select || itemSelect || assetSelect ? <>
            <select id={inputId} name={key} disabled={key === 'itemId' && Boolean(original)} required={fieldRequired} value={form[key] || ''} onChange={event => update(key, event.target.value)}>
              <option value="">{dynamic ? `Select ${label.toLowerCase()}` : 'Select an option'}</option>
              {dynamic && form[key] && !options.some(option => String(optionValue(option)) === String(form[key])) && <option value={form[key]}>Current value: {form[key]} (not in active directory)</option>}
              {dynamic ? options.map(option => <option key={optionValue(option)} value={optionValue(option)}>{optionLabel(option)}</option>) : type.slice(7).split('|').map(val => <option key={val}>{val}</option>)}
            </select>
          </> : key === 'unit' ? <UnitPicker
              id={inputId}
              name={key}
              required={fieldRequired}
              readOnly={kind === 'item' && Boolean(original)}
              options={kind === 'catalog' ? ASSET_UNIT_OPTIONS : CONSUMABLE_UNIT_OPTIONS}
              value={form[key] ?? ''}
              onChange={val => update(key, val)}
            />
          : isTextarea ? <textarea id={inputId} name={key} required={fieldRequired} placeholder={examples[key] || 'Add a short note'} value={form[key] ?? ''} onChange={event => update(key, event.target.value)} />
            : <input id={inputId} name={key} autoComplete="off" disabled={isBulkSerial} required={fieldRequired && !isBulkSerial} readOnly={(key === 'id' && Boolean(original)) || (kind === 'item' && ['stock', 'unit'].includes(key) && Boolean(original))} max={key === 'qty' && kind === 'issue' ? balances.rows.find(row => row.id === form.sourceId)?.quantity : key === 'quantity' ? 100 : undefined} type={type} placeholder={examples[key] || ''} min={numberMin} step={numberStep} value={isBulkSerial ? '' : (form[key] ?? '')} onChange={event => update(key, event.target.value)} />}
          {emptyHelp ? <small className="inv-field-help">{emptyHelp}{retryable && onRetryLookups && <> <button type="button" className="inv-link-button" onClick={onRetryLookups}>Retry</button></>}</small> : helper[key] ? <small className="inv-field-help">{helper[key]}</small> : null}
        </label></Fragment>
      })}</div>
      {kind === 'receipt' && <div className="inv-request-lines">
        <div className="inv-request-lines__heading"><strong>Order lines and delivered quantities</strong></div>
        {lines.map((line, index) => <div className="inv-line-row inv-receipt-row" key={`${line.item}-${index}`}>
          <div><strong>{line.item}</strong><small>{line.remaining} units remaining</small></div>
          <label htmlFor={`${formId}-acc-${index}`}><span>Accepted</span><input id={`${formId}-acc-${index}`} name={`accepted-${index}`} type="number" min="0" max={line.remaining} step="0.001" placeholder="0" value={line.qty} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, qty: event.target.value } : entry))} /></label>
          <label htmlFor={`${formId}-dmg-${index}`}><span>Damaged / rejected</span><input id={`${formId}-dmg-${index}`} name={`damaged-${index}`} type="number" min="0" max={line.remaining} step="0.001" placeholder="0" value={line.damagedQty} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, damagedQty: event.target.value } : entry))} /></label>
        </div>)}
      </div>}
      {error && <p className="inv-form-error" role="alert">{error}</p>}
    </form>
  </ViewDialog>
}

function DetailDialog({ detail, onClose }) {
  if (!detail) return null
  const { title, loading, error, fields = [], noteLabel = 'Notes', note, tables = [] } = detail
  return <ViewDialog title={title} icon={Eye} className="inv-dialog" maxWidth="740px" onClose={onClose} showExport={false}
    footerContent={<button type="button" className="inv-button inv-button--primary" onClick={onClose}>Close</button>}>
    {loading ? <LoadingState label="Loading details…" /> : error ? <p className="inv-form-error" role="alert">{error}</p> : <>
      {fields.length > 0 && <dl className="inv-detail-grid">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{label.toLowerCase() === 'status' && typeof value === 'string' && value !== '—' ? <Status>{value}</Status> : (value ?? '—')}</dd></div>)}</dl>}
      {note && <div className="inv-detail-note"><strong>{noteLabel}</strong>{note}</div>}
      {tables.map(section => <div className="inv-detail-section" key={section.title}>
        <h3>{section.title}</h3>
        {section.rows.length ? <div className="inv-table-scroll"><table className="inv-table">
          <thead><tr>{section.columns.map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead>
          <tbody>{section.rows.map((row, idx) => <tr key={row.id ?? idx}>{section.columns.map(([key]) => <td key={key}>{row[key] ?? '—'}</td>)}</tr>)}</tbody>
        </table></div> : <Empty title={section.empty || 'No entries recorded'} />}
      </div>)}
    </>}
  </ViewDialog>
}

function cellContent(row, key) {
  const value = row[key]
  if (key === 'id' && row.isDemo) return <>{value}<span className="inv-demo-tag">Demo</span></>
  if (['status', 'type', 'receiptStatus', 'requestType', 'priority'].includes(key)) return value ? <Status>{formatStatusLabel(String(value))}</Status> : '—'
  if (key === 'active') return <Status>{value ? 'Active' : 'Inactive'}</Status>
  if (key === 'stock') return <span className={Number(value) <= 0 ? 'inv-stock--out' : value <= row.minimum ? 'inv-stock--low' : ''}>{value} {String(row.unit || '').toLowerCase()}</span>
  if (key === 'minimum') return `${value ?? 0} ${String(row.unit || '').toLowerCase()}`.trim()
  if (key === 'gstRate') return value != null && value !== '' ? `${value}%` : '—'
  if (key === 'origin') {
    const dept = row.department || ''
    const loc = row.location || ''
    if (!dept && !loc) return '—'
    const primary = dept || loc
    const secondary = dept && loc && loc !== dept ? loc : ''
    return <span><strong>{primary}</strong>{secondary && <small style={{ display: 'block', color: 'var(--inv-muted)', fontSize: '11px' }}>{secondary}</small>}</span>
  }
  if (key === 'reportedBy') {
    if (!value) return '—'
    const subtitle = row.reportedByRole || (row.source === 'EMPLOYEE' ? 'Staff request' : row.source === 'ADMIN' ? 'Admin entry' : '')
    return <span><strong>{value}</strong>{subtitle && <small style={{ display: 'block', color: 'var(--inv-muted)', fontSize: '11px' }}>{subtitle}</small>}</span>
  }
  if (key === 'unitCount') {
    const count = Number(value || 0)
    const note = row.unitBreakdown ? ` (${row.unitBreakdown})` : ''
    return <span><strong>{plural(count, 'unit')}</strong>{note && <small style={{ display: 'block', color: 'var(--inv-muted)', fontSize: '11px' }}>{row.unitBreakdown}</small>}</span>
  }
  if (key === 'lines') return row.lines?.length ? row.lines.map(line => [line.item, '\u00A0×\u00A0' + line.qty, line.unit ? String(line.unit).toLowerCase() : null].filter(Boolean).join(' ')).join(', ') : '—'
  if (value == null && ['amount', 'cost'].includes(key)) return '—'
  if (moneyKeys.has(key)) return INR.format(key === 'balance' ? Math.max(0, Number(row.total || 0) - Number(row.paid || 0)) : Number(value || 0))
  if (dateKeys.has(key)) return shortDate(value)
  return value === '' || value == null ? '—' : value
}

function columnClass(key) {
  if (moneyKeys.has(key)) return 'inv-cell-money'
  if (wrappingKeys.has(key)) return 'inv-cell-wrap'
  if (key === 'id') return 'inv-cell-id'
  return undefined
}

function Table({
  title, badge, rows, fields, onView, onAction, onEdit, onRowActions, actionLabel,
  page = 1, setPage, query, onQuery, searchPlaceholder, filter, onFilter, filterOptions = [], filterLabel = 'All statuses',
  toolbarActions, emptyTitle = 'No records yet', emptyDetail, action, tabs, banner, loading = false,
}) {
  const headingId = useId()
  const filterId = useId()
  const [sort, setSort] = useState({ key: '', direction: 1 })
  const sortedRows = useMemo(() => {
    if (!sort.key) return rows
    return [...rows].sort((a, b) => {
      const av = sort.key === 'balance' ? Math.max(0, Number(a.total || 0) - Number(a.paid || 0)) : (a[sort.key] ?? '')
      const bv = sort.key === 'balance' ? Math.max(0, Number(b.total || 0) - Number(b.paid || 0)) : (b[sort.key] ?? '')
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
  const actionsFor = row => onRowActions ? onRowActions(row) : []
  const hasActions = rows.length > 0 && Boolean(
    onView || onEdit || (onAction && rows.some(row => labelFor(row))) || (onRowActions && rows.some(row => actionsFor(row).length > 0))
  )
  const filtered = Boolean(query?.trim() || filter)
  const sortBy = key => {
    setSort(current => ({ key, direction: current.key === key ? -current.direction : 1 }))
    setPage?.(1)
  }

  const tools = <>
    {onQuery && <SearchField label={'Search ' + title.toLowerCase()} placeholder={searchPlaceholder} value={query} onChange={onQuery} />}
    {filterOptions.length > 0 && <select id={filterId} name={filterId} className="inv-filter" aria-label={`Filter ${title.toLowerCase()} by ${filterLabel.replace(/^All\s+/i, '').replace(/statuses$/i, 'status').replace(/types$/i, 'type')}`} value={filter} onChange={event => onFilter(event.target.value)}>
      <option value="">{filterLabel}</option>
      {filterOptions.map(option => <option key={option} value={option}>{option}</option>)}
    </select>}
    {toolbarActions}{action}
  </>

  return <section className="inv-panel inv-records" aria-labelledby={headingId}>
    {tabs ? <header className="inv-panel__heading inv-panel__heading--stacked">
      <div className="inv-panel__tabs-row">
        {tabs}
        {badge}
      </div>
      <div className="inv-panel__tools-row">
        <h2 id={headingId}>{title}</h2>
        <div className="inv-table-tools">{tools}</div>
      </div>
    </header> : <header className="inv-panel__heading">
      <div className="inv-panel__title"><h2 id={headingId}>{title}</h2>{badge}</div>
      <div className="inv-table-tools">{tools}</div>
    </header>}
    {banner}
    {loading && !rows.length ? <LoadingState /> : shown.length ? <div className="inv-table-scroll" role="group" aria-label="Scrollable table" tabIndex={0}>
      <table className="inv-table">
        <thead><tr>
          {fields.map(([key, label]) => <th key={key} scope="col" className={columnClass(key)} aria-sort={sort.key === key ? (sort.direction > 0 ? 'ascending' : 'descending') : undefined}>
            <button type="button" className="inv-sort" onClick={() => sortBy(key)}>{label}{sort.key === key && <span aria-hidden="true">{sort.direction > 0 ? ' ↑' : ' ↓'}</span>}</button>
          </th>)}
          {hasActions && <th scope="col" className="inv-cell-actions">Actions</th>}
        </tr></thead>
        <tbody>{shown.map(row => {
          const customActions = actionsFor(row)
          const rowLabel = labelFor(row)
          return <tr key={row.apiId ?? row.id}>
            {fields.map(([key]) => <td key={key} className={columnClass(key)}>{cellContent(row, key)}</td>)}
            {hasActions && <td className="inv-cell-actions">
              <div className="inv-row-actions">
                {row.vendorId && row.code && <Link className="inv-link-button" to={'/inventory/purchases?view=orders&search=' + encodeURIComponent(row.name)}>PO history</Link>}
                {onView && <button type="button" onClick={() => onView(row)} className="inv-icon-button" title={'View ' + (row.name || row.id)} aria-label={'View ' + (row.name || row.id)}><Eye size={14} /></button>}
                {onEdit && (!row.assetTag || row.status === 'In store') && !row.isDemo && <button type="button" onClick={() => onEdit(row)} className="inv-icon-button" title={'Edit ' + (row.name || row.id)} aria-label={'Edit ' + (row.name || row.id)}><Pencil size={14} /></button>}
                {customActions.length > 0 ? customActions.map(item => item.to
                  ? <Link key={item.key} to={item.to} className={`inv-link-button inv-link-button--sm${item.tone === 'primary' ? ' inv-link-button--primary' : item.tone === 'danger' ? ' inv-link-button--danger' : ''}`}>{item.label}</Link>
                  : <button key={item.key} type="button" onClick={() => item.onClick(row)} className={`inv-link-button inv-link-button--sm${item.tone === 'primary' ? ' inv-link-button--primary' : item.tone === 'danger' ? ' inv-link-button--danger' : ''}`}>{item.label}</button>)
                  : onAction && rowLabel && <button type="button" onClick={() => onAction(row)} className={`inv-link-button inv-link-button--sm${/deactivate/i.test(rowLabel) ? ' inv-link-button--danger' : /create po|receive goods/i.test(rowLabel) ? ' inv-link-button--primary' : ''}`}>{rowLabel}</button>}
              </div>
            </td>}
          </tr>
        })}</tbody>
      </table>
    </div> : <Empty title={filtered ? 'No matching records' : emptyTitle} detail={filtered ? 'Try a different search or filter.' : emptyDetail} />}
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

const stockResources = ['items', 'categories', 'locations']
const viewResources = {
  overview: ['items', 'locations', 'movements', 'summary', 'assets', 'assignments', 'returnRequests', 'maintenance', 'requests', 'orders', 'vendors', 'finance', 'invFinance'],
  stock: stockResources,
  'low-stock': stockResources,
  assets: [...stockResources, 'assets', 'assignments', 'returnRequests'],
  all: [...stockResources, 'assets', 'assignments'],
  assignments: ['assets', 'assignments', 'locations', 'returnRequests'],
  vendors: ['vendors'],
  maintenance: ['assets', 'maintenance'],
  requests: ['items', 'requests', 'vendors'],
  orders: ['items', 'orders', 'vendors', 'receipts', 'locations'],
  'expense-requests': ['finance', 'invFinance'],
  'staff-claims': ['finance', 'invFinance'],
  invoices: ['vendors', 'orders', 'finance', 'invFinance'],
  payments: ['finance', 'invFinance'],
  'payment-requests': ['finance', 'invFinance'],
  movements: ['movements', 'locations'],
  exports: ['items', 'assets', 'assignments', 'returnRequests', 'orders', 'vendors', 'receipts', 'maintenance', 'movements', 'locations', 'finance', 'invFinance'],
}

function InventoryWorkspace({ academic, collegeId, access }) {
  const canCreate = hasModuleAction(access, 'inventory_management', 'create')
  const canEdit = hasModuleAction(access, 'inventory_management', 'edit')
  const canExport = hasModuleAction(access, 'inventory_management', 'export')
  const [revision, reload] = useState(0)
  const loadedKeysRef = useRef(new Set())
  const refreshInventoryCore = () => {
    loadedKeysRef.current.clear()
    reload(n => n + 1)
  }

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
  const assetView = legacyAssignmentRoute ? 'assignments' : ['types', 'assignments', 'returns'].includes(searchParams.get('assetView')) ? searchParams.get('assetView') : 'physical'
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
  const [detail, setDetail] = useState(null)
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
  const [notice, setNotice] = useState(null)
  const [employeeDirectory, setEmployeeDirectory] = useState({ collegeId: '', loading: false, error: '', rows: [] })
  const [fallbackDepartments, setFallbackDepartments] = useState({ collegeId: '', loading: false, error: '', rows: [] })
  const [lookupRetryTick, setLookupRetryTick] = useState(0)
  const [apiState, setApiState] = useState({ collegeId: '', status: 'loading', error: '', financeStatus: 'idle', financeError: '' })
  const [apiLookups, setApiLookups] = useState({ collegeId: '', categories: [], locations: [], summary: null })
  const cachedItemsRef = useRef([])
  const cachedLocationsRef = useRef([])

  const showNotice = (text, tone = 'success') => setNotice({ text, tone })
  const setData = updater => setCollegeData(current => {
    const next = typeof updater === 'function' ? updater(current[collegeId] || initialData()) : updater
    const stored = loadInventory(collegeId)
    const persistPatch = Object.fromEntries(
      Object.entries(next).filter(([, value]) => Array.isArray(value) && value.some(row => row?.isDemo))
        .map(([key, value]) => [key, value.filter(row => row?.isDemo)])
    )
    try { saveInventory(collegeId, { ...stored, ...persistPatch }) } catch { showNotice('Browser storage is unavailable; local preview changes may not persist.', 'error') }
    return { ...current, [collegeId]: next }
  })

  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!collegeId || collegeId === 'unselected') return undefined
    const loaded = loadedKeysRef.current
    const toFetch = needed.filter(key => {
      if (key === 'requests' && includeRequestLines && !loaded.has('requests:lines')) return true
      return !loaded.has(key)
    })
    if (!toFetch.length) {
      setApiState(current => current.collegeId === collegeId && current.error ? { ...current, error: '' } : current)
      return undefined
    }

    let active = true
    setApiState(current => ({
      ...current,
      collegeId,
      status: toFetch.some(key => key !== 'finance') ? 'loading' : current.status,
      error: '',
      financeStatus: toFetch.includes('finance') ? 'loading' : current.financeStatus,
    }))

    const loadFinance = async () => {
      if (!toFetch.includes('finance')) return { skipped: true }
      const [expenseResult, staffResult] = await Promise.allSettled([
        inventoryApi.listFinancePages('expense-requests'),
        inventoryApi.listFinancePages('staff-requests'),
      ])
      if (!active) return null
      const expenseOk = expenseResult.status === 'fulfilled'
      const staffOk = staffResult.status === 'fulfilled'
      const expenseError = !expenseOk ? expenseResult.reason : null
      const staffError = !staffOk ? staffResult.reason : null
      const denied = expenseError?.status === 403 || staffError?.status === 403
      if (expenseOk && staffOk) loaded.add('finance')
      return {
        skipped: false,
        status: expenseOk && staffOk ? 'connected' : denied ? 'forbidden' : 'unavailable',
        error: denied
          ? 'Fees module view permission is required to read live expense requests and staff claims from Accounts.'
          : (expenseError?.message || staffError?.message || ''),
        expenseRequests: expenseOk ? expenseResult.value.items.map(r => ({
          ...r,
          apiId: r.expenseRequestId,
          id: r.requestCode,
          vendor: r.vendorName || (r.vendorCode ? r.vendorCode : '—'),
          date: String(r.createdAt || '').slice(0, 10),
          status: formatStatusLabel(r.status),
        })) : [],
        staffFinanceRequests: staffOk ? staffResult.value.items.map(r => ({
          ...r,
          apiId: r.requestId,
          id: r.requestCode,
          requestType: formatStatusLabel(r.requestType),
          date: String(r.createdAt || '').slice(0, 10),
          status: formatStatusLabel(r.status),
        })) : [],
      }
    }

    const loadInvFinance = async () => {
      if (!toFetch.includes('invFinance')) return { skipped: true }
      const [invRes, payReqRes, payRes] = await Promise.allSettled([
        inventoryApi.pages('supplier-invoices'),
        inventoryApi.pages('payment-requests'),
        inventoryApi.pages('payments'),
      ])
      if (!active) return null
      const invOk = invRes.status === 'fulfilled'
      const payReqOk = payReqRes.status === 'fulfilled'
      const payOk = payRes.status === 'fulfilled'
      if (invOk && payReqOk && payOk) loaded.add('invFinance')
      const failures = [invRes, payReqRes, payRes].filter(r => r.status === 'rejected')
      return {
        skipped: false,
        error: failures[0]?.reason?.message || '',
        invoices: invOk ? invRes.value.map(r => ({
          ...r,
          apiId: r.invoiceId,
          id: r.invoiceNumber,
          po: r.orderNumber || (r.purchaseOrderId ? 'PO #' + r.purchaseOrderId : '—'),
          vendor: r.vendorName || (r.vendorId ? 'Vendor #' + r.vendorId : '—'),
          date: String(r.invoiceDate || '').slice(0, 10),
          total: Number(r.total || 0),
          paid: Number(r.paid || 0),
          balance: Number(r.balance ?? Math.max(0, Number(r.total || 0) - Number(r.paid || 0))),
          rawStatus: String(r.status || '').toUpperCase(),
          status: formatInvFinanceStatus(r.status),
          rejectionNotes: r.notes || '',
        })) : [],
        paymentRequests: payReqOk ? payReqRes.value.map(r => ({
          ...r,
          apiId: r.paymentRequestId,
          id: 'PAY-' + r.paymentRequestId,
          invoice: r.invoiceNumber || (r.invoiceId ? 'INV #' + r.invoiceId : '—'),
          vendor: r.vendorName || '—',
          requestedBy: r.createdBy ? 'User #' + r.createdBy : 'Accounts Office',
          date: String(r.paymentDate || '').slice(0, 10),
          amount: Number(r.amount || 0),
          method: r.method || '—',
          reference: r.reference || '—',
          rawStatus: String(r.status || '').toUpperCase(),
          status: formatInvFinanceStatus(r.status),
          rejectionNotes: r.notes || '',
        })) : [],
        payments: payOk ? payRes.value.map(r => ({
          ...r,
          apiId: r.paymentId || r.paymentRequestId,
          id: 'PAY-' + (r.paymentId || r.paymentRequestId),
          invoice: r.invoiceNumber || (r.invoiceId ? 'INV #' + r.invoiceId : '—'),
          vendor: r.vendorName || '—',
          date: String(r.paymentDate || '').slice(0, 10),
          amount: Number(r.amount || 0),
          method: r.method || '—',
          reference: r.reference || '—',
        })) : [],
      }
    }

    const fetchItems = toFetch.includes('items')
    const fetchCategories = toFetch.includes('categories')
    const fetchLocations = toFetch.includes('locations')
    const fetchMovements = toFetch.includes('movements')
    const fetchSummary = toFetch.includes('summary')
    const opsNeeded = toFetch.filter(key => !['finance', 'invFinance', 'items', 'categories', 'locations', 'movements', 'summary'].includes(key))

    Promise.all([
      Promise.allSettled([
        fetchItems ? inventoryApi.listItems() : null,
        fetchCategories ? inventoryApi.listCategories() : null,
        fetchLocations ? inventoryApi.listLocations() : null,
        fetchMovements ? inventoryApi.listMovements() : null,
        fetchSummary ? inventoryApi.dashboardSummary() : null,
      ]),
      loadFinance(),
      loadInvFinance(),
    ]).then(async ([[itemsResult, categoriesResult, locationsResult, movementsResult, summaryResult], financeResult, invFinanceResult]) => {
      if (!active) return
      const itemsOk = !fetchItems || itemsResult.status === 'fulfilled'
      const categoriesOk = !fetchCategories || categoriesResult.status === 'fulfilled'
      const locationsOk = !fetchLocations || locationsResult.status === 'fulfilled'
      const movementsOk = !fetchMovements || movementsResult.status === 'fulfilled'
      const summaryOk = !fetchSummary || summaryResult.status === 'fulfilled'

      if (fetchItems && itemsResult.status === 'fulfilled') {
        cachedItemsRef.current = itemsResult.value
        loaded.add('items')
      }
      if (fetchCategories && categoriesResult.status === 'fulfilled') loaded.add('categories')
      if (fetchLocations && locationsResult.status === 'fulfilled') {
        cachedLocationsRef.current = locationsResult.value
        loaded.add('locations')
      }
      if (fetchMovements && movementsResult.status === 'fulfilled') loaded.add('movements')
      if (fetchSummary && summaryResult.status === 'fulfilled') loaded.add('summary')

      const items = cachedItemsRef.current
      const locations = cachedLocationsRef.current
      const operations = opsNeeded.length
        ? await loadOperations(items, includeRequestLines && opsNeeded.includes('requests'), () => active, opsNeeded)
        : { data: emptyOperations, failures: [] }
      if (!active) return

      for (const key of opsNeeded) {
        const failed = operations.failures.some(msg => msg.startsWith({
          vendors: 'vendors ', assets: 'assets ', assignments: 'asset-assignments ',
          returnRequests: 'return-requests ', maintenance: 'maintenance-requests ',
          requests: 'purchase-requests ', orders: 'purchase-orders ', receipts: 'goods-receipts ',
        }[key] || key))
        if (!failed) {
          loaded.add(key)
          if (key === 'requests' && includeRequestLines) loaded.add('requests:lines')
        }
      }

      const demo = loadInventory(collegeId)
      const stockRows = items.filter(row => row.recordKind !== 'asset')
      const stockCatalog = items.length ? [] : demo.items.map((row, index) => ({
        ...row, apiId: undefined, recordKind: 'consumable', active: row.active !== false,
        minimum: row.minimum, stock: row.stock, isDemo: true, demoIndex: index,
      }))
      const demoCatalog = [...stockCatalog, ...demo.assets.map(row => ({
        id: row.id, name: row.name, category: row.category, subcategory: row.serial,
        unit: 'piece', active: true, recordKind: 'asset', isDemo: true,
      }))]

      setCollegeData(current => {
        const prev = current[collegeId] || initialData(collegeId)
        const next = { ...prev }
        if (fetchItems) {
          next.catalog = items.length ? items : demoCatalog
          next.items = stockRows.length ? stockRows : stockCatalog
        }
        if (fetchMovements && movementsResult.status === 'fulfilled') {
          next.movements = movementsResult.value.length ? labelMovements(movementsResult.value, locations, items) : (items.length ? [] : demo.movements)
        }
        for (const key of ['vendors', 'assets', 'assignments', 'returnRequests', 'maintenance', 'requests', 'orders', 'receipts']) {
          if (opsNeeded.includes(key)) {
            const liveRows = operations.data[key] || []
            next[key] = liveRows.length ? liveRows : (key === 'returnRequests' ? [] : (demo[key] || []).map(row => ({ ...row, isDemo: true })))
          }
        }
        if (financeResult && !financeResult.skipped) {
          next.expenseRequests = financeResult.expenseRequests
          next.staffFinanceRequests = financeResult.staffFinanceRequests
        }
        if (invFinanceResult && !invFinanceResult.skipped) {
          next.invoices = invFinanceResult.invoices
          next.paymentRequests = invFinanceResult.paymentRequests
          next.payments = invFinanceResult.payments
        }
        return { ...current, [collegeId]: next }
      })

      const failures = [itemsResult, categoriesResult, locationsResult, movementsResult, summaryResult].filter(result => result.status === 'rejected')
      if (invFinanceResult && !invFinanceResult.skipped && invFinanceResult.error) failures.push({ reason: { message: 'Inventory finance — ' + invFinanceResult.error } })
      for (const message of operations.failures) failures.push({ reason: { message } })
      const firstError = failures[0]?.reason?.message || 'Some Inventory API data could not be loaded.'
      setApiState(current => ({
        collegeId,
        requestsUnavailable: operations.failures.some(message => message.startsWith('purchase-requests ')),
        status: !failures.length && itemsOk && movementsOk && categoriesOk && locationsOk && summaryOk ? 'connected' : 'partial',
        error: failures.length ? firstError : '',
        financeStatus: financeResult && !financeResult.skipped ? financeResult.status : current.financeStatus,
        financeError: financeResult && !financeResult.skipped ? financeResult.error : current.financeError,
      }))
      setApiLookups(current => ({
        collegeId,
        categories: fetchCategories && categoriesResult.status === 'fulfilled' ? categoriesResult.value : (current.collegeId === collegeId ? current.categories : []),
        locations: fetchLocations && locationsResult.status === 'fulfilled' ? locationsResult.value : (current.collegeId === collegeId ? current.locations : []),
        summary: fetchSummary && summaryResult.status === 'fulfilled' ? summaryResult.value : (current.collegeId === collegeId ? current.summary : null),
      }))
      if (!itemsOk && fetchItems) showNotice(`Inventory API could not load stock records: ${firstError}`, 'error')
      else if (failures.length) showNotice(`Some Inventory data could not be loaded: ${firstError}`, 'error')
    }).catch(error => {
      if (active) setApiState(current => ({ ...current, collegeId, status: 'unavailable', error: error?.message || 'Inventory API could not be reached.' }))
    })
    return () => { active = false }
  }, [collegeId, revision, includeRequestLines, needed])

  const needsDirectory = dialog?.kind === 'assignment' || dialog?.kind === 'asset' || dialog?.kind === 'issue'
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
  }, [collegeId, needsDirectory, lookupRetryTick])

  useEffect(() => {
    if (!needsDirectory || !collegeId || collegeId === 'unselected' || departmentOptions.length > 0) return undefined
    setFallbackDepartments({ collegeId, loading: true, error: '', rows: [] })
    let active = true
    import('../../services/academicService.js').then(({ academicService }) => academicService.getDepartments(false)).then(rows => {
      if (!active) return
      const mapped = (Array.isArray(rows) ? rows : [])
        .filter(row => isRecordActive(row) && (!row.collegeId || String(row.collegeId) === String(collegeId)))
        .map(row => ({ id: row.departmentId ?? row.id, name: row.name || row.departmentName || row.title, collegeId: row.collegeId }))
        .filter(row => row.id && row.name)
      setFallbackDepartments({ collegeId, loading: false, error: '', rows: mapped })
    }).catch(error => {
      if (active) setFallbackDepartments({ collegeId, loading: false, error: error?.message || 'Departments could not be loaded.', rows: [] })
    })
    return () => { active = false }
  }, [collegeId, needsDirectory, departmentOptions.length, lookupRetryTick])

  const section = NAV.find(item => item.id === pageKey) || NAV[0]
  const currentApiStatus = !collegeId || collegeId === 'unselected' ? 'unavailable' : apiState.collegeId === collegeId ? apiState.status : 'loading'
  const isLoading = currentApiStatus === 'loading'
  const currentApiError = apiState.collegeId === collegeId ? apiState.error : (collegeId === 'unselected' ? 'Select a college to load Inventory records.' : '')
  const financeStatus = apiState.collegeId === collegeId ? apiState.financeStatus : 'idle'
  const financeError = apiState.collegeId === collegeId ? apiState.financeError : ''

  const totals = useMemo(() => {
    const local = inventoryTotals(data)
    const pendingReturns = (data.returnRequests || []).filter(row => row.status === 'Pending').length
    const openMaintenance = (data.maintenance || []).filter(row => !['Resolved', 'Cancelled'].includes(row.status)).length
    const expenseCount = (data.expenseRequests || []).length
    const expenseTotal = (data.expenseRequests || []).reduce((sum, row) => sum + Number(row.amount || 0), 0)
    const staffClaimCount = (data.staffFinanceRequests || []).length
    const pendingInvoices = (data.invoices || []).filter(row => (row.rawStatus || '').toUpperCase() === 'PENDING').length
    const pendingPaymentRequests = (data.paymentRequests || []).filter(row => (row.rawStatus || '').toUpperCase() === 'PENDING').length
    return {
      ...local,
      pendingInvoices,
      pendingPaymentRequests,
      totalInventory: local.itemCount + local.assetCount,
      pendingReturns,
      openMaintenance,
      pendingApprovals: local.pendingRequests + pendingReturns + openMaintenance,
      expenseCount,
      expenseTotal,
      staffClaimCount,
    }
  }, [data])

  const effectiveDepartments = departmentOptions.length > 0
    ? departmentOptions
    : (fallbackDepartments.collegeId === collegeId ? fallbackDepartments.rows : [])
  const formData = {
    ...data,
    apiConnected: currentApiStatus === 'connected',
    categories: apiLookups.collegeId === collegeId ? apiLookups.categories : [],
    locations: apiLookups.collegeId === collegeId ? apiLookups.locations : [],
    departments: effectiveDepartments,
    departmentsLoading: !effectiveDepartments.length && fallbackDepartments.loading,
    departmentsError: !effectiveDepartments.length ? fallbackDepartments.error : '',
    employees: employeeDirectory.collegeId === collegeId ? employeeDirectory.rows : [],
    directoryLoading: employeeDirectory.loading || (Boolean(collegeId && collegeId !== 'unselected') && employeeDirectory.collegeId !== collegeId),
    directoryError: employeeDirectory.error || (collegeId === 'unselected' ? 'Select a college to load its employee directory.' : ''),
  }

  const labeledMovements = useMemo(() => {
    const locations = apiLookups.collegeId === collegeId ? apiLookups.locations : []
    return labelMovements(data.movements, locations, data.catalog)
  }, [data.movements, data.catalog, apiLookups, collegeId])
  const recentData = useMemo(() => [...labeledMovements].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5), [labeledMovements])
  const departmentAllocation = useMemo(() => data.assets.filter(asset => asset.status === 'Assigned').reduce((acc, asset) => {
    const dept = asset.department || 'Unspecified department'
    acc[dept] = (acc[dept] || 0) + 1
    return acc
  }, {}), [data.assets])

  const openDetail = async (type, row) => {
    if (type === 'item') {
      if (row.isDemo) {
        setDetail({ title: `${row.id} · ${row.name}`, fields: [['Category', row.category], ['In stock', `${row.stock} ${row.unit}`], ['Reorder level', `${row.minimum} ${row.unit}`], ['Status', row.active ? 'Active' : 'Inactive']], noteLabel: 'Source', note: 'Sample demo item — no live warehouse balances.' })
        return
      }
      setDetail({ title: `${row.id} · ${row.name}`, loading: true })
      try {
        const info = await inventoryApi.getItem(row.apiId || row.id)
        setDetail({
          title: `${info.id} · ${info.name}`,
          fields: [
            ['Category', info.category],
            ['Unit', info.unit],
            ['Total in stock', `${info.stock} ${info.unit}`],
            ['Reorder level', `${info.minimum} ${info.unit}`],
            ['Description', info.subcategory || '—'],
            ['Status', info.active ? 'Active' : 'Inactive'],
          ],
          tables: [
            {
              title: 'Stock balances by location',
              columns: [['locationName', 'Location'], ['quantity', 'Quantity']],
              rows: (info.locations || []).map(loc => ({ ...loc, quantity: `${loc.quantity} ${info.unit}` })),
              empty: 'No stock stored at any location yet.',
            },
            {
              title: 'Recent movements',
              columns: [['date', 'Date'], ['type', 'Type'], ['quantity', 'Qty'], ['reference', 'Reference']],
              rows: (info.recentMovements || []).map(m => ({
                id: m.movementId,
                date: shortDate(m.createdAtUtc),
                type: formatStatusLabel(m.movementType),
                quantity: `${m.quantity} ${info.unit}`,
                reference: m.referenceNumber || '—',
              })),
              empty: 'No movements recorded yet.',
            },
          ],
        })
      } catch (err) {
        setDetail({ title: `${row.id} · ${row.name}`, error: err.message || 'Could not load item details.' })
      }
      return
    }
    if (type === 'vendor') {
      setDetail({
        title: `${row.id} · ${row.name}`,
        fields: [
          ['Vendor code', row.id || '—'],
          ['Contact person', row.contact || '—'],
          ['Phone', row.phone || '—'],
          ['Email', row.email || '—'],
          ['GSTIN', row.gstin || '—'],
          ['Status', row.active ? 'Active' : 'Inactive'],
        ],
      })
      return
    }
    if (type === 'asset') {
      setDetail({
        title: `${row.id} · ${row.name || 'Fixed asset'}`,
        fields: [
          ['Serial number', row.serial || '—'],
          ['Department', row.department || '—'],
          ['Location', row.location || '—'],
          ['Condition', row.condition || '—'],
          ['Warranty until', shortDate(row.warranty)],
          ['Status', row.status || '—'],
        ],
      })
      return
    }
    if (type === 'maintenance') {
      const originValue = [row.department, row.location].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(' · ') || '—'
      const requesterValue = row.reportedBy
        ? `${row.reportedBy}${row.reportedByRole ? ` (${row.reportedByRole})` : ''}`
        : '—'
      setDetail({
        title: `${row.id} · Maintenance work order`,
        fields: [
          ['Asset ID', row.asset || '—'],
          ['Equipment', row.itemName || '—'],
          ['Department / location', originValue],
          ['Requested by', requesterValue],
          ['Source', row.source === 'EMPLOYEE' ? 'Staff / Dept request' : row.source === 'ADMIN' ? 'Admin entry' : '—'],
          ['Priority', row.priority ? formatStatusLabel(String(row.priority)) : '—'],
          ['Reported', shortDate(row.reported)],
          ['Service provider', row.assignedTo || '—'],
          ['Final cost', row.cost != null ? INR_EXACT.format(row.cost) : '—'],
          ['Status', row.status || '—'],
        ],
        noteLabel: 'Issue / description',
        note: row.description || row.title,
      })
      return
    }
    if (type === 'invoice') {
      setDetail({ title: `${row.id} · Supplier invoice`, loading: true })
      try {
        const res = await inventoryApi.operation(`supplier-invoices/${row.apiId}`)
        const inv = res.invoice || row
        const grnIds = Array.isArray(res.goodsReceiptIds) ? res.goodsReceiptIds : []
        const payments = Array.isArray(res.payments) ? res.payments : []
        setDetail({
          title: `${inv.invoiceNumber || row.id} · Supplier invoice`,
          fields: [
            ['Purchase order', inv.orderNumber || row.po || '—'],
            ['Vendor', inv.vendorName || row.vendor || '—'],
            ['Invoice date', shortDate(inv.invoiceDate || row.date)],
            ['Invoice total', INR_EXACT.format(inv.total ?? row.total ?? 0)],
            ['Paid', INR_EXACT.format(inv.paid ?? row.paid ?? 0)],
            ['Balance', INR_EXACT.format(inv.balance ?? Math.max(0, Number(inv.total || 0) - Number(inv.paid || 0)))],
            ['Linked GRN IDs', grnIds.length ? grnIds.map(id => `#${id}`).join(', ') : '—'],
            ['Status', formatInvFinanceStatus(inv.status || row.status)],
          ],
          noteLabel: inv.notes || row.rejectionNotes ? 'Admin decision notes' : 'Workflow',
          note: inv.notes || row.rejectionNotes || 'PO-linked supplier invoice submitted by Accounts. Verify here to unlock payment recording.',
          tables: payments.length ? [{
            title: 'Payment requests & history',
            columns: [['id', 'Payment'], ['date', 'Date'], ['method', 'Method'], ['reference', 'Reference'], ['amount', 'Amount'], ['status', 'Status']],
            rows: payments.map(p => ({
              id: 'PAY-' + p.paymentRequestId,
              date: shortDate(p.paymentDate),
              method: p.method || '—',
              reference: p.reference || '—',
              amount: INR_EXACT.format(p.amount || 0),
              status: formatInvFinanceStatus(p.status),
            })),
          }] : undefined,
        })
      } catch (err) {
        setDetail({ title: `${row.id} · Supplier invoice`, error: err.message || 'Could not load supplier invoice details.' })
      }
      return
    }
    if (type === 'request') {
      if (row.isDemo) {
        setDetail({
          title: `${row.id} · Purchase Request`,
          fields: [['Department', row.department], ['Requested by', row.requestedBy], ['Date', shortDate(row.date)], ['Status', row.status]],
          noteLabel: 'Purpose',
          note: row.purpose,
          tables: [{ title: 'Requested line items', columns: [['item', 'Item'], ['qty', 'Quantity'], ['price', 'Unit price'], ['total', 'Line total']], rows: (row.lines || []).map((l, i) => ({ id: i, item: l.item, qty: l.qty, price: INR.format(l.price), total: INR.format(l.qty * l.price) })) }],
        })
        return
      }
      setDetail({ title: `${row.id} · Purchase Request`, loading: true })
      try {
        const res = await inventoryApi.operation('purchase-requests/' + row.apiId)
        const req = res.request || row
        const names = new Map(data.catalog.map(i => [Number(i.apiId), i.name]))
        setDetail({
          title: `${req.requestNumber || row.id} · Purchase Request`,
          fields: [
            ['Department', req.department || row.department],
            ['Requested by', req.requestedByName || row.requestedBy || '—'],
            ['Requested date', shortDate(req.requestedAtUtc || row.date)],
            ['Status', formatStatusLabel(req.status)],
            ['Decision notes', req.decisionNotes || '—'],
          ],
          noteLabel: 'Purpose',
          note: req.purpose || row.purpose,
          tables: [{
            title: 'Requested line items',
            columns: [['item', 'Item'], ['qty', 'Qty'], ['price', 'Unit price'], ['total', 'Line total']],
            rows: (res.lines || []).map((l, i) => ({
              id: i,
              item: names.get(Number(l.itemId)) || `Item #${l.itemId}`,
              qty: l.quantity,
              price: INR_EXACT.format(l.unitPrice || 0),
              total: INR_EXACT.format(Number(l.quantity || 0) * Number(l.unitPrice || 0)),
            })),
          }],
        })
      } catch (err) {
        setDetail({ title: `${row.id} · Purchase Request`, error: err.message || 'Could not load purchase request details.' })
      }
      return
    }
    if (type === 'order') {
      if (row.isDemo) {
        setDetail({
          title: `${row.id} · Purchase Order`,
          fields: [['Purchase request', row.request || '—'], ['Vendor', row.vendor], ['Expected', shortDate(row.expected)], ['Status', row.status], ['Order total', INR.format(row.amount || 0)], ['GRN', row.received || '—']],
          tables: [{ title: 'Order line items', columns: [['item', 'Item'], ['qty', 'Ordered'], ['price', 'Unit price'], ['receivedQty', 'Accepted'], ['damagedQty', 'Damaged']], rows: (row.lines || []).map((l, i) => ({ id: i, ...l, price: l.price != null ? INR_EXACT.format(l.price) : '—' })) }],
        })
        return
      }
      setDetail({ title: `${row.id} · Purchase Order`, loading: true })
      try {
        const res = await inventoryApi.operation('purchase-orders/' + row.apiId)
        const ord = res.order || row
        const names = new Map(data.catalog.map(i => [Number(i.apiId), i.name]))
        setDetail({
          title: `${ord.orderNumber || row.id} · Purchase Order`,
          fields: [
            ['Purchase request', ord.requestNumber || row.request || '—'],
            ['Vendor', row.vendor],
            ['Order date', shortDate(ord.createdAtUtc || row.date)],
            ['Expected date', shortDate(ord.expectedDate || row.expected)],
            ['Subtotal', INR_EXACT.format(ord.subtotal || 0)],
            [`GST (${ord.gstRate ?? row.gstRate ?? 0}%)`, INR_EXACT.format(Number(ord.totalAmount || 0) - Number(ord.subtotal || 0))],
            ['Total amount', INR_EXACT.format(ord.totalAmount || 0)],
            ['Status', formatStatusLabel(ord.status)],
          ],
          tables: [{
            title: 'Order line items & delivery progress',
            columns: [['item', 'Item'], ['qty', 'Ordered'], ['price', 'Unit price'], ['received', 'Accepted'], ['damaged', 'Damaged'], ['remaining', 'Remaining']],
            rows: (res.lines || []).map((l, i) => ({
              id: i,
              item: names.get(Number(l.itemId)) || `Item #${l.itemId}`,
              qty: l.quantity,
              price: INR_EXACT.format(l.unitPrice || 0),
              received: l.received,
              damaged: l.damaged,
              remaining: l.remaining,
            })),
          }],
        })
      } catch (err) {
        setDetail({ title: `${row.id} · Purchase Order`, error: err.message || 'Could not load purchase order details.' })
      }
      return
    }
    if (type === 'expense' || type === 'staffFinance') {
      const path = type === 'expense' ? `expense-requests/${row.apiId}` : `staff-requests/${row.apiId}`
      setDetail({ title: `${row.id} · ${type === 'expense' ? 'Expense Request' : 'Staff Claim / Advance'}`, loading: true })
      try {
        const res = await inventoryApi.getFinanceDetail(path)
        setDetail({
          title: `${res.requestCode || row.id} · ${type === 'expense' ? 'Expense Request' : formatStatusLabel(res.requestType)}`,
          fields: type === 'expense' ? [
            ['Category', res.category],
            ['Vendor', res.vendorName || res.vendorCode || '—'],
            ['Amount', INR_EXACT.format(res.amount || 0)],
            ['Status', formatStatusLabel(res.status)],
            ['Submitted', shortDate(res.createdAt)],
          ] : [
            ['Type', formatStatusLabel(res.requestType)],
            ['Requester', res.requesterName || '—'],
            ['Employee ID', res.requesterEmployeeId || '—'],
            ['Category', res.category],
            ['Amount', INR_EXACT.format(res.amount || 0)],
            ['Status', formatStatusLabel(res.status)],
            ['Submitted', shortDate(res.createdAt)],
          ],
          noteLabel: 'Description',
          note: res.description,
          tables: [
            {
              title: 'Supporting document references',
              columns: [['label', 'Label'], ['documentType', 'Type'], ['referenceCode', 'Reference']],
              rows: (res.supportingDocuments || []).map((doc, i) => ({ id: doc.documentMetadataId ?? i, label: doc.label, documentType: doc.documentType || '—', referenceCode: doc.referenceCode || '—' })),
              empty: 'No supporting document references attached.',
            },
            {
              title: 'Audit history',
              columns: [['date', 'Date'], ['action', 'Action'], ['toStatus', 'Status'], ['note', 'Note']],
              rows: (res.history || []).map((ev, i) => ({ id: ev.historyId ?? i, date: shortDate(ev.createdAt), action: formatStatusLabel(ev.action), toStatus: formatStatusLabel(ev.toStatus), note: ev.note || '—' })),
              empty: 'No history events recorded.',
            },
          ],
        })
      } catch (err) {
        setDetail({ title: `${row.id}`, error: err.message || 'Could not load finance request details.' })
      }
    }
  }

  const saveRecord = async form => {
    const { kind, original } = dialog
    const editing = ['reject', 'rejectInvoice', 'rejectPayment', 'maintenanceStart', 'maintenanceResult', 'maintenanceCancel', 'assetReturn'].includes(kind) || (original && ['item', 'asset', 'vendor'].includes(kind))
    if (!(editing ? canEdit : canCreate)) return 'You do not have permission to save this record.'
    const normalized = { ...form }
    if (collegeId === 'unselected') return 'Select a college first.'

    if (kind === 'rejectInvoice' && original) {
      try {
        await inventoryApi.operation(`supplier-invoices/${original.apiId}/decision`, 'PATCH', { decision: 'REJECT', notes: String(form.notes || '').trim() })
        showNotice(`${original.id} rejected and sent back to Accounts.`)
        setDialog(null)
        refreshInventoryCore()
        return undefined
      } catch (err) {
        return err?.message || 'Could not reject supplier invoice.'
      }
    }
    if (kind === 'rejectPayment' && original) {
      try {
        await inventoryApi.operation(`payment-requests/${original.apiId}/decision`, 'PATCH', { decision: 'REJECT', notes: String(form.notes || '').trim() })
        showNotice(`${original.id} rejected and sent back to Accounts.`)
        setDialog(null)
        refreshInventoryCore()
        return undefined
      } catch (err) {
        return err?.message || 'Could not reject payment request.'
      }
    }
    if (original?.isDemo && kind === 'purchaseOrder') {
      const vendor = data.vendors.find(row => String(row.apiId ?? row.name) === String(form.vendorId))
      if (!vendor) return 'Choose a supplier.'
      const request = original
      const subtotal = Number(request.amount || request.lines?.reduce((sum, line) => sum + Number(line.qty) * Number(line.price), 0) || 0)
      const gstRate = Number(form.gstRate || 0)
      const order = {
        id: form.orderNumber, request: request.id, vendor: vendor.name,
        date: new Date().toISOString().slice(0, 10), expected: form.expected || '',
        status: 'Ordered', received: '', amount: Math.round(subtotal * (1 + gstRate / 100)),
        gstRate, gstAmount: Math.round(subtotal * gstRate / 100),
        lines: request.lines.map(line => ({ ...line, unit: data.items.find(item => item.name === line.item)?.unit || 'piece', receivedQty: 0, damagedQty: 0 })),
        isDemo: true,
      }
      setData(current => ({ ...current, requests: current.requests.map(row => row.id === request.id ? { ...row, status: 'Ordered' } : row), orders: [order, ...current.orders] }))
      showNotice(`${order.id} created from ${request.id}.`)
      setDialog(null)
      return
    }
    if (original?.isDemo && kind === 'receipt') {
      const accepted = form.lines.reduce((sum, line) => sum + Number(line.qty || 0), 0)
      const damaged = form.lines.reduce((sum, line) => sum + Number(line.damagedQty || 0), 0)
      if (!(accepted + damaged > 0)) return 'Enter the delivered quantities.'
      const receivedLines = original.lines.map((line, index) => ({ ...line, receivedQty: Number(line.receivedQty || 0) + Number(form.lines[index]?.qty || 0), damagedQty: Number(line.damagedQty || 0) + Number(form.lines[index]?.damagedQty || 0) }))
      const complete = receivedLines.every(line => Number(line.receivedQty) + Number(line.damagedQty) >= Number(line.qty))
      const receipt = { id: form.reference, referenceNumber: form.reference, purchaseOrder: original.id, location: data.locations.find(row => String(row.id) === String(form.locationId))?.name || 'Central Store', date: new Date().toISOString().slice(0, 10), isDemo: true }
      setData(current => ({
        ...current,
        orders: current.orders.map(row => row.id === original.id ? { ...row, lines: receivedLines, status: complete ? 'Received' : 'Partially received', received: receipt.id } : row),
        receipts: [receipt, ...current.receipts],
        movements: [...form.lines.filter(line => Number(line.qty) > 0).map(line => ({ id: `MOV-${Date.now()}-${line.item}`, date: receipt.date, item: line.item, type: 'Receipt', qty: Number(line.qty), reference: receipt.id, department: receipt.location, isDemo: true })), ...current.movements],
      }))
      showNotice(`${receipt.id} saved. Stock received into ${receipt.location}.`)
      setDialog(null)
      return
    }
    if (original?.isDemo && kind === 'maintenanceStart') {
      setData(current => ({ ...current, maintenance: current.maintenance.map(row => row.id === original.id ? { ...row, status: 'In progress', assignedTo: form.provider || row.assignedTo } : row) }))
      showNotice(`${original.id} moved to In progress.`)
      setDialog(null)
      return
    }
    if (original?.isDemo && kind === 'maintenanceResult') {
      setData(current => ({ ...current, maintenance: current.maintenance.map(row => row.id === original.id ? { ...row, status: 'Resolved', assignedTo: form.provider, cost: Number(form.cost || 0), resolution: form.resolution } : row) }))
      showNotice(`${original.id} marked resolved.`)
      setDialog(null)
      return
    }
    if (original?.isDemo && kind === 'maintenanceCancel') {
      setData(current => ({ ...current, maintenance: current.maintenance.map(row => row.id === original.id ? { ...row, status: 'Cancelled', resolution: form.resolution } : row) }))
      showNotice(`${original.id} cancelled.`)
      setDialog(null)
      return
    }
    if (original?.isDemo && kind === 'reject') {
      setData(current => ({ ...current, requests: current.requests.map(row => row.id === original.id ? { ...row, status: 'Rejected', decisionNotes: form.notes } : row) }))
      showNotice(`${original.id} rejected.`)
      setDialog(null)
      return
    }
    if (original?.isDemo && kind === 'assetReturn') {
      setData(current => ({
        ...current,
        assignments: current.assignments.map(row => row.id === original.id ? { ...row, status: 'Returned', returnCondition: form.condition, returnNotes: form.returnNotes, returned: new Date().toISOString().slice(0, 10) } : row),
        assets: current.assets.map(row => row.id === original.asset ? { ...row, status: 'In store', condition: form.condition } : row),
      }))
      showNotice(`${original.asset} return recorded.`)
      setDialog(null)
      return
    }
    if (original?.isDemo && ['vendor', 'asset', 'assignment'].includes(kind)) {
      return 'This is sample demo data. Create live records through the API to modify them.'
    }

    if (!['category', 'location', 'item', 'catalog', 'issue', 'stockReceipt'].includes(kind)) {
      try {
        await saveOperation(kind, form, original, formData)
        setDialog(null)
        refreshInventoryCore()
        showNotice('Saved to Inventory.')
      } catch (error) {
        return error.message || 'Inventory could not save this record.'
      }
      return
    }

    if (kind === 'item') {
      for (const key of ['stock', 'minimum']) normalized[key] = Number(form[key] || 0)
      normalized.active = original ? original.active !== false : true
    }

    const key = { item: 'items', asset: 'assets', vendor: 'vendors' }[kind]
    if (key && data[key].some(row => String(row.id).toLowerCase() === String(normalized.id).toLowerCase() && row.id !== original?.id && !row.isDemo)) {
      return `A ${kind} with this record code already exists.`
    }

    if (kind === 'category' || kind === 'location') {
      const payload = { code: String(normalized.code || '').trim(), name: String(normalized.name || '').trim() }
      try {
        if (kind === 'category') await inventoryApi.createCategory(payload)
        else await inventoryApi.createLocation(payload)
        refreshInventoryCore()
        setDialog(null)
        showNotice(`${kind === 'category' ? 'Inventory category' : 'Stock location'} added.`)
      } catch (error) { return `Could not add the ${kind}: ${error?.message || 'Inventory API request failed.'}` }
      return
    }

    if (kind === 'item' || kind === 'catalog') {
      const categories = apiLookups.collegeId === collegeId ? apiLookups.categories : []
      const category = categories.find(row => String(row.id) === String(normalized.categoryId))
      const locations = apiLookups.collegeId === collegeId ? apiLookups.locations : []
      const openingLocation = locations.find(row => String(row.id) === String(normalized.locationId))
      if (!category?.id) return 'Choose a category that exists before saving this item.'
      if (!original && Number(normalized.stock) > 0 && !openingLocation?.id) return 'Choose an active stock location before recording opening stock.'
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
        showNotice(`Item ${original ? 'updated' : 'created'} successfully.`)
      } catch (error) {
        if (itemCreated) {
          refreshInventoryCore()
          setDialog(null)
          showNotice('Item created. Check the balance before receiving more stock. ' + (error.message || ''), 'error')
          return
        }
        return error.message || 'Could not save the item.'
      }
      return
    }

    if (kind === 'issue' || kind === 'stockReceipt') {
      const item = data.items.find(row => row.active && String(row.apiId) === normalized.item)
      const qty = Number(normalized.qty)
      if (!item) return 'Choose an active live stock item.'
      if (!Number.isFinite(qty) || qty <= 0 || (kind === 'issue' && qty > Number(item.stock))) {
        return kind === 'issue' ? `Enter a positive quantity up to ${item.stock} ${item.unit}.` : 'Enter a positive quantity greater than zero.'
      }
      const locations = apiLookups.collegeId === collegeId ? apiLookups.locations : []
      const targetLocation = locations.find(row => String(row.id) === normalized.locationId)
      const source = locations.find(row => String(row.id) === normalized.sourceId)
      if (!targetLocation || (kind === 'issue' && (!source || source.id === targetLocation.id))) return 'Choose valid, distinct locations.'
      const isIssue = kind === 'issue'
      const recipient = isIssue && normalized.person
        ? (formData.employees || []).find(emp => String(emp.employeeProfileId) === String(normalized.person))
        : null
      const recipientLabel = recipient ? `${recipient.fullName}${recipient.designation ? ` · ${recipient.designation}` : ''}` : ''
      const noteText = String(normalized.remarks || '').trim()
      const combinedRemarks = [recipientLabel, noteText].filter(Boolean).join(' — ')
      try {
        await inventoryApi.createMovement({
          requestId: normalized.requestId, itemId: Number(item.apiId),
          movementType: isIssue ? 'TRANSFER' : 'RECEIVE', quantity: qty,
          fromLocationId: isIssue ? Number(source.id) : null, toLocationId: Number(targetLocation.id),
          referenceNumber: normalized.reference, remarks: combinedRemarks,
        })
        refreshInventoryCore()
        setDialog(null)
        showNotice(`${qty} ${item.unit} of ${item.name} ${isIssue ? `issued to ${targetLocation.name}${recipientLabel ? ` (${recipient.fullName})` : ''}` : 'received'}.`)
        return
      } catch (error) {
        return `Could not record the stock movement: ${error?.message || 'Inventory API request failed.'}`
      }
    }
    return 'Unsupported action.'
  }

  const editRecord = (kind, row) => setDialog({ kind, original: row })
  const createRecord = kind => {
    const year = new Date().getFullYear()
    const prefix = { catalog: 'CATALOG', item: 'ITM', asset: `AST-${year}`, vendor: 'VEN', assignment: 'ASN' }[kind]
    if (kind === 'category' || kind === 'location') {
      setDialog({ kind, initial: { code: `${kind === 'category' ? 'CAT' : 'LOC'}-${Date.now().toString().slice(-6)}`, name: '' } })
      return
    }
    if (kind === 'issue' || kind === 'stockReceipt') {
      const locations = apiLookups.collegeId === collegeId ? apiLookups.locations : []
      const centralStore = locations.find(row => /central store/i.test(row.name))
      setDialog({ kind, initial: { qty: '1', requestId: requestUuid(), locationId: kind === 'stockReceipt' ? (centralStore?.id || locations[0]?.id || '') : '', reference: `${kind === 'stockReceipt' ? 'RCV' : 'ISS'}-${Date.now().toString().slice(-6)}` } })
      return
    }
    const list = data[{ catalog: 'catalog', item: 'items', asset: 'assets', vendor: 'vendors', assignment: 'assignments' }[kind]] || []
    const next = String(list.length + 1).padStart(3, '0')
    setDialog({
      kind,
      initial: {
        id: `${prefix}-${next}`,
        unit: kind === 'catalog' ? 'piece' : kind === 'item' ? 'piece' : undefined,
        quantity: kind === 'asset' ? '1' : undefined,
        stock: '0',
        minimum: '0',
        locationId: (apiLookups.collegeId === collegeId ? apiLookups.locations.find(row => /central store/i.test(row.name))?.id : '') || '',
        condition: 'Good',
        department: '',
      },
    })
  }

  const changeStatus = async (path, body, msg = 'Status updated.') => {
    try {
      await inventoryApi.operation(path, 'PATCH', body)
      refreshInventoryCore()
      showNotice(msg)
    } catch (error) { showNotice(error.message || 'Status update failed.', 'error') }
  }

  const handleRequest = request => {
    if (request.status === 'Pending approval' && request.isDemo) {
      setData(current => ({ ...current, requests: current.requests.map(row => row.id === request.id ? { ...row, status: 'Approved' } : row) }))
      showNotice(`${request.id} approved. You can now create a purchase order.`)
      return
    }
    if (request.status === 'Pending approval') return changeStatus('purchase-requests/' + request.apiId + '/decision', { status: 'APPROVED' }, `${request.id} approved.`)
    if (request.status === 'Approved') setDialog({ kind: 'purchaseOrder', original: request, initial: { orderNumber: 'PO-' + request.id, gstRate: '18' } })
  }

  const receiveOrder = async order => {
    if (order.isDemo) {
      const lines = (order.lines || []).map(line => ({ ...line, qty: '', damagedQty: '0', remaining: Math.max(0, Number(line.qty) - Number(line.receivedQty || 0) - Number(line.damagedQty || 0)) })).filter(line => line.remaining > 0)
      if (!lines.length) return showNotice('No remaining items to receive.')
      const locations = apiLookups.collegeId === collegeId ? apiLookups.locations : []
      const location = locations.find(row => /central store/i.test(row.name)) || locations[0]
      setDialog({ kind: 'receipt', original: order, initial: { reference: `GRN-${Date.now()}`, requestId: requestUuid(), locationId: location?.id || '', lines } })
      return
    }
    try {
      const lines = await orderLines(order, data.catalog)
      if (!lines.length) return showNotice('No remaining items to receive.')
      const locations = apiLookups.collegeId === collegeId ? apiLookups.locations : []
      const location = locations.find(row => /central store/i.test(row.name)) || locations[0]
      setDialog({ kind: 'receipt', original: order, initial: { reference: 'GRN-' + Date.now(), requestId: requestUuid(), locationId: location?.id || '', lines } })
    } catch (error) { showNotice(error.message || 'Could not load order lines.', 'error') }
  }

  const openReturnForAssignment = assignment => setDialog({ kind: 'assetReturn', original: assignment, initial: { condition: 'Good', returnNotes: '' } })
  const openReturnFromRequest = returnReq => {
    const match = data.assignments.find(a => Number(a.apiId) === Number(returnReq.assignmentId)) || { apiId: returnReq.assignmentId, asset: returnReq.asset }
    setDialog({ kind: 'assetReturn', original: match, initial: { condition: 'Good', returnNotes: `Return request ${returnReq.id}: ${returnReq.reason || ''}`.trim() } })
  }

  const verifyInvoice = async original => {
    if (!canEdit || (original.rawStatus || '').toUpperCase() !== 'PENDING') return
    try {
      await inventoryApi.operation(`supplier-invoices/${original.apiId}/decision`, 'PATCH', { decision: 'VERIFY', notes: '' })
      showNotice(`${original.id} verified for Accounts payment.`)
      refreshInventoryCore()
    } catch (err) {
      showNotice(err?.message || `Could not verify ${original.id}.`, 'error')
    }
  }

  const verifyPayment = async row => {
    if (!canEdit || (row.rawStatus || '').toUpperCase() !== 'PENDING') return
    try {
      await inventoryApi.operation(`payment-requests/${row.apiId}/decision`, 'PATCH', { decision: 'VERIFY', notes: '' })
      showNotice(`${row.id} verified and applied to ${row.invoice}.`)
      refreshInventoryCore()
    } catch (err) {
      showNotice(err?.message || `Could not verify ${row.id}.`, 'error')
    }
  }

  const exportRows = (rows, label) => {
    if (!canExport) return
    if (!rows.length) { showNotice('There are no rows to export.', 'error'); return }
    const headers = Object.keys(rows[0]).filter(key => !INTERNAL_EXPORT_KEYS.has(key))
    const csv = [headers.join(','), ...rows.map(row => headers.map(key => {
      const value = row[key] && typeof row[key] === 'object' ? JSON.stringify(row[key]) : String(row[key] ?? '')
      return `"${value.replaceAll('"', '""')}"`
    }).join(','))].join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `inventory-${cls(label)}-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
    showNotice(`${label} exported as CSV.`)
  }

  const actionFor = {
    items: async row => {
      if (row.isDemo) return showNotice('Sample demo item — add a live item to change its status.', 'error')
      try {
        await inventoryApi.setItemStatus(row.apiId || row.id, { isActive: !row.active })
        refreshInventoryCore()
        showNotice(`${row.name} ${row.active ? 'deactivated' : 'reactivated'}.`)
      } catch (error) { showNotice(`Could not change item status: ${error?.message || 'Inventory API request failed.'}`, 'error') }
    },
    vendors: row => {
      if (row.isDemo) return showNotice('Sample demo vendor — add a live vendor to change its status.', 'error')
      return changeStatus('vendors/' + row.apiId + '/status', { isActive: !row.active }, `${row.name} ${row.active ? 'deactivated' : 'reactivated'}.`)
    },
    requests: handleRequest,
    orders: row => row.status === 'Received' ? showNotice(`${row.id} has already been received.`) : receiveOrder(row),
    assignments: openReturnForAssignment,
    returnRequests: row => row.status === 'Approved' ? openReturnFromRequest(row) : changeStatus(`return-requests/${row.apiId}/approve`, undefined, `${row.id} approved. Record physical handover when received.`),
    invoices: verifyInvoice,
    paymentRequests: verifyPayment,
  }

  const actionsLabel = {
    items: row => row.active ? 'Deactivate' : 'Reactivate',
    vendors: row => row.active ? 'Deactivate' : 'Reactivate',
    requests: row => canEdit && row.status === 'Pending approval' ? 'Approve' : canCreate && row.status === 'Approved' && !String(row.purpose || '').startsWith('LAB STOCK REQUEST:') ? 'Create PO' : '',
    orders: row => row.status === 'Received' ? '' : 'Receive goods',
    assignments: row => row.status === 'Assigned' ? 'Record return' : '',
    returnRequests: row => row.status === 'Pending' ? 'Approve' : row.status === 'Approved' ? 'Record return' : '',
    invoices: row => (row.rawStatus || '').toUpperCase() === 'PENDING' ? 'Verify invoice' : '',
    paymentRequests: row => (row.rawStatus || '').toUpperCase() === 'PENDING' ? 'Verify payment' : '',
  }

  const rowActionsFor = {
    requests: row => {
      const actions = []
      if (row.status === 'Pending approval' && canEdit) {
        actions.push({ key: 'approve', label: 'Approve', tone: 'primary', onClick: handleRequest })
        actions.push({ key: 'reject', label: 'Reject', tone: 'danger', onClick: original => setDialog({ kind: 'reject', original, initial: { notes: '' } }) })
      } else if (row.status === 'Approved') {
        if (String(row.purpose || '').startsWith('LAB STOCK REQUEST:')) {
          actions.push({ key: 'issue', label: 'Issue stock', to: '/inventory/register?type=stock' })
        } else if (canCreate) {
          actions.push({ key: 'po', label: 'Create PO', tone: 'primary', onClick: handleRequest })
        }
      } else if (row.status === 'Ordered') {
        const linkedPo = data.orders.find(order => (row.apiId && Number(order.purchaseRequestId) === Number(row.apiId)) || (order.request && order.request === row.id))
        actions.push({ key: 'view-po', label: 'View PO', to: '/inventory/purchases?view=orders' + (linkedPo ? '&search=' + encodeURIComponent(linkedPo.id) : '') })
      }
      return actions
    },
    orders: row => {
      if (row.status !== 'Received' && canCreate) return [{ key: 'receive', label: 'Receive goods', tone: 'primary', onClick: receiveOrder }]
      if (row.request) return [{ key: 'view-pr', label: 'View PR', to: '/inventory/purchases?search=' + encodeURIComponent(row.request) }]
      return []
    },
    maintenance: row => {
      if (!canEdit || ['Resolved', 'Cancelled'].includes(row.status)) return []
      const items = []
      if (row.status === 'Open') items.push({ key: 'start', label: 'Start', onClick: r => setDialog({ kind: 'maintenanceStart', original: r, initial: { provider: r.assignedTo || '' } }) })
      items.push({ key: 'resolve', label: 'Resolve', tone: 'primary', onClick: r => setDialog({ kind: 'maintenanceResult', original: r, initial: { condition: 'Good', provider: r.assignedTo || '', cost: String(r.cost || 0), resolution: '' } }) })
      items.push({ key: 'cancel', label: 'Cancel', tone: 'danger', onClick: r => setDialog({ kind: 'maintenanceCancel', original: r, initial: { resolution: '' } }) })
      return items
    },
    returnRequests: row => {
      if (!canEdit) return []
      if (row.status === 'Pending') return [
        { key: 'approve', label: 'Approve', tone: 'primary', onClick: r => changeStatus(`return-requests/${r.apiId}/approve`, undefined, `${r.id} approved. Record physical handover when received.`) },
        { key: 'reject', label: 'Reject', tone: 'danger', onClick: r => changeStatus(`return-requests/${r.apiId}/reject`, undefined, `${r.id} rejected.`) },
      ]
      if (row.status === 'Approved') return [{ key: 'return', label: 'Record return', tone: 'primary', onClick: openReturnFromRequest }]
      return []
    },
    invoices: row => {
      if (!canEdit || (row.rawStatus || '').toUpperCase() !== 'PENDING') return []
      return [
        { key: 'verify', label: 'Verify', tone: 'primary', onClick: verifyInvoice },
        { key: 'reject', label: 'Reject', tone: 'danger', onClick: r => setDialog({ kind: 'rejectInvoice', original: r, initial: { notes: '' } }) },
      ]
    },
    paymentRequests: row => {
      if (!canEdit || (row.rawStatus || '').toUpperCase() !== 'PENDING') return []
      return [
        { key: 'verify', label: 'Verify', tone: 'primary', onClick: verifyPayment },
        { key: 'reject', label: 'Reject', tone: 'danger', onClick: r => setDialog({ kind: 'rejectPayment', original: r, initial: { notes: '' } }) },
      ]
    },
  }

  const worklistCounts = {
    requests: totals.pendingRequests,
    maintenance: totals.openMaintenance,
    'expense-requests': financeStatus === 'connected' ? totals.expenseCount : 0,
    'staff-claims': financeStatus === 'connected' ? totals.staffClaimCount : 0,
    invoices: totals.pendingInvoices,
    'payment-requests': totals.pendingPaymentRequests,
  }
  const worklistTabs = worklist && <WorklistTabs worklist={worklist} current={activeView} counts={worklistCounts} />

  const recordTable = (key, { rows = data[key] || [], sharedSearch = false, onEdit, onView, toolbarActions, badge, banner, filterField = 'status', ...options }) => {
    const stateKey = tableKey(key)
    const controls = tableState[stateKey] || {}
    const query = sharedSearch ? registerQuery : controls.query ?? initialQuery
    const filter = controls.filter || ''
    const term = query.trim().toLowerCase()
    const matches = rows.filter(row => {
      if (filter) {
        if (filterField === 'active') {
          if (filter === 'Active' && !row.active) return false
          if (filter === 'Inactive' && row.active) return false
        } else if (String(row[filterField] || '').toLowerCase() !== filter.toLowerCase()) return false
      }
      if (!term) return true
      return Object.values(row).some(value => (Array.isArray(value)
        ? value.map(line => line.item || '').join(' ')
        : String(value ?? '')).toLowerCase().includes(term))
    })
    return <Table key={stateKey} {...options} rows={matches} fields={columns[key]} query={query} filter={filter} tabs={worklistTabs} badge={badge} banner={banner} loading={isLoading}
      toolbarActions={typeof toolbarActions === 'function' ? toolbarActions({ rows: matches }) : toolbarActions}
      onQuery={sharedSearch ? undefined : value => updateControls(stateKey, { query: value, page: 1 })}
      onFilter={value => updateControls(stateKey, { filter: value, page: 1 })}
      page={controls.page || 1} setPage={value => updateControls(stateKey, { page: value })}
      onView={onView}
      onEdit={canEdit ? onEdit : undefined}
      onRowActions={rowActionsFor[key]}
      onAction={(key === 'orders' ? canCreate : key === 'requests' ? canEdit || canCreate : canEdit) ? actionFor[key] : undefined}
      actionLabel={actionsLabel[key]} />
  }

  const addButton = (kind, label, primary = true) => canCreate && <button type="button" className={`inv-button${primary ? ' inv-button--primary' : ''}`} disabled={currentApiStatus === 'unavailable' || currentApiStatus === 'loading'} onClick={() => createRecord(kind)}><Plus size={15} aria-hidden="true" />{label}</button>
  const panelLink = (to, label) => <Link className="inv-panel-link" to={to}>{label}<ChevronRight size={14} aria-hidden="true" /></Link>
  const showStock = inventoryView !== 'assets'
  const showAssets = inventoryView === 'all' || inventoryView === 'assets'
  const sourcePillFor = rows => isDemoRows(rows) ? <SourcePill live={false}>Demo preview</SourcePill> : <SourcePill live />

  const financeNotice = financeStatus === 'forbidden'
    ? <div className="inv-banner inv-banner--info inv-banner--inset"><span className="inv-banner__content"><Info size={15} aria-hidden="true" /><span>{financeError}</span></span></div>
    : financeStatus === 'unavailable' && financeError
      ? <div className="inv-banner inv-banner--error inv-banner--inset"><span className="inv-banner__content"><AlertTriangle size={15} aria-hidden="true" /><span>{financeError}</span></span></div>
      : null

  const content = () => {
    if (pageKey === 'overview') {
      const activeStock = data.items.filter(row => row.active).sort((a, b) => (a.stock - a.minimum) - (b.stock - b.minimum)).slice(0, 5)
      const departments = Object.entries(departmentAllocation).sort((a, b) => b[1] - a[1])
      const recentOrders = [...data.orders].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5)
      return <>
        <section className="inv-flow-strip" aria-label="Inventory workflow overview">
          {[
            ['1', 'Requests & Returns', 'Lab, dept & staff', totals.pendingApprovals, '/inventory/purchases'],
            ['2', 'Admin Approval', 'Approve or reject', totals.pendingRequests, '/inventory/purchases'],
            ['3', 'Purchase Orders', 'Issued to vendors', data.orders.filter(o => o.status !== 'Received').length, '/inventory/purchases?view=orders'],
            ['4', 'Goods Receipt', isDemoRows(data.receipts) ? 'Demo receipts' : 'Updates live stock', data.receipts.length, '/inventory/register?type=stock'],
            ['5', 'Accounts & Payables', financeStatus === 'connected' ? 'Live finance feed' : 'Invoices & claims', financeStatus === 'connected' ? totals.expenseCount + totals.staffClaimCount : 0, '/inventory/accounts'],
          ].map(([num, label, desc, count, to]) => <Link key={num} className="inv-flow-step" to={to}>
            <div className="inv-flow-step__head"><span className="inv-flow-step__num">{num}</span><span className="inv-flow-step__count">{count}</span></div>
            <strong>{label}</strong>
            <small>{desc}</small>
          </Link>)}
        </section>
        <div className="inv-overview-grid">
          <div className="inv-overview-column">
            <section className="inv-panel">
              <header className="inv-panel__heading"><div className="inv-panel__title"><h2>Stock health</h2>{sourcePillFor(data.items)}</div>{panelLink('/inventory/register?type=stock', 'View stock')}</header>
              {isLoading && !activeStock.length ? <LoadingState /> : activeStock.length ? <ul className="inv-overview-list">
                {activeStock.map(item => <li key={item.apiId ?? item.id}>
                  <div><strong>{item.name}{item.isDemo && <span className="inv-demo-tag">Demo</span>}</strong><small>{item.category} · Min. {item.minimum} {item.unit}</small></div>
                  <div className="inv-overview-list__values"><strong>{item.stock} {item.unit}</strong>
                    <Status>{item.stock <= 0 ? 'Out of stock' : item.stock <= item.minimum ? 'Reorder' : 'Healthy'}</Status>
                  </div>
                </li>)}
              </ul> : <Empty title="No active stock items" detail="Add stock items in Inventory Register → Stock." />}
            </section>
            <Table title="Recent stock movements" badge={sourcePillFor(data.movements)} rows={recentData} fields={columns.movements.filter(([key]) => ['date', 'item', 'type', 'qty'].includes(key))}
              action={panelLink('/inventory/reports?view=movements', 'View history')} emptyTitle="No stock movements yet" loading={isLoading} />
          </div>
          <div className="inv-overview-column">
            <section className="inv-panel">
              <header className="inv-panel__heading"><div className="inv-panel__title"><h2>Assets by department</h2>{sourcePillFor(data.assets)}</div>{panelLink('/inventory/register?type=assets&assetView=assignments', 'View assignments')}</header>
              {isLoading && !departments.length ? <LoadingState /> : departments.length ? <ul className="inv-overview-list inv-department-list">
                {departments.map(([name, count]) => <li key={name}>
                  <span>{name}</span>
                  <span className="inv-department-track" aria-hidden="true"><i style={{ width: (count / Math.max(1, totals.assetCount) * 100) + '%' }} /></span>
                  <strong>{count}</strong>
                </li>)}
              </ul> : <Empty title="No allocated assets" detail="Assign physical assets under Inventory Register → Assets." />}
            </section>
            <Table title="Recent purchase orders" badge={sourcePillFor(data.orders)} rows={recentOrders} fields={columns.orders.filter(([key]) => ['id', 'vendor', 'amount', 'status'].includes(key))}
              action={panelLink('/inventory/purchases?view=orders', 'View orders')} emptyTitle="No purchase orders yet" loading={isLoading} />
          </div>
        </div>
      </>
    }

    if (pageKey === 'inventory') {
      const stockRows = data.items.filter(row => (showInactive || row.active) && (inventoryView !== 'low-stock' || row.stock <= row.minimum))
      const assetRows = data.assets.filter(row => showInactive || row.status !== 'Archived')
      const showActivityFilter = !(inventoryView === 'assets' && ['assignments', 'returns'].includes(assetView))
      const activityFilterId = 'inv-register-activity'
      const stockToolbar = canCreate && <div className="inv-register-actions">
        {addButton('item', 'Add stock')}
        <button type="button" className="inv-button" disabled={isLoading || currentApiStatus === 'unavailable'} onClick={() => createRecord('stockReceipt')}><PackageCheck size={14} /> Receive stock</button>
        <button type="button" className="inv-button" disabled={isLoading || currentApiStatus === 'unavailable'} onClick={() => createRecord('issue')}><ArrowLeftRight size={14} /> Issue stock</button>
        <button type="button" className="inv-button" disabled={isLoading || currentApiStatus === 'unavailable'} onClick={() => createRecord('category')}><Plus size={14} /> Category</button>
        <button type="button" className="inv-button" disabled={isLoading || currentApiStatus === 'unavailable'} onClick={() => createRecord('location')}><Plus size={14} /> Location</button>
      </div>
      const allToolbar = canCreate && <div className="inv-register-actions">
        {addButton('item', 'Add stock')}{addButton('asset', 'Add asset', false)}
      </div>
      const assetTypesWithCounts = data.catalog.filter(row => row.recordKind === 'asset' && (showInactive || row.active)).map(type => {
        const units = data.assets.filter(a => Number(a.itemId) === Number(type.apiId) || (!a.itemId && a.name === type.name))
        const assigned = units.filter(a => a.status === 'Assigned').length
        const inStore = units.filter(a => a.status === 'In store').length
        const parts = []
        if (assigned) parts.push(`${assigned} assigned`)
        if (inStore) parts.push(`${inStore} in store`)
        const other = units.length - assigned - inStore
        if (other > 0) parts.push(`${other} maint.`)
        return { ...type, unitCount: units.length, unitBreakdown: parts.join(' · ') }
      })
      const registerPlaceholder = inventoryView === 'stock' ? 'Search stock items, codes…'
        : inventoryView === 'low-stock' ? 'Search low stock items…'
          : inventoryView === 'assets' ? (assetView === 'types' ? 'Search asset types…' : assetView === 'assignments' ? 'Search assignments…' : assetView === 'returns' ? 'Search return requests…' : 'Search assets, serials…')
            : 'Search items, codes, assets…'
      return <div className="inv-panel inv-register">
        <div className="inv-register-toolbar">
          <nav className="inv-segmented" aria-label="Inventory register views">
            {[['all', 'All'], ['stock', 'Stock'], ['assets', 'Assets'], ['low-stock', 'Low stock']].map(([value, label]) =>
              <Link key={value} to={'/inventory/register' + (value === 'all' ? '' : '?type=' + value)} aria-current={inventoryView === value ? 'page' : undefined}>{label}</Link>)}
          </nav>
          <div className="inv-table-tools">
            <SearchField label="Search inventory" placeholder={registerPlaceholder} value={registerQuery} onChange={value => updateRegister({ query: value })} />
            {showActivityFilter && <select id={activityFilterId} name={activityFilterId} className="inv-filter" aria-label="Record visibility" value={showInactive ? 'all' : 'active'} onChange={event => updateRegister({ showInactive: event.target.value === 'all' })}>
              <option value="active">Hide archived / inactive</option><option value="all">Include archived / inactive</option>
            </select>}
          </div>
        </div>
        {inventoryView === 'assets' && <div className="inv-register-subtoolbar">
          <nav className="inv-segmented" aria-label="Asset views">
            {[
              ['types', 'Asset types', '/inventory/register?type=assets&assetView=types'],
              ['physical', 'Physical assets', '/inventory/register?type=assets'],
              ['assignments', 'Assignments', '/inventory/register?type=assets&assetView=assignments'],
              ['returns', 'Return requests', '/inventory/register?type=assets&assetView=returns'],
            ].map(([key, label, to]) => <Link key={key} to={to} aria-current={assetView === key ? 'page' : undefined}>
              {label}{key === 'returns' && totals.pendingReturns > 0 && <span className="inv-nav__badge">{totals.pendingReturns}</span>}
            </Link>)}
          </nav>
          <div className="inv-register-actions">
            {assetView === 'types' && addButton('catalog', 'Add asset type')}
            {assetView === 'physical' && <>{addButton('asset', 'Add asset')}{canCreate && <button type="button" className="inv-button" disabled={isLoading || currentApiStatus === 'unavailable'} onClick={() => createRecord('assignment')}><ArrowLeftRight size={14} /> Assign asset</button>}</>}
            {assetView === 'assignments' && canCreate && <button type="button" className="inv-button inv-button--primary" disabled={isLoading || currentApiStatus === 'unavailable'} onClick={() => createRecord('assignment')}><Plus size={15} /> Assign asset</button>}
          </div>
        </div>}
        {showStock && recordTable('items', {
          title: inventoryView === 'low-stock' ? 'Low stock' : 'Consumable stock',
          badge: sourcePillFor(stockRows),
          rows: stockRows, sharedSearch: true,
          toolbarActions: inventoryView === 'stock' ? stockToolbar : inventoryView === 'all' ? allToolbar : undefined,
          onView: row => openDetail('item', row),
          onEdit: row => editRecord('item', row),
          emptyTitle: inventoryView === 'low-stock' ? 'All stock items are above reorder level' : 'No stock items yet',
          emptyDetail: inventoryView === 'low-stock' ? 'Nothing requires replenishment right now.' : 'Use Add stock to register consumables.',
        })}
        {showAssets && inventoryView !== 'assets' && recordTable('assets', {
          title: 'Fixed assets', badge: sourcePillFor(assetRows), rows: assetRows, sharedSearch: true,
          onView: row => openDetail('asset', row),
          onEdit: row => editRecord('asset', row),
          emptyTitle: 'No fixed assets yet',
        })}
        {inventoryView === 'assets' && assetView === 'types' && recordTable('catalog', {
          title: 'Asset types and models', badge: sourcePillFor(data.catalog), rows: assetTypesWithCounts,
          sharedSearch: true, onEdit: row => editRecord('catalog', row), emptyTitle: 'No asset types registered yet',
        })}
        {inventoryView === 'assets' && assetView === 'physical' && recordTable('assets', {
          title: 'Fixed assets', badge: sourcePillFor(assetRows), rows: assetRows, sharedSearch: true,
          onView: row => openDetail('asset', row),
          onEdit: row => editRecord('asset', row), emptyTitle: 'No fixed assets yet',
        })}
        {inventoryView === 'assets' && assetView === 'assignments' && recordTable('assignments', {
          title: 'Asset assignment history', badge: sourcePillFor(data.assignments), sharedSearch: true,
          emptyTitle: 'No asset assignments yet', filterOptions: ['Assigned', 'Returned'],
        })}
        {inventoryView === 'assets' && assetView === 'returns' && recordTable('returnRequests', {
          title: 'Employee return requests',
          badge: <SourcePill live />,
          sharedSearch: true,
          emptyTitle: 'No return requests submitted',
          emptyDetail: 'Employees submit return requests from their assigned assets portal. Approve them here, then record physical handover.',
          filterOptions: ['Pending', 'Approved', 'Rejected', 'Returned'],
        })}
      </div>
    }

    if (pageKey === 'procurement') {
      const roleBanner = (text, isDemo) => <div className={`inv-banner inv-banner--${isDemo ? 'warning' : 'info'} inv-banner--inset`}>
        <span className="inv-banner__content"><Info size={15} aria-hidden="true" /><span>{text}{isDemo ? ' (No live records yet — showing sample preview data.)' : ''}</span></span>
      </div>
      if (procurementTab === 'requests') return recordTable('requests', {
        title: 'Department purchase requests',
        badge: sourcePillFor(data.requests),
        searchPlaceholder: 'Search PRs…',
        banner: roleBanner('Departments & Lab Assistants send purchase requests → Admin approves or rejects them, then creates a Purchase Order for a vendor.', isDemoRows(data.requests)),
        onView: row => openDetail('request', row),
        emptyTitle: 'No purchase requests yet',
        emptyDetail: 'Departments and Lab Assistants submit purchase requests for Admin approval.',
        filterOptions: ['Pending approval', 'Approved', 'Ordered', 'Rejected'],
      })
      if (procurementTab === 'orders') return recordTable('orders', {
        title: 'Purchase orders',
        badge: sourcePillFor(data.orders),
        searchPlaceholder: 'Search POs…',
        banner: roleBanner('Issued by Admin from approved purchase requests to registered vendors → click Receive goods (GRN) on delivery to update live stock.', isDemoRows(data.orders)),
        onView: row => openDetail('order', row),
        emptyTitle: 'No purchase orders yet',
        emptyDetail: 'Approve a purchase request first, then click Create PO from that row.',
        filterOptions: ['Ordered', 'Partially received', 'Received'],
      })
      if (procurementTab === 'maintenance') return recordTable('maintenance', {
        title: 'Maintenance work orders',
        badge: sourcePillFor(data.maintenance),
        searchPlaceholder: 'Search maintenance…',
        banner: roleBanner('Lab Assistants & staff report faulty equipment → Admin starts progress, assigns a provider, and resolves or cancels the work order.', isDemoRows(data.maintenance)),
        onView: row => openDetail('maintenance', row),
        emptyTitle: 'No maintenance work orders yet',
        emptyDetail: 'Lab Assistants and employees report equipment issues here for Admin action.',
        filterOptions: ['Open', 'In progress', 'Resolved', 'Cancelled'],
      })
      return recordTable('vendors', {
        title: 'Vendor directory',
        badge: sourcePillFor(data.vendors),
        searchPlaceholder: 'Search vendors…',
        banner: roleBanner('Approved suppliers managed by Admin and selected when creating Purchase Orders.', isDemoRows(data.vendors)),
        filterField: 'active',
        filterLabel: 'All statuses',
        filterOptions: ['Active', 'Inactive'],
        toolbarActions: addButton('vendor', 'Add vendor'),
        onView: row => openDetail('vendor', row),
        onEdit: row => editRecord('vendor', row),
        emptyTitle: 'No vendors yet',
        emptyDetail: 'Add approved suppliers to issue purchase orders.',
      })
    }

    if (pageKey === 'accounts') {
      if (activeView === 'expense-requests') return recordTable('expenseRequests', {
        title: 'Accounts expense requests',
        badge: <SourcePill live={financeStatus === 'connected'}>{financeStatus === 'connected' ? 'Live API' : 'Fees access'}</SourcePill>,
        searchPlaceholder: 'Search expense requests…',
        banner: financeNotice || <div className="inv-banner inv-banner--info inv-banner--inset"><span className="inv-banner__content"><Info size={15} aria-hidden="true" /><span>Live payables recorded by the Accountant office. Approval and settlement posting are handled through the Finance workflow.</span></span></div>,
        onView: row => openDetail('expense', row),
        emptyTitle: financeStatus === 'forbidden' ? 'Fees view permission required' : 'No expense requests submitted yet',
        emptyDetail: financeStatus === 'forbidden' ? 'Ask your administrator for Fees view permission to see Accounts requests.' : 'Expense requests created by the Accountant appear here automatically.',
      })
      if (activeView === 'staff-claims') return recordTable('staffFinanceRequests', {
        title: 'Staff claims and advances',
        badge: <SourcePill live={financeStatus === 'connected'}>{financeStatus === 'connected' ? 'Live API' : 'Fees access'}</SourcePill>,
        searchPlaceholder: 'Search staff claims…',
        banner: financeNotice,
        onView: row => openDetail('staffFinance', row),
        emptyTitle: financeStatus === 'forbidden' ? 'Fees view permission required' : 'No staff claims or advances yet',
        emptyDetail: financeStatus === 'forbidden' ? 'Ask your administrator for Fees view permission to see staff finance requests.' : 'Claims and advances from staff appear here automatically.',
        filterField: 'requestType',
        filterLabel: 'All types',
        filterOptions: ['Claim', 'Advance'],
      })
      if (activeView === 'payments') return recordTable('payments', {
        title: 'Payment history',
        badge: <SourcePill live />,
        searchPlaceholder: 'Search payments…',
        banner: <div className="inv-banner inv-banner--info inv-banner--inset"><span className="inv-banner__content"><Info size={15} aria-hidden="true" /><span>Verified payments submitted by Accounts and confirmed by Admin against PO-linked supplier invoices.</span></span></div>,
        emptyTitle: 'No verified payments yet',
        emptyDetail: 'Once Accounts records a payment request and Admin verifies it, it appears here automatically.',
      })
      if (activeView === 'payment-requests') return recordTable('paymentRequests', {
        title: 'Payments awaiting verification',
        badge: <SourcePill live />,
        searchPlaceholder: 'Search payments…',
        banner: <div className="inv-banner inv-banner--info inv-banner--inset"><span className="inv-banner__content"><Info size={15} aria-hidden="true" /><span>Payments entered by Accounts against verified supplier invoices appear here for Admin verification or rejection.</span></span></div>,
        emptyTitle: 'No payments awaiting verification',
        emptyDetail: 'Accounts records payment requests under Expenses & Payables → Inventory Invoices & Payments.',
        filterOptions: ['Pending verification', 'Verified', 'Rejected'],
      })
      return recordTable('invoices', {
        title: 'Supplier invoices for verification',
        badge: <SourcePill live />,
        searchPlaceholder: 'Search invoices…',
        banner: <div className="inv-banner inv-banner--info inv-banner--inset"><span className="inv-banner__content"><Info size={15} aria-hidden="true" /><span>Accounts submits supplier invoices against received purchase orders and goods receipts. Verify or reject them here.</span></span></div>,
        onView: row => openDetail('invoice', row),
        emptyTitle: 'No supplier invoices awaiting verification',
        emptyDetail: 'Accounts submits supplier invoices under Expenses & Payables → Inventory Invoices & Payments.',
        filterOptions: ['Pending verification', 'Verified', 'Partially paid', 'Paid', 'Rejected'],
      })
    }

    if (activeView === 'movements') {
      const movementTypes = ['Receive', 'Issue', 'Transfer', 'Return', 'Adjustment']
      if (labeledMovements.some(m => String(m.type).toLowerCase() === 'receipt')) movementTypes.push('Receipt')
      return recordTable('movements', {
        rows: labeledMovements,
        title: 'Stock movement history',
        badge: sourcePillFor(labeledMovements),
        searchPlaceholder: 'Search movements…',
        filterField: 'type',
        filterLabel: 'All movement types',
        filterOptions: movementTypes,
        emptyTitle: 'No stock movements yet',
        toolbarActions: ({ rows }) => canExport && <button type="button" className="inv-button" onClick={() => exportRows(rows, 'Stock movement history')} disabled={!rows.length}><ArrowDownToLine size={15} aria-hidden="true" />Export CSV</button>,
      })
    }

    const sourceLabel = rows => isDemoRows(rows) ? 'Demo preview' : 'Live API'
    const reports = [
      ['Stock on hand', data.items, sourceLabel(data.items)],
      ['Fixed asset register', data.assets, sourceLabel(data.assets)],
      ['Asset assignments', data.assignments, sourceLabel(data.assignments)],
      ['Department allocation', Object.entries(departmentAllocation).map(([department, assetCount]) => ({ department, assetCount })), sourceLabel(data.assets)],
      ['Purchase requests', data.requests, sourceLabel(data.requests)],
      ['Purchase orders', data.orders, sourceLabel(data.orders)],
      ['Vendor directory', data.vendors, sourceLabel(data.vendors)],
      ['Goods receipts', data.receipts, sourceLabel(data.receipts)],
      ['Return requests', data.returnRequests, sourceLabel(data.returnRequests)],
      ['Low stock items', data.items.filter(row => row.active && row.stock <= row.minimum), sourceLabel(data.items)],
      ['Maintenance log', data.maintenance, sourceLabel(data.maintenance)],
      ['Stock movements', labeledMovements, sourceLabel(labeledMovements)],
      ['Accounts expense requests', data.expenseRequests, financeStatus === 'connected' ? 'Live API' : 'Fees access'],
      ['Staff claims & advances', data.staffFinanceRequests, financeStatus === 'connected' ? 'Live API' : 'Fees access'],
      ['Supplier invoices', data.invoices.map(row => ({ ...row, balance: Math.max(0, Number(row.total) - Number(row.paid)) })), 'Live API'],
      ['Supplier payments', data.payments, 'Live API'],
    ]
    return <section className="inv-panel inv-exports">
      <header className="inv-panel__heading">{worklistTabs}<h2 className="inv-visually-hidden">CSV exports</h2></header>
      <div className="inv-report-cards">{canExport ? reports.map(([label, rows, source]) => <button type="button" key={label} onClick={() => exportRows(rows, label)} disabled={!rows.length} aria-label={'Download ' + label.toLowerCase() + ' CSV'}>
        <span><strong>{label}</strong><small>{plural(rows.length, 'record')} · {source}</small></span><ArrowDownToLine size={17} aria-hidden="true" />
      </button>) : <p>Export permission is required to download CSV reports.</p>}</div>
    </section>
  }

  const pageTitle = {
    overview: 'Inventory Management',
    inventory: 'Inventory Register',
    procurement: 'Requests & Procurement',
  }[pageKey] || section.label

  const accountMetrics = pageKey === 'accounts' ? [
    ['Expense requests', financeStatus === 'connected' ? totals.expenseCount : '—', ClipboardList],
    ['Requested payables', financeStatus === 'connected' ? INR.format(totals.expenseTotal) : '—', CreditCard],
    ['Staff claims', financeStatus === 'connected' ? totals.staffClaimCount : '—', FilePlus2],
    ['Pending verifications', totals.pendingInvoices + totals.pendingPaymentRequests, Check],
  ] : undefined

  const refreshButton = collegeId !== 'unselected' && (
    <button type="button" className="inv-button" onClick={refreshInventoryCore} disabled={isLoading} title="Refresh data">
      <RefreshCw size={14} className={isLoading ? 'inv-spin' : undefined} aria-hidden="true" />Refresh
    </button>
  )

  const primaryActions = refreshButton

  const navBadge = id => {
    if (id === 'procurement' && totals.pendingRequests + totals.openMaintenance > 0) return totals.pendingRequests + totals.openMaintenance
    if (id === 'inventory' && totals.lowStock + totals.pendingReturns > 0) return totals.lowStock + totals.pendingReturns
    if (id === 'accounts') {
      const count = (financeStatus === 'connected' ? totals.expenseCount + totals.staffClaimCount : 0) + totals.pendingInvoices + totals.pendingPaymentRequests
      if (count > 0) return count
    }
    return 0
  }

  return <DashboardLayout><div className={`campus-service inventory-page inventory-page--${pageKey}`}>
    <CampusServiceHeader title={pageTitle} icon={pageKey === 'overview' ? Boxes : section.icon} metrics={accountMetrics} actions={primaryActions}>
      {pageKey === 'overview' && <nav className="inv-metrics-grid" aria-label="Inventory summary">
        <Metric label="Total inventory" value={totals.totalInventory} note={`${plural(totals.itemCount, 'stock item')} · ${plural(totals.assetCount, 'asset')}`} icon={Boxes} to="/inventory/register" />
        <Metric label="Reorder alerts" value={totals.lowStock} note={`${totals.outOfStock} out of stock`} icon={AlertTriangle} to="/inventory/register?type=low-stock" />
        <Metric label="Pending reviews" value={totals.pendingApprovals} note={`${plural(totals.pendingRequests, 'PR')} · ${plural(totals.pendingReturns, 'return')} · ${totals.openMaintenance} maint.`} icon={FilePlus2} to="/inventory/purchases" />
        <Metric label="Accounts payables" value={financeStatus === 'connected' ? INR.format(totals.expenseTotal) : '—'} note={financeStatus === 'connected' ? `${plural(totals.expenseCount, 'expense')} · ${plural(totals.pendingInvoices + totals.pendingPaymentRequests, 'inv./pay. review')}` : financeStatus === 'forbidden' ? 'Fees view permission needed' : `${plural(totals.pendingInvoices + totals.pendingPaymentRequests, 'inv./pay. review')}`} icon={CreditCard} to="/inventory/accounts" />
      </nav>}
    </CampusServiceHeader>

    <nav className="inv-nav" aria-label="Inventory sections">
      {NAV.map(({ id, label, path, icon: Icon }) => {
        const badge = navBadge(id)
        return <Link key={id} to={id === 'inventory' ? path + '?type=stock' : path} aria-current={section.id === id ? 'page' : undefined}>
          <Icon size={16} aria-hidden="true" />{label}{badge > 0 && <span className="inv-nav__badge">{badge}</span>}
        </Link>
      })}
    </nav>

    {currentApiError && <div role="alert" className="inv-banner inv-banner--error">
      <span className="inv-banner__content"><AlertTriangle size={15} aria-hidden="true" /><span>{currentApiError}</span></span>
      {collegeId !== 'unselected' && <button type="button" className="inv-link-button" onClick={refreshInventoryCore}>Retry</button>}
    </div>}

    <div className="inv-content">{content()}</div>

    {notice && <div className={`inv-toast${notice.tone === 'error' ? ' inv-toast--error' : ''}`} role="status">
      {notice.tone === 'error' ? <AlertTriangle size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
      <span>{notice.text}</span>
      <button type="button" className="inv-icon-button" onClick={() => setNotice(null)} aria-label="Dismiss message"><X size={15} /></button>
    </div>}

    {dialog && <EditDialog key={`${dialog.kind}:${dialog.original?.apiId ?? dialog.original?.id ?? 'new'}`} kind={dialog.kind} initial={dialog.initial || dialog.original} original={dialog.original} data={formData} onClose={() => setDialog(null)} onSave={saveRecord} onRetryLookups={() => { setLookupRetryTick(n => n + 1); refreshInventoryCore() }} />}
    {detail && <DetailDialog detail={detail} onClose={() => setDetail(null)} />}
  </div></DashboardLayout>
}
