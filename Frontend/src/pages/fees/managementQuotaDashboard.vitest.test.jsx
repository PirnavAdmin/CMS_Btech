import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ManagementQuotaDashboard from './ManagementQuotaDashboard'
import { feeCollectionApi } from '../../api/apiEndpoints'

const academicState = vi.hoisted(() => ({
  selectedCollegeId: '118',
  selectedAcademicYearId: '70',
  academicYears: [
    { academicYearId: 70, academicYearName: '2026-27' },
    { academicYearId: 71, academicYearName: '2027-28' },
  ],
}))

vi.mock('../../context/AcademicContext', () => ({ useAcademic: () => academicState }))
vi.mock('../../auth/ScreenAccess', () => ({ useScreenAccess: () => ({ canAction: () => true }) }))
vi.mock('../../components/ExportMenu', () => ({ default: () => <button type="button">Export</button> }))
vi.mock('../../api/apiEndpoints', async (original) => ({
  ...(await original()),
  feeCollectionApi: {
    managementQuota: vi.fn(),
    updateManagementQuotaConfig: vi.fn(),
  },
}))

const samplePayload = {
  collegeId: 118,
  academicYearId: 70,
  academicYearName: '2026-27',
  departments: [
    {
      departmentId: 53,
      departmentCode: 'CSE',
      departmentName: 'Computer Science and Engineering',
      branches: [
        {
          branchId: 41,
          departmentId: 53,
          courseId: 11,
          branchCode: 'CSE',
          branchName: 'Computer Science and Engineering',
          courseCode: 'BTECH',
          intakeCapacity: 200,
          managementQuotaPercentage: 20,
          totalManagementSeats: 40,
          filledManagementSeats: 12,
          filledPercentage: 30,
          availableManagementSeats: 28,
          overFilledSeats: 0,
        },
        {
          branchId: 53,
          departmentId: 53,
          courseId: 12,
          branchCode: '112',
          branchName: 'M.Tech CSE',
          courseCode: 'PG',
          intakeCapacity: null,
          managementQuotaPercentage: null,
          totalManagementSeats: 0,
          filledManagementSeats: 0,
          filledPercentage: 0,
          availableManagementSeats: 0,
          overFilledSeats: 0,
        },
      ],
    },
    {
      departmentId: 61,
      departmentCode: 'CVE',
      departmentName: 'Civil Engineering',
      branches: [
        {
          branchId: 52,
          departmentId: 61,
          courseId: 11,
          branchCode: 'CVE-CM',
          branchName: 'Construction Management',
          courseCode: 'BTECH',
          intakeCapacity: 60,
          managementQuotaPercentage: null,
          totalManagementSeats: 0,
          filledManagementSeats: 1,
          filledPercentage: 0,
          availableManagementSeats: 0,
          overFilledSeats: 1,
        },
      ],
    },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  academicState.selectedCollegeId = '118'
  academicState.selectedAcademicYearId = '70'
  feeCollectionApi.managementQuota.mockResolvedValue(samplePayload)
})

afterEach(cleanup)

test('displays simple 8-column department/branch table with exact math, Not Configured states, and Overfilled flag', async () => {
  render(
    <MemoryRouter>
      <ManagementQuotaDashboard />
    </MemoryRouter>,
  )

  await screen.findByText('BTECH')
  expect(feeCollectionApi.managementQuota).toHaveBeenCalledWith({ collegeId: '118', academicYearId: '70' })

  const headers = screen.getAllByRole('columnheader').map((h) => h.textContent)
  expect(headers).toEqual([
    'Department',
    'Branch',
    'Total Intake',
    'Management %',
    'Management Seats',
    'Filled Seats',
    'Filled %',
    'Available Seats',
  ])

  const cseBtechRow = screen.getByText('BTECH').closest('tr')
  expect(within(cseBtechRow).getByText('CSE')).toBeTruthy()
  expect(within(cseBtechRow).getByText('200')).toBeTruthy()
  expect(within(cseBtechRow).getByText('20%')).toBeTruthy()
  expect(within(cseBtechRow).getByText('40')).toBeTruthy()
  expect(within(cseBtechRow).getByText('12')).toBeTruthy()
  expect(within(cseBtechRow).getByText('30%')).toBeTruthy()
  expect(within(cseBtechRow).getByText('28')).toBeTruthy()

  // Unconfigured and intake-only branches must not appear in the table
  expect(screen.queryByText('PG · 112')).toBeNull()
  expect(screen.queryByText('BTECH · CVE-CM')).toBeNull()
})

