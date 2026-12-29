// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import LabAssistantOperations from './LabAssistantOperations.jsx'

const mocks = vi.hoisted(() => ({ request: vi.fn() }))
vi.mock('../../api/apiEndpoints.js', () => ({
  API_BASE_URL: '',
  authenticatedRequest: mocks.request,
  blobRequest: vi.fn(),
}))

const today = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())
const workspaceTemplate = {
  laboratories: [{ id: 12, name: 'Chemistry Lab', room: 'CH-12' }],
  timetable: [{ id: 41, date: today(), classroomId: 12, day: 'Friday', time: '09:00 - 10:00', subject: 'Water Quality Practical', batch: 'CHEM-A', faculty: 'Dr. Rao', lab: 'Chemistry Lab', students: 32, status: 'Scheduled' }],
  equipment: [{ id: 7, assetCode: 'EQ-7', name: 'Microscope', location: 'Chemistry Lab' }],
  maintenance: [],
  stock: [{ id: 9, classroomId: 12, item: 'Gloves', available: 4, status: 'In Stock' }],
  stockRequests: [],
  practicals: [{ id: 41, date: today(), classroomId: 12, subject: 'Water Quality Practical', batch: 'CHEM-A', faculty: 'Dr. Rao', lab: 'Chemistry Lab', time: '09:00 - 10:00', students: 32, requiredSystems: 0, materials: ['Sample bottles'], checklist: ['Verify microscope'], checked: [], status: 'Preparation Pending', remarks: '' }],
  safety: [{ id: 30, classroomId: 12, item: 'Fire extinguisher', area: 'Chemistry Lab' }],
  safetyHistory: [],
}

let currentWorkspace
beforeEach(() => {
  currentWorkspace = structuredClone(workspaceTemplate)
  mocks.request.mockImplementation(async (path, options = {}) => {
    if (path.includes('/workspace?')) return { data: currentWorkspace }
    if (path.endsWith('/checklist')) {
      const input = JSON.parse(options.body)
      currentWorkspace.practicals = currentWorkspace.practicals.map(row => row.id === 41 ? {
        ...row, checked: input.checked, remarks: input.remarks || '',
        status: input.completed ? 'Completed' : input.checked.includes('Verify microscope') ? 'Ready' : 'In Preparation',
      } : row)
      return { data: { id: 41, checked: input.checked } }
    }
    return { data: { id: 3 } }
  })
})
afterEach(() => { cleanup(); mocks.request.mockReset() })

function openLab(screenKey) {
  render(<MemoryRouter><LabAssistantOperations screen={screenKey} employee={{ userId: '50', name: 'Sandhya' }} /></MemoryRouter>)
}

it('hosts preparation and safety as separate sections in one Laboratory Operations page', async () => {
  openLab('laboratory-operations')
  expect(await screen.findByRole('heading', { name: 'Practical Support' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: /Safety Inspection/ }))
  expect(await screen.findByRole('heading', { name: 'Safety Inspection' })).toBeTruthy()
  expect(screen.getByRole('navigation', { name: 'Laboratory Operations sections' })).toBeTruthy()
  expect(screen.getByLabelText('Laboratory')).toBeTruthy()
})

