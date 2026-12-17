import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render as renderReact, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import PayrollWorkspace, { payslipReleased } from '../pages/faculty/PayrollWorkspace'
import { facultyPayrollApi } from '../api/apiEndpoints'
const scope=vi.hoisted(()=>({selectedCollegeId:'7',activeDepartments:[{id:2,name:'Chemistry'}],scopeRecords:rows=>rows.filter(row=>row.collegeId===7)}))
vi.mock('../layouts/DashboardLayout',()=>({default:({children})=>children}))
vi.mock('../context/AcademicContext',()=>({useAcademic:()=>scope}))
vi.mock('../auth/ScreenAccess',()=>({useScreenAccess:()=>({canAction:()=>true})}))
vi.mock('../services/facultyService',()=>({default:{list:async()=>[
  { id: 9, collegeId: 7, facultyCode: 'FAC009' }, { id: 10, collegeId: 8, facultyCode: 'FAC010' },
  { id: 11, collegeId: 7, facultyCode: 'FAC011' }, { id: 12, collegeId: 7, facultyCode: 'FAC012' },
]}}))
vi.mock('../api/apiEndpoints',()=>({facultyPayrollApi:{getAll:vi.fn(),getSalaryRecords:vi.fn(),createSalary:vi.fn(),getPayslips:vi.fn(),approve:vi.fn(),confirmPayment:vi.fn(),hold:vi.fn(),export:vi.fn()}}))
const render = element => renderReact(<MemoryRouter initialEntries={['/faculty/payroll']}><Routes>
  <Route path="/faculty/payroll" element={element} />
  <Route path="/faculty" element={<h1>Faculty Directory</h1>} />
</Routes></MemoryRouter>)
const openProcessing = () => {
  render(<PayrollWorkspace />)
  fireEvent.click(screen.getByRole('button', { name: 'Payroll Processing' }))
}
beforeEach(()=>{vi.resetAllMocks();facultyPayrollApi.getSalaryRecords.mockResolvedValue([]);facultyPayrollApi.getAll.mockResolvedValue([{id:9,payrollId:21,employeeId:'FAC009',fullName:'Faculty One',grossSalary:null,netSalary:null,status:'Draft'},{id:10,payrollId:22,employeeId:'FAC010',fullName:'Other College',netSalary:50000}])})
afterEach(cleanup)
test('draft approval sends the payroll revision and navigates after confirmation', async () => {
  let approve
  facultyPayrollApi.getAll.mockResolvedValueOnce([{ payrollId: 21, facultyId: 9, fullName: 'Faculty One', status: 'Draft', revisionNo: 3 }])
  facultyPayrollApi.approve.mockReturnValueOnce(new Promise(resolve => { approve = resolve }))
  openProcessing()
  fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
  expect(facultyPayrollApi.approve).toHaveBeenCalledExactlyOnceWith(21, 3)
  expect(screen.getByRole('button', { name: 'Approving…' }).disabled).toBe(true)
  expect(screen.queryByRole('heading', { name: 'Faculty Directory' })).toBeNull()
  await act(async () => { approve({ payrollId: 21, status: 'Processed', revisionNo: 4 }) })
  expect(screen.getByRole('heading', { name: 'Faculty Directory' })).toBeTruthy()
})

