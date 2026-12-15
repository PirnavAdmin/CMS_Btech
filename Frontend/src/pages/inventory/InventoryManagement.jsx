import { useContext, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Activity, AlertTriangle, ArrowDownToLine, ArrowLeftRight, Boxes, Check, ChevronLeft, ChevronRight, ClipboardList, CreditCard, FilePlus2, Package, PackageCheck, Pencil, Plus, Search, ShieldCheck, ShoppingCart, Wrench, X } from 'lucide-react'
import AcademicContext from '../../context/AcademicContext.jsx'
import DashboardLayout from '../../layouts/DashboardLayout.jsx'
import PageHeader from '../../components/PageHeader.jsx'
import { loadInventory, saveInventory, inventoryTotals } from './inventoryDemoStore.js'
import { facultyService, normalizeFaculty } from '../../services/facultyService.js'
import { isRecordActive } from '../../services/academicService.js'
import { facultyForCollege } from '../../utils/departmentFaculty.js'
import './inventory.css'

const NAV = [
  { id: 'overview', label: 'Overview', path: '/inventory', icon: Activity },
  { id: 'inventory', label: 'Inventory', path: '/inventory/register', icon: Boxes },
  { id: 'assignments', label: 'Asset Assignments', path: '/inventory/assignments', icon: ArrowLeftRight },
  { id: 'procurement', label: 'Requests & Procurement', path: '/inventory/purchases', icon: ShoppingCart },
  { id: 'accounts', label: 'Accounts & Payments', path: '/inventory/accounts', icon: CreditCard },
  { id: 'reports', label: 'Reports', path: '/inventory/reports', icon: ClipboardList },
]
const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const shortDate = value => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
const cls = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
const columns = {
  items: [['id', 'Item code'], ['name', 'Item'], ['category', 'Category'], ['stock', 'In stock'], ['minimum', 'Min. stock'], ['unit', 'Unit'], ['price', 'Unit price'], ['supplier', 'Supplier'], ['active', 'Record status']],
  assets: [['id', 'Asset ID'], ['name', 'Asset'], ['serial', 'Serial number'], ['department', 'Department'], ['location', 'Location'], ['condition', 'Condition'], ['status', 'Availability'], ['warranty', 'Warranty until'], ['cost', 'Purchase value']],
  assignments: [['id', 'Assignment'], ['asset', 'Asset ID'], ['name', 'Equipment'], ['assignedTo', 'Destination'], ['person', 'Responsible person'], ['date', 'Assigned'], ['returned', 'Returned'], ['condition', 'Handover condition'], ['returnCondition', 'Condition on return'], ['returnNotes', 'Return notes'], ['receiptStatus', 'Recipient confirmation'], ['status', 'Allocation']],
  vendors: [['id', 'Vendor ID'], ['name', 'Vendor'], ['contact', 'Contact'], ['phone', 'Phone'], ['gstin', 'GSTIN'], ['city', 'City'], ['outstanding', 'Outstanding']],
  maintenance: [['id', 'Request'], ['asset', 'Asset ID'], ['title', 'Issue / service'], ['reported', 'Reported'], ['assignedTo', 'Service provider'], ['cost', 'Repair cost'], ['status', 'Status']],
  invoices: [['id', 'Invoice'], ['po', 'Purchase order'], ['vendor', 'Vendor'], ['date', 'Invoice date'], ['total', 'Invoice total'], ['paid', 'Paid'], ['balance', 'Balance'], ['status', 'Status']],
  payments: [['id', 'Payment'], ['invoice', 'Invoice'], ['date', 'Payment date'], ['amount', 'Amount'], ['method', 'Method'], ['reference', 'Bank reference']],
  movements: [['id', 'Movement'], ['date', 'Date'], ['item', 'Item'], ['type', 'Movement type'], ['qty', 'Quantity'], ['reference', 'Reference'], ['department', 'Department / store']],
  paymentRequests: [['id', 'Request'], ['invoice', 'Invoice'], ['vendor', 'Vendor'], ['requestedBy', 'Requested by'], ['date', 'Requested'], ['amount', 'Amount'], ['status', 'Status']],
  requests: [['id', 'Request'], ['department', 'Department'], ['requestedBy', 'Requested by'], ['date', 'Date'], ['purpose', 'Purpose'], ['lines', 'Requested items'], ['amount', 'Estimate'], ['status', 'Status']],
  orders: [['id', 'PO number'], ['vendor', 'Vendor'], ['date', 'Order date'], ['expected', 'Expected'], ['received', 'Delivery'], ['gstRate', 'GST %'], ['gstAmount', 'GST value'], ['amount', 'Order value'], ['status', 'Status']],
}
const moneyKeys = new Set(['price', 'cost', 'amount', 'total', 'paid', 'balance', 'outstanding', 'gstAmount'])

function Status({ children }) { return <span className={`inv-status inv-status--${cls(children)}`}>{children}</span> }
function Empty({ title, detail }) { return <div className="inv-empty"><PackageCheck size={25} /><strong>{title}</strong><span>{detail}</span></div> }
function Metric({ label, value, note, icon: Icon, tone = '' }) { return <article className="inv-metric"><span className={`inv-metric__icon ${tone}`}><Icon size={18} /></span><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div></article> }

const FORM_FIELDS = {
  item: [['id', 'Item code', 'text', true], ['name', 'Item name', 'text', true], ['category', 'Category', 'select:Stationery|Electrical & IT|Laboratory|Computer accessories|Furniture|Other', true], ['subcategory', 'Subcategory', 'text', false], ['unit', 'Unit', 'select:piece|box|ream|bottle|metre|kg|set', true], ['stock', 'Opening stock', 'number', true], ['minimum', 'Minimum stock', 'number', true], ['reorder', 'Reorder level', 'number', true], ['price', 'Unit purchase price (₹)', 'number', true], ['supplier', 'Preferred supplier', 'select:vendors', false]],
  asset: [['id', 'Asset ID', 'text', true], ['name', 'Asset name', 'text', true], ['category', 'Category', 'select:Computer|AV equipment|Lab instrument|Furniture|Networking|Other', true], ['serial', 'Serial number', 'text', false], ['purchased', 'Purchase date', 'date', true], ['cost', 'Purchase value (INR)', 'number', true], ['warranty', 'Warranty until', 'date', false], ['condition', 'Condition', 'select:Good|Fair|Needs service|Damaged', true], ['department', 'Department', 'select:departments', true], ['location', 'Location', 'text', true]],
  vendor: [['id', 'Vendor ID', 'text', true], ['name', 'Vendor name', 'text', true], ['contact', 'Contact person', 'text', true], ['phone', 'Phone', 'tel', true], ['email', 'Email', 'email', false], ['gstin', 'GSTIN', 'text', false], ['city', 'City', 'text', true]],
  maintenanceResult: [['resolvedOn', 'Service completion date', 'date', true], ['condition', 'Condition after service', 'select:Good|Fair|Needs service|Damaged', true], ['cost', 'Final repair cost (INR)', 'number', true], ['resolution', 'Work completed / notes', 'text', true]],
  request: [['id', 'Request number', 'text', true], ['department', 'Department', 'select:departments', true], ['requestedBy', 'Requested by', 'select:employees', true], ['purpose', 'Purpose', 'text', true], ['vendor', 'Preferred vendor', 'select:vendors', false], ['gstRate', 'GST rate (%)', 'select:0|5|12|18|28', true]],
  purchaseOrder: [['vendor', 'Choose supplier', 'select:vendors', true], ['expected', 'Expected delivery date', 'date', false]],
  assetReturn: [['returned', 'Return date', 'date', true], ['condition', 'Condition on return', 'select:Good|Fair|Needs service|Damaged', true], ['returnNotes', 'Return notes', 'text', false]],
  maintenance: [['id', 'Request number', 'text', true], ['asset', 'Asset ID', 'text', true], ['title', 'Issue / service details', 'text', true], ['reported', 'Reported date', 'date', true], ['assignedTo', 'Service provider', 'text', false], ['cost', 'Estimated repair cost (₹)', 'number', true]],
  invoice: [['id', 'Invoice number', 'text', true], ['po', 'Purchase order reference', 'text', true], ['vendor', 'Vendor', 'text', true], ['date', 'Invoice date', 'date', true], ['total', 'Invoice total (₹)', 'number', true]],
  assignment: [['id', 'Assignment number', 'text', true], ['asset', 'Asset ID', 'text', true], ['department', 'Receiving department', 'select:departments', true], ['assignedTo', 'Lab / room / location', 'text', true], ['person', 'Responsible staff member', 'select:employees', true], ['date', 'Assignment date', 'date', true], ['due', 'Expected return (optional)', 'date', false], ['condition', 'Condition at handover', 'select:Good|Fair|Needs service', true]],
  issue: [['item', 'Stock item', 'text', true], ['qty', 'Quantity issued', 'number', true], ['department', 'Department / destination', 'select:departments', true], ['reference', 'Issue reference', 'text', true], ['date', 'Issue date', 'date', true]],
  receipt: [['reference', 'Goods receipt note (GRN)', 'text', true], ['date', 'Receipt date', 'date', true]],
}

