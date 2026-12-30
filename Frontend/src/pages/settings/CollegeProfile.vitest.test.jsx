import { campusApi } from '../../api/apiEndpoints.js'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import CollegeProfile, { CampusManagement } from './CollegeProfile.jsx'
import { getCollegeById } from '../../auth/collegeApi.js'
const fixture = vi.hoisted(() => ({ access: { collegeId: 7, primaryCollegeId: 7, isCollegeAdmin: true }, refresh: vi.fn() }))
vi.mock('../../layouts/DashboardLayout.jsx', () => ({default:({children})=>children}))
vi.mock('../../context/AcademicContext.jsx', () => ({useAcademic:()=>({selectedCollegeId:'8',selectedCollege:{id:8,name:'Other College'},loading:false,refreshHierarchy:fixture.refresh})}))
vi.mock('../../auth/ScreenAccess.jsx', () => ({useScreenAccess:()=>({access:fixture.access,loading:false,canAction:()=>true})}))
vi.mock('../../auth/collegeApi.js', () => ({getCollegeById:vi.fn(),unwrapCollegeRecord:row=>row,getCollegeLogoUrl:()=>''}))
beforeEach(()=>{vi.clearAllMocks();fixture.access={collegeId:7,primaryCollegeId:7,isCollegeAdmin:true};getCollegeById.mockResolvedValue({data:{id:7,collegeName:'Assigned College',collegeCode:'AC',status:1,email:'office@example.edu'}})})
afterEach(cleanup)
test('profile loads authoritative assigned college instead of working preference',async()=>{render(<MemoryRouter><CollegeProfile /></MemoryRouter>);await screen.findByRole('heading',{name:'Assigned College'});expect(getCollegeById).toHaveBeenCalledWith('7');expect(screen.queryByText('Other College')).toBeNull();expect(screen.queryByText('Add College')).toBeNull()})
test('mismatched profile response is never displayed',async()=>{getCollegeById.mockResolvedValue({data:{id:8,name:'Unauthorized College'}});render(<MemoryRouter><CollegeProfile /></MemoryRouter>);expect(await screen.findByText(/does not match your authorized college/)).toBeTruthy();expect(screen.queryByText('Unauthorized College')).toBeNull()})
test('edit reuses existing form for assigned ID and refreshes after confirmed save',async()=>{const Form=({editId,onSaved})=><button onClick={onSaved}>Save profile {editId}</button>;render(<MemoryRouter><CollegeProfile EditForm={Form}/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:'Edit Profile'}));fireEvent.click(screen.getByRole('button',{name:'Save profile 7'}));await waitFor(()=>expect(fixture.refresh).toHaveBeenCalledOnce());expect(getCollegeById).toHaveBeenCalledTimes(2)})
test('missing authoritative assignment fails closed without requesting a profile',async()=>{fixture.access={isCollegeAdmin:true};render(<MemoryRouter><CollegeProfile /></MemoryRouter>);expect(await screen.findByText(/no assigned college/)).toBeTruthy();expect(getCollegeById).not.toHaveBeenCalled()})

vi.mock('../../api/apiEndpoints.js', () => ({ campusApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), setActive: vi.fn(), assignExistingData: vi.fn() } }))
test('campus directory loads assigned records and opens Add Campus', async () => {
  campusApi.list.mockResolvedValue({ items: [{ id: 1, name: 'Main Campus', code: 'MAIN' }], hasNext: false })
  render(<MemoryRouter><CampusManagement /></MemoryRouter>)
  expect(await screen.findByText('Main Campus')).toBeTruthy()
  expect(campusApi.list).toHaveBeenCalledWith({ collegeId: '7', isSuperAdmin: false, pageNumber: 1 })
  fireEvent.click(screen.getByRole('button', { name: 'Add Campus' }))
  expect(screen.getByLabelText('Campus Name')).toBeTruthy()
})
test('editing a campus preserves its lead and existing location', async () => {
  campusApi.list.mockResolvedValue({ items: [{ campusId: 3, name: 'North', code: 'NC', campusInChargeUserId: 8, postalCode: '560077', city: 'Bengaluru', campusType: 'Engineering' }] })
  render(<MemoryRouter><CampusManagement /></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: 'Edit North' }))
  expect(screen.getByLabelText('Campus Name').value).toBe('North')
  fireEvent.change(screen.getByLabelText('Campus Name'), { target: { value: 'North Campus' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))
  await waitFor(() => expect(campusApi.update).toHaveBeenCalledWith(3, expect.objectContaining({
    name: 'North Campus', city: 'Bengaluru', campusType: 'Engineering', campusInChargeUserId: 8,
  })))
  expect(campusApi.create).not.toHaveBeenCalled()
})

test('cancel leaves the campus active and confirmed removal can be reversed', async () => {
  const campus = { campusId: 5, name: 'South', code: 'SC', isActive: true }
  campusApi.list.mockResolvedValueOnce({ items: [campus] }).mockResolvedValue({ items: [{ ...campus, isActive: false }] })
  render(<MemoryRouter><CampusManagement /></MemoryRouter>)
  fireEvent.click(await screen.findByLabelText('Delete South'))
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(campusApi.setActive).not.toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText('Delete South'))
  fireEvent.click(screen.getByRole('button', { name: 'Deactivate campus' }))
  fireEvent.click(await screen.findByLabelText('Restore South'))
  expect(campusApi.setActive).toHaveBeenCalledWith(5, false)
  expect(screen.queryByLabelText('Assign to Campus: South')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Restore campus' }))
  await waitFor(() => expect(campusApi.setActive).toHaveBeenCalledWith(5, true))
})