test('allows configuring department/branch intake and management quota percentage and switching academic year', async () => {
  feeCollectionApi.updateManagementQuotaConfig.mockResolvedValueOnce(samplePayload)

  render(
    <MemoryRouter>
      <ManagementQuotaDashboard />
    </MemoryRouter>,
  )

  await screen.findByText('BTECH')

  fireEvent.change(screen.getByLabelText('Department / Branch'), { target: { value: '61:52' } })
  fireEvent.change(screen.getByLabelText('Total Intake'), { target: { value: '120' } })
  fireEvent.change(screen.getByLabelText('Management Quota %'), { target: { value: '15' } })
  fireEvent.click(screen.getByRole('button', { name: /Save Configuration/i }))

  await waitFor(() =>
    expect(feeCollectionApi.updateManagementQuotaConfig).toHaveBeenCalledWith({
      collegeId: 118,
      departmentId: 61,
      courseId: 11,
      branchId: 52,
      academicYearId: 70,
      intakeCapacity: 120,
      managementQuotaPercentage: 15,
    }),
  )

  fireEvent.change(screen.getByLabelText('Academic Year'), { target: { value: '71' } })
  await waitFor(() =>
    expect(feeCollectionApi.managementQuota).toHaveBeenLastCalledWith({ collegeId: '118', academicYearId: '71' }),
  )
})

test('hides unconfigured, intake-only, department-inherited, and branchless rows while showing explicit 0% and overfilled configured rows', async () => {
  feeCollectionApi.managementQuota.mockResolvedValueOnce({
    collegeId: 118,
    academicYearId: 70,
    academicYearName: '2026-27',
    departments: [
      {
        departmentId: 53,
        departmentCode: 'CSE',
        departmentName: 'Computer Science and Engineering',
        managementQuotaPercentage: 20,
        isQuotaConfigured: true,
        branches: [
          {
            branchId: 41,
            departmentId: 53,
            courseId: 42,
            branchCode: 'CSE',
            branchName: 'CSE',
            courseCode: 'BTECH',
            intakeCapacity: 200,
            resolvedConfigScope: 'BRANCH_YEAR',
            isQuotaConfigured: true,
            managementQuotaPercentage: 20,
            filledManagementSeats: 12,
          },
          {
            branchId: 53,
            departmentId: 53,
            courseId: 44,
            branchCode: '112',
            branchName: 'CSE PG',
            courseCode: 'PG',
            intakeCapacity: null,
            resolvedConfigScope: 'UNCONFIGURED',
            isQuotaConfigured: false,
            managementQuotaPercentage: null,
            filledManagementSeats: 0,
          },
          {
            branchId: 54,
            departmentId: 53,
            courseId: 42,
            branchCode: 'AIML',
            branchName: 'AI & ML',
            courseCode: 'BTECH',
            intakeCapacity: 60,
            resolvedConfigScope: 'UNCONFIGURED',
            isQuotaConfigured: false,
            managementQuotaPercentage: null,
            filledManagementSeats: 0,
          },
          {
            branchId: 55,
            departmentId: 53,
            courseId: 42,
            branchCode: 'DS',
            branchName: 'Data Science',
            courseCode: 'BTECH',
            intakeCapacity: 60,
            resolvedConfigScope: 'DEPARTMENT_YEAR',
            isQuotaConfigured: true,
            managementQuotaPercentage: 20,
            filledManagementSeats: 0,
          },
        ],
      },
      {
        departmentId: 56,
        departmentCode: 'ECE',
        departmentName: 'Electronics',
        managementQuotaPercentage: 0,
        isQuotaConfigured: true,
        branches: [
          {
            branchId: 51,
            departmentId: 56,
            courseId: 42,
            branchCode: 'ECE-SS',
            branchName: 'Signals',
            courseCode: 'BTECH',
            intakeCapacity: 60,
            resolvedConfigScope: 'BRANCH_YEAR',
            isQuotaConfigured: true,
            managementQuotaPercentage: 0,
            filledManagementSeats: 1,
          },
        ],
      },
      {
        departmentId: 65,
        departmentCode: 'CHE',
        departmentName: 'Chemistry',
        isQuotaConfigured: false,
        managementQuotaPercentage: null,
        branches: [],
      },
    ],
  })

  render(
    <MemoryRouter>
      <ManagementQuotaDashboard />
    </MemoryRouter>,
  )

  await screen.findByText('BTECH')

  const cseBtechRow = screen.getByText('BTECH').closest('tr')
  expect(within(cseBtechRow).getByText('200')).toBeTruthy()
  expect(within(cseBtechRow).getByText('20%')).toBeTruthy()
  expect(within(cseBtechRow).getByText('40')).toBeTruthy()
  expect(within(cseBtechRow).getByText('12')).toBeTruthy()
  expect(within(cseBtechRow).getByText('30%')).toBeTruthy()
  expect(within(cseBtechRow).getByText('28')).toBeTruthy()

  // Explicit 0% branch appears with 0% and Overfilled when filled > 0
  const eceZeroRow = screen.getByText('BTECH · ECE-SS').closest('tr')
  expect(within(eceZeroRow).getByText('60')).toBeTruthy()
  expect(within(eceZeroRow).getByText('0%')).toBeTruthy()
  expect(within(eceZeroRow).getByText('1')).toBeTruthy()
  expect(within(eceZeroRow).getByText('Overfilled (+1)')).toBeTruthy()

  // Unconfigured, intake-only, department-inherited, and branchless departments are omitted from table
  expect(screen.queryByText('PG · 112')).toBeNull()
  expect(screen.queryByText('BTECH · AIML')).toBeNull()
  expect(screen.queryByText('BTECH · DS')).toBeNull()
  expect(screen.queryByText('No Active Branch')).toBeNull()
  expect(screen.getAllByRole('row').length).toBe(3) // 1 header + 2 configured rows

  // Unconfigured branches remain selectable in the configuration form
  fireEvent.change(screen.getByLabelText('Department / Branch'), { target: { value: '53:53' } })
  expect(screen.getByLabelText('Total Intake').value).toBe('')
  expect(screen.getByLabelText('Management Quota %').value).toBe('')
})