function EditDialog({ kind, initial, original, data, onClose, onSave }) {
  const fields = FORM_FIELDS[kind]
  const [form, setForm] = useState(() => ({ ...initial }))
  const [lines, setLines] = useState(() => initial?.lines?.length ? initial.lines.map(line => { const remaining = Math.max(0, Number(line.qty) - Number(line.receivedQty || 0) - Number(line.damagedQty || 0)); return kind === 'receipt' ? ({ item: line.item, qty: String(remaining ? '' : 0), damagedQty: '', remaining }) : ({ item: line.item || '', qty: String(line.qty || ''), price: String(line.price || ''), unit: line.unit || 'piece' }) }) : [{ item: '', qty: '', price: '', unit: 'piece' }])
  const update = (key, value) => setForm(prev => ({ ...prev, [key]: value }))
  if (!fields) return null
  const title = kind === 'issue' ? 'Issue stock to a department' : kind === 'receipt' ? 'Record goods receipt' : kind === 'maintenanceResult' ? 'Complete maintenance work order' : kind === 'purchaseOrder' ? 'Create purchase order' : kind === 'assetReturn' ? 'Record asset return' : `${original ? 'Edit' : 'Add'} ${({ item: 'stock item', asset: 'fixed asset', vendor: 'vendor', request: 'purchase request', maintenance: 'maintenance request', invoice: 'supplier invoice', assignment: 'asset assignment' })[kind] || kind}`
  const examples = { name: 'e.g. A4 copier paper', subcategory: 'e.g. Lab glassware', serial: 'e.g. DELL-OPT-7-1842', stock: 'e.g. 25', minimum: 'e.g. 5', reorder: 'e.g. 10', price: 'e.g. 285', cost: 'e.g. 68400', location: 'e.g. Main Block, CSE Lab 2', title: 'e.g. Projector shows a blue screen', assignedTo: kind === 'maintenance' ? 'e.g. Campus IT or approved vendor' : 'e.g. CSE Programming Lab 2', purpose: 'e.g. Replace 10 keyboards for the Data Structures lab', reference: 'e.g. ISS-2026-014', resolution: 'e.g. Replaced HDMI cable; display tested successfully', returnNotes: 'e.g. Returned with power cable; minor casing mark', contact: 'e.g. Ravi Kumar', phone: 'e.g. 98765 43210', email: 'e.g. orders@example.in', gstin: 'e.g. 37AABCS4567L1Z2', city: 'e.g. Vijayawada', qty: 'e.g. 10', total: 'e.g. 25000', requestedBy: 'Choose the employee who submitted this request', person: 'Choose the employee responsible for this asset' }
  const helper = { id: 'A unique reference suggested for this college workspace.', stock: original && kind === 'item' ? 'Opening stock is locked after setup. Use receipts and issues to keep quantity changes in movement history.' : 'Enter the opening quantity available in the central store.', minimum: 'The overview flags items when on hand is at or below this quantity.', reorder: 'Suggested replenishment quantity when stock reaches the alert threshold.', assignedTo: 'Enter a lab, room, library section, office, or other destination.', due: 'Leave empty if the asset has no planned return date.', department: 'Choose an active department configured for this college.', requestedBy: 'Selected from the active employee directory for this college.', person: 'Selected from the active employee directory for this college.' }
  return <div className="inv-dialog-scrim" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="inv-dialog" role="dialog" aria-modal="true" aria-labelledby="inv-dialog-title">
      <header><div><h2 id="inv-dialog-title">{title}</h2><p>Inventory changes save in this browser. Department and employee choices use this college’s active Admin records.</p></div><button type="button" className="inv-icon-button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></header>
      <form onSubmit={event => { event.preventDefault(); onSave(kind === 'request' || kind === 'receipt' ? { ...form, lines } : form) }}>
        <div className="inv-form-grid">{fields.map(([key, label, type, required]) => {
          const select = type.startsWith('select:')
          const poSelect = kind === 'invoice' && key === 'po'
          const vendorSelect = key === 'vendor' && ['invoice', 'request'].includes(kind)
          const assetSelect = ['assignment', 'maintenance'].includes(kind) && key === 'asset'
          const itemSelect = kind === 'issue' && key === 'item'
          const dynamic = ['select:departments', 'select:employees', 'select:vendors'].includes(type) || poSelect || vendorSelect || assetSelect || itemSelect
          const directoryField = ['select:departments', 'select:employees'].includes(type)
          const options = type === 'select:departments' ? data.departments : type === 'select:employees' ? data.employees : type === 'select:vendors' || vendorSelect ? data.vendors.map(vendor => ({ id: vendor.name, name: vendor.name })) : poSelect ? data.orders.filter(order => order.status === 'Received').map(order => ({ id: order.id, name: `${order.id} · ${order.vendor} · ${INR.format(order.amount)}`, vendor: order.vendor })) : assetSelect ? (kind === 'assignment' ? data.assets.filter(asset => !['Assigned', 'Maintenance', 'Archived'].includes(asset.status)) : data.assets.filter(asset => asset.status !== 'Archived' && !data.maintenance.some(row => row.asset === asset.id && row.status !== 'Resolved'))) : itemSelect ? data.items.filter(item => item.active) : []
          const optionValue = option => type === 'select:employees' ? option.fullName : type === 'select:departments' ? option.name : assetSelect ? option.id : itemSelect ? option.name : option.id
          const optionLabel = option => type === 'select:employees' ? `${option.fullName}${option.designation ? ` · ${option.designation}` : ''}` : itemSelect ? `${option.name} · ${option.stock} ${option.unit} available` : assetSelect ? `${option.id} · ${option.name}` : option.name
          return <label key={key} className={key === 'purpose' || key === 'title' || key === 'resolution' ? 'inv-span-2' : ''}><span>{label}{required && ' *'}</span>
            {select || itemSelect || assetSelect || poSelect || vendorSelect ? <><select required={required} value={form[key] || ''} onChange={event => { update(key, event.target.value); if (poSelect) update('vendor', data.orders.find(order => order.id === event.target.value)?.vendor || '') }}><option value="">{dynamic ? `Select ${label.toLowerCase()}` : 'Select an option'}</option>{dynamic && form[key] && !options.some(option => optionValue(option) === form[key]) && <option value={form[key]}>Current value: {form[key]} (not in active directory)</option>}{dynamic ? options.map(option => <option key={optionValue(option)} value={optionValue(option)}>{optionLabel(option)}</option>) : select ? type.slice(7).split('|').map(value => <option key={value}>{value}</option>) : options.map(option => <option key={optionValue(option)} value={optionValue(option)}>{optionLabel(option)}</option>)}</select>{dynamic && !options.length && <small className="inv-field-help">{poSelect ? 'No fully received purchase orders are available for invoicing.' : itemSelect ? 'No active stock items are available to issue.' : assetSelect ? 'No eligible fixed assets are available for this action.' : directoryField && data.directoryLoading ? 'Loading this college’s directory…' : directoryField && data.directoryError ? data.directoryError : type === 'select:vendors' || vendorSelect ? 'No vendors are registered yet. Add a vendor in Requests & Procurement first.' : `No active ${label.toLowerCase()} are available. Check this college’s Admin directory.`}</small>}</> : ['purpose', 'title', 'resolution', 'returnNotes'].includes(key) ? <textarea required={required} placeholder={examples[key] || 'Add a short note'} value={form[key] ?? ''} onChange={event => update(key, event.target.value)} /> : <input required={required} readOnly={(key === 'id' && Boolean(original)) || (kind === 'item' && key === 'stock' && Boolean(original))} type={type} placeholder={examples[key] || ''} min={type === 'number' ? (key === 'qty' ? '1' : '0') : undefined} step={type === 'number' ? (key === 'qty' ? '1' : '0.01') : undefined} value={form[key] ?? ''} onChange={event => update(key, event.target.value)} />}
            {helper[key] && <small className="inv-field-help">{helper[key]}</small>}
          </label>
        })}</div>
        {kind === 'request' && <div className="inv-request-lines"><div className="inv-request-lines__heading"><strong>Requested items</strong><button type="button" className="inv-link-button inv-link-button--primary" onClick={() => setLines(current => [...current, { item: '', qty: '', price: '', unit: 'piece' }])}><Plus size={13} /> Add line</button></div>
          {lines.map((line, index) => <div className="inv-line-row" key={index}>
            <label><span>Item / specification *</span><input required placeholder="e.g. USB keyboard, wired" value={line.item} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, item: event.target.value } : entry))} /></label>
            <label><span>Quantity *</span><input required type="number" min="1" placeholder="e.g. 10" value={line.qty} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, qty: event.target.value } : entry))} /></label>
            <label><span>Unit *</span><select required value={line.unit} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, unit: event.target.value } : entry))}>{['piece', 'set', 'box', 'ream', 'bottle', 'metre', 'kg'].map(unit => <option key={unit}>{unit}</option>)}</select></label>
      <label><span>Unit price (INR) *</span><input required type="number" min="0" step="0.01" placeholder="e.g. 540" value={line.price} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, price: event.target.value } : entry))} /></label>
            {lines.length > 1 && <button type="button" className="inv-icon-button" aria-label="Remove line" onClick={() => setLines(current => current.filter((_, i) => i !== index))}><X size={14} /></button>}
          </div>)}
        </div>}
        {kind === 'receipt' && <div className="inv-request-lines"><div className="inv-request-lines__heading"><strong>Order lines and delivered quantities</strong></div>{lines.map((line, index) => <div className="inv-line-row inv-receipt-row" key={`${line.item}-${index}`}><div><strong>{line.item}</strong><small>{line.remaining} units remaining</small></div><label><span>Accepted *</span><input required type="number" min="0" max={line.remaining} step="1" placeholder="e.g. 10" value={line.qty} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, qty: event.target.value } : entry))} /></label><label><span>Damaged / rejected</span><input type="number" min="0" max={line.remaining} step="1" placeholder="e.g. 1" value={line.damagedQty} onChange={event => setLines(current => current.map((entry, i) => i === index ? { ...entry, damagedQty: event.target.value } : entry))} /></label></div>)}</div>}
        <footer><button type="button" className="inv-button inv-button--quiet" onClick={onClose}>Cancel</button><button className="inv-button inv-button--primary" type="submit">{kind === 'issue' ? 'Record issue' : kind === 'receipt' ? 'Save receipt' : kind === 'maintenanceResult' ? 'Complete work order' : kind === 'purchaseOrder' ? 'Create purchase order' : kind === 'assetReturn' ? 'Record return' : `Save ${kind === 'item' ? 'item' : kind}`}</button></footer>
      </form>
    </section>
  </div>
}

