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
  vi.spyOn(inventoryApi, 'listFinancePages').mockImplementation(async path => {
    if (path === 'expense-requests') return { items: [{ expenseRequestId: 9, requestCode: 'EXP-2026-009', category: 'Lab supplies', description: 'Beakers', amount: 4500, vendorName: 'Labline', status: 'REQUESTED', createdAt: '2026-12-20T10:00:00Z' }], totalCount: 1 }
    if (path === 'staff-requests') return { items: [{ requestId: 5, requestCode: 'CLM-2026-005', requestType: 'CLAIM', requesterName: 'Dr. Rao', category: 'Travel', description: 'Conference travel', amount: 2200, status: 'REQUESTED', createdAt: '2026-12-19T10:00:00Z' }], totalCount: 1 }
    return { items: [], totalCount: 0 }
  })
  let status = 'PENDING'
  vi.spyOn(inventoryApi, 'pages').mockImplementation(async path => {
    if (path === 'purchase-orders') return Array.from({ length: 12 }, (_, i) => ({
      purchaseOrderId: i + 1, orderNumber: 'PO-TEST-' + (i + 1), status: 'ORDERED', totalAmount: 100, subtotal: 100,
    }))
    if (path === 'purchase-requests') return [{ purchaseRequestId: 18, requestNumber: 'PR-2026-018', status }]
    if (path === 'return-requests') return [{ requestId: 3, assignmentId: 7, assetTag: 'AST-001', responsiblePerson: 'Anita Rao', reason: 'Upgraded laptop', status: 'PENDING', requestedAt: '2026-12-21T08:00:00Z' }]
    return []
  })
  vi.spyOn(inventoryApi, 'operation').mockImplementation(async (path, method, body) => {
    if (method === 'PATCH' && body?.status) status = body.status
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
    inventoryApi.listItems.mockResolvedValue([{ id: 'I1', apiId: '1', name: 'Paper', active: true, stock: 2, minimum: 1, unit: 'ream' }])
    openInventory('/inventory/register?type=stock', { view: true })
    await screen.findByText('Paper')
    expect(screen.queryByRole('button', { name: /Add stock|Edit Paper|Deactivate|Move stock|Assign asset/ })).toBeNull()
    expect(inventoryApi.listMovements).not.toHaveBeenCalled()
    expect(inventoryApi.pages).not.toHaveBeenCalled()
  })

  it('keeps purchase requests review-only for admin (no self-create button)', async () => {
    openInventory('/inventory/purchases', { view: true, create: true })
    await screen.findByText('PR-2026-018')
    expect(screen.queryByRole('button', { name: 'New purchase request' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull()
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

  it('exposes asset types, physical assets, assignments, and return requests inside Assets register', async () => {
    openInventory('/inventory/register?type=assets')
    const assetNav = screen.getByRole('navigation', { name: 'Asset views' })
    expect(assetNav).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add asset' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Assign asset' })).toBeTruthy()

    fireEvent.click(within(assetNav).getByRole('link', { name: /Return requests/ }))
    await screen.findByRole('heading', { name: 'Employee return requests' })
    expect(await screen.findByText('RET-3')).toBeTruthy()

    fireEvent.click(within(assetNav).getByRole('link', { name: 'Asset types' }))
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
    ['/inventory/register?type=assets&assetView=returns', 'Employee return requests'],
    ['/inventory/purchases', 'Department purchase requests'],
    ['/inventory/purchases?view=orders', 'Purchase orders'],
    ['/inventory/purchases?view=maintenance', 'Maintenance work orders'],
    ['/inventory/vendors', 'Vendor directory'],
    ['/inventory/accounts', 'Accounts expense requests'],
    ['/inventory/accounts?view=staff-claims', 'Staff claims and advances'],
    ['/inventory/accounts?view=invoices', 'Supplier invoices for verification'],
    ['/inventory/accounts?view=payment-requests', 'Payments awaiting verification'],
    ['/inventory/accounts?view=payments', 'Payment history'],
    ['/inventory/reports', 'CSV exports'],
    ['/inventory/reports?view=movements', 'Stock movement history'],
  ])('renders %s with its section heading', (path, heading) => {
    openInventory(path)
    expect(screen.getByRole('heading', { name: heading })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Inventory sections' }).querySelectorAll('[aria-current="page"]')).toHaveLength(1)
  })

  it('loads live Accounts expense requests and staff claims', async () => {
    openInventory('/inventory/accounts')
    expect(await screen.findByText('EXP-2026-009')).toBeTruthy()
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Accounts views' })).getByRole('link', { name: /Staff claims/ }))
    expect(await screen.findByText('CLM-2026-005')).toBeTruthy()
  })

  it('paginates orders independently of purchase requests and resets the page when searching', async () => {
    openInventory('/inventory/purchases')
    await screen.findByText('PR-2026-018')

    const openWorklist = label => fireEvent.click(within(screen.getByRole('navigation', { name: 'Procurement views' })).getByRole('link', { name: new RegExp('^' + label) }))
    openWorklist('Purchase orders')
    await screen.findByText('PO-TEST-1')
    expect(screen.queryByRole('heading', { name: 'Department purchase requests' })).toBeNull()
    let orders = within(screen.getByRole('region', { name: 'Purchase orders' }))
    expect(orders.getByText('PO-TEST-1', { exact: true })).toBeTruthy()
    fireEvent.click(orders.getByRole('button', { name: 'Next page' }))
    expect(orders.getByText('PO-TEST-12', { exact: true })).toBeTruthy()
    expect(orders.getByText('Showing 11–12 of 12 records')).toBeTruthy()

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
    expect(orders.getByRole('button', { name: 'Next page' }).disabled).toBe(true)
  })

  it('approves a purchase request and exposes Create PO action', async () => {
    openInventory('/inventory/purchases')
    await screen.findByText('PR-2026-018')
    const request = within(screen.getByRole('row', { name: /PR-2026-018/ }))
    fireEvent.click(request.getByRole('button', { name: 'Approve' }))
    expect(await request.findByText('Approved')).toBeTruthy()
    expect(request.getByRole('button', { name: 'Create PO' })).toBeTruthy()
    expect(inventoryApi.operation).toHaveBeenCalledWith('purchase-requests/18/decision', 'PATCH', { status: 'APPROVED' })
  })

  it('loads live supplier invoices and verifies them via InventoryFinanceController', async () => {
    inventoryApi.pages.mockImplementation(async path => {
      if (path === 'supplier-invoices') return [{ invoiceId: 11, invoiceNumber: 'INV-LIVE-011', orderNumber: 'PO-2026-011', vendorName: 'Apex Labware', invoiceDate: '2026-12-28', total: 5000, paid: 0, balance: 5000, status: 'PENDING' }]
      if (path === 'payment-requests') return [{ paymentRequestId: 22, invoiceId: 11, invoiceNumber: 'INV-LIVE-011', vendorName: 'Apex Labware', paymentDate: '2026-12-29', amount: 2000, method: 'NEFT', reference: 'UTR-001', status: 'PENDING', createdBy: 7 }]
      if (path === 'payments') return [{ paymentId: 21, invoiceNumber: 'INV-LIVE-010', vendorName: 'Apex Labware', paymentDate: '2026-12-27', amount: 1200, method: 'UPI', reference: 'UPI-99' }]
      return []
    })
    openInventory('/inventory/accounts?view=invoices')
    const invRow = within(await screen.findByRole('row', { name: /INV-LIVE-011/ }))
    fireEvent.click(invRow.getByRole('button', { name: 'Verify' }))
    expect(inventoryApi.operation).toHaveBeenCalledWith('supplier-invoices/11/decision', 'PATCH', { decision: 'VERIFY', notes: '' })

    fireEvent.click(within(screen.getByRole('navigation', { name: 'Accounts views' })).getByRole('link', { name: /Payment verification/ }))
    const payRow = within(await screen.findByRole('row', { name: /PAY-22/ }))
    fireEvent.click(payRow.getByRole('button', { name: 'Verify' }))
    expect(inventoryApi.operation).toHaveBeenCalledWith('payment-requests/22/decision', 'PATCH', { decision: 'VERIFY', notes: '' })

    fireEvent.click(within(screen.getByRole('navigation', { name: 'Accounts views' })).getByRole('link', { name: /Payment history/ }))
    expect(await screen.findByText('PAY-21')).toBeTruthy()
  })
})
