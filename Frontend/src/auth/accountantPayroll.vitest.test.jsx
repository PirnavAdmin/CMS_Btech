// @vitest-environment jsdom
import React from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import AccountantPayroll from '../pages/staff-portal/AccountantPayroll.jsx'
import { payslipReleased } from '../pages/faculty/PayrollWorkspace.jsx'
import { accountantApi } from '../pages/staff-portal/accountantApi.js'
import { signIn, signOut } from './auth.js'

const rights = { payroll: true, salaryCreate: true, salaryEdit: true, payrollExport: true }
const month = new Date().toISOString().slice(0, 7)
test('shared payroll respects release decisions and scheduled dates on paid rows', () => {
  const now = new Date(2026, 3, 8, 12)
  expect(payslipReleased({ status: 'Paid', releaseEligible: false }, now)).toBe(false)
  expect(payslipReleased({ status: 'Paid', payDate: '2026-04-09' }, now)).toBe(false)
  expect(payslipReleased({ status: 'Paid', payDate: 'invalid' }, now)).toBe(false)
  expect(payslipReleased({ status: 'Paid' }, now)).toBe(true)
})
function fixture({ conflict = false, scope = 118, grants = rights } = {}) {
  signIn('NON_TEACHING','mock-token','',false,{ id:90, collegeId:118 })
  let row = { payrollId:5, collegeId:scope, facultyId:4, employeeId:'Test-4', fullName:'Test Employee', department:'Test',
    grossSalary:100, deductions:5, netSalary:95, revisionNo:1, status:'Draft', payrollMonth:month, payDate:month+'-20' }
  const writes = []
  vi.stubGlobal('fetch', vi.fn(async (url,options) => {
    const { pathname, searchParams } = new URL(url,'https://example.invalid')
    const route = pathname.replace('/api/v1/faculty-payroll','')
    const response = (data, status = 200) => new Response(JSON.stringify({ success:status===200, data,
      message: status===409 ? 'Payroll revision conflict' : 'OK' }), {status, headers:{'Content-Type':'application/json'}})
    if (options.headers['X-College-Id'] !== '118') throw new Error('Unscoped payroll')
    if (!route && searchParams.get('month') === month) return response([row])
    if (route === '/5') return response(row)
    if (route === '/employees') return response([row])
    if (route === '/payslips') return response(row.status==='Paid' ? [row] : [])
    const body = JSON.parse(options.body)
    writes.push([options.method,route,body])
    if (conflict) { row = { ...row, revisionNo:2, status:'Hold' }; return response(null,409) }
    const status = { '/5/process':'Processed','/5/hold':'Hold','/5/release-hold':'Draft','/5/confirm-payment':'Paid' }[route] || 'Draft'
    row = { ...row, ...body, status,revisionNo:row.revisionNo+1 }
    return response(row)
  }))
  render(<AccountantPayroll collegeId="118" rights={grants} />)
  return writes
}
afterEach(() => { cleanup(); signOut(); vi.unstubAllGlobals() })
async function open(name) {
  fireEvent.click(await screen.findByRole('button',{name}))
  return within(await screen.findByRole('dialog'))
}
const submit = (dialog,name) => fireEvent.click(dialog.getByRole('button',{name}))

test('salary roster and draft entry send validated month, college, employee, money and revision', async () => {
  const writes = fixture()
  await screen.findByText('Draft')
  const entry = await open('New salary')
  fireEvent.change(entry.getByLabelText('Employee'),{target:{value:'4'}})
  fireEvent.change(entry.getByLabelText('Gross salary'),{target:{value:'150.29'}})
  fireEvent.change(entry.getByLabelText('Payday'),{target:{value:month+'-27'}})
  submit(entry,'New salary')
  await screen.findByText('Payroll updated.')
  expect(writes[0]).toEqual(['POST','/salary-records',{ collegeId:118,facultyId:4,payrollMonth:month,grossSalary:150.29,deductions:0,payDate:month+'-27' }])
  const edit = await open('Edit draft')
  fireEvent.change(edit.getByLabelText('Deductions'),{target:{value:'5'}})
  submit(edit,'Edit draft')
  await screen.findByText('Payroll updated.')
  expect(writes[1]).toEqual(['PUT','/5/salary',expect.objectContaining({revisionNo:2,deductions:5})])
})

test('hold, release, process and confirm send exact verbs, revisions and references and refresh', async () => {
  const writes = fixture()
  const hold = await open('Hold')
  fireEvent.change(hold.getByLabelText('Hold reason'),{target:{value:'Verify attendance'}})
  submit(hold,'Hold')
  submit(await open('Release hold'),'Release hold')
  submit(await open('Process'),'Process')
  const pay = await open('Confirm payment')
  fireEvent.change(pay.getByLabelText(/Payment reference/),{target:{value:' TEST-REF '}})
  submit(pay,'Confirm payment')
  await screen.findByText('Paid')
  expect(writes).toEqual([
    ['PUT','/5/hold',{collegeId:'118',revisionNo:1,reason:'Verify attendance'}],
    ['PUT','/5/release-hold',{collegeId:'118',revisionNo:2}],
    ['POST','/5/process',{collegeId:'118',revisionNo:3}],
    ['POST','/5/confirm-payment',{collegeId:'118',revisionNo:4,paymentReference:'TEST-REF'}],
  ])
  expect(screen.queryByRole('button',{name:'Confirm payment'})).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:'Released payslips'}))
  await screen.findByText('Paid')
  expect((await open('Details')).getByText(/Revision 5/)).toBeTruthy()
})
test('conflicts refresh without replaying the financial command', async () => {
  const writes = fixture({ conflict:true })
  submit(await open('Process'),'Process')
  await screen.findByRole('button',{name:'Release hold'})
  expect(writes).toHaveLength(1)
  expect(screen.getByRole('alert').textContent).toMatch(/revision conflict/i)
})
test('foreign college payroll rows fail closed', async () => {
  fixture({scope:119})
  expect((await screen.findByRole('alert')).textContent).toMatch(/scope/)
  expect(screen.queryByText('Test Employee')).toBeNull()
})
test('view-only register exposes no write actions', async () => {
  fixture({grants:{payroll:true}})
  await screen.findByText('Draft')
  for (const name of ['Edit draft','Hold','Process','New salary','Export released payslips'])
    expect(screen.queryByRole('button',{name})).toBeNull()
})
test('invalid reference, revision, amount, or status never reaches fetch', () => {
  const writes = fixture({grants:{}})
  const row = { payrollId:5,revisionNo:1,status:'Processed' }
  expect(() => accountantApi.payrollTransition(row,'pay','  ')).toThrow()
  expect(() => accountantApi.payrollTransition(row,'process')).toThrow()
  expect(() => accountantApi.payrollTransition({...row, revisionNo:0},'hold','reason')).toThrow()
  expect(() => accountantApi.saveSalary(null,{facultyId:4,grossSalary:1,deductions:2,payDate:month+'-01'},month)).toThrow()
  expect(writes).toHaveLength(0)
})
