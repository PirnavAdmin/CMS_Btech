import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import HodElectives from '../pages/staff-portal/HodElectives'
import { academicYearApi, branchApi, electiveProposalApi, facultyMasterApi, subjectApi } from '../api/apiEndpoints'

beforeEach(() => {
  vi.spyOn(academicYearApi, 'getAll').mockResolvedValue([{ academicYearId: 2, academicYearName: '2026-27' }])
  vi.spyOn(branchApi, 'getAll').mockResolvedValue([{ departmentId: 7, branchId: 3, branchName: 'CSE', courseId: 1 },
    { departmentId: 7, branchId: 8, branchName: 'CSE DS', courseId: 1 },
    { departmentId: 7, branchId: 10, branchName: 'CSE-AIML', courseId: 1 },
    { departmentId: 9, branchId: 9, branchName: 'ECE', courseId: 1 }])
  vi.spyOn(facultyMasterApi, 'getSemesters').mockResolvedValue([
    { semesterId: 4, branchId: 3, semesterName: 'Semester V', semesterNumber:5, academicYearId:2, courseId:1, status:1 },
    { semesterId: 9, branchId: 8, semesterName: 'Semester V', semesterNumber:5, academicYearId:2, courseId:1, status:1 },
    { semesterId: 11, branchId: 10, semesterName: 'Semester V', semesterNumber:5, academicYearId:2, courseId:1, status:1, isArchived:1 },
  ])
  vi.spyOn(electiveProposalApi, 'catalog').mockResolvedValue({
    faculty: [{ departmentId: 7, facultyId: 12, facultyName: 'Faculty One' }],
    subjects: [
    { branchId: 3, semesterId: 4, subjectId: 5, subjectName: 'Core', electiveType: 'Non-Elective' },
    { branchId: 3, semesterId: 4, subjectId: 6, subjectName: 'AI', subjectCode: 'CS501', departmentId: 7, academicYearId: 2 },
    { branchId: 8, semesterId: 4, subjectId: 7, subjectName: 'Other branch', electiveType: 'Elective' },
    ],
  })
  vi.spyOn(electiveProposalApi, 'list').mockResolvedValue([])
  vi.spyOn(electiveProposalApi, 'create').mockResolvedValue({ id: 41 })
  vi.spyOn(electiveProposalApi, 'get').mockResolvedValue({ proposal: {id:41, stage:'Draft'}, options:[] })
  vi.spyOn(subjectApi, 'create').mockResolvedValue({ subjectId: 18 })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
const change = (label,value) => fireEvent.change(screen.getByLabelText(label),{target:{value}})
async function setup() {
  render(<HodElectives departmentId={7} />)
  await screen.findByText('CSE')
  fireEvent.click(screen.getByText('+ Add Group'))
  change(/Academic year/,'2')
  change(/Sub branch/,'3')
  change(/Semester/,'4')
  change('Group name','Professional Elective I')
  change('Preference opens','2099-01-01T10:00')
  change('Preference closes','2099-01-05T10:00')
}
async function add() {
  fireEvent.click(screen.getByText('+ Add Subject'))
  change('Subject name','Cloud Computing')
  change('Subject code','CS501E')
  change('Credits','3')
  fireEvent.click(screen.getByText('Save Subject'))
}
test('uses the mapped Admin elective without creating a duplicate subject', async () => {
  await setup()
  fireEvent.click(screen.getByText('Use existing subject'))
  fireEvent.click(await screen.findByRole('button', { name: '+ Add AI (CS501)' }))
  expect(electiveProposalApi.catalog).toHaveBeenCalledTimes(2)
  const select = screen.getByLabelText(/^Subject/)
  expect(within(select).getByText('AI (CS501)').value).toBe('6')
  expect(within(select).queryByText('Other branch')).toBeNull()

  expect(select.value).toBe('6')
  expect(subjectApi.create).not.toHaveBeenCalled()
})

test('creates only an elective and sends the saved ID in the HOD draft', async () => {
  await setup()
  await add()
  await screen.findByText('Cloud Computing (CS501E)')
  expect(subjectApi.create).toHaveBeenCalledWith(expect.objectContaining({
    electiveType:'Elective', subjectName:'Cloud Computing', courseId:1, branchId:3, academicYearId:2, semesterId:4, credits:3,
  }))
  expect(within(screen.getByLabelText(/^Subject/)).queryByText('Core')).toBeNull()
  expect(screen.queryByText('Other branch')).toBeNull()
  change(/Department faculty/,'12')
  expect(screen.getByLabelText('CSE-AIML').disabled).toBe(true)
  expect(screen.getByText(/No active Semester V mapping/)).toBeTruthy()
  fireEvent.click(screen.getByLabelText('CSE DS'))
  expect(screen.queryByLabelText('ECE')).toBeNull()
  change(/Minimum intake/,'10')
  change(/Seat capacity/,'30')
  fireEvent.click(screen.getByText('Save group draft'))
  await waitFor(() => expect(electiveProposalApi.create).toHaveBeenCalledWith(expect.objectContaining({
    title:'Professional Elective I', departmentId:7, branchIds:[8], options:[{ subjectId:18, facultyId:12, capacity:30, minimumIntake:10 }],
  })))
})
test('All sub branches selects every branch with an active matching semester and saves the shared scope', async () => {
  await setup()
  fireEvent.change(screen.getByLabelText(/Sub branch/), { target: { value: '__all_sub_branches__' } })
  expect(screen.getByLabelText(/Sub branch/).value).toBe('__all_sub_branches__')
  expect(screen.getByLabelText('CSE DS').checked).toBe(true)
  expect(screen.getByLabelText('CSE-AIML').checked).toBe(false)
  expect(screen.getByLabelText('CSE-AIML').disabled).toBe(true)
  fireEvent.click(screen.getByText('Use existing subject'))
  fireEvent.click(await screen.findByRole('button', { name: '+ Add AI (CS501)' }))
  change(/Department faculty/,'12')
  change(/Minimum intake/,'10')
  change(/Seat capacity/,'30')
  fireEvent.click(screen.getByText('Save group draft'))
  await waitFor(() => expect(electiveProposalApi.create).toHaveBeenCalledWith(expect.objectContaining({
    branchId:3, branchIds:[8], title:'Professional Elective I',
  })))
})
test('retains the form and draft when subject creation is denied', async () => {
  subjectApi.create.mockRejectedValue({status:403})
  await setup()
  await add()
  expect(await screen.findByText(/Subjects Create permission/)).toBeTruthy()
  expect(screen.getByLabelText('Subject name').value).toBe('Cloud Computing')
  expect(electiveProposalApi.create).not.toHaveBeenCalled()
})

test('requires an explicit intake decision with a reason before final publication', async () => {
  const proposal = { id:41, stage:'Preview', revision:6, title:'Professional I' }
  electiveProposalApi.list.mockResolvedValue([proposal])
  electiveProposalApi.get.mockResolvedValue({ proposal, options:[{subjectId:18,subjectName:'Cloud'}] })
  vi.spyOn(electiveProposalApi,'monitor').mockResolvedValue({
    proposal, counts:{ allocated:4 }, demand:[{subjectId:18,allocated:4,minimumIntake:10,capacity:30}],
  })
  const publish = vi.spyOn(electiveProposalApi,'finalize').mockResolvedValue({ id:41 })
  render(<HodElectives departmentId={7} screen="hod-elective-results" />)
  const approve = await screen.findByLabelText('Approve below minimum intake', {}, {timeout:10000})
  const button = screen.getByText('Finalize and publish results')
  expect(button.disabled).toBe(true)
  fireEvent.click(approve)
  expect(button.disabled).toBe(true)
  change('Decision reason','Approved small batch')
  fireEvent.click(button)
  await waitFor(() => expect(publish).toHaveBeenCalledWith('41', {
    revision:6, approveLowIntake:true, note:'Approved small batch',
  }))
})

test('switches from an unmapped semester to the Admin catalog term and adds its elective', async () => {
  facultyMasterApi.getSemesters.mockResolvedValue([7,8].map(semesterId => ({
    semesterId, academicYearId:1, branchId:2, semesterName:'Semester ' + (semesterId - 6),
  })))
  academicYearApi.getAll.mockResolvedValue([{academicYearId:1, academicYearName:'2026-27'}])
  branchApi.getAll.mockResolvedValue([{departmentId:3, branchId:2, branchName:'CSE', courseId:2}])
  electiveProposalApi.catalog.mockResolvedValue({subjects:[{
    departmentId:3, academicYearId:1, academicYearName:'2026-27', branchId:2, branchName:'CSE',
    semesterId:8, semesterName:'Semester 2', subjectId:12, subjectName:'AI',
  }], faculty:[]})
  render(<HodElectives departmentId={3} />)
  await screen.findByText('CSE')
  change(/Academic year/,'1')
  change(/Sub branch/,'2')
  change(/Semester/,'7')
  fireEvent.click(screen.getByText('Use existing subject'))
  fireEvent.click(await screen.findByText('2026-27 / CSE / Semester 2'))
  expect(screen.getByLabelText(/^Semester/).value).toBe('8')
  fireEvent.click(screen.getByText('+ Add AI'))
  expect(screen.getByLabelText(/^Subject/).value).toBe('12')
})