it('submits safety results for the selected assigned lab with the actual photo file', async () => {
  openLab('safety-inspection')
  fireEvent.change(await screen.findByLabelText('Laboratory'), { target: { value: '12' } })
  fireEvent.change(screen.getByLabelText('Fire extinguisher result'), { target: { value: 'Issue Found' } })
  fireEvent.change(screen.getByLabelText('Fire extinguisher observation'), { target: { value: 'Pressure checked' } })
  const photo = new File(['photo'], 'inspection.png', { type: 'image/png' })
  fireEvent.change(screen.getByLabelText('Inspection photo evidence (optional)'), { target: { files: [photo] } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit inspection' }))
  await screen.findByText('Inspection submitted.')
  const [, request] = mocks.request.mock.calls.find(([path]) => path.endsWith('/safety/inspections'))
  expect(request.method).toBe('POST')
  expect(request.body.get('classroomId')).toBe('12')
  expect(request.body.get('period')).toBe('Daily')
  expect(JSON.parse(request.body.get('results'))).toEqual([{ itemId: 30, status: 'Attention', note: 'Pressure checked' }])
  expect(request.body.get('photo').name).toBe('inspection.png')
  expect(mocks.request.mock.calls.filter(([path]) => path.includes('/workspace?'))).toHaveLength(2)
})

it('accepts Not Applicable results and blocks unsupported weekly submissions', async () => {
  openLab('safety-inspection')
  fireEvent.change(await screen.findByLabelText('Laboratory'), { target: { value: '12' } })
  fireEvent.change(screen.getByLabelText('Fire extinguisher result'), { target: { value: 'Not Applicable' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit inspection' }))
  expect(await screen.findByText('Inspection submitted.')).toBeTruthy()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Submit inspection' }).disabled).toBe(false))

  fireEvent.change(screen.getByLabelText('Fire extinguisher result'), { target: { value: 'Safe' } })
  fireEvent.change(screen.getByLabelText('Frequency'), { target: { value: 'Weekly' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit inspection' }))
  expect(await screen.findByText(/Weekly inspections are not supported/)).toBeTruthy()
  expect(mocks.request.mock.calls.filter(([path]) => path.endsWith('/safety/inspections'))).toHaveLength(1)
})

it('records one unit of stock against the server item ID', async () => {
  openLab('stock-management')
  fireEvent.click(await screen.findByRole('tab', { name: /Lab Consumables/i }))
  fireEvent.click(await screen.findByRole('button', { name: 'Record use' }))
  await waitFor(() => expect(mocks.request).toHaveBeenCalledWith('/api/v1/lab-assistant/stock/9/usage',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ quantity: 1, classroomId: 12 }) })))
})

it('loads live equipment and submits a maintenance request against its server ID', async () => {
  openLab('equipment-inventory')
  fireEvent.click(await screen.findByRole('button', { name: 'Report damage' }))
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Focus knob is stuck.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }))
  await screen.findByText('Maintenance request submitted.')
  const [, request] = mocks.request.mock.calls.find(([path]) => path === '/api/v1/lab-assistant/maintenance')
  expect(request.body.get('equipmentId')).toBe('7')
  expect(request.body.get('description')).toBe('Focus knob is stuck.')
})

it('shows today\'s live timetable session and persists its server-configured preparation checklist', async () => {
  openLab('practical-support')
  await screen.findByRole('heading', { name: 'Water Quality Practical' })
  expect(screen.getByText(/CHEM-A/)).toBeTruthy()
  expect(screen.getByText(/Dr\. Rao/)).toBeTruthy()
  expect(screen.getByText(/Room CH-12/)).toBeTruthy()
  expect(screen.getByText('Sample bottles')).toBeTruthy()
  expect(screen.getByRole('link', { name: /View Lab Timetable/ }).getAttribute('href')).toBe('/staff-portal/lab-timetable')
  expect(screen.getByText('Preparation Pending')).toBeTruthy()

  fireEvent.click(screen.getByLabelText('Verify microscope'))
  await screen.findByText('Practical preparation saved.')
  expect(mocks.request).toHaveBeenCalledWith('/api/v1/lab-assistant/practicals/41/checklist', expect.objectContaining({
    method: 'PUT',
    body: JSON.stringify({ date: today(), checked: ['Verify microscope'], completed: undefined, remarks: '' }),
  }))
  expect(screen.getByText('Preparation Completed')).toBeTruthy()
})

it('uses the existing maintenance endpoint for an equipment issue from a practical session', async () => {
  openLab('practical-support')
  await screen.findByRole('heading', { name: 'Water Quality Practical' })
  fireEvent.click(screen.getByRole('button', { name: 'Report equipment issue' }))
  fireEvent.change(screen.getByLabelText('Equipment'), { target: { value: 'Lab:7' } })
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Microscope focus is stuck.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }))
  await screen.findByText('Maintenance request submitted.')
  const [, request] = mocks.request.mock.calls.find(([path]) => path === '/api/v1/lab-assistant/maintenance')
  expect(request.body.get('equipmentId')).toBe('7')
  expect(request.body.get('description')).toContain('Water Quality Practical')
  expect(request.body.get('description')).toContain('Microscope focus is stuck.')
})

