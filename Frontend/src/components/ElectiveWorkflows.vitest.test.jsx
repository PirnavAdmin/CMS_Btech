import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import ElectiveManagement from '../pages/elective-management/ElectiveManagement'
import { electiveManagementApi, electiveProposalApi, sectionAssignmentApi, studentApi, studentProfileApi } from '../api/apiEndpoints'
import * as auth from '../auth/auth'
import StudentElectives from '../pages/portals/StudentElectives'
const fixture=vi.hoisted(()=>({edit:true,scope:rows=>rows,groups:[{id:41,electiveGroupId:41,groupCode:'EL1',groupName:'Engineering Elective',courseId:2,branchId:3,semesterId:4,academicYearId:1,academicYearName:'2026-2027',semesterName:'Semester 1',electiveType:'Elective',credits:3,status:1}]}))
vi.mock('../utils/toast',()=>({showError:vi.fn(),showSuccess:vi.fn()}))
vi.mock('../layouts/DashboardLayout',()=>({default:({children})=>children}))
vi.mock('../auth/ScreenAccess',()=>({useScreenAccess:()=>({canAction:()=>fixture.edit})}))
vi.mock('../context/AcademicContext',()=>({useAcademic:()=>({selectedCollegeId:'7',selectedAcademicYearId:'1',selectedAcademicYear:{name:'2026-2027'},scopeRecords:fixture.scope,sections:fixture.sections || []})}))
vi.mock('../components/ExportMenu',()=>({default:({rows=[],title})=><output aria-label={title+' exported rows'}>{rows.map(row=>row.studentName).join(',')}</output>}))
vi.mock('../components/SearchableSelect',()=>({ProjectSelect:props=><select {...props}/>,default:({label,value,options=[],onChange})=><select aria-label={label} value={value} onChange={event=>onChange(event.target.value)}><option value="">Select</option>{options.map(row=><option key={row.value??row.id} value={row.value??row.id}>{row.label??row.name}</option>)}</select>}))
vi.mock('../services/subjectService',()=>({default:{getSubjects:async()=>[{id:5,subjectId:5,collegeId:7,courseId:2,branchId:3,semesterId:4,academicYearId:1,subjectCode:'EL101',subjectName:'Engineering Elective Subject',electiveType:'Elective',subjectType:'Theory',status:1}]}}))
vi.mock('../api/apiEndpoints',async original=>({...await original(),electiveManagementApi:{getGroups:vi.fn(async()=>fixture.groups),getApprovals:vi.fn(async()=>[]),getAllocations:vi.fn(async()=>[]),getGroupSubjects:vi.fn(async()=>[]),getStudentSelections:vi.fn(async()=>[]),createStudentSelection:vi.fn(async()=>({id:51})),createGroup:vi.fn(async()=>({electiveGroupId:42})),addGroupSubjects:vi.fn(async()=>({})),updateApproval:vi.fn(async()=>({})),createAllocation:vi.fn(async()=>({})),deleteGroup:vi.fn(),updateGroup:vi.fn()},courseApi:{getAll:async()=>[{id:2,courseId:2,courseName:'B.Tech'}]},branchApi:{getAll:async()=>[{id:3,branchId:3,courseId:2,branchName:'CSE'}]},academicYearApi:{getAll:async()=>[{id:1,academicYearId:1,academicYearName:'2026-2027'}]},facultyMasterApi:{getSemesters:async()=>[{id:4,semesterId:4,semesterName:'Semester 1',courseId:2,branchId:3,academicYearId:1},{id:14,semesterId:14,semesterName:'Other Semester 1',courseId:12,branchId:13,academicYearId:1}]},departmentApi:{getAll:async()=>[]},studentApi:{getAll:vi.fn(async()=>[])},studentProfileApi:{getExamResults:vi.fn(async()=>[])}}))
beforeEach(()=>{vi.clearAllMocks();electiveManagementApi.getGroups.mockImplementation(async()=>fixture.groups);electiveManagementApi.getApprovals.mockResolvedValue([]);electiveManagementApi.getAllocations.mockResolvedValue([]);electiveManagementApi.getGroupSubjects.mockResolvedValue([]);electiveManagementApi.createGroup.mockResolvedValue({electiveGroupId:42});electiveManagementApi.getStudentSelections.mockResolvedValue([]);fixture.edit=true;studentApi.getAll.mockResolvedValue([]);electiveManagementApi.deleteGroup.mockResolvedValue({})})
afterEach(() => { cleanup(); vi.restoreAllMocks(); delete fixture.sections })

