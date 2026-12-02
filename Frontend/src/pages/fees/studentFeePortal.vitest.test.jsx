import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('../../api/apiEndpoints', () => ({
  studentFeePortalApi: { getMyFees: vi.fn(), receipt: vi.fn() },
}))

import { studentFeePortalApi } from '../../api/apiEndpoints'
import StudentFeeManagement from '../portals/StudentFeeManagement.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const fixture = {
  profile: { studentId: 22, registrationNumber: 'REG-22', studentName: 'Student Example' },
  items: [{ studentFeeId: 91, feeCode: 'SF-91', feeHead: 'Tuition Fee', installmentNumber: 1, totalAmount: 1200, paidAmount: 300, balanceAmount: 900, finePending: 0, dueDate: '2099-01-15', academicYearId: 3, academicYearName: '2026-27' }],
  payments: [{ paymentId: 17, receiptId: 48, transactionId: 'PAY-20261201-A', paymentDate: '2026-12-01T10:30:00', feeHead: 'Tuition Fee', amountPaid: 300, totalAmount: 300, paymentMode: 'UPI', transactionReference: 'UPI-REF', transactionStatus: 'SUCCESS', academicYearId: 3, academicYearName: '2026-27' }],
  totalFee: 1200, totalPaid: 300, balanceAmount: 900,
}

test('student fee page displays allocated admin fee rows and summary and does not simulate payment', async () => {
  studentFeePortalApi.getMyFees.mockResolvedValue(fixture)
  render(<StudentFeeManagement />)
  expect(await screen.findByText('Tuition Fee')).toBeTruthy()
  expect(screen.getAllByText('₹1,200.00').length).toBeGreaterThan(0)
  expect(screen.getAllByText('₹900.00').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Partially Paid').length).toBeGreaterThan(0)
  expect(screen.getByText(/Online payment is not available/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Pay Now/i })).toBeNull()
})

test('payment history retrieves an actual receipt record for the selected payment', async () => {
  studentFeePortalApi.getMyFees.mockResolvedValue(fixture)
  studentFeePortalApi.receipt.mockResolvedValue({
    receiptId: 48, receiptNumber: 'REC-20261201-48', paymentId: 17, paymentCode: 'PAY-20261201-A',
    issuedAt: '2026-12-01T10:30:00', studentId: 22, studentCode: 'REG-22', studentName: 'Student Example',
    feeCode: 'SF-91', feeCategory: 'Tuition Fee', feeAmount: 300, fineAmount: 0, totalAmount: 300,
    paymentMode: 'UPI', transactionReference: 'UPI-REF',
  })
  render(<StudentFeeManagement />)
  fireEvent.click(await screen.findByRole('button', { name: /Payment History/i }))
  fireEvent.click(await screen.findByRole('button', { name: /Receipt/i }))
  expect(await screen.findByRole('dialog', { name: 'REC-20261201-48' })).toBeTruthy()
  expect(screen.getAllByText('PAY-20261201-A').length).toBeGreaterThan(0)
  expect(studentFeePortalApi.receipt).toHaveBeenCalledWith(48)
})

test('fee API errors do not render misleading zero balances', async () => {
  studentFeePortalApi.getMyFees.mockRejectedValue(new Error('Fee service unavailable'))
  render(<StudentFeeManagement />)
  expect((await screen.findByRole('alert')).textContent).toContain('Fee service unavailable')
  await waitFor(() => expect(screen.queryByText('₹0.00')).toBeNull())
})

test('includes outstanding admin fines in the student balance', async () => {
  studentFeePortalApi.getMyFees.mockResolvedValue({
    ...fixture,
    items: [{ ...fixture.items[0], finePending: 50, balanceAmount: 950 }],
    balanceAmount: 950,
  })
  render(<StudentFeeManagement />)
  expect(await screen.findByText('Includes ₹50.00 in pending fines')).toBeTruthy()
  expect(screen.getAllByText('₹950.00').length).toBeGreaterThan(0)
})
