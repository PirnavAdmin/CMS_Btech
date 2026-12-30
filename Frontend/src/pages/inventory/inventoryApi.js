import { API_BASE_URL, authenticatedRequest } from '../../api/apiEndpoints.js'
import { selectedCollegeId } from '../../utils/collegeScope.js'
import { getCampusModeActive, getCampusSelection, saveCampusSelection } from '../../utils/campusSelection.js'

const base = `${API_BASE_URL}/api/v1/inventory`
const endpoint = (path, query = {}) => {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined && value !== null && value !== ''))
  return `${base}${path}${params.size ? `?${params}` : ''}`
}
// The college-wide backend rejects campus headers even when the picker has a selection.
const campusRequired = new Set()
const pendingCampusLookup = new Map()
const resolveCampusId = collegeId => {
  if (!collegeId) return Promise.resolve('')
  const existing = pendingCampusLookup.get(collegeId)
  if (existing) return existing
  const lookup = authenticatedRequest(`${API_BASE_URL}/api/v1/campus-workspace/campuses?collegeId=${encodeURIComponent(collegeId)}`, { method: 'GET' })
    .then(result => {
      const payload = result?.data ?? result
      const items = Array.isArray(payload) ? payload : []
      const active = items.find(c => c?.isMainCampus === true) || items[0]
      const campusId = String(active?.campusId ?? active?.CampusId ?? active?.id ?? '')
      if (campusId && collegeId === selectedCollegeId()) saveCampusSelection(collegeId, campusId)
      return campusId
    })
    .catch(() => '')
    .finally(() => pendingCampusLookup.delete(collegeId))
  pendingCampusLookup.set(collegeId, lookup)
  return lookup
}
const request = async (path, method = 'GET', body, query) => {
  const collegeId = selectedCollegeId()
  let selected = getCampusSelection(collegeId)
  const modeActive = getCampusModeActive(collegeId)
  if (!selected && (modeActive || import.meta.env.VITE_CAMPUS_WORKSPACE_ENABLED === 'true' || campusRequired.has(collegeId))) {
    selected = await resolveCampusId(collegeId)
  }
  const scoped = modeActive || import.meta.env.VITE_CAMPUS_WORKSPACE_ENABLED === 'true' || campusRequired.has(collegeId)
  const send = async campusId => {
    const options = {
      method,
      headers: {
        ...(campusId ? { 'X-Campus-Id': campusId } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }
    try {
      return await authenticatedRequest(endpoint(path, query), options)
    } catch (error) {
      // Retry safe GET requests once on transient gateway/proxy hiccups (e.g. ngrok 502/503/504).
      if (method === 'GET' && [502, 503, 504].includes(Number(error?.status))) {
        await new Promise(resolve => setTimeout(resolve, 450))
        return await authenticatedRequest(endpoint(path, query), options)
      }
      throw error
    }
  }
  try {
    return await send(scoped ? selected : '')
  } catch (error) {
    if (error.status === 400 && error.code === 'CAMPUS_REQUIRED' &&
        method === 'GET' && collegeId === selectedCollegeId()) {
      campusRequired.add(collegeId)
      const fallbackCampus = selected || await resolveCampusId(collegeId)
      if (fallbackCampus) return send(fallbackCampus)
    }
    if (error.code === 'CAMPUS_WORKSPACE_DISABLED') campusRequired.delete(collegeId)
    throw error
  }
}

const unwrap = value => value?.data?.data ?? value?.data ?? value
const list = (value, keys) => {
  const data = unwrap(value)
  if (Array.isArray(data)) return data
  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key]
    if (Array.isArray(data?.[key?.[0]?.toUpperCase() + key?.slice(1)])) return data[key[0].toUpperCase() + key.slice(1)]
  }
  for (const key of ['items', 'records', 'results', 'data']) if (Array.isArray(data?.[key])) return data[key]
  return []
}
const value = (row, ...keys) => {
  for (const key of keys) {
    const found = Object.entries(row || {}).find(([name]) => name.replaceAll('_', '').toLowerCase() === key.replaceAll('_', '').toLowerCase())
    if (found?.[1] !== undefined && found[1] !== null) return found[1]
  }
  return undefined
}
const asBoolean = value => value === true || value === 1 || ['true', '1', 'active', 'enabled'].includes(String(value ?? '').toLowerCase())

