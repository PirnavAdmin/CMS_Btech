// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import LabAssistantOperations from './LabAssistantOperations.jsx'

const mocks = vi.hoisted(() => ({ request: vi.fn() }))
const storage = new Map()
vi.mock('../../api/apiEndpoints.js', () => ({
  API_BASE_URL: '',
  authenticatedRequest: mocks.request,
  blobRequest: vi.fn(),
}))

const today = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())
const workspace = {
  laboratories: [{ id: 12, name: 'Chemistry Lab', room: 'CH-12', capacity: 30 }],
  timetable: [],
  equipment: [{ id: 7, assetCode: 'EQ-7', name: 'Microscope', location: 'Chemistry Lab' }],
  maintenance: [],
  stock: [{ id: 9, classroomId: 12, item: 'Gloves', available: 4, status: 'In Stock' }],
  stockRequests: [],
  practicals: [{ id: 41, date: today(), classroomId: 12, subject: 'Water Quality Practical', batch: 'CHEM-A', faculty: 'Dr. Rao', lab: 'Chemistry Lab', time: '09:00 - 10:00', students: 32, requiredSystems: 0, materials: ['Sample bottles'], checklist: ['Verify microscope'], checked: [], status: 'Preparation Pending', remarks: '' }],
  safety: [{ id: 30, classroomId: 12, item: 'Fire extinguisher', area: 'Chemistry Lab' }],
  safetyHistory: [],
}
const workspaceTemplate = {
  ...workspace,
  timetable: [{ id: 41, date: today(), classroomId: 12, day: new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(new Date()), time: '09:00 - 10:00', startTime: '09:00:00', endTime: '10:00:00', subject: 'Water Quality Practical', batch: 'CHEM-A', faculty: 'Dr. Rao', lab: 'Chemistry Lab', students: 32, status: 'Scheduled' }],
  practicals: [{ id: 41, date: today(), classroomId: 12, subject: 'Water Quality Practical', batch: 'CHEM-A', faculty: 'Dr. Rao', lab: 'Chemistry Lab', time: '09:00 - 10:00', students: 32, requiredSystems: 0, materials: ['Sample bottles'], checklist: ['Verify microscope'], checked: [], status: 'Preparation Pending', remarks: '' }],
}

let currentWorkspace
beforeEach(() => {
  Object.defineProperty(window, 'localStorage', { configurable: true, value: {
    getItem: key => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key),
  } })
  window.localStorage.removeItem('cms-lab-assistant-local-timetable-v1:50')
  window.localStorage.removeItem('cms-lab-assistant-local-timetable-v1:50:demo-weeks')
  currentWorkspace = structuredClone(workspace)
  mocks.request.mockImplementation(async (path, options = {}) => {
    if (path.includes('/workspace?')) return { data: currentWorkspace }
    if (path.endsWith('/checklist')) {
      const input = JSON.parse(options.body)
      currentWorkspace.practicals = (currentWorkspace.practicals || []).map(row => row.id === 41 ? {
        ...row, checked: input.checked, remarks: input.remarks || '',
        status: input.completed ? 'Completed' : input.checked.includes('Verify microscope') ? 'Ready' : 'In Preparation',
      } : row)
      return { data: { id: 41, checked: input.checked } }
    }
    return { data: { id: 3 } }
  })
})
afterEach(() => {
  cleanup()
  mocks.request.mockReset()
  window.localStorage.removeItem('cms-lab-assistant-local-timetable-v1:50')
  window.localStorage.removeItem('cms-lab-assistant-local-timetable-v1:50:demo-weeks')
})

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
  await waitFor(() => expect(mocks.request.mock.calls.filter(([path]) => path?.includes('/workspace?'))).toHaveLength(2))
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

