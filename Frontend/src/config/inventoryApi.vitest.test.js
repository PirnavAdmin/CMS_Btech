import { beforeEach, describe, expect, it, vi } from 'vitest'

const { authenticatedRequest } = vi.hoisted(() => ({ authenticatedRequest: vi.fn() }))
vi.mock('../api/apiEndpoints.js', () => ({ API_BASE_URL: '', authenticatedRequest }))
vi.mock('../utils/collegeScope.js', () => ({ selectedCollegeId: () => '118' }))
vi.mock('../utils/campusSelection.js', () => ({ getCampusSelection: () => '12' }))

import { inventoryApi, normalizeInventoryItem, normalizeInventoryMovement } from '../pages/inventory/inventoryApi.js'

describe('Inventory API adapter', () => {
  beforeEach(() => {
    authenticatedRequest.mockReset()
    vi.stubEnv('VITE_CAMPUS_WORKSPACE_ENABLED', 'true')
  })
  it('omits campus headers for college-wide inventory', async () => {
    vi.stubEnv('VITE_CAMPUS_WORKSPACE_ENABLED', undefined)
    authenticatedRequest.mockResolvedValue({ data: { items: [] } })
    await inventoryApi.pages('vendors')
    expect(authenticatedRequest.mock.calls[0][1].headers).toEqual({})
  })

  it('normalizes stock and asset rows while preserving server identifiers', () => {
    expect(normalizeInventoryItem({ itemId: 17, itemCode: 'ITM-017', itemName: 'Lab gloves', quantityOnHand: 28, minimumStock: 8, unitOfMeasure: 'box', isActive: true })).toMatchObject({
      id: 'ITM-017', apiId: '17', name: 'Lab gloves', stock: 28, minimum: 8, unit: 'box', active: true, recordKind: 'stock',
    })
    expect(normalizeInventoryItem({ assetId: 9, assetTag: 'AST-009', assetName: 'Microscope', itemType: 'FixedAsset', serialNumber: 'MIC-09' })).toMatchObject({
      id: 'AST-009', apiId: '9', name: 'Microscope', serial: 'MIC-09', recordKind: 'asset',
    })
  })

  it('loads paged items and sends the selected campus header', async () => {
    authenticatedRequest.mockResolvedValue({ success: true, data: { items: [{ itemId: 5, itemCode: 'ITM-5', name: 'Paper', totalStock: 12 }], page: 1, pageSize: 100, hasNext: false } })
    await expect(inventoryApi.listItems()).resolves.toMatchObject([{ apiId: '5', name: 'Paper', stock: 12 }])
    expect(authenticatedRequest).toHaveBeenCalledWith('/api/v1/inventory/items?page=1&pageSize=100', { method: 'GET', headers: { 'X-Campus-Id': '12' } })
  })

  it('uses exact documented CRUD and status payloads', async () => {
    authenticatedRequest.mockResolvedValue({ success: true })
    const payload = { itemCode: 'ITM-018', name: 'Safety goggles', itemType: 'CONSUMABLE', categoryId: 2, unit: 'box', reorderLevel: 10, description: '' }
    await inventoryApi.createItem(payload)
    await inventoryApi.updateItem('17', payload)
    await inventoryApi.setItemStatus('17', { isActive: false })
    await inventoryApi.createMovement({ requestId: '00000000-0000-4000-8000-000000000001', itemId: 17, movementType: 'TRANSFER', quantity: 2, fromLocationId: 3, toLocationId: 7, referenceNumber: 'ISS-1', remarks: '' })
    expect(authenticatedRequest.mock.calls.map(([url, options]) => [url, options.method, options.body && JSON.parse(options.body), options.headers])).toEqual([
      ['/api/v1/inventory/items', 'POST', payload, { 'X-Campus-Id': '12', 'Content-Type': 'application/json' }],
      ['/api/v1/inventory/items/17', 'PUT', payload, { 'X-Campus-Id': '12', 'Content-Type': 'application/json' }],
      ['/api/v1/inventory/items/17/status', 'PATCH', { isActive: false }, { 'X-Campus-Id': '12', 'Content-Type': 'application/json' }],
      ['/api/v1/inventory/movements', 'POST', { requestId: '00000000-0000-4000-8000-000000000001', itemId: 17, movementType: 'TRANSFER', quantity: 2, fromLocationId: 3, toLocationId: 7, referenceNumber: 'ISS-1', remarks: '' }, { 'X-Campus-Id': '12', 'Content-Type': 'application/json' }],
    ])
  })

  it('normalizes movements and loads categories, locations, and dashboard summary', async () => {
    expect(normalizeInventoryMovement({ movementId: 4, movementDate: '2026-12-15T09:30:00Z', itemName: 'Paper', movementType: 'Issue', quantity: 2, referenceNumber: 'ISS-4', departmentName: 'CSE' })).toMatchObject({ id: '4', date: '2026-12-15', item: 'Paper', type: 'Issue', qty: 2, reference: 'ISS-4', department: 'CSE' })
    authenticatedRequest.mockImplementation(async (url = '') => {
      if (url.endsWith('/categories')) return { categories: [{ categoryId: 3, categoryName: 'Laboratory' }] }
      if (url.endsWith('/locations')) return { locations: [{ locationId: 7, locationName: 'Central Store' }] }
      if (url.includes('/movements?')) return { data: { items: [{ movementId: 1, itemName: 'Paper', movementType: 'Receipt', quantity: 4 }], hasNext: false } }
      return { data: { totalItems: 8, lowStock: 2, outOfStock: 1 } }
    })
    await expect(inventoryApi.listCategories()).resolves.toMatchObject([{ id: '3', name: 'Laboratory' }])
    await expect(inventoryApi.listLocations()).resolves.toMatchObject([{ id: '7', name: 'Central Store' }])
    await expect(inventoryApi.listMovements()).resolves.toMatchObject([{ id: '1', item: 'Paper', qty: 4 }])
    await expect(inventoryApi.dashboardSummary()).resolves.toMatchObject({ totalItems: 8, lowStock: 2, outOfStock: 1 })
  })
})
