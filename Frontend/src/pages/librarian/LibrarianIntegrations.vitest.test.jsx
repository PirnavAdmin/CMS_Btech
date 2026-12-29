import React from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AcademicProvider } from '../../context/AcademicContext.jsx'
import EmployeeInventoryPortal from '../../components/inventory/EmployeeInventoryPortal.jsx'
import LibrarianDailyAttendance from './LibrarianDailyAttendance.jsx'

const makeJwt = payload => {
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.sig`
}

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json' },
})

const LIBRARIAN_ACCESS = {
  success: true,
  data: {
    userId: 84,
    profileCompleted: true,
    roleCodes: ['LIBRARIAN'],
    collegeId: 118,
    primaryCollegeId: 118,
    mappedCollegeIds: [118],
    isSuperAdmin: false,
    isCollegeAdmin: false,
    permissions: {
      library: { view: true, create: true, edit: true, delete: false, export: true },
    },
  },
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  const token = makeJwt({ sub: '84', role: 'LIBRARIAN', collegeId: '118' })
  localStorage.setItem('btech-authenticated', 'true')
  localStorage.setItem('btech-access-token', token)
  localStorage.setItem('btech-user-role', 'staff')
  localStorage.setItem('btech-user-display-role', 'Librarian')
  localStorage.setItem('btech-user-college-id', '118')
  localStorage.setItem('pirnav_academic_context', JSON.stringify({ collegeId: '118', academicYearId: '' }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('EmployeeInventoryPortal loads assigned assets, acknowledges receipt, and submits a supply request', async () => {
  const calls = []
  let acknowledged = false
  const fetchMock = vi.fn((url, options = {}) => {
    const u = String(url)
    const method = options.method || 'GET'
    calls.push({ url: u, method, body: options.body ? JSON.parse(options.body) : null })

    if (u.includes('/api/v1/inventory/my-assets/history')) {
      return Promise.resolve(jsonResponse({ success: true, data: { items: [], page: 1, pageSize: 100, hasNext: false } }))
    }
    if (u.includes('/my-assets/41/acknowledge') && method === 'PATCH') {
      acknowledged = true
      return Promise.resolve(jsonResponse({ success: true, data: { assignmentId: 41, acknowledged: true } }))
    }
    if (u.includes('/api/v1/inventory/my-assets')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: {
          items: [{
            assignmentId: 41,
            assetId: 9,
            assetTag: 'LIB-SCN-001',
            itemName: 'Barcode Scanner',
            locationName: 'Central Library',
            serialNumber: 'SN-SCAN-88',
            assignedAt: '2026-12-20T10:00:00Z',
            acknowledgedAt: acknowledged ? '2026-12-24T12:00:00Z' : null,
            handoverCondition: 'GOOD',
            status: 'ASSIGNED',
          }],
          page: 1,
          pageSize: 100,
          hasNext: false,
        },
      }))
    }
    if (u.includes('/api/v1/inventory/my-requests')) {
      return Promise.resolve(jsonResponse({ success: true, data: { items: [], page: 1, pageSize: 100, hasNext: false } }))
    }
    if (u.includes('/api/v1/inventory/my-purchase-requests') && method === 'POST') {
      return Promise.resolve(jsonResponse({ success: true, data: { purchaseRequestId: 77, status: 'PENDING', subtotal: 500 } }, 201))
    }
    if (u.includes('/api/v1/inventory/my-purchase-requests')) {
      return Promise.resolve(jsonResponse({ success: true, data: { items: [], page: 1, pageSize: 100, hasNext: false } }))
    }
    if (u.includes('/api/v1/inventory/issued-supplies')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: {
          locations: [{ locationId: 1, code: 'LIB', name: 'Library' }],
          balances: [{ itemId: 5, itemCode: 'ITM-LBL-01', itemName: 'Barcode Labels Roll', categoryName: 'Stationery', unit: 'roll', locationId: 1, locationName: 'Library', quantity: 4 }],
          movements: [],
        },
      }))
    }
    if (u.includes('/api/v1/inventory/requestable-items')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: {
          items: [{
            itemId: 5,
            itemCode: 'ITM-LBL-01',
            name: 'Barcode Labels Roll',
            itemType: 'CONSUMABLE',
            unit: 'roll',
            totalStock: 12,
          }],
          page: 1,
          pageSize: 100,
          hasNext: false,
        },
      }))
    }
    return Promise.resolve(jsonResponse({ success: true, data: [] }))
  })
  vi.stubGlobal('fetch', fetchMock)

  render(<EmployeeInventoryPortal defaultTab="assets" defaultDepartment="Library" requestPrefix="LIB-PR" />)

  expect(await screen.findByText('LIB-SCN-001')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /acknowledge/i }))
  await waitFor(() => expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/my-assets/41/acknowledge'))).toBe(true))

  fireEvent.click(screen.getByRole('button', { name: /request supplies/i }))
  fireEvent.change(screen.getByPlaceholderText(/monthly barcode stickers/i), { target: { value: 'Issue desk barcode labels' } })
  fireEvent.change(screen.getByRole('combobox', { name: /item/i }), { target: { value: '5' } })
  fireEvent.click(screen.getByRole('button', { name: /submit to admin inventory/i }))

  await waitFor(() => {
    const postCall = calls.find(c => c.method === 'POST' && c.url.includes('/api/v1/inventory/my-purchase-requests'))
    expect(postCall).toBeTruthy()
    expect(postCall.body.department).toBe('Library')
    expect(postCall.body.lines[0].itemId).toBe(5)
  })
})

test('LibrarianDailyAttendance My Payslips tab loads live payroll summary and opens detail modal', async () => {
  const fetchMock = vi.fn(url => {
    const u = String(url)
    if (u.includes('/api/auth/me/access')) return Promise.resolve(jsonResponse(LIBRARIAN_ACCESS))
    if (u.includes('/api/v1/faculty-payroll/my-summary')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: {
          currentMonthSalary: {
            payrollId: 901,
            payrollMonth: '2026-12',
            fullName: 'Krishna',
            employeeId: 'LIB002',
            designation: 'Librarian',
            department: 'Central Library',
            grossSalary: 42000,
            deductions: 4200,
            netSalary: 37800,
            status: 'Paid',
            paidAt: '2026-12-23T09:00:00Z',
            paymentReference: 'UTR-LIB-202612',
            releaseEligible: true,
          },
          lastPaidSalary: null,
          paymentStatus: 'Paid',
          nextExpectedSalaryDate: '2027-01-28',
          payslips: [{
            payrollId: 901,
            payrollMonth: '2026-12',
            fullName: 'Krishna',
            employeeId: 'LIB002',
            designation: 'Librarian',
            department: 'Central Library',
            grossSalary: 42000,
            deductions: 4200,
            netSalary: 37800,
            status: 'Paid',
            paidAt: '2026-12-23T09:00:00Z',
            paymentReference: 'UTR-LIB-202612',
            releaseEligible: true,
          }],
        },
      }))
    }
    if (u.includes('/api/v1/faculty-payroll/901')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: {
          payrollId: 901,
          payrollMonth: '2026-12',
          fullName: 'Krishna',
          employeeId: 'LIB002',
          designation: 'Librarian',
          department: 'Central Library',
          grossSalary: 42000,
          basicSalary: 28000,
          hra: 10000,
          otherAllowances: 4000,
          deductions: 4200,
          pf: 3600,
          professionalTax: 200,
          otherDeductions: 400,
          netSalary: 37800,
          status: 'Paid',
          paidAt: '2026-12-23T09:00:00Z',
          paymentReference: 'UTR-LIB-202612',
        },
      }))
    }
    if (u.includes('/api/v1/library/me/attendance')) {
      return Promise.resolve(jsonResponse({ success: true, data: { profile: { employeeId: 'LIB002', fullName: 'Krishna' }, records: [] } }))
    }
    return Promise.resolve(jsonResponse({ success: true, data: [] }))
  })
  vi.stubGlobal('fetch', fetchMock)

  render(
    <AcademicProvider>
      <LibrarianDailyAttendance defaultTab="payslips" />
    </AcademicProvider>,
  )

  expect(await screen.findByText('December 2026')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /view/i }))
  expect(await screen.findByText('UTR-LIB-202612')).toBeTruthy()
  expect(screen.getByText('NET TAKE-HOME PAY')).toBeTruthy()
})
