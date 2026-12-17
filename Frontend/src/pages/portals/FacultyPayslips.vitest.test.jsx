import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import FacultyPayslips, { createDevelopmentPayslips, getPayslipTotals } from './FacultyPayslips.jsx'

vi.mock('../../api/apiEndpoints.js', () => ({ facultyPayrollApi: { getPayslips: vi.fn() } }))
vi.mock('../../services/portals/teachingService.js', () => ({ teachingService: { getAuthenticatedIdentity: vi.fn() } }))
import { facultyPayrollApi } from '../../api/apiEndpoints.js'
import { teachingService } from '../../services/portals/teachingService.js'

describe('Faculty Payslips', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    facultyPayrollApi.getPayslips.mockRejectedValue(new Error('Payroll API unavailable'))
    teachingService.getAuthenticatedIdentity.mockResolvedValue({ facultyId: 14, facultyCode: 'FAC014', fullName: 'Aarav Sharma', departmentName: 'Computer Science & Engineering', collegeName: 'B.Tech College' })
  })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('calculates sample net pay from the sample earnings and deductions', () => {
    const sample = createDevelopmentPayslips(new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1)[0]
    const totals = getPayslipTotals(sample)
    expect(totals.earnings).toBe(86000)
    expect(totals.deductions).toBe(8240)
    expect(totals.net).toBe(77760)
  })

  it('shows separated, labelled development samples when payroll is unavailable', async () => {
    render(<FacultyPayslips />)
    expect(screen.getByRole('heading', { name: 'My Payslips' })).toBeTruthy()
    expect(await screen.findByText('Development sample data')).toBeTruthy()
    expect(screen.getByText(/not actual payroll records/i)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Earnings Breakdown' })).toBeTruthy()
    expect(screen.getByText('Basic Pay')).toBeTruthy()
    expect(screen.getByText('Provident Fund')).toBeTruthy()
    expect(screen.getByText('Annual Salary Summary')).toBeTruthy()
    expect(await screen.findByRole('table', { name: '' })).toBeTruthy()
  })

  it('filters history by month and financial year', async () => {
    render(<FacultyPayslips />)
    await screen.findByText('Development sample data')
    const monthSelect = screen.getByLabelText('Filter by month')
    const sampleMonth = createDevelopmentPayslips(new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1)[0].payrollMonth
    fireEvent.change(monthSelect, { target: { value: sampleMonth } })
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(2)
    const year = screen.getByLabelText('Financial year')
    const previousYear = year.querySelectorAll('option')[1].value
    fireEvent.change(year, { target: { value: previousYear } })
    await waitFor(() => expect(screen.getByLabelText('Financial year').value).toBe(previousYear))
    expect(screen.getByText('Development sample data')).toBeTruthy()
  })

  it('opens a detailed statement and sends PDF/print actions to a printable document', async () => {
    const printWindow = { document: { write: vi.fn(), close: vi.fn() } }
    vi.spyOn(window, 'open').mockReturnValue(printWindow)
    render(<FacultyPayslips />)
    await screen.findByText('Development sample data')
    fireEvent.click(screen.getAllByRole('button', { name: /view/i })[0])
    expect(await screen.findByRole('dialog', { name: 'Detailed Payslip View' })).toBeTruthy()
    expect(screen.getByText(/Salary in words/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    expect(window.open).toHaveBeenCalledOnce()
    expect(printWindow.document.write.mock.calls[0][0]).toContain('window.print()')
    expect(printWindow.document.write.mock.calls[0][0]).toContain('DEVELOPMENT SAMPLE')
    expect(printWindow.document.close).toHaveBeenCalledOnce()
  })
})