function Table({ rows, fields, onAction, onReject, onEdit, actionLabel = 'Manage', page, setPage, query, onQuery, filter, onFilter, filterOptions = [], showToolsSearch = true, toolbarActions, showTools = true }) {
  const [sort, setSort] = useState({ key: '', direction: 1 })
  const pageSize = 7
  const sortedRows = useMemo(() => sort.key ? [...rows].sort((a, b) => { const av = a[sort.key] ?? ''; const bv = b[sort.key] ?? ''; const numeric = Number(av) - Number(bv); const comparison = av !== '' && bv !== '' && Number.isFinite(numeric) ? numeric : String(av).localeCompare(String(bv), 'en', { numeric: true, sensitivity: 'base' }); return comparison * sort.direction }) : rows, [rows, sort])
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize))
  const shown = sortedRows.slice((Math.min(page, totalPages) - 1) * pageSize, Math.min(page, totalPages) * pageSize)
  const sortBy = key => { setSort(current => ({ key, direction: current.key === key ? -current.direction : 1 })); setPage(1) }
  const labelFor = row => typeof actionLabel === 'function' ? actionLabel(row) : actionLabel
  const hasActions = rows.length > 0 && Boolean(onEdit || onAction && rows.some(row => labelFor(row)) || onReject && rows.some(row => row.status === 'Pending approval'))
  return <>{showTools && <div className="inv-table-tools">{showToolsSearch && <label className="inv-search"><Search size={16} /><input aria-label="Search records" value={query} onChange={event => { onQuery(event.target.value); setPage(1) }} placeholder="Search records…" /></label>}{filterOptions.length > 0 && <select className="inv-filter" aria-label="Filter by status" value={filter} onChange={event => { onFilter(event.target.value); setPage(1) }}><option value="">All statuses</option>{filterOptions.map(option => <option key={option}>{option}</option>)}</select>}{toolbarActions && <div className="inv-toolbar-actions">{toolbarActions}</div>}<span className="inv-result-count">{rows.length} records</span></div>}<div className="inv-table-scroll"><table className="inv-table"><thead><tr>{fields.map(([key, label]) => <th key={key}><button type="button" className="inv-sort" aria-sort={sort.key === key ? (sort.direction > 0 ? 'ascending' : 'descending') : 'none'} onClick={() => sortBy(key)}>{label}{sort.key === key ? (sort.direction > 0 ? ' ↑' : ' ↓') : ''}</button></th>)}{hasActions && <th>Actions</th>}</tr></thead><tbody>{shown.map((row, index) => <tr key={row.id || index}>{fields.map(([key]) => <td key={key} className={moneyKeys.has(key) ? 'inv-cell-money' : ''}>{key === 'status' ? <Status>{row[key]}</Status> : key === 'type' ? <Status>{row[key]}</Status> : key === 'active' ? <Status>{row.active ? 'Active' : 'Inactive'}</Status> : key === 'stock' ? <span className={row.stock <= row.minimum ? 'inv-stock--low' : ''}>{row[key]} {row.unit}</span> : key === 'lines' ? (row.lines || []).map(line => `${line.item} × ${line.qty} ${line.unit || ''}`).join(', ') || '—' : moneyKeys.has(key) ? INR.format(key === 'balance' ? Math.max(0, row.total - row.paid) : Number(row[key] || 0)) : ['date', 'expected', 'warranty', 'reported', 'purchased', 'due', 'returned'].includes(key) ? shortDate(row[key]) : (row[key] || '—')}</td>)}{hasActions && <td><div className="inv-row-actions">{onEdit && <button type="button" onClick={() => onEdit(row)} className="inv-icon-button inv-edit-button" title={`Edit ${row.name || row.id}`} aria-label={`Edit ${row.name || row.id}`}><Pencil size={14} /></button>}{onAction && labelFor(row) && <button onClick={() => onAction(row)} className="inv-link-button inv-link-button--primary">{labelFor(row)}</button>}{onReject && row.status === 'Pending approval' && <button onClick={() => onReject(row)} className="inv-link-button inv-link-button--danger">Reject</button>}</div></td>}</tr>)}</tbody></table>{!shown.length && <Empty title="No matching records" detail="Try changing your search or filter." />}</div><div className="inv-pagination"><span>Showing {shown.length ? (Math.min(page, totalPages) - 1) * pageSize + 1 : 0}–{(Math.min(page, totalPages) - 1) * pageSize + shown.length} of {sortedRows.length}</span><div><button disabled={page <= 1} onClick={() => setPage(Math.max(1, page - 1))} aria-label="Previous page"><ChevronLeft size={16} /></button><span>Page {Math.min(page, totalPages)} of {totalPages}</span><button disabled={page >= totalPages} onClick={() => setPage(Math.min(page, totalPages) + 1)} aria-label="Next page"><ChevronRight size={16} /></button></div></div></>
}