export function normalizeInventoryItem(row) {
  const type = String(value(row, 'itemType', 'recordType', 'type', 'kind') ?? '').toLowerCase().replace(/[^a-z]/g, '')
  const status = value(row, 'status', 'recordStatus')
  const activeValue = value(row, 'isActive', 'active', 'enabled')
  const isAsset = ['asset', 'fixedasset', 'equipment'].includes(type)
  const apiId = value(row, 'id', 'itemId', 'inventoryItemId', 'assetId')
  const code = value(row, 'itemCode', 'assetTag', 'code', 'sku')
  const common = {
    ...row,
    active: activeValue == null ? status !== 'INACTIVE' : asBoolean(activeValue),
    subcategory: String(value(row, 'description', 'subcategory') ?? ''),
    id: String(code ?? apiId ?? ''),
    apiId: String(apiId ?? code ?? ''),
    name: String(value(row, 'name', 'itemName', 'assetName', 'description') ?? ''),
    category: String(value(row, 'categoryName', 'category', 'categoryLabel') ?? ''),
    department: String(value(row, 'departmentName', 'department', 'departmentCode') ?? ''),
    location: String(value(row, 'locationName', 'location', 'locationLabel') ?? ''),
    condition: String(value(row, 'condition', 'itemCondition') ?? 'Good'),
  }
  if (isAsset || value(row, 'serialNumber', 'serial') != null) {
    const state = String(status ?? 'In store')
    return { ...common, recordKind: 'asset', serial: String(value(row, 'serialNumber', 'serial') ?? ''), purchased: value(row, 'purchaseDate', 'purchased'), cost: Number(value(row, 'purchaseValue', 'purchasePrice', 'cost') ?? 0), warranty: value(row, 'warrantyUntil', 'warrantyEndDate', 'warranty'), status: state }
  }
  const quantity = Number(value(row, 'totalStock', 'quantityOnHand', 'currentStock', 'stockQuantity', 'quantity', 'stock') ?? 0)
  const rawUnit = String(value(row, 'unitOfMeasure', 'unit') ?? '').trim()
  return {
    ...common,
    recordKind: 'stock',
    code: String(code ?? apiId ?? ''),
    stock: quantity,
    minimum: Number(value(row, 'reorderLevel', 'minimumStock', 'minStock', 'reorderThreshold', 'minimum') ?? 0),
    reorder: Number(value(row, 'reorderQuantity', 'reorder') ?? 0),
    // Some older responses return the stock quantity in the unit field. Avoid
    // rendering confusing values such as "10 10" in the register.
    unit: rawUnit && !/^\d+(?:\.\d+)?$/.test(rawUnit) ? rawUnit : 'piece',
    price: Number(value(row, 'unitPrice', 'purchasePrice', 'price') ?? 0),
    supplier: String(value(row, 'supplierName', 'vendorName', 'supplier') ?? ''),
    active: activeValue === undefined ? !['inactive', 'archived', 'disabled'].includes(String(status ?? '').toLowerCase()) : asBoolean(activeValue),
  }
}

export function normalizeInventoryMovement(row) {
  return {
    ...row,
    id: String(value(row, 'id', 'movementId', 'referenceNumber') ?? ''),
    date: String(value(row, 'movementDate', 'createdAtUtc', 'createdAt', 'date') ?? '').slice(0, 10),
    item: String(value(row, 'itemName', 'name', 'item') ?? ''),
    type: String(value(row, 'movementType', 'type', 'transactionType') ?? ''),
    qty: Number(value(row, 'quantity', 'quantityChanged', 'qty') ?? 0),
    reference: String(value(row, 'reference', 'referenceNumber', 'documentNumber') ?? ''),
    department: String(value(row, 'locationName', 'departmentName', 'department', 'location') ?? ''),
    fromLocationId: value(row, 'fromLocationId'),
    toLocationId: value(row, 'toLocationId'),
  }
}