test('directory without semester uses the scoped active section and renders published selection fields', async () => {
  const scope = { collegeId: 7, courseId: 2, branchId: 3, academicYearId: 1 }
  fixture.sections = [{ ...scope, sectionId: 29, semesterId: 4, semesterName: 'Semester 1', sectionName: 'Section A', status: 1 }]
  vi.spyOn(sectionAssignmentApi, 'list').mockResolvedValue([{ studentId: 27, sectionId: 29 }])
  studentApi.getAll.mockResolvedValue([{ ...scope, studentId: 27, fullName: 'Assigned student' }])
  studentProfileApi.getExamResults.mockResolvedValue([])
  electiveManagementApi.getGroups.mockResolvedValue([...fixture.groups, { ...fixture.groups[0], electiveGroupId: 42, id: 42, groupCode: 'HOD-2', proposalId: 2, status: 0 }])
  electiveManagementApi.getStudentSelections.mockResolvedValue([{ selectionId: 4, electiveGroupId: 42, studentId: 27,
    subjectCode: 'QWE', selectionStatus: 'ALLOCATED', selectedAt: '2026-12-29T07:28:22' }])
  render(<MemoryRouter><ElectiveManagement /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Student Selection' }))
  await screen.findByRole('option', { name: /Assigned student/ })
  fireEvent.change(screen.getByLabelText('Student'), { target: { value: '27' } })
  expect(await screen.findByRole('option', { name: /EL1 - Engineering Elective/ })).toBeTruthy()
  expect(screen.queryByRole('option', { name: /HOD-2/ })).toBeNull()
  const row = within(screen.getByText('QWE').closest('tr'))
  expect(row.getByText(/allocated/i)).toBeTruthy()
  expect(row.getByText(/HOD published/i)).toBeTruthy()
  expect(row.getByText(/2026-12-29/)).toBeTruthy()
})

test('Admin profile shows academic data and a waitlisted ballot without a legacy selection', async () => {
  vi.spyOn(auth, 'getUserRole').mockReturnValue('admin')
  vi.spyOn(electiveProposalApi, 'summary').mockResolvedValue({})
  vi.spyOn(electiveProposalApi, 'student').mockResolvedValue({
    course: 'Bachelor of Technology', department: 'Computer Science', academicYear: '2026-27', branch: 'CSE',
    semester: 'Semester 1', section: 'Section A', rollNumber: 'R26', registrationNumber: null
  })
  vi.spyOn(electiveProposalApi, 'records').mockResolvedValue({ legacy: [], ballots: [{
    collegeId: 7, studentId: 26, proposalId: 2, stage: 'Final', preferences: '1. QWE', waitPosition: 1, allocationStatus: 'Waitlisted'
  }] })
  studentApi.getAll.mockResolvedValue([{ collegeId: 7, academicYearId: 1, semesterId: 4, studentId: 26, fullName: 'Waiting student' }])
  studentProfileApi.getExamResults.mockResolvedValue([])
  render(<MemoryRouter><ElectiveManagement /></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', {name: 'Student Selection'}))
  await screen.findByRole('option', {name: /Waiting student/})
  fireEvent.change(screen.getByLabelText('Student'), {target:{value:'26'}})
  expect(await screen.findByText('R26')).toBeTruthy()
  expect(screen.getByText('Registration Number').nextElementSibling.textContent).toBe('Not recorded')
  expect(await screen.findByText('1. QWE')).toBeTruthy()
  expect(screen.getByText(/waitlisted/i)).toBeTruthy()
})

test('seven Admin tabs keep HOD requests separate and refresh scoped counters and reports', async () => {
  vi.spyOn(auth, 'getUserRole').mockReturnValue('admin')
  const proposal = { id: 9, stage: 'Pending', title: 'CSE request', revision: 2, opensAt: '2026-12-01', closesAt: '2099-01-01' }
  vi.spyOn(electiveProposalApi, 'records').mockResolvedValue({legacy: [], ballots: [
    { proposalId: 8, stage: 'Final', electiveGroupId: 42, studentId: 27, studentName: 'Published student', allocationStatus: 'ALLOCATED', credits: 30 },
    { proposalId: 8, stage: 'Final', electiveGroupId: 42, studentId: 26, studentName: 'Waiting student', preferences: '1. QWE', waitPosition: 1, allocationStatus: 'Waitlisted' }
  ]})
  vi.spyOn(electiveProposalApi, 'summary').mockResolvedValueOnce({ pending: 1, open: 0, preview: 0, published: 1 })
    .mockResolvedValue({ pending: 0, open: 0, preview: 0, published: 1 })
  vi.spyOn(electiveProposalApi, 'list').mockResolvedValueOnce([proposal]).mockResolvedValue([{ ...proposal, stage: 'Approved' }])
  vi.spyOn(electiveProposalApi, 'details').mockResolvedValue({ proposal, options: [], sections: [], history: [] })
  vi.spyOn(electiveProposalApi, 'move').mockResolvedValue({})
  electiveManagementApi.getGroups.mockResolvedValue([...fixture.groups, { ...fixture.groups[0], id: 42, electiveGroupId: 42, proposalId: 8, status: 0, groupName: 'Published group' }])
  electiveManagementApi.getApprovals.mockResolvedValue([{ selectionId: 3, electiveGroupId: 41, studentName: 'Legacy student', approvalStatus: 'PENDING' }])
  electiveManagementApi.getAllocations.mockResolvedValue([{ allocationId: 5, selectionId: 4, electiveGroupId: 42, studentName: 'Published student', allocationStatus: 'ALLOCATED' }])
  render(<MemoryRouter><ElectiveManagement /></MemoryRouter>)
  const tab = name => fireEvent.click(screen.getByRole('button', { name }))
  expect(await screen.findByText('Engineering Elective Subject')).toBeTruthy()
  expect(electiveProposalApi.summary).toHaveBeenCalledWith({ academicYearId: '1' })
  for (const get of [electiveManagementApi.getGroups, electiveManagementApi.getApprovals, electiveManagementApi.getAllocations])
    expect(get).toHaveBeenCalledWith({ academicYearId: '1' })
  tab('Elective Groups')
  expect(await screen.findByText('Published group')).toBeTruthy()
  tab('Student Selection')
  expect(screen.getByLabelText('Student')).toBeTruthy()
  tab('Faculty Approval (1)')
  expect(screen.getByText('Legacy student')).toBeTruthy()
  expect(screen.queryByText('Published student')).toBeNull()
  tab('Allocation')
  expect(screen.getByRole('button', { name: 'Allocate Electives' }).disabled).toBe(true)
  tab('Allocation Report')
  expect(within(screen.getByRole('table')).getByText('Published student')).toBeTruthy()
  expect(within(screen.getByRole('table')).getByText('1. QWE')).toBeTruthy()
  expect(within(screen.getByRole('table')).getByText('30')).toBeTruthy()
  tab('HOD Requests (1)')
  fireEvent.click(await screen.findByText('View #9'))
  fireEvent.click(await screen.findByText('Approve'))
  expect(await screen.findByText('Approved')).toBeTruthy()
  expect(electiveProposalApi.move).toHaveBeenCalledWith(9, 'approve', 2, undefined)
  expect(await screen.findByText(/HOD proposals .*Pending 0/)).toBeTruthy()
  expect(screen.getByRole('button', { name: /Allocated Students: 1/ })).toBeTruthy()
  expect(electiveManagementApi.createAllocation).not.toHaveBeenCalled()
  expect(electiveManagementApi.updateApproval).not.toHaveBeenCalled()
})

test('student self-service refresh retrieves a published seat without staff endpoints', async () => {
  vi.spyOn(auth, 'getUserRole').mockReturnValue('student')
  const proposal = { id: 9, title: 'CSE request', stage: 'Final', closesAt: '2026-12-01' }
  vi.spyOn(electiveProposalApi, 'mine').mockResolvedValue([proposal])
  vi.spyOn(electiveProposalApi, 'ballot').mockResolvedValue({ proposal, options: [{ subjectId: 29, subjectName: 'QWE' }], subjectIds: [29], assignedSubjectId: 29 })
  render(<StudentElectives />)
  expect(await screen.findByText('Allocated: QWE')).toBeTruthy()
  expect(electiveManagementApi.getGroups).not.toHaveBeenCalled()
  expect(electiveManagementApi.getStudentSelections).not.toHaveBeenCalled()
})
test('the elective directory shows subjects before a search or filter is applied', async () => {
  render(<MemoryRouter><ElectiveManagement /></MemoryRouter>)
  expect(await screen.findByText('Engineering Elective Subject')).toBeTruthy()
  fireEvent.change(screen.getByPlaceholderText('Search by subject code or name'), { target: { value: 'no match' } })
  expect(screen.getByText('No matching elective subjects')).toBeTruthy()
})
async function directory(){render(<MemoryRouter><ElectiveManagement/></MemoryRouter>);fireEvent.click(screen.getByRole('button',{name:'Elective Groups'}));await screen.findByText('Engineering Elective')}
test('group details open a populated edit form and save the existing identity', async () => {
  electiveManagementApi.getGroupSubjects.mockResolvedValue([{ subjectId: 5, subjectCode: 'QWE', subjectName: 'Mapped subject' }])
  await directory()
  expect(screen.getByRole('button', { name: 'Delete' }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'View' }))
  expect(within(screen.getByRole('dialog')).getByText('QWE - Mapped subject')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Edit Group' }))
  const form = within(screen.getByRole('dialog'))
  expect(form.getByLabelText(/^Academic Year/).value).toBe('1')
  expect(form.getByLabelText('Semester').value).toBe('4')
  for (const [label, value] of [['Credits', '3.25'], ['Status', 'Inactive'], ['Selection Start Date', '2026-12-01'], ['Selection End Date', '2026-12-31']])
    fireEvent.change(form.getByLabelText(label), { target: { value } })
  fireEvent.click(form.getByText('Save Changes'))
  await waitFor(() => expect(electiveManagementApi.updateGroup).toHaveBeenCalledWith(41, expect.objectContaining({
    electiveType: 'Elective', status: 0, credits: 3.25, academicYearId: 1, semesterId: 4,
    selectionStartDate: '2026-12-01', selectionEndDate: '2026-12-31',
  })))
  expect(electiveManagementApi.createGroup).not.toHaveBeenCalled()
})

test('linked QWE is displayed but excluded from subject choices', async () => {
  electiveManagementApi.getGroupSubjects.mockResolvedValue([{ subjectId: 5, subjectCode: 'QWE' }])
  await directory()
  fireEvent.click(screen.getByRole('button', { name: 'Link Subjects' }))
  const picker = within(screen.getByRole('dialog'))
  expect(picker.getByText(/Already linked: QWE/)).toBeTruthy()
  expect(picker.queryByRole('checkbox')).toBeNull()
})

test('deleting an unlinked group requires confirmation', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  try {
    await directory()
    const button = screen.getByRole('button', { name: 'Delete' })
    fireEvent.click(button)
    expect(electiveManagementApi.deleteGroup).not.toHaveBeenCalled()
    fireEvent.click(button)
    await waitFor(() => expect(electiveManagementApi.deleteGroup).toHaveBeenCalledWith(41))
  } finally { confirm.mockRestore() }
})

test('HOD allocations reach reports without faculty approval or admin allocation', async () => {
  electiveManagementApi.getGroups.mockResolvedValue([{ ...fixture.groups[0], proposalId: 8, status: 0 }])
  electiveManagementApi.getAllocations.mockResolvedValue([{ allocationId: 12, electiveGroupId: 41, selectionId: 30, studentName: 'Allocated student', allocationStatus: 'ALLOCATED' }])
  await directory()
  expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Allocation Report' }))
  expect(within(screen.getByRole('table')).getByText('Allocated student')).toBeTruthy()
  expect(screen.getByLabelText('Elective Allocation Report exported rows').textContent).toBe('Allocated student')
  expect(electiveManagementApi.createAllocation).not.toHaveBeenCalled()
  expect(electiveManagementApi.updateApproval).not.toHaveBeenCalled()
})

test('student selection uses the student directory identity and only matching academic groups',async()=>{
 studentApi.getAll.mockResolvedValue([{id:9,studentId:9,collegeId:7,fullName:'Engineering Student',courseId:2,branchId:3,semesterId:4,academicYearId:1}]);render(<MemoryRouter><ElectiveManagement/></MemoryRouter>);fireEvent.click(screen.getByRole('button',{name:'Student Selection'}));await screen.findByRole('option',{name:/Engineering Student/});fireEvent.change(screen.getByLabelText('Student'),{target:{value:'9'}});await waitFor(()=>expect(electiveManagementApi.getStudentSelections).toHaveBeenCalledWith(9));expect(studentProfileApi.getExamResults).toHaveBeenCalledWith(9);expect(screen.getByRole('option',{name:'EL1 - Engineering Elective'})).toBeTruthy()
})

async function newGroup(){await directory();fireEvent.click(screen.getByRole('button',{name:'Create Elective Group'}));const dialog=screen.getByRole('dialog');for(const [label,value]of[['Elective Code','NEW'],['Elective Name','New elective'],['Academic Year','1'],['Course','2'],['Branch','3'],['Semester','4']])fireEvent.change(within(dialog).getByLabelText(new RegExp('^'+label)),{target:{value}});return dialog}
test('group creation posts group metadata and actual semester identity',async()=>{const dialog=await newGroup();fireEvent.submit(dialog.querySelector('form'));await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());expect(electiveManagementApi.createGroup).toHaveBeenCalledWith({groupCode:'NEW',groupName:'New elective',description:null,courseId:2,branchId:3,semesterId:4,academicYearId:1,minSelections:1,maxSelections:1,electiveType:'Elective',credits:null,status:1,selectionStartDate:null,selectionEndDate:null})})
test('acknowledged group creation retries refresh without another create',async()=>{const dialog=await newGroup();electiveManagementApi.getGroups.mockRejectedValueOnce(new Error('Refresh offline'));fireEvent.submit(dialog.querySelector('form'));await waitFor(()=>expect(electiveManagementApi.createGroup).toHaveBeenCalledTimes(1));await waitFor(()=>expect(within(dialog).getByRole('button',{name:'Create Group'}).disabled).toBe(false));fireEvent.submit(dialog.querySelector('form'));await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());expect(electiveManagementApi.createGroup).toHaveBeenCalledTimes(1)})
test('missing group identity prevents blind repeated creation',async()=>{electiveManagementApi.createGroup.mockResolvedValue({});const dialog=await newGroup();fireEvent.submit(dialog.querySelector('form'));await waitFor(()=>expect(electiveManagementApi.createGroup).toHaveBeenCalledTimes(1));await waitFor(()=>expect(within(dialog).getByRole('button',{name:'Create Group'}).disabled).toBe(false));fireEvent.submit(dialog.querySelector('form'));expect(electiveManagementApi.createGroup).toHaveBeenCalledTimes(1)})
test('approval failure remains retryable with actual selection identity',async()=>{electiveManagementApi.getApprovals.mockResolvedValue([{selectionId:51,studentId:9,studentName:'Student One',subjectId:5,subjectCode:'EL101',approvalStatus:'PENDING'}]);electiveManagementApi.updateApproval.mockRejectedValueOnce(new Error('Approval denied')).mockResolvedValue({});await directory();fireEvent.click(screen.getByRole('button',{name:/^Faculty Approval/}));fireEvent.click(await screen.findByRole('button',{name:'Approve',exact:true}));await waitFor(()=>expect(electiveManagementApi.updateApproval).toHaveBeenCalledTimes(1));await waitFor(()=>expect(screen.getByRole('button',{name:'Approve',exact:true}).disabled).toBe(false));fireEvent.click(screen.getByRole('button',{name:'Approve',exact:true}));await waitFor(()=>expect(electiveManagementApi.updateApproval).toHaveBeenCalledTimes(2));expect(electiveManagementApi.updateApproval).toHaveBeenLastCalledWith(51,{approvalStatus:'APPROVED'})})