export default function InventoryManagement() {
  const academic = useContext(AcademicContext)
  const collegeId = academic?.selectedCollegeId || 'unselected'
  const departmentOptions = useMemo(() => (academic?.activeDepartments || academic?.departments || []).filter(isRecordActive).map(row => ({ id: row.departmentId ?? row.id, name: row.name || row.departmentName || row.title, collegeId: row.collegeId })).filter(row => row.id && row.name), [academic?.activeDepartments, academic?.departments])
  const location = useLocation()
  const navigate = useNavigate()
  const searchParams = new URLSearchParams(location.search)
  const routeViewKey = `${location.pathname}|${searchParams.get('view') || ''}|${searchParams.get('type') || ''}|${searchParams.get('search') || ''}`
  const [collegeData, setCollegeData] = useState(() => ({ [collegeId]: loadInventory(collegeId) }))
  const data = collegeData[collegeId] || loadInventory(collegeId)
  const [dialog, setDialog] = useState(null)
  const [tableState, setTableState] = useState({ key: '', query: '', filter: '' })
  const query = tableState.key === routeViewKey ? tableState.query : (searchParams.get('search') || '')
  const filter = tableState.key === routeViewKey ? tableState.filter : ''
  const setQuery = value => setTableState(current => ({ ...current, key: routeViewKey, query: value }))
  const setFilter = value => setTableState(current => ({ ...current, key: routeViewKey, filter: value }))
  const [showInactive, setShowInactive] = useState(false)
  const [pages, setPages] = useState({})
  const page = pages[routeViewKey] || 1
  const stockPage = pages[`${routeViewKey}:stock`] || 1
  const assetPage = pages[`${routeViewKey}:assets`] || 1
  const setViewPage = (key, value) => setPages(current => ({ ...current, [key]: typeof value === 'function' ? value(current[key] || 1) : value }))
  const setPage = value => setViewPage(routeViewKey, value)
  const setStockPage = value => setViewPage(`${routeViewKey}:stock`, value)
  const setAssetPage = value => setViewPage(`${routeViewKey}:assets`, value)
  const [notice, setNotice] = useState('')
  const [employeeDirectory, setEmployeeDirectory] = useState({ collegeId: '', loading: false, error: '', rows: [] })
  const setData = updater => setCollegeData(current => {
    const next = typeof updater === 'function' ? updater(current[collegeId] || loadInventory(collegeId)) : updater
    try { saveInventory(collegeId, next) } catch { setNotice('Browser storage is unavailable; demo changes may not persist after you leave this page.') }
    return { ...current, [collegeId]: next }
  })
  useEffect(() => { if (!notice) return undefined; const timer = setTimeout(() => setNotice(''), 4500); return () => clearTimeout(timer) }, [notice])
  useEffect(() => {
    if (!collegeId || collegeId === 'unselected') return undefined
    let active = true
    facultyService.list({ collegeId }).then(rows => {
      if (!active) return
      const normalized = (Array.isArray(rows) ? rows : []).map(normalizeFaculty)
      const scoped = facultyForCollege(normalized, collegeId, departmentOptions)
      const matchesCollege = normalized.filter(row => String(row.collegeId || '') === String(collegeId))
      const employees = [...new Map([...scoped, ...matchesCollege].filter(row => row.id && row.fullName && isRecordActive({ status: row.employmentStatus })).map(row => [String(row.id), { id: String(row.id), fullName: row.fullName, departmentId: row.departmentId, department: row.department, designation: row.designation, employeeCategory: row.employeeCategory }])).values()]
      setEmployeeDirectory({ collegeId, loading: false, error: '', rows: employees })
    }).catch(error => {
      if (active) setEmployeeDirectory({ collegeId, loading: false, error: error?.message || 'Employee directory could not be loaded.', rows: [] })
    })
    return () => { active = false }
  }, [collegeId, departmentOptions])
  const legacyMaintenanceRoute = location.pathname.startsWith('/inventory/maintenance')
  const legacyVendorRoute = location.pathname.startsWith('/inventory/vendors')
  const legacyInventoryPath = location.pathname.startsWith('/inventory/items') ? 'stock' : location.pathname.startsWith('/inventory/assets') ? 'assets' : ''
  const procurementTab = legacyVendorRoute ? 'vendors' : legacyMaintenanceRoute || searchParams.get('view') === 'maintenance' ? 'maintenance' : 'purchases'
  const inventoryView = legacyInventoryPath || (['stock', 'assets', 'low-stock'].includes(searchParams.get('type')) ? searchParams.get('type') : 'all')
  const pageKey = (legacyInventoryPath || location.pathname.startsWith('/inventory/register')) ? 'inventory' : (NAV.find(item => item.path === '/inventory' ? location.pathname.replace(/\/$/, '') === item.path : location.pathname.startsWith(item.path))?.id || (legacyMaintenanceRoute || legacyVendorRoute ? 'procurement' : 'overview'))
  const section = NAV.find(item => item.id === pageKey) || NAV[0]
  const title = section.label
  const totals = useMemo(() => inventoryTotals(data), [data])
  const formData = { ...data, departments: departmentOptions, employees: employeeDirectory.collegeId === collegeId ? employeeDirectory.rows : [], directoryLoading: employeeDirectory.loading || (Boolean(collegeId && collegeId !== 'unselected') && employeeDirectory.collegeId !== collegeId), directoryError: employeeDirectory.error || (collegeId === 'unselected' ? 'Select a college to load its employee directory.' : '') }
  const recentData = useMemo(() => [...data.movements].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5), [data.movements])
  const departmentAllocation = useMemo(() => data.assets.filter(asset => asset.status === 'Assigned').reduce((acc, asset) => { acc[asset.department] = (acc[asset.department] || 0) + 1; return acc }, {}), [data.assets])

  const saveRecord = form => {
    const { kind, original } = dialog
    const normalized = { ...form }
    if (kind === 'purchaseOrder') {
      const request = original
      const vendor = data.vendors.find(row => row.name === form.vendor)
      if (!request || request.status !== 'Approved' || !vendor) { setNotice('Choose an approved department request and a registered vendor before creating the order.'); return }
      const po = { id: `PO-${new Date().getFullYear()}-${String(data.orders.length + 1).padStart(3, '0')}`, vendor: vendor.name, date: new Date().toISOString().slice(0, 10), expected: form.expected || '', status: 'Ordered', received: `0 / ${request.lines?.length || 0} lines`, amount: Number(request.amount || 0), subtotal: Number(request.subtotal || request.amount || 0), gstRate: Number(request.gstRate || 0), gstAmount: Number(request.gstAmount || 0), requestId: request.id, lines: (request.lines || []).map(line => ({ ...line, receivedQty: 0, damagedQty: 0 })) }
      setData(current => ({ ...current, requests: current.requests.map(row => row.id === request.id ? { ...row, status: 'Ordered', vendor: vendor.name } : row), orders: [po, ...current.orders] }))
      setNotice(`Purchase order ${po.id} created for ${vendor.name}; record its delivery when goods arrive.`)
      setDialog(null)
      return
    }
    if (kind === 'assetReturn') {
      const assignment = original
      const needsService = ['Needs service', 'Damaged'].includes(form.condition)
      const maintenance = needsService ? { id: `MNT-${String(data.maintenance.length + 1).padStart(4, '0')}`, asset: assignment.asset, title: `Return inspection: ${form.condition.toLowerCase()}`, reported: form.returned, assignedTo: '', cost: 0, status: 'Open' } : null
      setData(current => ({ ...current, assignments: current.assignments.map(row => row.id === assignment.id ? { ...row, status: 'Returned', receiptStatus: 'Returned', returned: form.returned, returnCondition: form.condition, returnNotes: form.returnNotes || '' } : row), assets: current.assets.map(asset => asset.id === assignment.asset ? { ...asset, status: needsService ? 'Maintenance' : 'In store', condition: form.condition, location: 'Central Store' } : asset), maintenance: maintenance ? [maintenance, ...current.maintenance] : current.maintenance }))
      setNotice(`${assignment.asset} return recorded${needsService ? '; the asset is flagged for maintenance.' : ' and returned to the central store.'}`)
      setDialog(null)
      return
    }
    if (kind === 'maintenanceResult') {
      const allocation = data.assignments.find(row => row.asset === original.asset && row.status === 'Assigned')
      const readyForUse = !['Needs service', 'Damaged'].includes(form.condition)
      const serviceEntry = { date: form.resolvedOn, provider: original.assignedTo, cost: Number(form.cost || 0), resolution: form.resolution, condition: form.condition }
      setData(current => ({
        ...current,
        maintenance: current.maintenance.map(row => row.id === original.id ? { ...row, status: 'Resolved', resolvedOn: form.resolvedOn, cost: serviceEntry.cost, resolution: form.resolution, serviceHistory: [...(row.serviceHistory || []), serviceEntry] } : row),
        assets: current.assets.map(asset => asset.id === original.asset ? { ...asset, condition: form.condition, status: readyForUse ? (allocation ? 'Assigned' : 'In store') : 'Maintenance' } : asset),
      }))
      setNotice(`${original.id} completed and the asset register was updated.`)
      setDialog(null)
      return
    }
    if (kind === 'receipt') {
      const order = data.orders.find(row => row.id === original.id)
      const receiptLines = order.lines.map((line, index) => {
        const remaining = Math.max(0, Number(line.qty) - Number(line.receivedQty || 0) - Number(line.damagedQty || 0))
        const accepted = Number(form.lines[index]?.qty || 0); const damaged = Number(form.lines[index]?.damagedQty || 0)
        return { ...line, remaining, accepted, damaged }
      })
      if (receiptLines.some(line => !Number.isInteger(line.accepted) || !Number.isInteger(line.damaged) || line.accepted < 0 || line.damaged < 0 || line.accepted + line.damaged > line.remaining) || !receiptLines.some(line => line.accepted + line.damaged > 0)) { setNotice('Enter whole accepted and damaged quantities within the remaining order quantity. At least one unit must be recorded.'); return }
      const today = form.date
      const movements = receiptLines.flatMap(line => [
        ...(line.accepted ? [{ id: `MOV-${Date.now()}-${line.item}`, date: today, item: line.item, type: 'Receipt', qty: line.accepted, reference: form.reference, department: 'Central Store' }] : []),
        ...(line.damaged ? [{ id: `REJ-${Date.now()}-${line.item}`, date: today, item: line.item, type: 'Rejected goods', qty: line.damaged, reference: form.reference, department: 'Central Store' }] : []),
      ])
      const postedLines = receiptLines.map(({ remaining: _remaining, accepted, damaged, ...line }) => ({ ...line, receivedQty: Number(line.receivedQty || 0) + accepted, damagedQty: Number(line.damagedQty || 0) + damaged }))
      const complete = postedLines.every(line => Number(line.receivedQty) + Number(line.damagedQty) >= Number(line.qty))
      setData(current => {
        const items = [...current.items]
        for (const line of receiptLines) if (line.accepted > 0) {
          const index = items.findIndex(item => item.active && item.name.toLowerCase() === line.item.toLowerCase())
          if (index >= 0) items[index] = { ...items[index], stock: Number(items[index].stock) + line.accepted }
          else items.unshift({ id: `ITM-${String(items.length + 1).padStart(3, '0')}`, name: line.item, category: 'Other', subcategory: 'Received through procurement', unit: line.unit || 'piece', stock: line.accepted, minimum: 0, reorder: 0, price: Number(line.price || 0), supplier: order.vendor, active: true })
        }
        return { ...current, orders: current.orders.map(row => row.id === order.id ? { ...row, lines: postedLines, received: `${postedLines.reduce((sum, line) => sum + Number(line.receivedQty) + Number(line.damagedQty), 0)} units`, status: complete ? 'Received' : 'Partially received' } : row), items, movements: [...movements, ...current.movements] }
      })
      setNotice(`Goods receipt ${form.reference} saved. Accepted units were added to stock; rejected units were recorded separately.`)
      setDialog(null)
      return
    }
    if (kind === 'request') { normalized.lines = (form.lines || []).map(line => ({ item: line.item.trim(), qty: Number(line.qty), unit: line.unit, price: Number(line.price) })); normalized.subtotal = normalized.lines.reduce((sum, line) => sum + line.qty * line.price, 0); normalized.gstRate = Number(form.gstRate || 0); normalized.gstAmount = normalized.subtotal * normalized.gstRate / 100; normalized.amount = normalized.subtotal + normalized.gstAmount; normalized.date = new Date().toISOString().slice(0, 10); normalized.status = 'Pending approval' }
    if (kind === 'item') { for (const key of ['stock', 'minimum', 'reorder', 'price']) normalized[key] = Number(form[key] || 0); normalized.active = original ? original.active !== false : true }
    if (kind === 'asset') { normalized.cost = Number(form.cost || 0); normalized.status = original?.status || 'In store' }
    if (kind === 'vendor') normalized.outstanding = Number(form.outstanding || 0)
    if (kind === 'maintenance') { normalized.cost = Number(form.cost || 0); normalized.status = 'Open' }
    if (kind === 'invoice') { normalized.total = Number(form.total || 0); normalized.paid = 0; normalized.status = 'Pending Accounts verification' }
    if (kind === 'assignment') { normalized.status = 'Assigned'; normalized.receiptStatus = 'Awaiting confirmation' }
    if (kind === 'invoice' && !original) {
      const order = data.orders.find(row => row.id === normalized.po)
      if (!order) { setNotice('Select a purchase order that exists in this college workspace.'); return }
      if (order.status !== 'Received') { setNotice('Record the complete goods receipt before submitting its invoice to Accounts.'); return }
      if (order.vendor !== normalized.vendor) { setNotice('Invoice vendor must match the selected purchase order.'); return }
      if (!(normalized.total > 0)) { setNotice('Invoice total must be greater than ₹0.'); return }
      const invoiced = data.invoices.filter(row => row.po === order.id).reduce((sum, row) => sum + Number(row.total || 0), 0)
      if (Number(normalized.total) + invoiced > Number(order.amount || 0)) { setNotice(`Invoice total is above the remaining purchase order value of ${INR.format(Math.max(0, Number(order.amount || 0) - invoiced))}.`); return }
    }
    const key = { item: 'items', asset: 'assets', vendor: 'vendors', request: 'requests', maintenance: 'maintenance', invoice: 'invoices', assignment: 'assignments' }[kind]
    if (key && data[key].some(row => String(row.id).toLowerCase() === String(normalized.id).toLowerCase() && row.id !== original?.id)) { setNotice(`A ${kind} with this record number already exists.`); return }
    if (kind === 'asset' && normalized.serial && data.assets.some(row => row.serial && row.serial.toLowerCase() === normalized.serial.toLowerCase() && row.id !== original?.id)) { setNotice('This serial number is already in the fixed asset register.'); return }
    if (kind === 'vendor' && data.vendors.some(row => row.name.toLowerCase() === normalized.name.toLowerCase() && row.id !== original?.id)) { setNotice('A vendor with this name is already registered.'); return }
    if (kind === 'maintenance' && !original && !data.assets.some(row => row.id === normalized.asset)) { setNotice('Choose an asset from the fixed asset register.'); return }
    if (kind === 'maintenance' && !original && data.maintenance.some(row => row.asset === normalized.asset && row.status !== 'Resolved')) { setNotice('This asset already has an open work order. Resolve it before creating another.'); return }
    if (kind === 'assignment' && !original) {
      const asset = data.assets.find(row => row.id === normalized.asset)
      if (!asset) { setNotice('Choose an asset from the register before assigning it.'); return }
      if (asset.status === 'Assigned' || asset.status === 'Maintenance') { setNotice(`${asset.id} is not available for assignment.`); return }
      normalized.name = asset.name
      setData(current => ({ ...current, assignments: [normalized, ...current.assignments], assets: asset ? current.assets.map(row => row.id === asset.id ? { ...row, department: normalized.department, status: 'Assigned', location: normalized.assignedTo, condition: normalized.condition } : row) : current.assets }))
    } else if (kind === 'maintenance' && !original) {
      setData(current => ({ ...current, maintenance: [normalized, ...current.maintenance], assets: current.assets.map(row => row.id === normalized.asset ? { ...row, status: 'Maintenance', condition: 'Needs service' } : row) }))
    } else if (kind === 'issue') {
      const item = data.items.find(row => row.active && row.name.toLowerCase() === String(normalized.item).trim().toLowerCase())
      const qty = Number(normalized.qty)
      if (!item) { setNotice('Choose an active stock item from Items & Stock.'); return }
      if (!Number.isInteger(qty) || qty < 1 || qty > Number(item.stock)) { setNotice(`Enter a whole quantity from 1 to ${item.stock} ${item.unit}.`); return }
      const movement = { id: `MOV-${Date.now()}`, date: normalized.date, item: item.name, type: 'Issue', qty, reference: normalized.reference, department: normalized.department }
      setData(current => ({ ...current, items: current.items.map(row => row.id === item.id ? { ...row, stock: Number(row.stock) - qty } : row), movements: [movement, ...current.movements] }))
    } else if (kind === 'vendor' && original) {
      const oldName = original.name
      const replaceVendor = row => row.vendor === oldName ? { ...row, vendor: normalized.name } : row
      setData(current => ({ ...current,
        vendors: current.vendors.map(row => row.id === original.id ? { ...row, ...normalized } : row),
        items: current.items.map(row => row.supplier === oldName ? { ...row, supplier: normalized.name } : row), requests: current.requests.map(replaceVendor), orders: current.orders.map(replaceVendor), invoices: current.invoices.map(replaceVendor), paymentRequests: (current.paymentRequests || []).map(replaceVendor),
      }))
    } else setData(current => ({ ...current, [key]: original ? current[key].map(row => row.id === original.id ? { ...row, ...normalized } : row) : [normalized, ...current[key]] }))
    setNotice(`${kind === 'request' ? 'Purchase request' : kind[0].toUpperCase() + kind.slice(1)} ${original ? 'updated' : 'saved'} in demo workspace.`)
    setDialog(null)
  }
  const editRecord = (kind, row) => setDialog({ kind, original: row })
  const createRecord = kind => {
    const year = new Date().getFullYear()
    const prefix = { item: 'ITM', asset: `AST-${year}`, vendor: 'VEN', request: `PR-${year}`, maintenance: 'MNT', invoice: `INV-${String(year).slice(-2)}`, assignment: 'ASN' }[kind]
    if (kind === 'issue') { setDialog({ kind, initial: { qty: '1', department: departmentOptions[0]?.name || '', date: new Date().toISOString().slice(0, 10), reference: `ISS-${Date.now().toString().slice(-6)}` } }); return }
    const list = data[{ item: 'items', asset: 'assets', vendor: 'vendors', request: 'requests', maintenance: 'maintenance', invoice: 'invoices', assignment: 'assignments' }[kind]]
    const next = String(list.length + 1).padStart(3, '0')
    const id = `${prefix}-${next}`
    setDialog({ kind, initial: { id, date: new Date().toISOString().slice(0, 10), reported: new Date().toISOString().slice(0, 10), purchased: new Date().toISOString().slice(0, 10), condition: 'Good', department: kind === 'assignment' ? (departmentOptions[0]?.name || '') : undefined, assignedTo: '', gstRate: '18', vendor: data.vendors[0]?.name || '', supplier: data.vendors[0]?.name || '' } })
  }
  const patch = (key, id, values) => setData(current => ({ ...current, [key]: current[key].map(row => row.id === id ? { ...row, ...values } : row) }))

  const handleRequest = request => {
    if (request.status === 'Pending approval') { patch('requests', request.id, { status: 'Approved' }); setNotice(`${request.id} approved. You can now create a purchase order.`); return }
    if (request.status === 'Approved') {
      setDialog({ kind: 'purchaseOrder', original: request, initial: { vendor: request.vendor || data.vendors[0]?.name || '', expected: '' } })
      return
    }
    setNotice(`${request.id} is already ${request.status.toLowerCase()} and cannot be advanced again.`)
  }
  const rejectRequest = request => { patch('requests', request.id, { status: 'Rejected' }); setNotice(`${request.id} rejected. The request remains in the demo audit list.`) }
  const receiveOrder = order => {
    if (!order.lines?.length) { setNotice(`${order.id} has no order lines to receive. Add line details before recording delivery.`); return }
    setDialog({ kind: 'receipt', original: order, initial: { reference: `GRN-${order.id}-${Date.now().toString().slice(-4)}`, date: new Date().toISOString().slice(0, 10), lines: order.lines } })
  }
  const assignmentAction = row => {
    if (row.status === 'Assigned' && row.receiptStatus === 'Awaiting confirmation') {
      patch('assignments', row.id, { receiptStatus: 'Received' })
      setNotice(`${row.id} handoff marked received by the destination. The assignment remains active until the asset is returned.`)
      return
    }
    if (row.status === 'Assigned') { setDialog({ kind: 'assetReturn', original: row, initial: { returned: new Date().toISOString().slice(0, 10), condition: data.assets.find(asset => asset.id === row.asset)?.condition || 'Good', returnNotes: '' } }); return }
    else { setDialog({ kind: 'assignment', initial: { id: `ASN-${String(data.assignments.length + 100).padStart(4, '0')}`, date: new Date().toISOString().slice(0, 10), condition: 'Good' } }) }
  }
  const maintenanceAction = row => {
    if (row.status === 'Resolved') {
      patch('maintenance', row.id, { status: 'Open' })
      patch('assets', row.asset, { status: 'Maintenance' })
      setNotice(`${row.id} reopened; ${row.asset} is marked unavailable until service is completed.`)
      return
    }
    setDialog({ kind: 'maintenanceResult', original: row, initial: { resolvedOn: new Date().toISOString().slice(0, 10), condition: 'Good', cost: String(row.cost || 0), resolution: '' } })
  }
  const exportRows = rows => {
    if (!rows.length) { setNotice('There are no rows to export.'); return }
    const headers = Object.keys(rows[0]); const csv = [headers.join(','), ...rows.map(row => headers.map(key => { const value = row[key] && typeof row[key] === 'object' ? JSON.stringify(row[key]) : String(row[key] ?? ''); return `"${value.replaceAll('"', '""')}"` }).join(','))].join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `inventory-${pageKey}-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click(); URL.revokeObjectURL(url); setNotice('Report exported as CSV.')
  }

  const filteredRows = (key, filterKey = 'status') => (data[key] || []).filter(row => {
    const textMatch = !query || Object.values(row).join(' ').toLowerCase().includes(query.toLowerCase())
    const filterMatch = !filter || !filterKey || row[filterKey] === filter
    return textMatch && filterMatch
  })
  const actionFor = {
    items: row => { patch('items', row.id, { active: !row.active }); setNotice(`${row.name} ${row.active ? 'deactivated' : 'reactivated'} in the demo workspace.`) },
    assets: row => {
      if (row.status !== 'Archived' && data.assignments.some(assignment => assignment.asset === row.id && assignment.status === 'Assigned')) { setNotice(`${row.id} is still assigned. Record its return before archiving it.`); return }
      if (row.status !== 'Archived' && data.maintenance.some(request => request.asset === row.id && request.status !== 'Resolved')) { setNotice(`${row.id} has an open maintenance work order and cannot be archived yet.`); return }
      patch('assets', row.id, { status: row.status === 'Archived' ? 'In store' : 'Archived' })
      setNotice(`${row.id} ${row.status === 'Archived' ? 'restored' : 'archived'} in the register.`)
    },
    vendors: row => { setQuery(row.name); navigate(`/inventory/purchases?search=${encodeURIComponent(row.name)}`) },
    requests: handleRequest,
    orders: row => row.status === 'Received' ? setNotice(`${row.id} has already been received.`) : receiveOrder(row),
    assignments: assignmentAction,
    maintenance: maintenanceAction,
  }
  const actionsLabel = {
    items: row => row.active ? 'Deactivate' : 'Reactivate', vendors: 'Purchase history', requests: row => row.status === 'Pending approval' ? 'Approve' : row.status === 'Approved' ? 'Create PO' : '',
    assets: row => row.status === 'Archived' ? 'Restore' : 'Archive',
    orders: row => row.status === 'Received' ? '' : 'Receive goods',
    assignments: row => row.status === 'Assigned' ? (row.receiptStatus === 'Awaiting confirmation' ? 'Record recipient confirmation' : 'Record return') : 'Reassign',
    maintenance: row => row.status === 'Resolved' ? 'Reopen' : 'Resolve',
  }
  const content = () => {
    if (pageKey === 'overview') return <>
      <div className="inv-demo-banner"><ShieldCheck size={17} /><span><strong>Demo workspace</strong> · Changes save in this browser for the selected college. No Accounts, Library or Laboratory API is connected yet.</span></div>
      <section className="inv-overview-hero"><div className="inv-overview-hero__copy"><span className="inv-overview-hero__eyebrow"><Activity size={14} /> COLLEGE INVENTORY OPERATIONS</span><h2>Everything in its place.</h2><p>Monitor supplies, equipment, purchasing and handoffs across your college.</p><div className="inv-overview-hero__actions"><Link to="/inventory/items"><Package size={15} /> Manage stock</Link><Link to="/inventory/purchases"><ShoppingCart size={15} /> Review requests</Link></div></div><div className="inv-overview-hero__visual" aria-hidden="true"><span className="inv-hero-orbit inv-hero-orbit--one" /><span className="inv-hero-orbit inv-hero-orbit--two" /><span className="inv-hero-icon"><Boxes size={38} /></span><span className="inv-hero-spark inv-hero-spark--one">✦</span><span className="inv-hero-spark inv-hero-spark--two">✧</span></div><div className="inv-overview-hero__summary"><span><strong>{totals.pendingRequests}</strong><small>Requests awaiting review</small></span><span><strong>{totals.lowStock}</strong><small>Stock items to check</small></span></div></section>
      <div className="inv-metrics-grid"><Metric label="Total inventory" value={totals.itemCount + totals.assetCount} note={`${totals.itemCount} stock items · ${totals.assetCount} fixed assets`} icon={Boxes} tone="inv-tone--blue" /><Metric label="Reorder alerts" value={totals.lowStock} note={`${totals.outOfStock} currently out of stock`} icon={AlertTriangle} tone="inv-tone--amber" /><Metric label="Requests awaiting review" value={totals.pendingRequests} note="Department purchase requests" icon={FilePlus2} tone="inv-tone--violet" /><Metric label="Outstanding invoices" value={INR.format(totals.outstanding)} note={`${totals.pendingInvoices} awaiting Accounts verification`} icon={CreditCard} tone="inv-tone--green" /></div>
      <div className="inv-overview-grid">
        <section className="inv-panel"><header className="inv-panel__heading"><div><h2>Consumable stock health</h2><p>Items closest to or below their reorder level</p></div><Link to="/inventory/items">View stock <ChevronRight size={15} /></Link></header>{data.items.some(row => row.active) ? <div className="inv-stock-health">{[...data.items].filter(row => row.active).sort((a, b) => (a.stock - a.minimum) - (b.stock - b.minimum)).slice(0, 6).map(item => <div className="inv-stock-row" key={item.id}><span><b>{item.name}</b><small>{item.category} · {item.stock} {item.unit} on hand</small></span><div className="inv-stock-bar"><i style={{ width: `${Math.min(100, Math.max(item.minimum ? item.stock / (item.minimum * 2) * 100 : 100, 3))}%` }} className={item.stock <= item.minimum ? 'is-low' : ''} /></div><em>{item.stock <= item.minimum ? 'Reorder' : 'Healthy'}</em></div>)}</div> : <Empty title="No active stock items" detail="Add consumable items to start tracking on-hand quantities." />}</section>
        <section className="inv-panel"><header className="inv-panel__heading"><div><h2>Asset allocation by department</h2><p>Registered fixed assets assigned across the college</p></div><Link to="/inventory/assignments">Manage assignments <ChevronRight size={15} /></Link></header>{Object.keys(departmentAllocation).length ? <div className="inv-department-list">{Object.entries(departmentAllocation).sort((a, b) => b[1] - a[1]).map(([name, count]) => <div key={name}><span>{name}</span><div><i style={{ width: `${count / Math.max(1, totals.assetCount) * 100}%` }} /></div><b>{count}</b></div>)}</div> : <Empty title="No allocated assets" detail="Asset allocations will appear here." />}</section>
        <section className="inv-panel"><header className="inv-panel__heading"><div><h2>Recent purchase orders</h2><p>Latest supplier orders and receiving status</p></div><Link to="/inventory/purchases">Open requests & procurement <ChevronRight size={15} /></Link></header>{data.orders.length ? <div className="inv-purchase-list">{data.orders.slice(0, 4).map(order => <div key={order.id}><span className="inv-purchase-list__icon"><ShoppingCart size={15} /></span><span><b>{order.vendor}</b><small>{order.id} · {shortDate(order.date)}</small></span><span><strong>{INR.format(order.amount)}</strong><Status>{order.status}</Status></span></div>)}</div> : <Empty title="No purchase orders" detail="Approved department requests can be converted into purchase orders." />}</section>
        <section className="inv-panel"><header className="inv-panel__heading"><div><h2>Purchase and service workflow</h2><p>Procurement and maintenance requests stay together for Admin review</p></div><Link to="/inventory/purchases">Open requests <ChevronRight size={15} /></Link></header><div className="inv-workflow"><span><i>1</i>Request</span><b>→</b><span><i>2</i>Approval</span><b>→</b><span><i>3</i>Purchase order</span><b>→</b><span><i>4</i>Receive</span><b>→</b><span><i>5</i>Accounts</span></div><p className="inv-workflow-note">Equipment faults create maintenance work orders; purchase requests create orders. Both are reviewed from the Requests & Procurement screen.</p><div className="inv-overview-quick-links"><Link to="/inventory/purchases?view=maintenance"><Wrench size={15} /> Maintenance work orders</Link><Link to="/inventory/accounts"><CreditCard size={15} /> Accounts payment queue</Link></div></section>
        <section className="inv-panel inv-panel--wide"><header className="inv-panel__heading"><div><h2>Recent stock movements</h2><p>Consumable receipts, issues and rejected deliveries</p></div><Link to="/inventory/reports">Open reports <ChevronRight size={15} /></Link></header><div className="inv-table-scroll"><table className="inv-table"><thead><tr><th>Movement</th><th>Date</th><th>Item</th><th>Type</th><th>Quantity</th><th>Reference</th><th>Department / store</th></tr></thead><tbody>{recentData.map(row => <tr key={row.id}><td>{row.id}</td><td>{shortDate(row.date)}</td><td>{row.item}</td><td><Status>{row.type}</Status></td><td>{row.qty}</td><td>{row.reference}</td><td>{row.department}</td></tr>)}</tbody></table>{!recentData.length && <Empty title="No stock movements yet" detail="Receipts and consumable issues will appear here." />}</div></section>
      </div>
    </>
    if (pageKey === 'inventory') {
      const changeInventoryView = view => { setFilter(''); setQuery(''); setPage(1); setStockPage(1); setAssetPage(1); setShowInactive(false); navigate(`/inventory/register${view === 'all' ? '' : `?type=${view}`}`) }
      const stockRows = filteredRows('items', null).filter(row => (showInactive || row.active) && (inventoryView !== 'low-stock' || row.stock <= row.minimum))
      const assetRows = filteredRows('assets', null).filter(row => showInactive || row.status !== 'Archived')
      return <div className="inv-stack">
        <section className="inv-panel inv-register-panel">
          <header className="inv-panel__heading"><div><h2>College inventory register</h2><p>Search stock and fixed assets together. Choose a view to focus on consumables, serialized equipment, or reorder alerts.</p></div></header>
          <div className="inv-register-toolbar"><label className="inv-search"><Search size={16} /><input aria-label="Search all inventory" placeholder="Search inventory…" value={query} onChange={event => { setQuery(event.target.value); setStockPage(1); setAssetPage(1) }} /></label><div className="inv-segmented" role="group" aria-label="Inventory type filter">{[['all', 'All'], ['stock', 'Stock'], ['assets', 'Assets'], ['low-stock', 'Low stock']].map(([value, label]) => <button key={value} type="button" className={inventoryView === value ? 'is-active' : ''} aria-pressed={inventoryView === value} onClick={() => changeInventoryView(value)}>{label}</button>)}</div><select className="inv-filter" aria-label="Record activity filter" value={showInactive ? 'all' : 'active'} onChange={event => setShowInactive(event.target.value === 'all')}><option value="active">Active only</option><option value="all">Include archived / inactive</option></select><div className="inv-toolbar-actions">{(inventoryView === 'all' || inventoryView === 'stock' || inventoryView === 'low-stock') && <><button className="inv-button inv-button--quiet" onClick={() => createRecord('issue')}><ArrowLeftRight size={15} /> Issue stock</button><button className="inv-button inv-button--primary" onClick={() => createRecord('item')}><Plus size={15} /> Add stock</button></>}{(inventoryView === 'all' || inventoryView === 'assets') && <button className="inv-button inv-button--primary" onClick={() => createRecord('asset')}><Plus size={15} /> Add asset</button>}</div></div>
        </section>
        {(inventoryView === 'all' || inventoryView === 'stock' || inventoryView === 'low-stock') && <section className="inv-panel"><header className="inv-panel__heading"><div><h2>Consumable stock <span className="inv-count-chip">{stockRows.length}</span></h2><p>Quantity tracked and reduced when stock is issued to a department or store.</p></div></header><Table rows={stockRows} fields={columns.items} onEdit={row => editRecord('item', row)} onAction={actionFor.items} actionLabel={actionsLabel.items} page={stockPage} setPage={setStockPage} query={query} onQuery={value => { setQuery(value); setAssetPage(1) }} filter="" onFilter={() => {}} showToolsSearch={false} showTools={false} /></section>}
        {(inventoryView === 'all' || inventoryView === 'assets') && <section className="inv-panel"><header className="inv-panel__heading"><div><h2>Fixed asset register <span className="inv-count-chip">{assetRows.length}</span></h2><p>Serialized equipment, current condition, location and custody status.</p></div></header><Table rows={assetRows} fields={columns.assets} onEdit={row => editRecord('asset', row)} onAction={actionFor.assets} actionLabel={actionsLabel.assets} page={assetPage} setPage={setAssetPage} query={query} onQuery={value => { setQuery(value); setStockPage(1) }} filter="" onFilter={() => {}} showToolsSearch={false} showTools={false} /></section>}
      </div>
    }
    if (pageKey === 'assignments') return <><div className="inv-demo-banner inv-demo-banner--amber"><ArrowLeftRight size={17} /><span><strong>This is equipment custody, not consumable stock issue.</strong> Assign a serialized asset to a lab, Library, department or staff member; the asset stays in the register and a return keeps its history. Admin records the recipient’s confirmation here; the recipient portal is not connected yet.</span></div><section className="inv-panel"><header className="inv-panel__heading"><div><h2>Asset assignment and receipt history</h2><p>Track who holds each fixed asset, where it is located, its handover condition and return date.</p></div></header><Table rows={filteredRows('assignments')} fields={columns.assignments} onAction={actionFor.assignments} actionLabel={actionsLabel.assignments} page={page} setPage={setPage} query={query} onQuery={setQuery} filter={filter} onFilter={setFilter} filterOptions={['Assigned', 'Returned']} toolbarActions={<button className="inv-button inv-button--primary" onClick={() => createRecord('assignment')}><Plus size={16} /> Assign asset</button>} /></section></>
    if (pageKey === 'procurement') return <div className="inv-stack">
      <nav className="inv-request-tabs" aria-label="Procurement views"><Link aria-current={procurementTab === 'purchases' ? 'page' : undefined} className={procurementTab === 'purchases' ? 'is-active' : ''} to="/inventory/purchases">Requests & orders</Link><Link aria-current={procurementTab === 'maintenance' ? 'page' : undefined} className={procurementTab === 'maintenance' ? 'is-active' : ''} to="/inventory/purchases?view=maintenance">Maintenance</Link><Link aria-current={procurementTab === 'vendors' ? 'page' : undefined} className={procurementTab === 'vendors' ? 'is-active' : ''} to="/inventory/vendors">Vendors</Link></nav>
      {procurementTab === 'purchases' ? <><div className="inv-demo-banner"><ShoppingCart size={17} /><span><strong>Purchasing workflow:</strong> Admin reviews department requests, raises orders, records deliveries, and routes supplier invoices to Accounts.</span></div><section className="inv-panel"><header className="inv-panel__heading"><div><h2>Department purchase requests</h2><p>Review the requesting department, purpose, line items and estimate before approval.</p></div></header><Table rows={filteredRows('requests')} fields={columns.requests} onAction={actionFor.requests} onReject={rejectRequest} actionLabel={actionsLabel.requests} page={page} setPage={setPage} query={query} onQuery={setQuery} filter={filter} onFilter={setFilter} filterOptions={['Pending approval', 'Approved', 'Ordered', 'Rejected']} toolbarActions={<button className="inv-button inv-button--primary" onClick={() => createRecord('request')}><Plus size={16} /> New purchase request</button>} /></section><section className="inv-panel"><header className="inv-panel__heading"><div><h2>Purchase orders & goods receipt</h2><p>Receipts post accepted quantities to consumable stock and log rejected goods separately.</p></div></header><Table rows={filteredRows('orders')} fields={columns.orders} onAction={actionFor.orders} actionLabel={actionsLabel.orders} page={1} setPage={() => {}} query={query} onQuery={setQuery} filter="" onFilter={() => {}} /></section></> : procurementTab === 'maintenance' ? <><div className="inv-demo-banner inv-demo-banner--amber"><Wrench size={17} /><span><strong>Maintenance tracks service work on an existing asset.</strong> Use purchase requests for new equipment or spare parts.</span></div><section className="inv-panel"><header className="inv-panel__heading"><div><h2>Asset maintenance work orders</h2><p>Track service issues against registered assets, provider, estimate and resolution.</p></div></header><Table rows={filteredRows('maintenance')} fields={columns.maintenance} onAction={actionFor.maintenance} actionLabel={actionsLabel.maintenance} page={page} setPage={setPage} query={query} onQuery={setQuery} filter={filter} onFilter={setFilter} filterOptions={['Open', 'In progress', 'Resolved']} toolbarActions={<button className="inv-button inv-button--primary" onClick={() => createRecord('maintenance')}><Plus size={16} /> New maintenance request</button>} /></section></> : <section className="inv-panel"><header className="inv-panel__heading"><div><h2>Vendor directory</h2><p>Supplier contacts and invoice balances, calculated from local invoice records.</p></div></header><Table rows={filteredRows('vendors').map(vendor => ({ ...vendor, outstanding: data.invoices.filter(invoice => invoice.vendor === vendor.name).reduce((sum, invoice) => sum + Math.max(0, Number(invoice.total) - Number(invoice.paid)), 0) }))} fields={columns.vendors} onEdit={row => editRecord('vendor', row)} onAction={actionFor.vendors} actionLabel={actionsLabel.vendors} page={page} setPage={setPage} query={query} onQuery={setQuery} filter="" onFilter={() => {}} toolbarActions={<button className="inv-button inv-button--primary" onClick={() => createRecord('vendor')}><Plus size={16} /> Add vendor</button>} /></section>}
    </div>
    if (pageKey === 'accounts') return <><div className="inv-demo-banner inv-demo-banner--amber"><CreditCard size={17} /><span><strong>Accounts owns verification and payment confirmation.</strong> Inventory displays the local demo status only; these records are not sent to the Accounts portal.</span></div><section className="inv-panel"><header className="inv-panel__heading"><div><h2>Purchase invoices & payment status</h2><p>Read-only finance tracking by PO reference. Record supplier invoices from Procurement after goods are received.</p></div></header><div className="inv-account-summary"><span><small>Awaiting verification</small><b>{totals.pendingInvoices}</b></span><span><small>Outstanding balance</small><b>{INR.format(totals.outstanding)}</b></span><span><small>Paid invoices</small><b>{data.invoices.filter(row => row.status === 'Paid').length}</b></span></div><Table rows={filteredRows('invoices')} fields={columns.invoices} page={page} setPage={setPage} query={query} onQuery={setQuery} filter={filter} onFilter={setFilter} filterOptions={['Pending Accounts verification', 'Verified', 'Partially paid', 'Paid']} toolbarActions={<><button className="inv-button inv-button--quiet" onClick={() => navigate('/inventory/purchases')}><ShoppingCart size={15} /> Purchase orders</button><button className="inv-button inv-button--primary" onClick={() => createRecord('invoice')}><Plus size={15} /> Record invoice</button></>} /></section><section className="inv-panel"><header className="inv-panel__heading"><div><h2>Payment history</h2><p>Demo payment records shown for reconciliation reference.</p></div><span className="inv-result-count">{(data.payments || []).length} payments</span></header><Table rows={(data.payments || []).filter(row => !query || Object.values(row).join(' ').toLowerCase().includes(query.toLowerCase()))} fields={columns.payments} page={1} setPage={() => {}} query={query} onQuery={setQuery} filter="" onFilter={() => {}} /></section></>
    if (pageKey === 'reports') return <div className="inv-stack"><section className="inv-panel"><header className="inv-panel__heading"><div><h2>College inventory reports</h2><p>Export the current college’s demo records as CSV files for review.</p></div></header><div className="inv-report-cards">{[
      ['Stock on hand', `${data.items.length} items`, data.items], ['Fixed asset register', `${data.assets.length} assets`, data.assets], ['Department allocation', `${Object.keys(departmentAllocation).length} departments`, Object.entries(departmentAllocation).map(([department, count]) => ({ department, assetCount: count }))], ['Purchase orders', `${data.orders.length} orders`, data.orders], ['Vendor directory', `${data.vendors.length} vendors`, data.vendors], ['Expenditure & invoices', `${data.invoices.length} invoices`, data.invoices.map(row => ({ ...row, balance: Math.max(0, Number(row.total) - Number(row.paid)) }))], ['Low stock items', `${data.items.filter(row => row.active && row.stock <= row.minimum).length} alerts`, data.items.filter(row => row.active && row.stock <= row.minimum)], ['Maintenance log', `${data.maintenance.length} records`, data.maintenance], ['Stock movements', `${data.movements.length} movements`, data.movements],
    ].map(([label, value, rows]) => <button key={label} onClick={() => exportRows(rows)}><span>{label}</span><b>{value}</b><small>Download CSV <ArrowDownToLine size={13} /></small></button>)}</div></section><section className="inv-panel"><header className="inv-panel__heading"><div><h2>Stock movement history</h2><p>Search and export receipts, issues, and rejected deliveries.</p></div></header><Table rows={filteredRows('movements')} fields={columns.movements} page={page} setPage={setPage} query={query} onQuery={setQuery} filter="" onFilter={() => {}} toolbarActions={<button className="inv-button inv-button--quiet" onClick={() => exportRows(filteredRows('movements'))}><ArrowDownToLine size={15} /> Export filtered movements</button>} /></section></div>
    return null
  }

  const pageTitle = pageKey === 'overview' ? 'Inventory Management' : pageKey === 'procurement' && procurementTab !== 'purchases' ? `Requests & Procurement · ${procurementTab === 'maintenance' ? 'Maintenance' : 'Vendors'}` : title
  const pageDescription = pageKey === 'overview'
    ? 'College stock, fixed assets, purchasing and equipment allocation.'
    : pageKey === 'procurement'
      ? procurementTab === 'maintenance'
        ? 'Log asset faults, assign service work and track repairs alongside purchasing.'
        : procurementTab === 'vendors'
          ? 'Maintain supplier contacts and see invoice balances alongside purchasing.'
          : 'Department purchase requests, approvals, purchase orders and goods receipt.'
      : pageKey === 'accounts'
        ? 'Invoice status and payment records routed through Accounts.'
        : `Manage ${title.toLowerCase()} for this college.`

  return <DashboardLayout><div className="inventory-page">
    <PageHeader title={pageTitle} subtitle={pageDescription} className="inventory-page-header">
      <span className="inv-demo-chip">Demo workspace</span>
      {collegeId !== 'unselected' && <span className="inv-college-chip">College ID {collegeId}</span>}
    </PageHeader>
    <nav className="inv-nav" aria-label="Inventory sections">{NAV.map(({ id, label, path, icon: Icon }) => <Link key={id} to={path} aria-current={section.id === id ? 'page' : undefined} className={section.id === id ? 'is-active' : ''}><Icon size={16} />{label}</Link>)}</nav>
    {notice && <div className="inv-toast" role="status"><Check size={16} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}
    <div className="inv-content">{content()}{pageKey === 'accounts' && <section className="inv-panel"><header className="inv-panel__heading"><div><h2>Payment requests from Accounts</h2><p>Requests shown here are demo handoff records. Payment approval and confirmation remain with Accounts.</p></div><span className="inv-result-count">{totals.pendingPaymentRequests} awaiting action</span></header><Table rows={filteredRows('paymentRequests')} fields={columns.paymentRequests} page={page} setPage={setPage} query={query} onQuery={setQuery} filter={filter} onFilter={setFilter} filterOptions={['Payment requested', 'Approved', 'Paid', 'Rejected']} /></section>}</div>
    {dialog && <EditDialog kind={dialog.kind} initial={dialog.initial || dialog.original} original={dialog.original} data={formData} onClose={() => setDialog(null)} onSave={saveRecord} />}
  </div></DashboardLayout>
}