it('validates and saves a session locally when no Lab Incharge write endpoint is available', async () => {
  openLab('lab-timetable')
  fireEvent.click(await screen.findByRole('button',{name:'Add Timetable'}))
  const dialog = screen.getByRole('dialog',{name:'Add Timetable Session'})
  const modal = within(dialog)
  expect(await modal.findByRole('option', { name: 'Chemistry Lab · CH-12' })).toBeTruthy()
  const dateInput = screen.getByLabelText('Session Date')
  fireEvent.change(dateInput,{target:{value:'2026-12-07'}})
  expect(modal.getByLabelText('Day').value).toBe('Monday')
  fireEvent.change(modal.getByLabelText('Subject'),{target:{value:'Chemistry Practical'}})
  fireEvent.change(modal.getByLabelText('Batch'),{target:{value:'BSc-A'}})
  fireEvent.change(modal.getByLabelText('Start Time'),{target:{value:'11:00'}})
  fireEvent.change(modal.getByLabelText('End Time'),{target:{value:'10:00'}})
  fireEvent.change(modal.getByLabelText('Faculty'),{target:{value:'Dr. Rao'}})
  fireEvent.change(modal.getByLabelText('Laboratory'),{target:{value:'12'}})
  fireEvent.click(modal.getByRole('button',{name:'Save Session'}))
  expect(modal.getByRole('alert').textContent).toMatch(/later than start/i)
  fireEvent.change(modal.getByLabelText('Start Time'),{target:{value:'09:00'}})
  fireEvent.change(modal.getByLabelText('End Time'),{target:{value:'11:00'}})
  fireEvent.change(modal.getByLabelText('Student Count'),{target:{value:'45'}})
  fireEvent.click(modal.getByRole('button',{name:'Save Session'}))
  expect(modal.getByRole('alert').textContent).toMatch(/capacity/i)
  fireEvent.change(modal.getByLabelText('Student Count'),{target:{value:'20'}})
  const requestCount = mocks.request.mock.calls.length
  fireEvent.click(modal.getByRole('button',{name:'Save Session'}))
  expect((await screen.findByRole('status')).textContent).toMatch(/saved on this device/i)
  expect(mocks.request.mock.calls).toHaveLength(requestCount)
  const saved = JSON.parse(window.localStorage.getItem('cms-lab-assistant-local-timetable-v1:50'))
  expect(saved).toHaveLength(1)
  expect(saved[0]).toMatchObject({ origin: 'local', classroomId: '12', subject: 'Chemistry Practical', day: 'Monday', subjectCode: '' })
  expect(screen.getAllByText('Chemistry Practical').length).toBeGreaterThan(0)
})