export function normalizeInventoryLookup(row) {
  if (typeof row === 'string') return { id: row, name: row }
  const id = value(row, 'id', 'categoryId', 'locationId')
  const name = value(row, 'name', 'categoryName', 'locationName', 'label')
  return { ...row, id: String(id ?? name ?? ''), name: String(name ?? id ?? '') }
}

export const inventoryApi = {
  async operation(path, method = 'GET', body) {
    return unwrap(await request('/' + path, method, body))
  },
  async pages(path) {
    const rows = []
    for (let page = 1; ; page++) {
      const result = unwrap(await request('/' + path, 'GET', undefined, { page, pageSize: 100 }))
      if (!Array.isArray(result?.items)) throw new Error('Invalid inventory response')
      rows.push(...result.items)
      if (!result.hasNext) return rows
    }
  },
  async listItems() {
    const rows = []
    let page = 1
    let hasNext = true
    while (hasNext && page <= 100) {
      const response = unwrap(await request('/items', 'GET', undefined, { page, pageSize: 100 }))
      rows.push(...list(response, ['items', 'inventoryItems']))
      hasNext = response?.hasNext === true
      page += 1
    }
    return rows.map(normalizeInventoryItem)
  },
  async getItem(id) {
    const detail = unwrap(await request(`/items/${encodeURIComponent(id)}`))
    return { ...normalizeInventoryItem(detail.item ?? detail), locations: detail.locations ?? [], recentMovements: detail.recentMovements ?? [] }
  },
  async createItem(body) { return unwrap(await request('/items', 'POST', body)) },
  async updateItem(id, body) { return unwrap(await request(`/items/${encodeURIComponent(id)}`, 'PUT', body)) },
  setItemStatus: (id, body) => request(`/items/${encodeURIComponent(id)}/status`, 'PATCH', body),
  async listCategories() { return list(await request('/categories'), ['categories']).map(normalizeInventoryLookup) },
  async createCategory(body) { return unwrap(await request('/categories', 'POST', body)) },
  async listLocations() { return list(await request('/locations'), ['locations']).map(normalizeInventoryLookup) },
  async createLocation(body) { return unwrap(await request('/locations', 'POST', body)) },
  async listMovements() {
    const rows = []
    let page = 1
    let hasNext = true
    while (hasNext && page <= 100) {
      const response = unwrap(await request('/movements', 'GET', undefined, { page, pageSize: 100 }))
      rows.push(...list(response, ['items', 'movements']))
      hasNext = response?.hasNext === true
      page += 1
    }
    return rows.map(normalizeInventoryMovement)
  },
  createMovement: body => request('/movements', 'POST', body),
  async dashboardSummary() { return unwrap(await request('/dashboard-summary')) },
  async listFinancePages(path, { silentStatuses = [403, 404] } = {}) {
    const rows = []
    for (let page = 1; page <= 20; page++) {
      const separator = path.includes('?') ? '&' : '?'
      const url = `${API_BASE_URL}/api/v1/fee-finance/${path}${separator}page=${page}&pageSize=100`
      const result = unwrap(await authenticatedRequest(url, { method: 'GET', silentStatuses, suppressApiFailureNotice: true }))
      const items = Array.isArray(result?.items) ? result.items : Array.isArray(result) ? result : []
      rows.push(...items)
      const totalPages = Number(result?.totalPages)
      if (!items.length || (Number.isFinite(totalPages) && page >= totalPages) || (!Number.isFinite(totalPages) && items.length < 100)) {
        return { items: rows, totalCount: Number.isFinite(Number(result?.totalCount)) ? Number(result.totalCount) : rows.length }
      }
    }
    return { items: rows, totalCount: rows.length }
  },
  async getFinanceDetail(path) {
    const url = `${API_BASE_URL}/api/v1/fee-finance/${path}`
    return unwrap(await authenticatedRequest(url, { method: 'GET', silentStatuses: [403, 404], suppressApiFailureNotice: true }))
  },
}

