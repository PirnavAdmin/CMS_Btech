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

const workspace = {
  laboratories: [{ id: 12, name: 'Chemistry Lab', room: 'CH-12' }],
  timetable: [],
  equipment: [{ id: 7, assetCode: 'EQ-7', name: 'Microscope', location: 'Chemistry Lab' }],
  maintenance: [],
  stock: [{ id: 9, classroomId: 12, item: 'Gloves', available: 4, status: 'In Stock' }],
  stockRequests: [],
  practicals: [],
  safety: [{ id: 30, classroomId: 12, item: 'Fire extinguisher', area: 'Chemistry Lab' }],
  safetyHistory: [],
}

beforeEach(() => mocks.request.mockImplementation(async path => ({
  data: path.includes('/workspace?') ? workspace : { id: 3 },
})))
afterEach(() => { cleanup(); mocks.request.mockReset() })

function openLab(screenKey) {
  render(<MemoryRouter><LabAssistantOperations screen={screenKey} employee={{ userId: '50', name: 'Sandhya' }} /></MemoryRouter>)
}

it('submits safety results for the selected assigned lab with the actual photo file', async () => {
  openLab('safety-inspection')
  fireEvent.change(await screen.findByLabelText('Laboratory'), { target: { value: '12' } })
  fireEvent.change(screen.getByLabelText('Fire extinguisher result'), { target: { value: 'Pass' } })
  fireEvent.change(screen.getByLabelText('Fire extinguisher observation'), { target: { value: 'Pressure checked' } })
  const photo = new File(['photo'], 'inspection.png', { type: 'image/png' })
  fireEvent.change(screen.getByLabelText('Photo evidence (optional)'), { target: { files: [photo] } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit inspection' }))
  await screen.findByText('Inspection submitted.')
  const [, request] = mocks.request.mock.calls.find(([path]) => path.endsWith('/safety/inspections'))
  expect(request.method).toBe('POST')
  expect(request.body.get('classroomId')).toBe('12')
  expect(request.body.get('period')).toBe('Daily')
  expect(JSON.parse(request.body.get('results'))).toEqual([{ itemId: 30, status: 'Pass', note: 'Pressure checked' }])
  expect(request.body.get('photo').name).toBe('inspection.png')
  expect(mocks.request.mock.calls.filter(([path]) => path.includes('/workspace?'))).toHaveLength(2)
})

it('records one unit of stock against the server item ID', async () => {
  openLab('stock-management')
  fireEvent.click(await screen.findByRole('button', { name: 'Record use' }))
  await waitFor(() => expect(mocks.request).toHaveBeenCalledWith('/api/v1/lab-assistant/stock/9/usage',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ quantity: 1 }) })))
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
