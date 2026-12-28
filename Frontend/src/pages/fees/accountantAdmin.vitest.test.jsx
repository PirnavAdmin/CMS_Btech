// @vitest-environment jsdom
import React from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import FeeManagement from './FeeManagement.jsx'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { feeCollectionApi } from '../../api/apiEndpoints.js'

vi.mock('../../auth/ScreenAccess.jsx', () => ({ useScreenAccess: vi.fn() }))
vi.mock('../../layouts/DashboardLayout', () => ({ default: ({ children }) => children }))
afterEach(() => { cleanup(); vi.restoreAllMocks() })

function openRegisters(collegeId, roleCodes, view) {
  useScreenAccess.mockReturnValue({ collegeId: 118, status: 'ready',
    access: { collegeId, roleCodes, permissions: { fees: { view } } } })
  render(<MemoryRouter initialEntries={['/fees/registers']}><Routes>
    <Route path="/fees/*" element={<FeeManagement />} />
  </Routes></MemoryRouter>)
}

test.each([[119, ['COLLEGE_ADMIN'], true], [118, ['COLLEGE_ADMIN'], false],
  [118, ['STUDENT', 'COLLEGE_ADMIN'], true], [118, ['NON_TEACHING'], true]])(
  'denies unscoped finance reads %s %s %s', (college, roles, view) => {
    const read = vi.spyOn(feeCollectionApi, 'allPending')
    openRegisters(college, roles, view)
    expect(screen.getByRole('alert').textContent).toMatch(/administrator finance access/)
    expect(read).not.toHaveBeenCalled()
  })

test('admin reads shared pending and receipt data without staff mutation or personal payroll tabs', async () => {
  vi.spyOn(feeCollectionApi, 'allPending').mockResolvedValue([{ studentFeeId: 9, studentId: 2, studentName: 'Shared student', balanceAmount: 47 }])
  vi.spyOn(feeCollectionApi, 'allHistory').mockResolvedValue([{ paymentId: 1, receiptId: 3, receiptNumber: 'Shared receipt', totalAmount: 47 }])
  openRegisters(118, ['COLLEGE_ADMIN'], true)
  await screen.findByText('Shared student')
  expect(screen.queryByRole('button', {name: 'Record payment'})).toBeNull()
  fireEvent.click(screen.getByRole('button', {name: 'Receipts'}))
  await screen.findByText('Shared receipt')
  expect(screen.queryByText('My staff account')).toBeNull()
})