it('shows existing sessions in the table and offers view, edit, and confirmed delete actions', async () => {
  window.confirm = vi.fn(() => true)
  mocks.request.mockImplementation(async path => {
    if (!path.includes('/workspace?')) return { data:{ id:3 } }
    const date = new URLSearchParams(path.split('?')[1]).get('date')
    return { data:{ ...workspace,timetable:[{ id:91,date,classroomId:12,day:'Monday',time:'09:00 - 10:00',startTime:'09:00:00',endTime:'10:00:00',subject:'Chemistry',batch:'BSc-A',faculty:'Dr. Rao',lab:'Chemistry Lab',students:20,status:'Scheduled' }] } }
  })
  openLab('lab-timetable')
  expect((await screen.findAllByText('Chemistry')).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button',{name:'View'}))
  expect(screen.getByRole('dialog',{name:'Chemistry'})).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Close timetable session details'}))
  fireEvent.click(screen.getByRole('button',{name:'Edit'}))
  expect(await screen.findByText(/read-only for Lab Incharge/i)).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Delete'}))
  expect(await screen.findByText(/read-only for Lab Incharge/i)).toBeTruthy()
  expect(window.confirm).toHaveBeenCalledTimes(1)
})

it('maps wrapped PascalCase laboratory data from the existing workspace API into the dropdown', async () => {
  const { laboratories, ...rest } = workspace
  mocks.request.mockImplementation(async path => path.includes('/workspace?')
    ? { data: { success: true, data: { ...rest, Laboratories: [{ Id: 22, Name: 'Physics Lab', Room: 'PH-4', Capacity: 24 }] } } }
    : { data: { id: 3 } })
  openLab('lab-timetable')
  fireEvent.click(await screen.findByRole('button', { name: 'Add Timetable' }))
  const modal = within(screen.getByRole('dialog', { name: 'Add Timetable Session' }))
  expect(await modal.findByRole('option', { name: 'Physics Lab · PH-4' })).toBeTruthy()
  fireEvent.change(modal.getByLabelText('Laboratory'), { target: { value: '22' } })
  expect(modal.getByLabelText('Laboratory').value).toBe('22')
  expect(modal.getByLabelText('Room Number').value).toBe('PH-4')
})

it('restores locally saved sessions after remount and supports editing and deleting them', async () => {
  window.localStorage.setItem('cms-lab-assistant-local-timetable-v1:50', JSON.stringify([{
    id: 'local-1', origin: 'local', date: '2026-12-07', day: 'Monday', time: '09:00 - 10:00', startTime: '09:00', endTime: '10:00',
    subject: 'Persisted practical', subjectCode: 'CH101', batch: 'BSc-A', faculty: 'Dr Rao', classroomId: '12', lab: 'Chemistry Lab',
    roomNumber: 'CH-12', students: 18, sessionType: 'Practical', status: 'Scheduled', remarks: 'Bring samples',
  }]))
  openLab('lab-timetable')
  expect(await screen.findByText('Persisted practical')).toBeTruthy()
  expect(screen.getAllByText('Local').length).toBeGreaterThan(0)
  fireEvent.change(screen.getByLabelText('Search records'), { target: { value: 'CH101' } })
  expect(screen.getAllByText('Persisted practical').length).toBeGreaterThan(0)
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Completed' } })
  expect(screen.getByRole('table').querySelector('tbody').textContent).not.toContain('Persisted practical')
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: '' } })
  fireEvent.change(screen.getByLabelText('Search records'), { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
  const modal = within(screen.getByRole('dialog', { name: 'Edit Timetable Session' }))
  expect(modal.getByLabelText('Laboratory').value).toBe('12')
  fireEvent.change(modal.getByLabelText('Remarks'), { target: { value: 'Updated locally' } })
  fireEvent.click(modal.getByRole('button', { name: 'Save Session' }))
  await screen.findByText(/updated on this device/i)
  expect(JSON.parse(window.localStorage.getItem('cms-lab-assistant-local-timetable-v1:50'))[0].remarks).toBe('Updated locally')
  window.confirm = vi.fn(() => true)
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
  await waitFor(() => expect(JSON.parse(window.localStorage.getItem('cms-lab-assistant-local-timetable-v1:50'))).toHaveLength(0))
})

it('uses labeled demo laboratories and shows the complete Monday-to-Saturday sample timetable when no real labs are returned', async () => {
  mocks.request.mockImplementation(async path => ({
    data: path.includes('/workspace?') ? { ...workspace, laboratories: [] } : { id: 3 },
  }))
  openLab('lab-timetable')
  expect(await screen.findByText(/Demonstration mode/i)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('View'), { target: { value: 'weekly' } })
  const calendar = await screen.findByLabelText('Weekly laboratory timetable')
  await waitFor(() => expect(calendar.querySelectorAll('.la-week-session')).toHaveLength(11))
  expect(calendar.textContent).toContain('C++ Programming')
  expect(calendar.textContent).toContain('Mini Project')
  expect(screen.getAllByText('Demo').length).toBeGreaterThan(0)
  expect(JSON.parse(window.localStorage.getItem('cms-lab-assistant-local-timetable-v1:50'))).toHaveLength(11)
  expect(JSON.parse(window.localStorage.getItem('cms-lab-assistant-local-timetable-v1:50:demo-weeks'))).toHaveLength(1)
  fireEvent.change(screen.getByLabelText('Day'), { target: { value: 'Monday' } })
  expect(calendar.querySelectorAll('.la-week-session')).toHaveLength(2)
  fireEvent.change(screen.getByLabelText('Batch'), { target: { value: 'CSE-A' } })
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'C++ Programming' } })
  fireEvent.change(screen.getByLabelText('Faculty'), { target: { value: 'Ramesh Reddy' } })
  fireEvent.change(screen.getByLabelText('Laboratory'), { target: { value: 'demo-lab-programming-1' } })
  expect(calendar.querySelectorAll('.la-week-session')).toHaveLength(1)
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Completed' } })
  expect(calendar.querySelectorAll('.la-week-session')).toHaveLength(0)
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Scheduled' } })
  expect(calendar.querySelectorAll('.la-week-session')).toHaveLength(1)
  fireEvent.click(within(calendar).getAllByRole('button', { name: 'Edit' })[0])
  const modal = within(screen.getByRole('dialog', { name: 'Edit Timetable Session' }))
  expect(modal.getByLabelText('Faculty').value).toBe('Ramesh Reddy')
  expect(modal.getByLabelText('Laboratory').value).toBe('demo-lab-programming-1')
})