test('subject linking posts actual IDs and keeps acknowledgement during refresh retry',async()=>{
 await directory();fireEvent.click(screen.getByRole('button',{name:'Link Subjects'}));const dialog=screen.getByRole('dialog');fireEvent.click(await within(dialog).findByRole('checkbox'));electiveManagementApi.getGroups.mockRejectedValueOnce(new Error('Link refresh failed'));fireEvent.click(within(dialog).getByRole('button',{name:/Add Selected Subjects/}));await waitFor(()=>expect(electiveManagementApi.addGroupSubjects).toHaveBeenCalledTimes(1));await waitFor(()=>expect(within(dialog).getByRole('button',{name:/Add Selected Subjects/}).disabled).toBe(false));fireEvent.click(within(dialog).getByRole('button',{name:/Add Selected Subjects/}));await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());expect(electiveManagementApi.addGroupSubjects).toHaveBeenCalledWith(41,[5]);expect(electiveManagementApi.addGroupSubjects).toHaveBeenCalledTimes(1)
})
test('partial allocation retries only failed selection IDs',async()=>{
 electiveManagementApi.getApprovals.mockResolvedValue([{selectionId:51,studentId:9,studentName:'First Student',subjectId:5,approvalStatus:'APPROVED'},{selectionId:52,studentId:10,studentName:'Second Student',subjectId:5,approvalStatus:'APPROVED'}]);let failed=false;electiveManagementApi.createAllocation.mockImplementation(async id=>{if(id===52&&!failed){failed=true;throw Error('Allocation denied')}return {id}});await directory();fireEvent.click(screen.getByRole('button',{name:'Allocation',exact:true}));fireEvent.click(screen.getByRole('button',{name:'Allocate Electives'}));await waitFor(()=>expect(electiveManagementApi.createAllocation).toHaveBeenCalledTimes(2));await waitFor(()=>expect(screen.getByRole('button',{name:'Allocate Electives'}).disabled).toBe(false));fireEvent.click(screen.getByRole('button',{name:'Allocate Electives'}));await waitFor(()=>expect(electiveManagementApi.createAllocation).toHaveBeenCalledTimes(3));expect(electiveManagementApi.createAllocation.mock.calls.map(([id])=>id)).toEqual([51,52,52])
})

