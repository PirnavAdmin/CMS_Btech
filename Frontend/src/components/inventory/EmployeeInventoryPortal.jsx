import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  FiAlertCircle,
  FiBox,
  FiCheck,
  FiCheckCircle,
  FiEye,
  FiInfo,
  FiPackage,
  FiPlus,
  FiRefreshCw,
  FiRotateCcw,
  FiSearch,
  FiShoppingBag,
  FiTool,
  FiTrash2,
} from 'react-icons/fi'
import { inventoryApi } from '../../pages/inventory/inventoryApi.js'
import ViewDialog from '../ViewDialog.jsx'
import './EmployeeInventoryPortal.css'

const formatDate = value => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? String(value).slice(0, 10)
    : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

const formatMoney = value => {
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(num)
}

const statusLabel = raw => {
  const key = String(raw || '').toUpperCase()
  const map = {
    ASSIGNED: 'Assigned',
    RETURNED: 'Returned',
    PENDING: 'Pending approval',
    APPROVED: 'Approved',
    ORDERED: 'Ordered (PO created)',
    REJECTED: 'Rejected',
    OPEN: 'Open',
    IN_PROGRESS: 'In progress',
    COMPLETED: 'Resolved',
    CANCELLED: 'Cancelled',
  }
  return map[key] || (raw ? raw[0].toUpperCase() + raw.slice(1).toLowerCase().replaceAll('_', ' ') : '—')
}

const statusTone = raw => {
  const key = String(raw || '').toUpperCase()
  if (['APPROVED', 'COMPLETED', 'RETURNED', 'ORDERED'].includes(key)) return 'is-good'
  if (['REJECTED', 'CANCELLED'].includes(key)) return 'is-bad'
  if (['PENDING', 'OPEN', 'IN_PROGRESS'].includes(key)) return 'is-warn'
  if (key === 'ASSIGNED') return 'is-info'
  return ''
}

const makeRequestNumber = (prefix = 'PR') => {
  const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '')
  const suffix = String(Math.floor(100 + Math.random() * 900))
  return `${prefix}-${stamp}-${suffix}`
}

const emptyLine = () => ({ key: `${Date.now()}-${Math.random()}`, itemId: '', quantity: '1', unitPrice: '0' })