test('search and inactive filter are sent to the scoped campus directory', async () => {
  campusApi.list.mockResolvedValue({ items: [] })
  render(<MemoryRouter><CampusManagement /></MemoryRouter>)
  fireEvent.change(screen.getByLabelText('Campus status'), { target: { value: 'inactive' } })
  fireEvent.change(screen.getByLabelText('Search campuses'), { target: { value: ' South ' } })
  await waitFor(() => expect(campusApi.list).toHaveBeenLastCalledWith({
    collegeId: '7', pageNumber: 1, isSuperAdmin: false, search: 'South', isActive: false,
  }))
})

test('a rejected status change leaves the campus and confirmation intact', async () => {
  campusApi.list.mockResolvedValue({ items: [{ campusId: 6, name: 'Central', isActive: true }] })
  campusApi.setActive.mockRejectedValueOnce(new Error('Cannot deactivate the main campus.'))
  render(<MemoryRouter><CampusManagement /></MemoryRouter>)
  fireEvent.click(await screen.findByLabelText('Delete Central'))
  fireEvent.click(screen.getByRole('button', { name: 'Deactivate campus' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Cannot deactivate the main campus.')
  expect(campusApi.list).toHaveBeenCalledOnce()
})

test('refreshes campuses on a timer, across tabs and on focus without resetting an open edit', async () => {
  vi.useFakeTimers()
  const close = vi.fn()
  let channel
  vi.stubGlobal('BroadcastChannel', class {
    constructor() { channel = this }
    close = close
  })
  try {
    const row = { campusId: 8, code: 'WC', name: 'West' }
    campusApi.list.mockResolvedValueOnce({ items: [row] }).mockResolvedValue({ items: [{ ...row, name: 'West Campus' }] })
    const view = render(<MemoryRouter><CampusManagement /></MemoryRouter>)
    await act(async () => {})
    fireEvent.click(screen.getByLabelText('Edit West'))
    fireEvent.change(screen.getByLabelText('Campus Name'), { target: { value: 'Unsaved name' } })
    await act(async () => { await vi.advanceTimersByTimeAsync(15000) })
    expect(screen.getByText('West Campus')).toBeTruthy()
    await act(async () => { await channel.onmessage() })
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    expect(screen.getByLabelText('Campus Name').value).toBe('Unsaved name')
    expect(campusApi.list).toHaveBeenCalledTimes(4)
    view.unmount()
    expect(close).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(15000)
    expect(campusApi.list).toHaveBeenCalledTimes(4)
  } finally {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})

test('assignment stays enabled and reports existing assignments without claiming a transfer', async () => {
  campusApi.list.mockResolvedValue({ items: [{ campusId: 9, name: 'East', isActive: true }] })
  campusApi.assignExistingData.mockResolvedValue({ data: { alreadyAssigned: false } })
  render(<MemoryRouter><CampusManagement /></MemoryRouter>)
  fireEvent.click(await screen.findByLabelText('Assign to Campus: East'))
  expect(campusApi.assignExistingData).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Assign existing data'))
  await screen.findByText('Assignment completed')
  expect(campusApi.assignExistingData).toHaveBeenCalledWith(9)
  fireEvent.click(screen.getByText('Continue'))
  const assign = screen.getByLabelText('Assign to Campus: East')
  expect(assign.disabled).toBe(false)
  campusApi.assignExistingData.mockResolvedValueOnce({ data: { alreadyAssigned: true } })
  fireEvent.click(assign)
  fireEvent.click(screen.getByText('Assign existing data'))
  await screen.findByText('Already assigned')
  expect(screen.getByText(/No records were moved/)).toBeTruthy()
})

test('a second campus triggers an error popup and never moves existing data', async () => {
  campusApi.list.mockResolvedValue({ items: [
    { campusId: 1, name: 'Engineering', isActive: true },
    { campusId: 2, name: 'Degree', isActive: true },
  ] })
  campusApi.assignExistingData.mockResolvedValue({ data: { campusId: 1, alreadyAssigned: true } })
  render(<MemoryRouter><CampusManagement /></MemoryRouter>)
  fireEvent.click(await screen.findByLabelText('Assign to Campus: Degree'))
  fireEvent.click(screen.getByText('Assign existing data'))
  const popup = await screen.findByRole('alertdialog', { name: 'Cannot assign to multiple campuses' })
  expect(popup.textContent).toContain('already assigned to Engineering')
  expect(popup.textContent).toContain('cannot also be assigned to Degree')
  fireEvent.click(screen.getByText('OK'))
  fireEvent.click(screen.getByLabelText('Assign to Campus: Degree'))
  expect(screen.getByRole('alertdialog').textContent).toContain('No records were moved.')
  expect(campusApi.assignExistingData).toHaveBeenCalledTimes(1)
})