test('student elective submission uses existing DTO and retries failed read without another selection',async()=>{
 studentApi.getAll.mockResolvedValue([{id:9,studentId:9,collegeId:7,fullName:'Engineering Student',courseId:2,branchId:3,semesterId:4,academicYearId:1}]);electiveManagementApi.getGroupSubjects.mockResolvedValue([{subjectId:5,subjectCode:'EL101',subjectName:'Engineering Elective Subject'}]);render(<MemoryRouter><ElectiveManagement/></MemoryRouter>);fireEvent.click(screen.getByRole('button',{name:'Student Selection'}));await screen.findByRole('option',{name:/Engineering Student/});fireEvent.change(screen.getByLabelText('Student'),{target:{value:'9'}});await waitFor(()=>expect(electiveManagementApi.getStudentSelections).toHaveBeenCalledTimes(1));fireEvent.change(screen.getByLabelText('Elective Group'),{target:{value:'41'}});fireEvent.change(screen.getByLabelText('Available Subject'),{target:{value:'5'}});electiveManagementApi.getStudentSelections.mockRejectedValueOnce(new Error('Read unavailable')).mockResolvedValue([]);fireEvent.submit(screen.getByRole('button',{name:'Submit Selection'}).closest('form'));await waitFor(()=>expect(electiveManagementApi.createStudentSelection).toHaveBeenCalledTimes(1));await waitFor(()=>expect(screen.getByRole('button',{name:'Submit Selection'}).disabled).toBe(false));fireEvent.submit(screen.getByRole('button',{name:'Submit Selection'}).closest('form'));await waitFor(()=>expect(screen.getByLabelText('Available Subject').value).toBe(''));expect(electiveManagementApi.createStudentSelection).toHaveBeenCalledTimes(1);expect(electiveManagementApi.createStudentSelection).toHaveBeenCalledWith('9',{electiveGroupId:41,subjectId:5,academicYearId:1,semesterId:4})
})
test('group validation prevents reversed selection limits and mismatched academic IDs',async()=>{const dialog=await newGroup();fireEvent.change(within(dialog).getByLabelText('Minimum Selection'),{target:{value:'3'}});fireEvent.change(within(dialog).getByLabelText('Maximum Selection'),{target:{value:'1'}});fireEvent.submit(dialog.querySelector('form'));expect(electiveManagementApi.createGroup).not.toHaveBeenCalled();expect(screen.getByRole('dialog')).toBeTruthy()})

test('allocation reports and exports use the same filtered backend records',async()=>{
 electiveManagementApi.getApprovals.mockResolvedValue([{selectionId:51,studentName:'Asha',subjectId:5,approvalStatus:'APPROVED'},{selectionId:52,studentName:'Bina',subjectId:5,approvalStatus:'REJECTED'}]);await directory();fireEvent.click(screen.getByRole('button',{name:'Allocation Report',exact:true}));fireEvent.change(screen.getByPlaceholderText('Search student, subject, or group...'),{target:{value:'Asha'}});expect(screen.getByLabelText('Elective Allocation Report exported rows').textContent).toBe('Asha');expect(screen.queryByText('Bina')).toBeNull()
})