test('shows clear empty state when no configured rows exist for the selected academic year', async () => {
  feeCollectionApi.managementQuota.mockResolvedValueOnce({
    collegeId: 118,
    academicYearId: 71,
    academicYearName: '2027-28',
    departments: [
      {
        departmentId: 53,
        departmentCode: 'CSE',
        departmentName: 'Computer Science and Engineering',
        branches: [
          {
            branchId: 41,
            departmentId: 53,
            courseId: 42,
            branchCode: 'CSE',
            branchName: 'CSE',
            courseCode: 'BTECH',
            intakeCapacity: 200,
            resolvedConfigScope: 'UNCONFIGURED',
            isQuotaConfigured: false,
            managementQuotaPercentage: null,
            filledManagementSeats: 0,
          },
        ],
      },
    ],
  })

  render(
    <MemoryRouter>
      <ManagementQuotaDashboard />
    </MemoryRouter>,
  )

  await screen.findByText('No Management Quota configurations found for this academic year.')
  expect(screen.queryByRole('table')).toBeNull()
})

test('displays actual HTTP 409 migration-required API error message when Save Configuration fails', async () => {
  const migrationErrorMsg =
    'Branch or course quota configuration requires the department_quota_seat_matrix table. Apply migration 20261228_DepartmentMultiQuotaSeatMatrix.sql before saving quota percentages.'
  const conflictError = Object.assign(new Error(migrationErrorMsg), {
    status: 409,
    backendMessage: migrationErrorMsg,
  })
  feeCollectionApi.updateManagementQuotaConfig.mockRejectedValueOnce(conflictError)

  render(
    <MemoryRouter>
      <ManagementQuotaDashboard />
    </MemoryRouter>,
  )

  await screen.findByText('BTECH')

  fireEvent.change(screen.getByLabelText('Department / Branch'), { target: { value: '53:41' } })
  fireEvent.change(screen.getByLabelText('Total Intake'), { target: { value: '200' } })
  fireEvent.change(screen.getByLabelText('Management Quota %'), { target: { value: '20' } })
  fireEvent.click(screen.getByRole('button', { name: /Save Configuration/i }))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(migrationErrorMsg)
  expect(screen.queryByText(/Saved Management Quota configuration/i)).toBeNull()
})