it('shows today\'s live timetable session and persists its server-configured preparation checklist', async () => {
  currentWorkspace = structuredClone(workspaceTemplate)
  openLab('practical-support')
  await screen.findByRole('heading', { name: 'Water Quality Practical' })
  expect(screen.getByText(/CHEM-A/)).toBeTruthy()
  expect(screen.getByText(/Dr\. Rao/)).toBeTruthy()
  expect(screen.getByText(/Room CH-12/)).toBeTruthy()
  expect(screen.getByText('Sample bottles')).toBeTruthy()
  expect(screen.getByRole('link', { name: /View Lab Timetable/ }).getAttribute('href')).toBe('/staff-portal/lab-timetable')
  expect(screen.getByText('Pending')).toBeTruthy()

  fireEvent.click(screen.getByLabelText('Verify microscope'))
  await screen.findByText('Practical preparation saved.')
  expect(mocks.request).toHaveBeenCalledWith('/api/v1/lab-assistant/practicals/41/checklist', expect.objectContaining({
    method: 'PUT',
    body: JSON.stringify({ date: today(), checked: ['Verify microscope'], completed: undefined, remarks: '' }),
  }))
  expect(screen.getByText('Ready')).toBeTruthy()
})

it('uses the existing maintenance endpoint for an equipment issue from a practical session', async () => {
  currentWorkspace = structuredClone(workspaceTemplate)
  openLab('practical-support')
  await screen.findByRole('heading', { name: 'Water Quality Practical' })
  fireEvent.click(screen.getByRole('button', { name: 'Report equipment issue' }))
  fireEvent.change(screen.getByLabelText('Equipment'), { target: { value: '7' } })
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Microscope focus is stuck.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit request' }))
  await screen.findByText('Maintenance request submitted.')
  const [, request] = mocks.request.mock.calls.find(([path]) => path === '/api/v1/lab-assistant/maintenance')
  expect(request.body.get('equipmentId')).toBe('7')
  expect(request.body.get('description')).toContain('Water Quality Practical')
  expect(request.body.get('description')).toContain('Microscope focus is stuck.')
})

it('shows live timetable sessions in daily and weekday-grouped views and explains that Lab Incharge writes are unavailable', async () => {
  currentWorkspace = structuredClone(workspaceTemplate)
  openLab('lab-timetable')
  await screen.findByRole('heading', { name: 'Lab Timetable' })
  expect((await screen.findAllByText('Water Quality Practical')).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: 'Add Timetable' }))
  const modal = within(screen.getByRole('dialog', { name: 'Add Timetable Session' }))
  expect(modal.getByText(/Sessions created here are stored locally/)).toBeTruthy()
  fireEvent.click(modal.getByRole('button', { name: 'Cancel' }))
  fireEvent.change(screen.getByLabelText('View'), { target: { value: 'weekly' } })
  const calendar = await screen.findByLabelText('Weekly laboratory timetable')
  await waitFor(() => expect(calendar.textContent).toContain('Water Quality Practical'))
  expect(mocks.request.mock.calls.some(([path]) => path.includes('days=7'))).toBe(true)
})

it('shows a live timetable empty state without creating practical records', async () => {
  currentWorkspace = { ...currentWorkspace, timetable: [], practicals: [] }
  openLab('practical-support')
  await screen.findByRole('heading', { name: 'No practical sessions scheduled today' })
  expect(screen.getAllByRole('link', { name: /View Lab Timetable/ })).toHaveLength(1)
  expect(screen.queryByText('Water Quality Practical')).toBeNull()
})