export default function EmployeeInventoryPortal({
  defaultTab = 'assets',
  visibleTabs = ['assets', 'issued', 'requests', 'supplies'],
  showKpis = true,
  hideTabBarWhenSingle = false,
  title = 'Assets & Store Requests',
  subtitle = 'Manage Central Store assets assigned to you, report repairs, and request non-book supplies from Admin.',
  defaultDepartment = 'Library',
  defaultLocation,
  locationGroupLabel,
  assetsTabLabel = 'My Assets',
  issuedBannerNote,
  requestPrefix = 'LIB-PR',
  suppliesNote = 'Request non-book consumables (barcode stickers, labels, receipt rolls, glue, stationery) from the Central Store. Library books stay separate under Book Inventory. Admin reviews your request and either issues stock from the Central Store or raises a Purchase Order.',
  requestModalSubtitle = 'Submit a purchase/supply request for non-book consumables or equipment.',
  purposePlaceholder = 'e.g. Monthly barcode stickers, thermal receipt rolls, and issue desk stationery.',
  issuePlaceholder = 'e.g. Barcode scanner cable loose, stops scanning intermittently.',
  returnPlaceholder = 'e.g. Replaced with upgraded unit.',
  emptySuppliesHint = 'Click Request supplies at the top right to ask Admin Inventory for barcode stickers, stationery, or consumables.',
  autoOpenRequestModal = false,
  onRequestModalHandled,
  showHeading = true,
  showRefreshButton = true,
  onRegisterRefresh,
}) {
  const allowedTabsKey = visibleTabs.join(',')
  const hasTab = name => visibleTabs.includes(name)
  const initialLocation = defaultLocation !== undefined ? defaultLocation : defaultDepartment
  const [tab, setTab] = useState(hasTab(defaultTab) ? defaultTab : visibleTabs[0])
  const [assetScope, setAssetScope] = useState('active')
  const [assets, setAssets] = useState([])
  const [historyAssets, setHistoryAssets] = useState([])
  const [issuedSupplies, setIssuedSupplies] = useState({ locations: [], balances: [], movements: [] })
  const [issuedStatus, setIssuedStatus] = useState('loading') // 'loading' | 'ok' | 'missing-api' | 'error'
  const [issuedError, setIssuedError] = useState('')
  const [supplyLocation, setSupplyLocation] = useState(initialLocation)
  const [requests, setRequests] = useState([])
  const [purchaseRequests, setPurchaseRequests] = useState([])
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [detailAsset, setDetailAsset] = useState(null)
  const [detailPR, setDetailPR] = useState(null)
  const [actionModal, setActionModal] = useState(null) // { kind: 'return' | 'maintenance', row }
  const [actionReason, setActionReason] = useState('')
  const [showPRModal, setShowPRModal] = useState(false)
  const [prForm, setPrForm] = useState({
    requestNumber: '',
    department: defaultDepartment,
    purpose: '',
    lines: [emptyLine()],
  })
  const [modalError, setModalError] = useState('')

  useEffect(() => {
    setTab(visibleTabs.includes(defaultTab) ? defaultTab : visibleTabs[0])
    setSearch('')
    setStatusFilter('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultTab, allowedTabsKey])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    const warnings = []
    const needAssets = visibleTabs.includes('assets')
    const needRequests = visibleTabs.includes('requests')
    const needSupplies = visibleTabs.includes('supplies')
    const needIssued = visibleTabs.includes('issued')

    const [activeRes, historyRes, reqRes, prRes, itemsRes, issuedRes] = await Promise.allSettled([
      needAssets ? inventoryApi.pages('my-assets') : Promise.resolve(null),
      needAssets ? inventoryApi.pages('my-assets/history') : Promise.resolve(null),
      needRequests ? inventoryApi.pages('my-requests') : Promise.resolve(null),
      needSupplies ? inventoryApi.pages('my-purchase-requests') : Promise.resolve(null),
      needSupplies ? inventoryApi.pages('requestable-items') : Promise.resolve(null),
      needIssued ? inventoryApi.operation(`issued-supplies${supplyLocation ? `?location=${encodeURIComponent(supplyLocation)}` : ''}`) : Promise.resolve(null),
    ])

    if (needAssets) {
      if (activeRes.status === 'fulfilled') setAssets(activeRes.value || [])
      else warnings.push(`My assets: ${activeRes.reason?.message || 'Unable to load.'}`)
      if (historyRes.status === 'fulfilled') setHistoryAssets(historyRes.value || [])
      else setHistoryAssets([])
    }

    if (needRequests) {
      if (reqRes.status === 'fulfilled') setRequests(reqRes.value || [])
      else warnings.push(`Requests: ${reqRes.reason?.message || 'Unable to load.'}`)
    }

    if (needSupplies) {
      if (prRes.status === 'fulfilled') setPurchaseRequests(prRes.value || [])
      else warnings.push(`Supply requests: ${prRes.reason?.message || 'Unable to load.'}`)
      if (itemsRes.status === 'fulfilled') setItems(itemsRes.value || [])
      else warnings.push(`Catalog items: ${itemsRes.reason?.message || 'Unable to load.'}`)
    }

    if (needIssued) {
      if (issuedRes.status === 'fulfilled' && issuedRes.value) {
        const payload = issuedRes.value
        setIssuedSupplies({
          locations: Array.isArray(payload.locations ?? payload.Locations) ? (payload.locations ?? payload.Locations) : [],
          balances: Array.isArray(payload.balances ?? payload.Balances) ? (payload.balances ?? payload.Balances) : [],
          movements: Array.isArray(payload.movements ?? payload.Movements) ? (payload.movements ?? payload.Movements) : [],
        })
        setIssuedStatus('ok')
        setIssuedError('')
      } else {
        setIssuedSupplies({ locations: [], balances: [], movements: [] })
        const status = Number(issuedRes.reason?.status)
        if (status === 404) {
          setIssuedStatus('missing-api')
          setIssuedError(`Issued Supplies API (GET /api/v1/inventory/issued-supplies) is not live on the running backend yet. Restart / redeploy the updated backend API to see papers, pens, and consumables issued to ${supplyLocation || 'your location'}.`)
        } else {
          setIssuedStatus('error')
          const msg = status === 403
            ? 'Inventory self-service permission is not active on the running backend yet. Restart the updated backend API and retry.'
            : (issuedRes.reason?.message || 'Unable to load issued supplies.')
          setIssuedError(`Issued supplies: ${msg}`)
        }
      }
    }

    if (warnings.length) {
      const has403 = [activeRes, reqRes, prRes, itemsRes, issuedRes].some(r => r.status === 'rejected' && r.reason?.status === 403)
      setError(
        has403
          ? 'Inventory self-service permission is not active on the running backend yet. Restart the updated backend API and retry.'
          : warnings.join(' · '),
      )
    }
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supplyLocation, allowedTabsKey])

  useEffect(() => { loadAll() }, [loadAll])
  useEffect(() => {
    if (onRegisterRefresh) return onRegisterRefresh(loadAll)
    return undefined
  }, [onRegisterRefresh, loadAll])

  const itemById = useMemo(() => new Map(items.map(item => [Number(item.itemId ?? item.apiId), item])), [items])
  const consumableFirstItems = useMemo(
    () => [...items].sort((a, b) => {
      const typeOrder = item => String(item.itemType || '').toUpperCase() === 'CONSUMABLE' ? 0 : 1
      return typeOrder(a) - typeOrder(b) || String(a.name || '').localeCompare(String(b.name || ''))
    }),
    [items],
  )

  const currentAssets = assetScope === 'active' ? assets : historyAssets
  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase()
    return currentAssets.filter(row => {
      const matchText = !q || [row.assetTag, row.itemName, row.serialNumber, row.locationName]
        .some(val => String(val ?? '').toLowerCase().includes(q))
      const matchStatus = !statusFilter || String(row.status || '').toUpperCase() === statusFilter
      return matchText && matchStatus
    })
  }, [currentAssets, search, statusFilter])

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase()
    return requests.filter(row => {
      const matchText = !q || [row.assetTag, row.reason, row.kind]
        .some(val => String(val ?? '').toLowerCase().includes(q))
      const matchStatus = !statusFilter || String(row.status || '').toUpperCase() === statusFilter
      return matchText && matchStatus
    })
  }, [requests, search, statusFilter])

  const filteredPRs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return purchaseRequests.filter(row => {
      const matchText = !q || [row.requestNumber, row.purpose, row.department]
        .some(val => String(val ?? '').toLowerCase().includes(q))
      const matchStatus = !statusFilter || String(row.status || '').toUpperCase() === statusFilter
      return matchText && matchStatus
    })
  }, [purchaseRequests, search, statusFilter])

  const filteredBalances = useMemo(() => {
    const q = search.trim().toLowerCase()
    return issuedSupplies.balances.filter(row =>
      !q || [row.itemName, row.itemCode, row.categoryName, row.locationName]
        .some(val => String(val ?? '').toLowerCase().includes(q)),
    )
  }, [issuedSupplies.balances, search])

  const filteredIssuedMovements = useMemo(() => {
    const q = search.trim().toLowerCase()
    return issuedSupplies.movements.filter(row =>
      !q || [row.itemName, row.itemCode, row.referenceNumber, row.remarks, row.fromLocationName, row.toLocationName]
        .some(val => String(val ?? '').toLowerCase().includes(q)),
    )
  }, [issuedSupplies.movements, search])

  const pendingAckCount = assets.filter(row => !row.acknowledgedAt).length
  const openIssueCount = requests.filter(row => ['PENDING', 'OPEN', 'IN_PROGRESS'].includes(String(row.status || '').toUpperCase())).length
  const pendingPRCount = purchaseRequests.filter(row => String(row.status || '').toUpperCase() === 'PENDING').length

  const acknowledge = async row => {
    setSaving(true)
    setNotice('')
    setError('')
    try {
      await inventoryApi.operation(`my-assets/${row.assignmentId}/acknowledge`, 'PATCH')
      setNotice(`Acknowledged receipt of asset ${row.assetTag}.`)
      await loadAll()
    } catch (err) {
      setError(err?.message || 'Could not acknowledge asset.')
    } finally {
      setSaving(false)
    }
  }

  const submitAssetAction = async event => {
    event.preventDefault()
    if (!actionModal) return
    const reason = actionReason.trim()
    if (!reason) {
      setModalError('Please enter a clear reason or issue description.')
      return
    }
    setSaving(true)
    setModalError('')
    setNotice('')
    try {
      const path = actionModal.kind === 'return'
        ? `my-assets/${actionModal.row.assignmentId}/return-request`
        : `my-assets/${actionModal.row.assignmentId}/maintenance-request`
      await inventoryApi.operation(path, 'POST', { reason })
      setNotice(
        actionModal.kind === 'return'
          ? `Return request submitted for ${actionModal.row.assetTag}. Admin Inventory will review it.`
          : `Maintenance request submitted for ${actionModal.row.assetTag}. Admin Inventory has been notified.`,
      )
      setActionModal(null)
      setActionReason('')
      await loadAll()
    } catch (err) {
      setModalError(err?.message || 'Could not submit request.')
    } finally {
      setSaving(false)
    }
  }

  const openNewPR = useCallback(() => {
    setModalError('')
    setPrForm({
      requestNumber: makeRequestNumber(requestPrefix),
      department: defaultDepartment,
      purpose: '',
      lines: [emptyLine()],
    })
    setShowPRModal(true)
  }, [requestPrefix, defaultDepartment])

  useEffect(() => {
    if (!autoOpenRequestModal || loading || !hasTab('supplies')) return
    setTab('supplies')
    openNewPR()
    onRequestModalHandled?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenRequestModal, loading, allowedTabsKey])

  const updateLine = (key, field, value) => {
    setPrForm(current => ({
      ...current,
      lines: current.lines.map(line => line.key === key ? { ...line, [field]: value } : line),
    }))
  }

  const submitPR = async event => {
    event.preventDefault()
    setModalError('')
    const requestNumber = prForm.requestNumber.trim()
    const purpose = prForm.purpose.trim()
    if (!requestNumber || !purpose) {
      setModalError('Request number and purpose are required.')
      return
    }
    const parsedLines = prForm.lines.map(line => ({
      itemId: Number(line.itemId),
      quantity: Number(line.quantity),
      unitPrice: Number(line.unitPrice || 0),
    }))
    if (!parsedLines.length || parsedLines.some(line => !line.itemId || !Number.isFinite(line.quantity) || line.quantity <= 0)) {
      setModalError('Select an inventory item and enter a valid quantity above 0 for every line.')
      return
    }
    const uniqueIds = new Set(parsedLines.map(line => line.itemId))
    if (uniqueIds.size !== parsedLines.length) {
      setModalError('Each inventory item can appear only once in a request.')
      return
    }
    for (const line of parsedLines) {
      const meta = itemById.get(line.itemId)
      if (String(meta?.itemType || '').toUpperCase() === 'ASSET' && !Number.isInteger(line.quantity)) {
        setModalError(`${meta.name} is a fixed asset; enter a whole-number quantity.`)
        return
      }
      if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) {
        setModalError('Estimated unit price cannot be negative.')
        return
      }
    }

    setSaving(true)
    setNotice('')
    try {
      await inventoryApi.operation('my-purchase-requests', 'POST', {
        requestNumber,
        department: prForm.department.trim() || defaultDepartment,
        purpose,
        lines: parsedLines,
      })
      setNotice(`Supply request ${requestNumber} submitted to Admin Inventory for approval.`)
      setShowPRModal(false)
      setTab('supplies')
      await loadAll()
    } catch (err) {
      setModalError(err?.message || 'Could not submit supply request.')
    } finally {
      setSaving(false)
    }
  }

  const openPRDetail = async row => {
    setError('')
    try {
      const data = await inventoryApi.operation(`my-purchase-requests/${row.purchaseRequestId}`)
      setDetailPR(data)
    } catch (err) {
      setError(err?.message || 'Could not load supply request details.')
    }
  }

  const prEstimatedTotal = prForm.lines.reduce(
    (sum, line) => sum + (Number(line.quantity || 0) * Number(line.unitPrice || 0)),
    0,
  )

  return <section className="emp-inv">
    {showHeading && <header className="emp-inv__head">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="emp-inv__head-actions">
        {showRefreshButton && <button type="button" className="emp-inv__btn" onClick={loadAll} disabled={loading || saving}>
          <FiRefreshCw aria-hidden="true" /> Refresh
        </button>}
        <button type="button" className="emp-inv__btn emp-inv__btn--primary" onClick={openNewPR} disabled={saving || !items.length}>
          <FiPlus aria-hidden="true" /> Request supplies
        </button>
      </div>
    </header>}

    {showKpis && <section className="emp-inv__kpis" aria-label="Inventory overview">
      <article className="emp-inv__kpi">
        <span><FiBox aria-hidden="true" /> Assigned assets</span>
        <strong>{loading ? '—' : assets.length}</strong>
        <small>{loading ? 'Tables, PCs, scanners & equipment' : `${pendingAckCount} pending ack.`}</small>
      </article>
      <article className="emp-inv__kpi">
        <span><FiPackage aria-hidden="true" /> Issued supplies</span>
        <strong>{loading ? '—' : issuedSupplies.balances.length}</strong>
        <small>Papers, pens &amp; consumables in {supplyLocation || 'all locations'}</small>
      </article>
      <article className="emp-inv__kpi">
        <span><FiTool aria-hidden="true" /> Open repair / return</span>
        <strong>{loading ? '—' : openIssueCount}</strong>
        <small>Tracked with Admin Inventory</small>
      </article>
      <article className="emp-inv__kpi">
        <span><FiShoppingBag aria-hidden="true" /> Pending supply PRs</span>
        <strong>{loading ? '—' : pendingPRCount}</strong>
        <small>Awaiting Admin approval</small>
      </article>
    </section>}

    {!(hideTabBarWhenSingle && visibleTabs.length <= 1) && <div className="emp-inv__tabs" role="tablist" aria-label="Employee inventory views">
      {hasTab('assets') && <button type="button" role="tab" aria-selected={tab === 'assets'} className={`emp-inv__tab${tab === 'assets' ? ' is-active' : ''}`} onClick={() => { setTab('assets'); setSearch(''); setStatusFilter('') }}>
        <FiBox aria-hidden="true" /> {assetsTabLabel} <span className="emp-inv__tab-count">{assets.length}</span>
      </button>}
      {hasTab('issued') && <button type="button" role="tab" aria-selected={tab === 'issued'} className={`emp-inv__tab${tab === 'issued' ? ' is-active' : ''}`} onClick={() => { setTab('issued'); setSearch(''); setStatusFilter('') }}>
        <FiPackage aria-hidden="true" /> Issued Supplies <span className="emp-inv__tab-count">{issuedSupplies.balances.length}</span>
      </button>}
      {hasTab('requests') && <button type="button" role="tab" aria-selected={tab === 'requests'} className={`emp-inv__tab${tab === 'requests' ? ' is-active' : ''}`} onClick={() => { setTab('requests'); setSearch(''); setStatusFilter('') }}>
        <FiTool aria-hidden="true" /> Return &amp; Repair Requests <span className="emp-inv__tab-count">{requests.length}</span>
      </button>}
      {hasTab('supplies') && <button type="button" role="tab" aria-selected={tab === 'supplies'} className={`emp-inv__tab${tab === 'supplies' ? ' is-active' : ''}`} onClick={() => { setTab('supplies'); setSearch(''); setStatusFilter('') }}>
        <FiShoppingBag aria-hidden="true" /> Supply Requests (to Admin) <span className="emp-inv__tab-count">{purchaseRequests.length}</span>
      </button>}
    </div>}

    {tab === 'issued' && <div className="emp-inv__banner" role="note">
      <FiInfo aria-hidden="true" />
      <span><strong>Consumables vs Fixed Assets:</strong> {issuedBannerNote || <>Consumables issued by Admin (papers, pens, markers, barcode labels, receipt rolls) appear here with live location stock and transfer history. Fixed assets (tables, chairs, PCs, scanners) appear under <strong>{assetsTabLabel}</strong>.</>}</span>
    </div>}

    {tab === 'issued' && (issuedStatus === 'missing-api' || issuedStatus === 'error') && !error && <p className="emp-inv__feedback is-error" role="alert">
      <FiAlertCircle aria-hidden="true" /> {issuedError}
    </p>}

    {tab === 'supplies' && <div className="emp-inv__banner" role="note">
      <FiInfo aria-hidden="true" />
      <span><strong>Store workflow:</strong> {suppliesNote}</span>
    </div>}

    {notice && <p className="emp-inv__feedback is-success" role="status"><FiCheckCircle aria-hidden="true" /> {notice}</p>}
    {error && <div className="emp-inv__feedback is-error" role="alert">
      <FiAlertCircle aria-hidden="true" />
      <span>{error}</span>
      <button type="button" className="emp-inv__btn emp-inv__btn--sm" style={{ marginLeft: 'auto' }} disabled={loading} onClick={loadAll}>
        <FiRefreshCw aria-hidden="true" /> Retry
      </button>
    </div>}

    {tab === 'assets' && <section className="emp-inv__card" aria-label="My assigned assets">
      <div className="emp-inv__toolbar">
        <div className="emp-inv__toolbar-left">
          <label className="emp-inv__search">
            <FiSearch aria-hidden="true" />
            <input type="search" id="emp-inv-asset-search" name="assetSearch" autoComplete="off" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search asset tag, equipment, serial or location" />
          </label>
          <select id="emp-inv-asset-scope" name="assetScope" className="emp-inv__select" aria-label="Asset list view" value={assetScope} onChange={e => { setAssetScope(e.target.value); setStatusFilter('') }}>
            <option value="active">Currently assigned</option>
            <option value="history">Full history (incl. returned)</option>
          </select>
          {assetScope === 'history' && <select id="emp-inv-asset-status" name="assetStatus" className="emp-inv__select" aria-label="Filter assets by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="RETURNED">Returned</option>
          </select>}
        </div>
      </div>

      {loading ? <div className="emp-inv__empty"><strong>Loading assigned assets…</strong></div>
        : filteredAssets.length ? <div className="emp-inv__table-wrap">
          <table className="emp-inv__table">
            <thead>
              <tr>
                <th>Asset Tag</th>
                <th>Equipment</th>
                <th>Location</th>
                <th>Serial No.</th>
                <th>Assigned</th>
                <th>Condition</th>
                <th>Status</th>
                <th className="is-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAssets.map(row => {
                const isActive = String(row.status || '').toUpperCase() === 'ASSIGNED'
                return <tr key={row.assignmentId}>
                  <td><strong>{row.assetTag}</strong></td>
                  <td>{row.itemName || '—'}</td>
                  <td>{row.locationName || '—'}</td>
                  <td>{row.serialNumber || '—'}</td>
                  <td>{formatDate(row.assignedAt)}</td>
                  <td>{statusLabel(row.handoverCondition)}</td>
                  <td>
                    <span className={`emp-inv__badge ${statusTone(row.status)}`}>{statusLabel(row.status)}</span>
                    {isActive && !row.acknowledgedAt && <span className="emp-inv__badge is-warn" style={{ marginLeft: 5 }}>Unacknowledged</span>}
                  </td>
                  <td className="is-actions">
                    <div className="emp-inv__row-actions">
                      {isActive && !row.acknowledgedAt && <button type="button" className="emp-inv__btn emp-inv__btn--sm emp-inv__btn--primary" disabled={saving} onClick={() => acknowledge(row)}>
                        <FiCheck aria-hidden="true" /> Acknowledge
                      </button>}
                      {isActive && <button type="button" className="emp-inv__btn emp-inv__btn--sm" disabled={saving} onClick={() => { setModalError(''); setActionReason(''); setActionModal({ kind: 'maintenance', row }) }}>
                        <FiTool aria-hidden="true" /> Report issue
                      </button>}
                      {isActive && <button type="button" className="emp-inv__btn emp-inv__btn--sm" disabled={saving} onClick={() => { setModalError(''); setActionReason(''); setActionModal({ kind: 'return', row }) }}>
                        <FiRotateCcw aria-hidden="true" /> Return
                      </button>}
                      <button type="button" className="emp-inv__icon-btn" title="View asset details" aria-label={`View ${row.assetTag}`} onClick={() => setDetailAsset(row)}>
                        <FiEye aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              })}
            </tbody>
          </table>
        </div>
          : <div className="emp-inv__empty">
            <FiBox aria-hidden="true" />
            <strong>{search || statusFilter ? 'No matching assets found' : 'No Central Store assets assigned yet'}</strong>
            <span>Assets issued to your staff account by College Admin (barcode scanners, PCs, printers, ACs, furniture) will appear here.</span>
          </div>}
    </section>}

    {tab === 'issued' && <>
      <section className="emp-inv__card" aria-label="Consumable stock currently at location">
        <div className="emp-inv__toolbar">
          <div className="emp-inv__toolbar-left">
            <label className="emp-inv__search">
              <FiSearch aria-hidden="true" />
              <input type="search" id="emp-inv-issued-search" name="issuedSearch" autoComplete="off" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search papers, pens, labels or ref number" />
            </label>
            <select id="emp-inv-issued-location" name="issuedLocation" className="emp-inv__select" aria-label="Filter issued supplies by location" value={supplyLocation} onChange={e => setSupplyLocation(e.target.value)}>
              {initialLocation && <option value={initialLocation}>{locationGroupLabel || `${initialLocation} locations`}</option>}
              <option value="">All campus locations</option>
              {issuedSupplies.locations.map(loc => <option key={loc.locationId} value={loc.name}>{loc.name}</option>)}
            </select>
          </div>
        </div>
        {loading ? <div className="emp-inv__empty"><strong>Loading issued supplies…</strong></div>
          : filteredBalances.length ? <div className="emp-inv__table-wrap">
            <table className="emp-inv__table">
              <thead>
                <tr>
                  <th>Item Code</th>
                  <th>Consumable Item</th>
                  <th>Category</th>
                  <th>Location</th>
                  <th className="is-num">Qty Available</th>
                </tr>
              </thead>
              <tbody>
                {filteredBalances.map(row => <tr key={`${row.locationId}-${row.itemId}`}>
                  <td><strong>{row.itemCode}</strong></td>
                  <td>{row.itemName}</td>
                  <td>{row.categoryName}</td>
                  <td>{row.locationName}</td>
                  <td className="is-num"><strong>{row.quantity}</strong> {row.unit}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
            : <div className="emp-inv__empty">
              <FiPackage aria-hidden="true" />
              <strong>{search ? 'No matching consumable items' : issuedStatus === 'missing-api' ? 'Backend restart required to load issued supplies' : issuedStatus === 'error' ? 'Issued supplies unavailable' : 'No consumable stock issued to this location yet'}</strong>
              <span>{issuedStatus === 'missing-api' ? `Once the updated backend API is restarted/deployed, papers, pens, labels, and consumables issued by Admin to ${supplyLocation || 'your location'} will appear here automatically.` : issuedStatus === 'error' ? issuedError : `When College Admin issues papers, pens, markers, or barcode labels to ${supplyLocation || 'your location'} via Inventory → Stock → Issue stock, balances will appear here.`}</span>
            </div>}
      </section>

      <section className="emp-inv__card" aria-label="Consumable issue history">
        <div className="emp-inv__toolbar">
          <strong>Recent stock issue / transfer history</strong>
        </div>
        {filteredIssuedMovements.length ? <div className="emp-inv__table-wrap">
          <table className="emp-inv__table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Item</th>
                <th className="is-num">Qty</th>
                <th>From</th>
                <th>To</th>
                <th>Reference</th>
                <th>Issued To / Note</th>
              </tr>
            </thead>
            <tbody>
              {filteredIssuedMovements.map(row => <tr key={row.movementId}>
                <td>{formatDate(row.createdAtUtc)}</td>
                <td><strong>{row.itemName}</strong> <small style={{ color: 'var(--text-muted)' }}>({row.itemCode})</small></td>
                <td className="is-num">{row.quantity} {row.unit}</td>
                <td>{row.fromLocationName || '—'}</td>
                <td>{row.toLocationName || '—'}</td>
                <td>{row.referenceNumber || '—'}</td>
                <td>{row.remarks || '—'}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
          : <div className="emp-inv__empty">
            <span>No consumable transfers or issues recorded for {supplyLocation || 'this campus'} yet.</span>
          </div>}
      </section>
    </>}

    {tab === 'requests' && <section className="emp-inv__card" aria-label="Return and maintenance requests">
      <div className="emp-inv__toolbar">
        <div className="emp-inv__toolbar-left">
          <label className="emp-inv__search">
            <FiSearch aria-hidden="true" />
            <input type="search" id="emp-inv-req-search" name="reqSearch" autoComplete="off" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search asset tag or issue reason" />
          </label>
          <select id="emp-inv-req-status" name="reqStatus" className="emp-inv__select" aria-label="Filter requests by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="PENDING">Pending approval</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="APPROVED">Approved</option>
            <option value="COMPLETED">Resolved</option>
            <option value="REJECTED">Rejected</option>
            <option value="RETURNED">Returned</option>
          </select>
        </div>
      </div>

      {loading ? <div className="emp-inv__empty"><strong>Loading requests…</strong></div>
        : filteredRequests.length ? <div className="emp-inv__table-wrap">
          <table className="emp-inv__table">
            <thead>
              <tr>
                <th>Request ID</th>
                <th>Type</th>
                <th>Asset Tag</th>
                <th>Reason / Issue</th>
                <th>Submitted</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.map(row => <tr key={`${row.kind}-${row.requestId}`}>
                <td><strong>{row.kind === 'RETURN' ? `RET-${row.requestId}` : `MNT-${row.requestId}`}</strong></td>
                <td><span className="emp-inv__badge is-info">{row.kind === 'RETURN' ? 'Return' : 'Maintenance'}</span></td>
                <td>{row.assetTag}</td>
                <td>{row.reason}</td>
                <td>{formatDate(row.requestedAt)}</td>
                <td><span className={`emp-inv__badge ${statusTone(row.status)}`}>{statusLabel(row.status)}</span></td>
              </tr>)}
            </tbody>
          </table>
        </div>
          : <div className="emp-inv__empty">
            <FiTool aria-hidden="true" />
            <strong>{search || statusFilter ? 'No matching requests' : 'No return or repair requests yet'}</strong>
            <span>Use Report issue or Return on any assigned asset under {assetsTabLabel}.</span>
          </div>}
    </section>}

    {tab === 'supplies' && <section className="emp-inv__card" aria-label="Supply purchase requests">
      <div className="emp-inv__toolbar">
        <div className="emp-inv__toolbar-left">
          <label className="emp-inv__search">
            <FiSearch aria-hidden="true" />
            <input type="search" id="emp-inv-pr-search" name="prSearch" autoComplete="off" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search request number, purpose or department" />
          </label>
          <select id="emp-inv-pr-status" name="prStatus" className="emp-inv__select" aria-label="Filter supply requests by status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="PENDING">Pending approval</option>
            <option value="APPROVED">Approved</option>
            <option value="ORDERED">Ordered</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
        {!showHeading && <button type="button" className="emp-inv__btn emp-inv__btn--primary" onClick={openNewPR} disabled={saving || !items.length}>
          <FiPlus aria-hidden="true" /> Request supplies
        </button>}
      </div>

      {loading ? <div className="emp-inv__empty"><strong>Loading supply requests…</strong></div>
        : filteredPRs.length ? <div className="emp-inv__table-wrap">
          <table className="emp-inv__table">
            <thead>
              <tr>
                <th>Request No.</th>
                <th>Purpose</th>
                <th>Department</th>
                <th>Requested On</th>
                <th>Status</th>
                <th>Admin Notes</th>
                <th className="is-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPRs.map(row => <tr key={row.purchaseRequestId}>
                <td><strong>{row.requestNumber}</strong></td>
                <td>{row.purpose}</td>
                <td>{row.department || defaultDepartment}</td>
                <td>{formatDate(row.requestedAtUtc)}</td>
                <td><span className={`emp-inv__badge ${statusTone(row.status)}`}>{statusLabel(row.status)}</span></td>
                <td>{row.decisionNotes || '—'}</td>
                <td className="is-actions">
                  <button type="button" className="emp-inv__icon-btn" title="View supply request details" aria-label={`View ${row.requestNumber}`} onClick={() => openPRDetail(row)}>
                    <FiEye aria-hidden="true" />
                  </button>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
          : <div className="emp-inv__empty">
            <FiShoppingBag aria-hidden="true" />
            <strong>{search || statusFilter ? 'No matching supply requests' : error ? 'Supply requests unavailable' : 'No supply requests submitted yet'}</strong>
            <span>{error ? 'Resolve the error banner above and click Retry to load store items and supply requests.' : items.length ? emptySuppliesHint : 'No active store items are configured yet. Ask your College Admin to add items in Inventory Management.'}</span>
          </div>}
    </section>}

    {detailAsset && <ViewDialog title={`Asset ${detailAsset.assetTag}`} subtitle={detailAsset.itemName || 'Assigned equipment'} icon={FiBox} onClose={() => setDetailAsset(null)} showExport={false}>
      <dl className="emp-inv__detail-grid">
        <div><dt>Asset Tag</dt><dd>{detailAsset.assetTag}</dd></div>
        <div><dt>Equipment</dt><dd>{detailAsset.itemName || '—'}</dd></div>
        <div><dt>Location</dt><dd>{detailAsset.locationName || '—'}</dd></div>
        <div><dt>Serial Number</dt><dd>{detailAsset.serialNumber || 'Not applicable'}</dd></div>
        <div><dt>Assigned On</dt><dd>{formatDate(detailAsset.assignedAt)}</dd></div>
        <div><dt>Acknowledged On</dt><dd>{detailAsset.acknowledgedAt ? formatDate(detailAsset.acknowledgedAt) : 'Pending acknowledgement'}</dd></div>
        <div><dt>Handover Condition</dt><dd>{statusLabel(detailAsset.handoverCondition)}</dd></div>
        <div><dt>Status</dt><dd><span className={`emp-inv__badge ${statusTone(detailAsset.status)}`}>{statusLabel(detailAsset.status)}</span></dd></div>
        {detailAsset.returnedAt && <div><dt>Returned On</dt><dd>{formatDate(detailAsset.returnedAt)}</dd></div>}
        {detailAsset.returnCondition && <div><dt>Return Condition</dt><dd>{statusLabel(detailAsset.returnCondition)}</dd></div>}
      </dl>
    </ViewDialog>}

    {detailPR && <ViewDialog title={detailPR.request?.requestNumber || 'Supply request'} subtitle="Submitted to Admin Inventory" icon={FiShoppingBag} onClose={() => setDetailPR(null)} showExport={false}>
      <dl className="emp-inv__detail-grid">
        <div><dt>Department</dt><dd>{detailPR.request?.department || defaultDepartment}</dd></div>
        <div><dt>Status</dt><dd><span className={`emp-inv__badge ${statusTone(detailPR.request?.status)}`}>{statusLabel(detailPR.request?.status)}</span></dd></div>
        <div><dt>Requested On</dt><dd>{formatDate(detailPR.request?.requestedAtUtc)}</dd></div>
        <div><dt>Reviewed On</dt><dd>{detailPR.request?.decidedAtUtc ? formatDate(detailPR.request.decidedAtUtc) : 'Pending review'}</dd></div>
        <div style={{ gridColumn: '1 / -1' }}><dt>Purpose</dt><dd>{detailPR.request?.purpose || '—'}</dd></div>
        {detailPR.request?.decisionNotes && <div style={{ gridColumn: '1 / -1' }}><dt>Admin Decision Notes</dt><dd>{detailPR.request.decisionNotes}</dd></div>}
      </dl>
      {(detailPR.lines || []).length > 0 && <>
        <table className="emp-inv__subtable">
          <thead>
            <tr>
              <th>Item</th>
              <th className="is-num">Qty</th>
              <th className="is-num">Est. Unit Price</th>
              <th className="is-num">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {detailPR.lines.map(line => {
              const meta = itemById.get(Number(line.itemId))
              const lineTotal = Number(line.quantity || 0) * Number(line.unitPrice || 0)
              return <tr key={line.itemId}>
                <td>{meta ? `${meta.name} (${meta.itemCode})` : `Item #${line.itemId}`}</td>
                <td className="is-num">{line.quantity} {meta?.unit || ''}</td>
                <td className="is-num">{formatMoney(line.unitPrice)}</td>
                <td className="is-num">{formatMoney(lineTotal)}</td>
              </tr>
            })}
          </tbody>
        </table>
        <p className="emp-inv__total-note">
          Estimated total: <strong>{formatMoney(detailPR.lines.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.unitPrice || 0), 0))}</strong>
        </p>
      </>}
    </ViewDialog>}

    {actionModal && <ViewDialog
      title={actionModal.kind === 'return' ? `Request return · ${actionModal.row.assetTag}` : `Report issue · ${actionModal.row.assetTag}`}
      subtitle={actionModal.kind === 'return' ? 'Admin Inventory will approve and record physical handover.' : 'Admin Inventory will assign repair or servicing.'}
      icon={actionModal.kind === 'return' ? FiRotateCcw : FiTool}
      onClose={() => !saving && setActionModal(null)}
      showExport={false}
      hideFooter
    >
      <form className="emp-inv__form" onSubmit={submitAssetAction}>
        {modalError && <p className="emp-inv__feedback is-error" role="alert"><FiAlertCircle aria-hidden="true" /> {modalError}</p>}
        <label>
          {actionModal.kind === 'return' ? 'Reason for returning this asset *' : 'Describe the fault or repair needed *'}
          <textarea
            id="emp-inv-action-reason"
            name="actionReason"
            required
            maxLength={300}
            value={actionReason}
            onChange={e => setActionReason(e.target.value)}
            placeholder={actionModal.kind === 'return' ? returnPlaceholder : issuePlaceholder}
          />
        </label>
        <div className="emp-inv__form-actions">
          <button type="button" className="emp-inv__btn" disabled={saving} onClick={() => setActionModal(null)}>Cancel</button>
          <button type="submit" className="emp-inv__btn emp-inv__btn--primary" disabled={saving}>
            {saving ? 'Submitting…' : actionModal.kind === 'return' ? 'Submit return request' : 'Submit repair request'}
          </button>
        </div>
      </form>
    </ViewDialog>}

    {showPRModal && <ViewDialog
      title="Request Supplies from Admin Store"
      subtitle={requestModalSubtitle}
      icon={FiShoppingBag}
      onClose={() => !saving && setShowPRModal(false)}
      showExport={false}
      hideFooter
    >
      <form className="emp-inv__form" onSubmit={submitPR}>
        {modalError && <p className="emp-inv__feedback is-error" role="alert"><FiAlertCircle aria-hidden="true" /> {modalError}</p>}
        <div className="emp-inv__form-grid">
          <label>
            Request number *
            <input id="emp-inv-pr-number" name="requestNumber" type="text" required maxLength={50} autoComplete="off" value={prForm.requestNumber} onChange={e => setPrForm(f => ({ ...f, requestNumber: e.target.value }))} />
          </label>
          <label>
            Department
            <input id="emp-inv-pr-department" name="department" type="text" maxLength={150} autoComplete="off" value={prForm.department} onChange={e => setPrForm(f => ({ ...f, department: e.target.value }))} />
          </label>
        </div>
        <label>
          Purpose *
          <textarea id="emp-inv-pr-purpose" name="purpose" required maxLength={500} value={prForm.purpose} onChange={e => setPrForm(f => ({ ...f, purpose: e.target.value }))} placeholder={purposePlaceholder} />
        </label>

        <div className="emp-inv__lines">
          <div className="emp-inv__lines-head">
            <strong>Requested items</strong>
            <button type="button" className="emp-inv__btn emp-inv__btn--sm" onClick={() => setPrForm(f => ({ ...f, lines: [...f.lines, emptyLine()] }))}>
              <FiPlus aria-hidden="true" /> Add item
            </button>
          </div>
          {prForm.lines.map((line, index) => {
            const selected = itemById.get(Number(line.itemId))
            return <div className="emp-inv__line-row" key={line.key}>
              <label>
                Item *
                <select id={`emp-inv-pr-item-${index}`} name={`lineItem-${index}`} required value={line.itemId} onChange={e => updateLine(line.key, 'itemId', e.target.value)}>
                  <option value="">Select store item</option>
                  {consumableFirstItems.map(item => (
                    <option key={item.itemId} value={item.itemId}>
                      {item.name} ({item.itemCode}) — {String(item.itemType).toUpperCase() === 'CONSUMABLE' ? `Stock: ${item.totalStock ?? 0} ${item.unit || ''}` : 'Fixed asset'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Qty{selected?.unit ? ` (${selected.unit})` : ''} *
                <input id={`emp-inv-pr-qty-${index}`} name={`lineQty-${index}`} type="number" required min="0.001" step={String(selected?.itemType || '').toUpperCase() === 'ASSET' ? '1' : '0.001'} value={line.quantity} onChange={e => updateLine(line.key, 'quantity', e.target.value)} />
              </label>
              <label>
                Est. price (₹)
                <input id={`emp-inv-pr-price-${index}`} name={`linePrice-${index}`} type="number" min="0" step="0.01" value={line.unitPrice} onChange={e => updateLine(line.key, 'unitPrice', e.target.value)} />
              </label>
              <button type="button" className="emp-inv__icon-btn" aria-label="Remove item row" title="Remove row" disabled={prForm.lines.length <= 1} onClick={() => setPrForm(f => ({ ...f, lines: f.lines.filter(row => row.key !== line.key) }))}>
                <FiTrash2 aria-hidden="true" />
              </button>
            </div>
          })}
          <p className="emp-inv__total-note">Estimated total: <strong>{formatMoney(prEstimatedTotal)}</strong> (enter 0 if price is unknown)</p>
        </div>

        <div className="emp-inv__form-actions">
          <button type="button" className="emp-inv__btn" disabled={saving} onClick={() => setShowPRModal(false)}>Cancel</button>
          <button type="submit" className="emp-inv__btn emp-inv__btn--primary" disabled={saving}>
            {saving ? 'Submitting…' : 'Submit to Admin Inventory'}
          </button>
        </div>
      </form>
    </ViewDialog>}
  </section>
}
