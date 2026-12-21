import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AcademicContext from '../context/AcademicContext.jsx'
import InventoryManagement from '../pages/inventory/InventoryManagement.jsx'
import { inventoryApi } from '../pages/inventory/inventoryApi.js'

vi.mock('../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => <main>{children}</main> }))

const collegeId = 'inventory-workspace-test'
const departments = [{ departmentId: 1, name: 'Library', status: 'Active' }]

function openInventory(path, grant = { view: true, create: true, edit: true, export: true }) {
  const access = { isCollegeAdmin: true, permissions: { inventory_management: grant } }
  return render(<AcademicContext.Provider value={{ selectedCollegeId: collegeId, departments }}>
    <MemoryRouter initialEntries={[path]}><InventoryManagement access={access} /></MemoryRouter>
  </AcademicContext.Provider>)
}

beforeEach(() => {
  localStorage.clear()
  for (const key of ['listItems', 'listCategories', 'listLocations', 'listMovements', 'dashboardSummary']) {
    vi.spyOn(inventoryApi, key).mockResolvedValue([])
  }
  let status = 'PENDING'
  vi.spyOn(inventoryApi, 'pages').mockImplementation(async path => {
    if (path === 'purchase-orders') return Array.from({ length: 12 }, (_, i) => ({
      purchaseOrderId: i + 1, orderNumber: 'PO-TEST-' + (i + 1), status: 'ORDERED', totalAmount: 100, subtotal: 100,
    }))
    if (path === 'purchase-requests') return [{ purchaseRequestId: 18, requestNumber: 'PR-2026-018', status }]
    return []
  })
  vi.spyOn(inventoryApi, 'operation').mockImplementation(async (path, method, body) => {
    if (method === 'PATCH') status = body.status
    return { lines: [{ itemId: 3, quantity: 2, unitPrice: 50 }] }
  })
})
afterEach(() => vi.restoreAllMocks())
afterEach(cleanup)

describe('Inventory Management', () => {
  it('blocks rendering and data requests without view', () => {
    const { container } = openInventory('/inventory', { view: false, create: true })
    expect(container.textContent).toBe('')
    expect(inventoryApi.listItems).not.toHaveBeenCalled()
    expect(inventoryApi.pages).not.toHaveBeenCalled()
  })

  it('keeps the stock register read-only with only view access', async () => {
    inventoryApi.listItems.mockResolvedValue([{ id: 'I1', apiId: '1', name: 'Paper', active: true, stock: 2 }])
    openInventory('/inventory/register?type=stock', { view: true })
    await screen.findByText('Paper')
    expect(screen.queryByRole('button', { name: /Add stock|Edit Paper|Deactivate|Move stock|Assign asset/ })).toBeNull()
    expect(inventoryApi.listMovements).not.toHaveBeenCalled()
    expect(inventoryApi.pages).not.toHaveBeenCalled()
    expect(inventoryApi.pages).not.toHaveBeenCalledWith('employee-directory')
  })

  it('requires edit to approve and create to raise a request', async () => {
    openInventory('/inventory/purchases', { view: true, create: true })
    await screen.findByText('PR-2026-018')
    expect(screen.getByRole('button', { name: 'New purchase request' })).toBeTruthy()
    expect(screen.queryByRole('combobox', { name: 'Actions for PR-2026-018' })).toBeNull()
  })

  it('hides downloads when export is disabled', async () => {
    openInventory('/inventory/reports', { view: true })
    await screen.findByRole('heading', { name: 'CSV exports' })
    expect(screen.queryByRole('button', { name: /Download/ })).toBeNull()
  })

  it('loads staff only when assigning an asset', async () => {
    openInventory('/inventory/assignments')
    await screen.findByRole('heading', { name: 'Asset assignment history' })
    expect(inventoryApi.pages).not.toHaveBeenCalledWith('employee-directory')
    fireEvent.click(screen.getByRole('button', { name: 'Assign asset' }))
    await screen.findByRole('dialog')
    expect(inventoryApi.pages).toHaveBeenCalledWith('employee-directory')
  })

  it('keeps asset types, physical assets, and assignments inside the Assets register view', async () => {
    openInventory('/inventory/register?type=assets')
    expect(screen.getByRole('navigation', { name: 'Asset views' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add asset' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Assign asset' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Asset Assignments' })).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Asset types' }))
    await screen.findByRole('heading', { name: 'Asset types and models' })
    expect(screen.getByRole('button', { name: 'Add asset type' })).toBeTruthy()
  })

  it('groups add, receive, and issue actions in the Stock register view', () => {
    openInventory('/inventory/register?type=stock')
    expect(screen.getByRole('button', { name: 'Add stock' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Receive stock' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Issue stock' })).toBeTruthy()
  })

  it.each([
    ['/inventory', 'Stock health'],
    ['/inventory/register', 'Consumable stock'],
    ['/inventory/assets', 'Fixed assets'],
    ['/inventory/register?type=low-stock', 'Low stock'],
    ['/inventory/assignments', 'Asset assignment history'],
    ['/inventory/purchases', 'Department purchase requests'],
    ['/inventory/purchases?view=orders', 'Purchase orders'],
    ['/inventory/purchases?view=maintenance', 'Maintenance work orders'],
    ['/inventory/vendors', 'Vendor directory'],
    ['/inventory/accounts', 'Supplier invoices'],
    ['/inventory/accounts?view=payment-requests', 'Payment requests'],
    ['/inventory/accounts?view=payments', 'Payment history'],
    ['/inventory/reports', 'CSV exports'],
    ['/inventory/reports?view=movements', 'Stock movement history'],
  ])('renders %s with its section heading', (path, heading) => {
    openInventory(path)
    expect(screen.getByRole('heading', { name: heading })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Inventory sections' }).querySelectorAll('[aria-current="page"]')).toHaveLength(1)
  })

  it('paginates orders independently of purchase requests and resets the page when searching', async () => {
    openInventory('/inventory/purchases')
    await screen.findByText('PR-2026-018')

    const openWorklist = label => fireEvent.click(within(screen.getByRole('navigation', { name: 'Procurement views' })).getByRole('link', { name: label }))
    openWorklist('Purchase orders')
    await screen.findByText('PO-TEST-1')
    expect(screen.queryByRole('heading', { name: 'Department purchase requests' })).toBeNull()
    let orders = within(screen.getByRole('region', { name: 'Purchase orders' }))
    expect(orders.getByText('PO-TEST-1', { exact: true })).toBeTruthy()
    fireEvent.click(orders.getByRole('button', { name: 'Next page of purchase orders' }))
    expect(orders.getByText('PO-TEST-12', { exact: true })).toBeTruthy()
    expect(orders.getByText('Page 2 of 2')).toBeTruthy()

    openWorklist('Purchase requests')
    await screen.findByText('PR-2026-018')
    const requests = within(screen.getByRole('region', { name: 'Department purchase requests' }))
    fireEvent.change(requests.getByRole('combobox', { name: 'Filter department purchase requests by status' }), { target: { value: 'Rejected' } })
    openWorklist('Purchase orders')
    await screen.findByText('PO-TEST-12')
    orders = within(screen.getByRole('region', { name: 'Purchase orders' }))
    expect(orders.getByText('PO-TEST-12', { exact: true })).toBeTruthy()

    fireEvent.change(orders.getByRole('searchbox', { name: 'Search purchase orders' }), { target: { value: 'PO-TEST-12' } })
    expect(orders.getByText('PO-TEST-12', { exact: true })).toBeTruthy()
    expect(orders.queryByRole('button', { name: 'Next page of purchase orders' })).toBeNull()
  })

  it('keeps procurement actions accessible in the page header and the row menu', async () => {
    openInventory('/inventory/purchases')
    await screen.findByText('PR-2026-018')
    const header = screen.getByRole('heading', { level: 1, name: 'Requests & Procurement' }).closest('header')
    expect(within(header).getByRole('button', { name: 'New purchase request' })).toBeTruthy()

    const request = within(screen.getByRole('row', { name: /PR-2026-018/ }))
    fireEvent.change(request.getByRole('combobox', { name: 'Actions for PR-2026-018' }), { target: { value: 'approve' } })
    expect(await request.findByText('Approved')).toBeTruthy()
    expect(request.getByRole('button', { name: 'Create PO' })).toBeTruthy()
    expect(inventoryApi.operation).toHaveBeenCalledWith('purchase-requests/18/decision', 'PATCH', { status: 'APPROVED' })
  })
})
