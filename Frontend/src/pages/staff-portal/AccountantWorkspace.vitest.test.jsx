import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AccountantWorkspace from './AccountantPreview.jsx'

vi.mock('./StaffPortalLayout.jsx', () => ({ useStaffFinanceMode: () => 'staff' }))

const renderStaffAccounts = () => render(<MemoryRouter><AccountantWorkspace screen="staff-accounts" employee={{ name: 'Accountant', employeeId: 'ACC-01' }} /></MemoryRouter>)

beforeEach(() => localStorage.clear())
afterEach(cleanup)

test('Staff Accounts exposes the requested workflow tabs and searchable employee columns', () => {
  renderStaffAccounts()
  const tabs = screen.getByRole('navigation', { name: 'Staff Accounts workflow' })
  expect(within(tabs).getAllByRole('button').map(button => button.textContent.trim())).toEqual([
    'Staff Accounts', 'Staff Bank Details', 'Payroll', 'Payslips', 'Salary Structure', 'Advances & Reimbursements', 'Payroll Register', 'Tax & Salary Deductions',
  ])
  for (const heading of ['Employee Name', 'Employee ID', 'Department', 'Designation', 'Gross Salary', 'Deductions', 'Net Salary', 'Employment Status']) {
    expect(screen.getByRole('columnheader', { name: heading })).toBeTruthy()
  }
  const search = screen.getByPlaceholderText('Search name, ID or department')
  fireEvent.change(search, { target: { value: 'EMP-DEMO-014' } })
  expect(screen.getByText('Sample faculty member A')).toBeTruthy()
  expect(screen.queryByText('Sample faculty member B')).toBeNull()
})

test('Staff Accounts tabs open their existing or sample-only sections', () => {
  renderStaffAccounts()
  fireEvent.click(screen.getByRole('button', { name: 'Payslips' }))
  expect(screen.getAllByRole('heading', { name: 'Payslips' }).length).toBeGreaterThan(0)
  expect(screen.getByText('Sample faculty member A')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Salary Structure' }))
  expect(screen.getByText('Component detail unavailable')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Advances & Reimbursements' }))
  expect(screen.getAllByRole('heading', { name: 'Staff claims & advances' }).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: 'Payroll Register' }))
  expect(screen.getAllByRole('heading', { name: 'Payroll Register' }).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: 'Tax & Salary Deductions' }))
  expect(screen.getByText('Deduction components are not itemized')).toBeTruthy()
})