it('shows live timetable sessions in daily and weekday-grouped views and explains that Lab Incharge writes are unavailable', async () => {
  openLab('lab-timetable')
  await screen.findByRole('heading', { name: 'Lab Timetable' })
  expect(await screen.findByText('Water Quality Practical')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Add Timetable' }))
  expect(await screen.findByText('Backend support is required to save this session.')).toBeTruthy()
  expect(screen.getByText(/restricted to administrator and HOD roles/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  fireEvent.change(screen.getByLabelText('View'), { target: { value: 'weekly' } })
  await screen.findByRole('heading', { name: /Friday/ })
  expect(screen.getByText('Water Quality Practical')).toBeTruthy()
  expect(mocks.request.mock.calls.some(([path]) => path.includes('days=5'))).toBe(true)
})

it('shows a live timetable empty state without creating practical records', async () => {
  currentWorkspace = { ...currentWorkspace, timetable: [], practicals: [] }
  openLab('practical-support')
  await screen.findByRole('heading', { name: 'No practical sessions scheduled' })
  expect(screen.getAllByRole('link', { name: /View Lab Timetable/ })).toHaveLength(1)
  expect(screen.queryByText('Water Quality Practical')).toBeNull()
})

it('reports Lab equipment issues inline from Lab Equipment Register without duplicate key collisions', async () => {
  const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  currentWorkspace = {
    ...currentWorkspace,
    equipment: [
      { id: 1, assetCode: 'LAB-1', name: 'Bench Monitor', location: 'Chemistry Lab', source: 'Lab' },
      { id: 1, assetCode: 'AST-2026-001', name: 'Admin Monitor', location: 'CSE Lab', source: 'Admin', assignmentId: 44 },
    ],
  }
  mocks.request.mockImplementation(async path => {
    if (path.includes('/workspace?')) return { data: currentWorkspace }
    if (path.includes('/api/v1/inventory/my-assets')) return { data: { items: [], hasNext: false } }
    if (path === '/api/v1/lab-assistant/maintenance') return { data: { id: 9 } }
    return { data: { id: 3 } }
  })
  openLab('equipment-inventory')
  fireEvent.click(await screen.findByRole('tab', { name: /Lab Equipment Register/i }))
  fireEvent.click(await screen.findByRole('button', { name: 'Report issue' }))
  expect(await screen.findByRole('heading', { name: /Report issue · LAB-1/i })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Display flickers after startup.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }))
  await screen.findByText(/Maintenance request submitted for LAB-1/i)
  const call = mocks.request.mock.calls.find(([path]) => path === '/api/v1/lab-assistant/maintenance')
  expect(call[1].body.get('equipmentId')).toBe('1')
  expect(errSpy.mock.calls.flat().join(' ')).not.toMatch(/same key/i)
  errSpy.mockRestore()
})

it('hides redundant Lab Consumables and Maintenance History tabs when local tables are empty', async () => {
  currentWorkspace = { ...currentWorkspace, stock: [], maintenance: [] }
  mocks.request.mockImplementation(async path => {
    if (path.includes('/workspace?')) return { data: currentWorkspace }
    if (path.includes('/api/v1/inventory/issued-supplies')) return { data: { locations: [], balances: [], movements: [] } }
    if (path.includes('/api/v1/inventory/my-requests')) return { data: { items: [], hasNext: false } }
    return { data: { id: 3 } }
  })
  openLab('stock-management')
  await screen.findByRole('tab', { name: /Issued Supplies \(Admin\)/i })
  expect(screen.getByRole('tab', { name: /Supply Requests \(to Admin\)/i })).toBeTruthy()
  expect(screen.queryByRole('tab', { name: /Lab Consumables/i })).toBeNull()
  cleanup()

  openLab('maintenance-requests')
  await screen.findByText(/No return or repair requests yet/i)
  expect(screen.queryByRole('tab', { name: /Lab Maintenance History/i })).toBeNull()
})
