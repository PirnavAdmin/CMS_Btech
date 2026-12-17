import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AcademicContext from '../context/AcademicContext.jsx'
import InventoryManagement from '../pages/inventory/InventoryManagement.jsx'
import { loadInventory, saveInventory } from '../pages/inventory/inventoryDemoStore.js'

vi.mock('../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => <main>{children}</main> }))
vi.mock('../services/facultyService.js', () => ({ facultyService: { list: async () => [] }, normalizeFaculty: row => row }))

const collegeId = 'inventory-workspace-test'
const departments = [{ departmentId: 1, name: 'Library', status: 'Active' }]

function openInventory(path) {
  return render(<AcademicContext.Provider value={{ selectedCollegeId: collegeId, departments }}>
    <MemoryRouter initialEntries={[path]}><InventoryManagement /></MemoryRouter>
  </AcademicContext.Provider>)
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Inventory Management', () => {
  it.each([
    ['/inventory', 'Stock health'],
    ['/inventory/register', 'Consumable stock'],
    ['/inventory/assets', 'Fixed assets'],
    ['/inventory/register?type=low-stock', 'Low stock'],
    ['/inventory/assignments', 'Assignment history'],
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

  it('paginates orders independently of purchase requests and resets the page when searching', () => {
    const data = loadInventory(collegeId)
    data.orders = Array.from({ length: 12 }, (_, index) => ({ ...data.orders[0], id: `PO-TEST-${index + 1}` }))
    saveInventory(collegeId, data)
    openInventory('/inventory/purchases')

    const openWorklist = label => fireEvent.click(within(screen.getByRole('navigation', { name: 'Procurement views' })).getByRole('link', { name: label }))
    openWorklist('Purchase orders')
    expect(screen.queryByRole('heading', { name: 'Department purchase requests' })).toBeNull()
    let orders = within(screen.getByRole('region', { name: 'Purchase orders' }))
    expect(orders.getByText('PO-TEST-1', { exact: true })).toBeTruthy()
    fireEvent.click(orders.getByRole('button', { name: 'Next page of purchase orders' }))
    expect(orders.getByText('PO-TEST-12', { exact: true })).toBeTruthy()
    expect(orders.getByText('Page 2 of 2')).toBeTruthy()

    openWorklist('Purchase requests')
    const requests = within(screen.getByRole('region', { name: 'Department purchase requests' }))
    fireEvent.change(requests.getByRole('combobox', { name: 'Filter department purchase requests by status' }), { target: { value: 'Rejected' } })
    openWorklist('Purchase orders')
    orders = within(screen.getByRole('region', { name: 'Purchase orders' }))
    expect(orders.getByText('PO-TEST-12', { exact: true })).toBeTruthy()

    fireEvent.change(orders.getByRole('searchbox', { name: 'Search purchase orders' }), { target: { value: 'PO-TEST-12' } })
    expect(orders.getByText('PO-TEST-12', { exact: true })).toBeTruthy()
    expect(orders.queryByRole('button', { name: 'Next page of purchase orders' })).toBeNull()
  })

  it('keeps procurement actions accessible in the page header and the row menu', () => {
    openInventory('/inventory/purchases')
    const header = screen.getByRole('heading', { level: 1, name: 'Requests & Procurement' }).closest('header')
    expect(within(header).getByRole('button', { name: 'New purchase request' })).toBeTruthy()

    const request = within(screen.getByRole('row', { name: /PR-2026-018/ }))
    fireEvent.change(request.getByRole('combobox', { name: 'Actions for PR-2026-018' }), { target: { value: 'approve' } })
    expect(request.getByText('Approved')).toBeTruthy()
    expect(request.getByRole('button', { name: 'Create PO' })).toBeTruthy()
    expect(loadInventory(collegeId).requests.find(row => row.id === 'PR-2026-018').status).toBe('Approved')
  })
})