test('approval errors keep the payroll directory visible and a refresh uses the new revision', async () => {
  facultyPayrollApi.getAll.mockResolvedValueOnce([{ payrollId: 21, facultyId: 9, fullName: 'Faculty One', status: 'Draft', revisionNo: 3 }])
    .mockResolvedValueOnce([{ payrollId: 21, facultyId: 9, fullName: 'Faculty One', status: 'Processed', revisionNo: 4 }])
  facultyPayrollApi.approve.mockRejectedValueOnce(new Error('Payroll revision conflict'))
  openProcessing()
  fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Payroll revision conflict')
  expect(screen.getByRole('heading', { name: 'Faculty Payroll' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Refresh payroll' }))
  await screen.findByText('Faculty One')
  expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
  expect(facultyPayrollApi.approve).toHaveBeenCalledTimes(1)
})

test('payroll details group salary amounts and distinguish missing attendance totals', async () => {
  facultyPayrollApi.getAll.mockResolvedValueOnce([{ payrollId: 21, facultyId: 9, fullName: 'Faculty One', department: 'Chemistry', status: 'Draft', grossSalary: 10000, deductions: 0, netSalary: 10000 }])
  openProcessing()
  fireEvent.click(await screen.findByRole('button', { name: 'View payroll' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Payroll details' }))
  expect(dialog.getByRole('heading', { name: 'Salary breakdown' })).toBeTruthy()
  expect(dialog.getByText('₹0.00')).toBeTruthy()
  expect(dialog.getByText('Attendance totals are unavailable for this record.')).toBeTruthy()
  expect(dialog.getByRole('button', { name: /Print/ })).toBeTruthy()
})

test('payment confirmation requires a reference and preserves it for retry', async () => {
  const row = { payrollId: 21, facultyId: 9, fullName: 'Faculty One', status: 'Processed', revisionNo: 3, netSalary: 10000 }
  facultyPayrollApi.getAll.mockResolvedValue([row])
  let finishPayment
  facultyPayrollApi.confirmPayment.mockRejectedValueOnce(new Error('Payment service unavailable'))
    .mockReturnValueOnce(new Promise(resolve => { finishPayment = resolve }))
  openProcessing()
  const open = await screen.findByRole('button', { name: 'Confirm Payment' })
  const actions = within(open.closest('td'))
  expect(actions.getAllByRole('button').map(button => button.textContent.trim())).toEqual(['View payroll', 'Confirm Payment', 'Place hold'])
  fireEvent.click(open)
  let dialog = within(screen.getByRole('dialog', { name: 'Confirm payroll payment' }))
  expect(dialog.getByText('₹10,000.00')).toBeTruthy()
  expect(document.activeElement).toBe(dialog.getByRole('textbox', { name: 'Payment reference' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
  expect(facultyPayrollApi.confirmPayment).not.toHaveBeenCalled()

  fireEvent.click(open)
  dialog = within(screen.getByRole('dialog', { name: 'Confirm payroll payment' }))
  const input = dialog.getByRole('textbox', { name: 'Payment reference' })
  const submit = dialog.getByRole('button', { name: 'Confirm payment' })
  fireEvent.change(input, { target: { value: '   ' } })
  expect(submit.disabled).toBe(true)
  fireEvent.change(input, { target: { value: ' BANK-42 ' } })
  fireEvent.click(submit)
  await dialog.findByText('Payment service unavailable')
  expect(input.value).toBe(' BANK-42 ')
  fireEvent.click(submit)
  expect(dialog.getByRole('button', { name: 'Confirming…' }).disabled).toBe(true)
  fireEvent.submit(input.form)
  expect(facultyPayrollApi.confirmPayment.mock.calls).toEqual([[21, 3, 'BANK-42'], [21, 3, 'BANK-42']])

  facultyPayrollApi.getAll.mockResolvedValue([{ ...row, status: 'Paid', revisionNo: 4 }])
  await act(async () => { finishPayment({ status: 'Paid' }) })
  expect(await screen.findByText('Payment confirmed.')).toBeTruthy()
  expect(screen.getByText('Paid', { selector: 'span' })).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('an unconfirmed payment response requires a refresh before another submission', async () => {
  facultyPayrollApi.getAll.mockResolvedValue([{ payrollId: 21, facultyId: 9, fullName: 'Faculty One', status: 'Processed', revisionNo: 3 }])
  facultyPayrollApi.confirmPayment.mockResolvedValue({ status: 'Processed' })
  openProcessing()
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm Payment' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Confirm payroll payment' }))
  fireEvent.change(dialog.getByRole('textbox', { name: 'Payment reference' }), { target: { value: 'BANK-42' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Confirm payment' }))
  expect((await dialog.findByRole('alert')).textContent).toContain('The server could not confirm payment')
  expect(dialog.queryByRole('button', { name: 'Confirm payment' })).toBeNull()
  fireEvent.click(dialog.getByRole('button', { name: 'Refresh payroll' }))
  await screen.findByRole('button', { name: 'Confirm Payment' })
  expect(facultyPayrollApi.confirmPayment).toHaveBeenCalledTimes(1)
  expect(facultyPayrollApi.getAll).toHaveBeenCalledTimes(2)
})

test('creates a salary record for the selected college and month and refreshes the directory', async () => {
  facultyPayrollApi.getSalaryRecords.mockResolvedValue([])
  facultyPayrollApi.createSalary.mockRejectedValueOnce(new Error('Save unavailable')).mockResolvedValue({ payrollId: 21 })
  render(<PayrollWorkspace />)
  const sections = within(screen.getByRole('navigation', { name: 'Payroll sections' }))
  expect(sections.getAllByRole('button').map(button => button.textContent.trim())).toEqual(['Salary Records', 'Payroll Processing', 'Payslips'])
  expect(sections.getByRole('button', { name: 'Salary Records', pressed: true })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Payroll month'), { target: { value: '2026-11' } })
  await screen.findByText('No payroll records')
  fireEvent.click(screen.getByRole('button', { name: 'Add Salary Record' }))
  const form = within(screen.getByRole('dialog'))
  expect(form.queryByRole('option', { name: 'FAC010' })).toBeNull()
  fireEvent.change(form.getByLabelText('Faculty member'), { target: { value: '9' } })
  fireEvent.change(form.getByLabelText('Gross salary (INR)'), { target: { value: '50000' } })
  const deductions = form.getByLabelText('Deductions (INR)')
  fireEvent.change(deductions, { target: { value: '50001' } })
  fireEvent.change(form.getByLabelText('Pay date'), { target: { value: '2026-11-30' } })
  fireEvent.click(form.getByRole('button', { name: 'Save Salary Record' }))
  expect(form.getByText('Deductions cannot exceed gross salary.')).toBeTruthy()
  expect(deductions.getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(deductions)
  expect(facultyPayrollApi.createSalary).not.toHaveBeenCalled()
  fireEvent.change(deductions, { target: { value: '1000' } })
  expect(form.getByLabelText('Net salary').textContent).toBe('₹49,000.00')
  fireEvent.click(form.getByRole('button', { name: 'Save Salary Record' }))
  await form.findByText('Save unavailable')
  expect(form.getByLabelText('Gross salary (INR)').value).toBe('50000')
  facultyPayrollApi.getSalaryRecords.mockResolvedValue([{ payrollId: 21, facultyId: 9, fullName: 'Faculty One', status: 'Draft' }])
  fireEvent.click(form.getByRole('button', { name: 'Save Salary Record' }))
  await screen.findByText('Salary record created.')
  await screen.findByText('Faculty One')
  expect(facultyPayrollApi.createSalary).toHaveBeenLastCalledWith({
    collegeId: 7, facultyId: 9, payrollMonth: '2026-11', grossSalary: 50000, deductions: 1000, payDate: '2026-11-30',
  })
})
test('payroll uses server values and excludes other college records without invented salary',async()=>{
 openProcessing();await screen.findByText('Faculty One');expect(screen.queryByText('Other College')).toBeNull();expect(screen.getAllByText('Unavailable').length).toBeGreaterThan(1);expect(screen.getByRole('heading',{name:'Payroll Directory'})).toBeTruthy();expect(screen.queryByRole('button',{name:/Process payroll/})).toBeNull()
})
test('inline payroll filters narrow each other and clear without changing the month', async () => {
  facultyPayrollApi.getAll.mockResolvedValue([
    { payrollId: 21, employeeId: 'FAC009', fullName: 'Ananya Raman', department: 'Chemistry', type: 'Teaching', status: 'Draft' },
    { payrollId: 22, employeeId: 'FAC011', fullName: 'Meera Sen', department: 'Library', type: 'Non-Teaching', status: 'Paid' },
    { payrollId: 23, employeeId: 'FAC012', fullName: 'Kiran Rao', department: 'Physics', type: 'Teaching', status: 'Hold' },
    { payrollId: 24, employeeId: 'FAC010', fullName: 'Other College', department: 'External', type: 'Teaching', status: 'Draft' },
  ])
  openProcessing()
  await screen.findByText('Ananya Raman')
  const toolbar = within(screen.getByRole('group', { name: 'Payroll filters' }))
  const month = toolbar.getByLabelText('Payroll month').value

  fireEvent.click(toolbar.getByRole('button', { name: 'Employee type' }))
  fireEvent.click(screen.getByRole('option', { name: 'Teaching', exact: true }))
  fireEvent.click(toolbar.getByRole('button', { name: 'Department' }))
  expect(screen.queryByRole('option', { name: 'Library' })).toBeNull()
  expect(screen.queryByRole('option', { name: 'External' })).toBeNull()
  fireEvent.click(screen.getByRole('option', { name: 'Chemistry' }))
  fireEvent.click(toolbar.getByRole('button', { name: 'Status' }))
  expect(screen.getByRole('option', { name: 'Draft' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'Hold' })).toBeNull()
  fireEvent.click(screen.getByRole('option', { name: 'Draft' }))
  expect(screen.getByText(/1 of 3 records/)).toBeTruthy()

  fireEvent.click(toolbar.getByRole('button', { name: 'Clear filters' }))
  fireEvent.change(toolbar.getByRole('searchbox', { name: 'Search payroll' }), { target: { value: 'FAC011' } })
  fireEvent.click(toolbar.getByRole('button', { name: 'Status' }))
  expect(screen.getByRole('option', { name: 'Paid' })).toBeTruthy()
  expect(screen.queryByRole('option', { name: 'Draft' })).toBeNull()
  fireEvent.click(screen.getByRole('option', { name: 'Paid' }))
  fireEvent.click(toolbar.getByRole('button', { name: 'Clear filters' }))
  expect(toolbar.getByLabelText('Payroll month').value).toBe(month)
  expect(screen.getByText('Ananya Raman')).toBeTruthy()
  expect(facultyPayrollApi.getAll).toHaveBeenCalledTimes(1)
})
test('payroll filters stay usable while loading and when the month is empty', async () => {
  let finish
  facultyPayrollApi.getAll.mockReturnValue(new Promise(resolve => { finish = resolve }))
  openProcessing()
  await screen.findByText(/Loading payroll/)
  const toolbar = within(screen.getByRole('group', { name: 'Payroll filters' }))
  const search = toolbar.getByRole('searchbox', { name: 'Search payroll' })
  expect(search.disabled).toBe(false)
  fireEvent.change(search, { target: { value: 'faculty' } })
  fireEvent.click(toolbar.getByRole('button', { name: 'Employee type' }))
  fireEvent.click(screen.getByRole('option', { name: 'Teaching', exact: true }))
  fireEvent.click(toolbar.getByRole('button', { name: 'Department' }))
  fireEvent.click(screen.getByRole('option', { name: 'Chemistry' }))
  fireEvent.click(toolbar.getByRole('button', { name: 'Status' }))
  fireEvent.click(screen.getByRole('option', { name: 'Draft' }))

  await act(async () => { finish([]) })
  expect(screen.getByRole('heading', { name: 'No payroll records' })).toBeTruthy()
  expect(toolbar.getByRole('button', { name: 'Department' }).textContent).toContain('Chemistry')
  fireEvent.click(toolbar.getByRole('button', { name: 'Clear filters' }))
  expect(search.value).toBe('')
  expect(toolbar.getByRole('button', { name: 'Status' }).disabled).toBe(false)
})
test('failed hold retains dialog and reason; retry uses actual payroll identity',async()=>{
 facultyPayrollApi.hold.mockRejectedValueOnce(new Error('Hold denied')).mockResolvedValue({})
 openProcessing();await screen.findByText('Faculty One');fireEvent.click(screen.getByRole('button',{name:'Place hold'}));let dialog=screen.getByRole('dialog');fireEvent.change(within(dialog).getByLabelText('Hold reason'),{target:{value:'Verify payroll'}});fireEvent.submit(within(dialog).getByRole('button',{name:'Confirm hold'}).closest('form'));await within(dialog).findByText('Hold denied');expect(within(dialog).getByLabelText('Hold reason').value).toBe('Verify payroll');fireEvent.submit(within(dialog).getByRole('button',{name:'Confirm hold'}).closest('form'));await screen.findByText('Payroll placed on hold.');expect(facultyPayrollApi.hold).toHaveBeenLastCalledWith(21,'Verify payroll')
})
test('payroll failure provides retry without fallback records',async()=>{
 facultyPayrollApi.getAll.mockRejectedValueOnce(new Error('Payroll offline'));openProcessing();await screen.findByRole('alert');expect(screen.queryByText('Faculty One')).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Retry payroll'}));await screen.findByText('Faculty One')
})


test('payslip release requires payment, a valid payment date and arrival of payday',()=>{
 const now=new Date('2026-11-11T12:00:00');
 expect(payslipReleased({status:'Draft',payDate:'2026-11-01'},now)).toBe(false);
 expect(payslipReleased({status:'Processed',payDate:'2026-11-01'},now)).toBe(false);
 expect(payslipReleased({status:'Paid'},now)).toBe(false);
 expect(payslipReleased({status:'Paid',payDate:'invalid'},now)).toBe(false);
 expect(payslipReleased({status:'Paid',payDate:'2026-11-12'},now)).toBe(false);
 expect(payslipReleased({status:'Paid',payDate:'2026-11-11'},now)).toBe(true);
});

test('payslips exclude unpaid records and records without confirmed payment dates',async()=>{
 facultyPayrollApi.getPayslips.mockResolvedValue([{id:21,employeeId:'FAC009',fullName:'Unpaid salary',status:'Draft'},{id:22,employeeId:'FAC009',fullName:'Missing date',status:'Paid'},{id:23,employeeId:'FAC009',fullName:'Released salary',status:'Paid',paymentDate:'2020-01-01'}]);
 render(<PayrollWorkspace/>);fireEvent.click(screen.getByRole('button',{name:'Payslips'}));await screen.findByText('Released salary');expect(screen.queryByText('Unpaid salary')).toBeNull();expect(screen.queryByText('Missing date')).toBeNull();expect(screen.queryByRole('button',{name:'Place hold'})).toBeNull();
});

test('processing excludes directory members without a saved payroll ID',async()=>{
 facultyPayrollApi.getAll.mockResolvedValue([{id:9,employeeId:'FAC009',fullName:'Not created',status:null}]);openProcessing();await screen.findByText('No payroll records');expect(screen.queryByText('Not created')).toBeNull();
});
