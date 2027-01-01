// @vitest-environment jsdom
import React from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { signIn, signOut, getUserRole, resolveRoleList } from './auth.js'
import { AcademicProvider } from '../context/AcademicContext.jsx'
import PortalRoute, { RoleDashboard } from '../components/portals/PortalRoute.jsx'
import { normalizeLoginSession } from './loginSession.js'
import StaffPortal from '../pages/staff-portal/StaffPortal.jsx'
import { accountantApi } from '../pages/staff-portal/accountantApi.js'

const roles = ['NON_TEACHING', 'ACCOUNTANT_FEE_COLLECTOR']
const pending = { studentFeeId: 7, studentId: 9, studentName: 'Test Student', payableAmount: 20,
  paidAmount: 0, balanceAmount: 20, finePending: 0, concessionAmount: 0 }
const receipt = { receiptId: 3, paymentId: 2, studentId: 9, receiptNumber: 'TEST-003',
  studentName: pending.studentName, feeAmount: 0.29, fineAmount: 0, totalAmount: 0.29, paymentMode: 'CASH' }
const page = items => ({ items, totalCount: items.length, totalPages: items.length ? 1 : 0, page: 1, pageSize: 100 })
const assignment = { studentId:9,studentFeeId:7,amount:20,paidAmount:0,feeBalance:20,fineBalance:0 }

function setup({ collected = false, payment = true, mismatch = false, designation = 'Accountant', operations = false, legacy = false, incompletePayroll = false, emptyReports = false, workflows = [] } = {}) {
  const assigned = legacy ? roles : ['NON_TEACHING']
  const token = 'header.' + btoa(JSON.stringify({ role: assigned, collegeId: 118 })) + '.signature'
  const session = normalizeLoginSession({ data: { accessToken: token, roles: assigned,
    user: { id: 90, collegeId: 118, roleName: 'Non Teaching', designation: 'Accountant' } } })
  signIn(session.primaryRole, token, '', false, session.user)
  const calls = []
  const fines = []
  let plan = { feeStructureId:15, collegeId:118, status:'SUBMITTED', name:'Test plan', revision:3, totalAmount:150 }
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const { pathname, searchParams } = new URL(url, 'https://test.invalid')
    calls.push({ pathname, options, searchParams })
    const payload = options.body ? JSON.parse(options.body) : {}
    if (pathname.endsWith('/15/approve')) plan = { ...plan,status:'APPROVED',revision:4 }
    const request = { createdBy:90, collegeId:118, status:'REQUESTED', amount:10, supportingDocuments:[],
      requestCode:'TEST',history:[{historyId:1,toStatus:'REQUESTED'}] }
    if (pathname.endsWith('/fines') && options.method === 'POST')
      fines.push({...payload, fineCode:'FT-4', fineId:4, waivedAmount:0, pendingAmount:payload.amount, status:'PENDING'})
    if (pathname.endsWith('/4/waive')) Object.assign(fines[0],{ waivedAmount:payload.waivedAmount, pendingAmount:0 })
    const results = {
      '/api/auth/me/access': { collegeId: 118, primaryCollegeId: 118, roleCodes: assigned, staffDesignation: designation, isSuperAdmin: false,
        accountantAccess: { fees: true, payroll: operations, recordPayment: payment, create: operations, edit: operations },
        isCollegeAdmin: false, permissions: { fees: { view: true, create: false },
          faculty_payroll: { view: operations }, colleges: { view: false },
          ...Object.fromEntries(['academic_years','departments','courses','branches','semesters','sections']
            .map(key => [key, { view: false }])) } },
      '/api/v1/fee-collection/dashboard': { totalAssigned: 20, totalConcession: 0, totalPayable: 20, totalCollected: 0,
        totalPending: 20, totalOverdue: 0, totalFineAssessed: 0, totalFineCollected: 0, totalFinePending: 0,
        studentsWithPending: 1, studentsOverdue: 0, paymentsCount: 0, receiptsCount: 0,
        collectionTrend: [], byCategory: [], byPaymentMode: [], ...(collected ? {
          totalCollected: 5, totalPending: 15, paymentsCount: 1,
          collectionTrend: [{ date:'2026-06-16', amount:5, paymentCount:1 }],
          byCategory: [{feeCategoryId:7,categoryName:'Tuition',assigned:20,collected:5,pending:15}]
        } : {}) },
      '/api/v1/fee-collection/pending': page([pending]),
      '/api/v1/fee-students/9/ledger': [assignment],
      '/api/v1/academic-fee-plans': [plan],
      '/api/v1/academic-fee-plans/15/approve': plan,
      '/api/v1/fee-collection/fines': options.method === 'POST' ? fines[0] : page(fines),
      '/api/v1/fee-collection/fines/4/waive': fines[0],
      '/api/v1/fee-finance/vendors': { ...request,...payload,vendorId:3 },
      '/api/v1/fee-finance/vendors/3': { ...request,...payload,vendorId:3 },
      '/api/v1/fee-finance/expense-requests': { ...request,expenseRequestId:4 },
      '/api/v1/fee-finance/staff-requests': { ...request,requestType:payload.requestType,employeeProfileId:2,requesterUserId:90,requestId:3 },
      '/api/v1/fee-refunds/payments/2/request-limit': {paymentId:2,originalPaymentAmount:0.29,openRequestedAmount:0.10,remainingRequestAmount:0.19},
      '/api/v1/fee-refunds': options.method!=='POST' ? page([]) : { ...request,status:'REQUESTED',refundRequestCode:'R1',refundRequestId:5,paymentId:2,studentId:9,originalPaymentAmount:10,requestedAmount:5 },
      '/api/v1/fee-finance/request-audit': page([{ eventId:1, actorId:90, source:'Refund',recordCode:'REF-AUDIT',eventType:'Created',recordedAt:'2026-01-01T00:00:00Z' }]),
      '/api/v1/fee-finance/document-references': page([{ eventId:1, actorId:90, source:'Expense',label:'Invoice reference',recordCode:'EXP-1',recordedAt:'2026-01-01T00:00:00Z' }]),
      '/api/v1/faculty-payroll/my-summary': incompletePayroll ? {} : { payslips: [{ payrollId:7, payrollMonth:new Date().getFullYear()+'-01',status:'Paid' }] },
      '/api/v1/faculty-payroll/my-payslips/7': { payrollId:7, payrollMonth:new Date().getFullYear()+'-01',status:'Paid' },
      '/api/v1/faculty-payroll/audit': page([{ eventId:1, actorId:90, source:'Payroll',revisionNo:2,currentStatus:'Processed' }]),
      '/api/v1/fee-collection/history': page([searchParams.has('paymentMode')
        ? {...receipt, transactionReference:'TEST-REF',paymentMode:searchParams.get('paymentMode')} : receipt]),
      '/api/v1/fee-collection/payments': { paymentId: 2, paymentCode: 'TEST-002', receiptId: 3 },
      '/api/v1/fee-collection/receipts/3': mismatch ? { ...receipt, paymentId: 10 } : receipt,
    }
    if (emptyReports && ['/api/v1/fee-finance/request-audit', '/api/v1/faculty-payroll/audit',
      '/api/v1/fee-finance/document-references'].includes(pathname)) {
      results[pathname] = { ...page([]), pageSize: 25 }
    }
    if (legacy) {
      delete results['/api/auth/me/access'].staffDesignation
      delete results['/api/auth/me/access'].accountantAccess
    }
    if (pathname.startsWith('/api/v1/fee-accounting/')) {
      const resource = pathname.split('/').at(-1)
      const access = { userId: 90, canSubmit: operations, canReview: false }
      const period = { id: 7, code: 'P7', state: 'APPROVED', description: 'Period', version: 2, createdBy: 91 }
      const row = { ...period, state: 'SUBMITTED', code: 'Review', description: 'Details' }
      const accounts = [{ ...period, id:8, code:'BANK', category:'ASSET', isCash:true },
        { ...period, id:9, code:'REV', category:'INCOME', isCash:false }]
      const rows = resource === 'periods' ? [period] : resource === 'observations' ? [row] : resource === 'accounts' ? accounts : []
      results[pathname] = { ...page(rows), pageSize: Number(searchParams.get('pageSize')), access, currencyCode: 'INR' }
      if (pathname.includes('/reports/') && resource !== 'general-ledger')
        results[pathname] = { periodId: 7, hasPostings: false, statement: { rows: [] } }
      if (resource === 'workflows') results[pathname] = {items:workflows,access,events:[],files:[]}
      if (resource === 'history') results[pathname] = [{ version: 2, actorId: 91, action: 'SUBMIT', state: 'SUBMITTED', note: 'Recorded' }]
      if (options.method === 'POST') results[pathname] = { id: 12, revision:1, state: 'SUBMITTED', version: 5 }
    }
    if (!(pathname in results)) throw new Error('Unexpected request ' + pathname)
    return new Response(JSON.stringify({ success: true, data: results[pathname] }),
      { status: 200, headers: { 'content-type': 'application/json' } })
  }))
  return calls
}
afterEach(() => { cleanup(); signOut(); vi.unstubAllGlobals() })

test.each([true,false])('reports respect separate payroll access %s', async operations => {
  const calls = setup({ operations })
  workspace('fee-reports')
  await screen.findByText('REF-AUDIT', {}, { timeout: 4000 })
  if (operations) await screen.findByText('Processed', {}, { timeout: 4000 })
  expect(calls.some(c => c.pathname.endsWith('/faculty-payroll/audit'))).toBe(operations)
})

test.each([['fee-reports', 2], ['documents', 1]])('empty %s registers render without errors', async (path, count) => {
  const calls = setup({ operations: true, emptyReports: true })
  workspace(path)
  await waitFor(() => expect(screen.getAllByText('No records on this page.')).toHaveLength(count))
  expect(screen.queryByText('Unable to load this register.')).toBeNull()
  const reports = calls.filter(c => /\/(request-audit|audit|document-references)$/.test(c.pathname))
  expect(reports).toHaveLength(count)
  for (const { options, searchParams } of reports) {
    expect(options.headers['X-College-Id']).toBe('118')
    expect(options.headers['X-Campus-Id']).toBeUndefined()
    expect(options.headers.Authorization).toMatch(/^Bearer /)
    expect(searchParams.get('pageSize')).toBe('25')
  }
})

test('finance documents show scoped metadata', async () => {
  setup()
  workspace('documents')
  await screen.findByText('Invoice reference')
})

test('bank comparison filters internal receipt references by payment mode', async () => {
  const calls = setup()
  workspace('reconciliation')
  await screen.findByText('TEST-REF')
  fireEvent.change(screen.getByLabelText('Payment mode'), {target:{value:'UPI'}})
  await waitFor(() => expect(calls.some(c => c.searchParams.get('paymentMode') === 'UPI')).toBe(true))
})

test.each([true, false])('login redirects through dashboard to guarded Accountant home, legacy=%s', async legacy => {
  const calls = setup({ legacy })
  render(<MemoryRouter initialEntries={['/dashboard']}><AcademicProvider><Routes>
    <Route path="/dashboard" element={<RoleDashboard />} />
    <Route element={<PortalRoute roles={['staff']} />}>
      <Route path="/staff-portal/:screen" element={<StaffPortal />} />
    </Route>
    <Route path="/unauthorized" element={<div>Denied</div>} />
  </Routes></AcademicProvider></MemoryRouter>)
  await screen.findByText('Fees assigned')
  expect(screen.queryByText('Denied')).toBeNull()
  expect(calls.some(c => c.pathname === '/api/v1/fee-collection/dashboard')).toBe(true)
  expect(calls.some(c => c.pathname.includes('/campuses/'))).toBe(false)
  expect(calls.some(c => c.options.method === 'POST')).toBe(false)
})

test('personal payslips use employee detail even with management rights', async () => {
  const calls = setup({ operations:true })
  workspace('my-payroll')
  fireEvent.click(await screen.findByRole('button', { name:'View Payslip' }, { timeout: 4000 }))
  await screen.findByRole('dialog')
  expect(calls.some(c => c.pathname.endsWith('/my-payslips/7'))).toBe(true)
  expect(calls.some(c => c.pathname.endsWith('/faculty-payroll/7'))).toBe(false)
})

test.each(['general-ledger','trial-balance','balance-sheet','income-expenditure','cash-flow'])(
  'accounting %s loads approved periods and scopes reports to the selected college', async path => {
    const calls = setup({ operations: true })
    workspace(path)
    const select = await screen.findByLabelText('Fiscal period')
    fireEvent.change(select, { target: { value: '7' } })
    await screen.findByText(path === 'general-ledger' ? 'No records for this selection.' : 'No posted entries through this period.')
    const request = calls.find(c => c.pathname.endsWith('/reports/' + path))
    expect(request.searchParams.get('periodId')).toBe('7')
    expect(request.options.headers['X-College-Id']).toBe('118')
    expect(request.options.headers.Authorization).toMatch(/^Bearer /)
    expect(screen.queryByText(/illustrative statement/i)).toBeNull()
  })

test.each([['budgets','budgets'],['funds-grants','funds'],['investments','investments']])(
  'read-only %s register does not enable writes', async (path,register) => {
    const calls = setup()
    workspace(path)
    await screen.findByText('Submission access unavailable')
    expect(screen.queryByText('New record')).toBeNull()
    expect(calls.some(c => c.pathname === '/api/v1/fee-accounting/' + register)).toBe(true)
  })

test('funds submit with no client-provided user, state or college', async () => {
  const calls = setup({ operations: true })
  workspace('budgets')
  fireEvent.click(await screen.findByRole('button', { name: 'Funds' }))
  fireEvent.click(await screen.findByRole('button', { name: 'New record' }))
  fireEvent.change(await screen.findByLabelText('Code'), { target: { value: 'OPS' } })
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Operations' } })
  fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }))
  await screen.findByText(/Record #12/)
  const call = calls.find(c => c.pathname.endsWith('/funds') && c.options.method === 'POST')
  expect(JSON.parse(call.options.body)).toEqual({ code:'OPS', description:'Operations' })
  expect(call.options.headers['X-College-Id']).toBe('118')
})

test('journal form rejects unbalanced entries and sends only balanced classified lines', async () => {
  const calls = setup({ operations:true })
  workspace('general-ledger')
  fireEvent.click(await screen.findByRole('button', { name:'Journals' }))
  fireEvent.click(await screen.findByRole('button', { name:'New record' }))
  const fill = (field,value) => fireEvent.change(field,{ target:{ value } })
  fill(await screen.findByLabelText('Code'),'J-1')
  fill(screen.getByLabelText('Description'),'Test')
  fill(screen.getByLabelText('Period ID'),'7')
  fill(screen.getByLabelText('Entry Date'),'2026-12-01')
  fill(screen.getAllByLabelText('Account')[0],'8')
  fill(screen.getAllByLabelText('Account')[1],'9')
  fill(screen.getByLabelText('Cash flow'),'OPERATING')
  fill(screen.getAllByLabelText('Debit')[0],'0.29')
  fill(screen.getAllByLabelText('Credit')[1],'0.28')
  const button = screen.getByRole('button', { name:'Submit for review' })
  fireEvent.click(button)
  await screen.findByText(/Balance debits/)
  const submissions = () => calls.filter(c => c.pathname.endsWith('/journals') && c.options.method==='POST')
  expect(submissions()).toHaveLength(0)
  fill(screen.getAllByLabelText('Credit')[1],'0.29')
  fireEvent.click(button)
  await screen.findByText(/Record #12/)
  expect(JSON.parse(submissions()[0].options.body).lines).toEqual([
    { accountId:8, debit:0.29, credit:0, flowClass:'OPERATING',budgetId:null },
    { accountId:9, debit:0, credit:0.29, flowClass:null,budgetId:null },
  ])
})

test('submitters cannot review an audit observation from another user', async () => {
  setup({ operations:true })
  workspace('audit-findings')
  fireEvent.click(await screen.findByRole('button', { name:'View' }))
  await screen.findByText('Recorded')
  expect(screen.queryByText('Record decision')).toBeNull()
})

function workspace(path = 'fee-collection') {
  render(<MemoryRouter initialEntries={['/staff-portal/' + path]}><AcademicProvider><Routes>
    <Route element={<PortalRoute roles={['staff']} />}>
      <Route path="/staff-portal/:screen" element={<StaffPortal />} />
    </Route>
    <Route path="/unauthorized" element={<div>Denied</div>} />
    {path !== 'dashboard' && <Route path="/staff-portal/dashboard" element={<div>Assigned home</div>} />}
  </Routes></AcademicProvider></MemoryRouter>)
}

test.each([
  ['Accounts', 'student-accounts'],
  ['Outstanding & fines', 'pending-fees'],
  ['Record payment', 'fee-collection'],
  ['Receipts', 'payment-receipts'],
  ['Student ledger', 'student-ledger'],
  ['Fee plans', 'fee-structures'],
  ['Instalments', 'payment-plans'],
  ['Scholarships', 'scholarships'],
  ['Refunds', 'refunds'],
])('fee workflow tab %s selects its screen', async (label, path) => {
  setup()
  workspace('student-accounts')
  fireEvent.click(await screen.findByRole('button', { name: label }))
  await waitFor(() => expect(document.querySelector('.acct-workflow-tabs button[aria-current="page"]')?.textContent).toBe(label))
  expect(document.querySelector('.acct-workflow-tabs button.is-active')?.textContent).toBe(label)
})

test('collector supplements staff only and retains student and unknown-role restrictions', () => {
  expect(resolveRoleList(roles)).toBe('staff')
  expect(resolveRoleList([...roles].reverse())).toBe('staff')
  expect(resolveRoleList(['NON_TEACHING'])).toBe('staff')
  expect(resolveRoleList([...roles, 'STUDENT'])).toBe('student')
  expect(resolveRoleList([...roles, 'UNKNOWN'])).toBe('')
  expect(resolveRoleList([roles[1]])).not.toBe('staff')
})

test.each(['HR', 'Receptionist', 'Lab Assistant'])('live %s assignment wins over stale Accountant label', async designation => {
  const calls = setup({ designation })
  workspace()
  await screen.findByText('Assigned home')
  expect(calls.some(c => c.pathname.includes('/fee-'))).toBe(false)
})

test.each([false, true])('fine assessment needs separate operations permission=%s', async operations => {
  setup({ operations })
  workspace('pending-fees')
  const assess = await screen.findByRole('button', { name: 'Assess fine' })
  await waitFor(() => expect(screen.getAllByText('Test Student').length).toBeGreaterThan(0))
  expect(assess.disabled).toBe(!operations)
})

test.each([false, true])('guarded staff payment with mocked receipt mismatch=%s', async mismatch => {
  const calls = setup({ mismatch })
  expect(getUserRole()).toBe('staff')
  workspace()
  const fee = await screen.findByLabelText(/Outstanding fee record/)
  await waitFor(() => expect(fee.options.length).toBe(2))
  fireEvent.change(fee, { target: { value: '7' } })
  fireEvent.change(screen.getByLabelText(/^Fee amount/), { target: { value: '0.29' } })
  fireEvent.change(screen.getByLabelText('Payment mode'), { target: { value: 'CASH' } })
  const submit = fee.form.querySelector('[type=submit]')
  expect(submit.disabled).toBe(false)
  fireEvent.click(submit)
  await screen.findByText(mismatch ? /Check payment history before retrying/ : /Payment TEST-002 recorded/)
  const writes = calls.filter(c => c.options.method === 'POST')
  expect(writes.map(c => c.pathname)).toEqual(['/api/v1/fee-collection/payments'])
  expect(JSON.parse(writes[0].options.body)).toMatchObject({ studentFeeId: 7, feeAmount: 0.29, fineAmount: 0 })
  expect(calls.some(c => c.pathname.includes('/campuses/'))).toBe(false)
  expect(calls.filter(c => c.pathname.endsWith('/pending')).length).toBe(2)
})

test('fee view without payment permission cannot submit', async () => {
  const calls = setup({ payment: false })
  workspace()
  const fee = await screen.findByLabelText(/Outstanding fee record/)
  await waitFor(() => expect(fee.options.length).toBe(2))
  expect(fee.form.querySelector('[type=submit]').disabled).toBe(true)
  fireEvent.submit(fee.form)
  expect(calls.some(c => c.options.method === 'POST')).toBe(false)
})

test('dashboard, history, receipt and student ledger use scoped fee APIs', async () => {
  const calls = setup()
  expect((await accountantApi.dashboard()).totalPending).toBe(20)
  expect(await accountantApi.history()).toEqual([receipt])
  expect(await accountantApi.receipt(3)).toEqual(receipt)
  expect(await accountantApi.studentLedger(9)).toEqual({ fees: [pending], payments: [receipt], assignments:[assignment] })
  for (const call of calls) {
    expect(call.options.headers['X-College-Id']).toBe('118')
    expect(call.options.headers['X-Campus-Id']).toBeUndefined()
  }
  for (const call of calls.slice(-3,-1)) expect(call.searchParams.get('studentId')).toBe('9')
})

test('submitted fee plan approval confirms revision, refreshes and does not publish', async () => {
  const calls = setup({operations:true})
  workspace('fee-structures')
  fireEvent.click(await screen.findByRole('button',{name:'Approve'}))
  expect(calls.filter(c => c.options.method==='POST')).toHaveLength(0)
  fireEvent.click(await screen.findByRole('button',{name:'Confirm approval'}))
  await screen.findByText('APPROVED')
  const writes = calls.filter(c => c.options.method==='POST')
  expect(writes.map(c=>c.pathname)).toEqual(['/api/v1/academic-fee-plans/15/approve'])
  expect(JSON.parse(writes[0].options.body).expectedRevision).toBe(3)
  expect(writes[0].searchParams.get('collegeId')).toBe('118')
})

test('assessment and waiver refresh both fines and outstanding fees without a collector role', async () => {
  const calls = setup({ operations:true })
  workspace('pending-fees')
  await screen.findByText('Test Student')
  fireEvent.click(screen.getByRole('button',{name:'Assess fine'}))
  const entry = within(await screen.findByRole('dialog'))
  fireEvent.change(entry.getByLabelText('Outstanding fee record'), {target:{value:'7'}})
  fireEvent.change(entry.getByLabelText('Reason'), {target:{value:'Late payment'}})
  fireEvent.change(entry.getByLabelText(/^Amount/), {target:{value:'2.25'}})
  fireEvent.click(entry.getByRole('button',{name:'Assess fine'}))
  fireEvent.click(await screen.findByRole('button',{name:'Waive'}))
  const waiver = within(await screen.findByRole('dialog'))
  fireEvent.change(waiver.getByLabelText('Reason'), {target:{value:'Correction'}})
  fireEvent.submit(waiver.getByLabelText('Reason').form)
  await screen.findByText(/Fine FT-4 updated/)
  await waitFor(() => expect(calls.filter(c => c.pathname.endsWith('/pending'))).toHaveLength(3))
  expect(calls.filter(c => c.options.method==='POST').map(c=>c.pathname)).toEqual([
    '/api/v1/fee-collection/fines','/api/v1/fee-collection/fines/4/waive'])
})

test('vendor maintenance and request-only finance adapters use scoped operations', async () => {
  const calls = setup({operations:true})
  const vendor = {vendorCode:'V', vendorName:'Test vendor'}
  const request = {category:'Travel',description:'Local travel',amount:10}
  await accountantApi.createFinanceVendor(vendor)
  await accountantApi.updateFinanceVendor(3,vendor)
  await accountantApi.createExpenseRequest({...request,vendorId:3})
  for (const requestType of ['CLAIM','ADVANCE']) await accountantApi.createStaffFinanceRequest({...request,requestType})
  await accountantApi.createRefundRequest({paymentId:2,requestedAmount:5,reason:'Correction'})
  expect(calls.map(c => c.options.method)).toEqual(['POST','PUT','POST','POST','POST','POST'])
  expect(calls.every(c => c.options.headers['X-College-Id'] === '118')).toBe(true)
})

test('cash book requires an approved cash account before fetching posted entries', async () => {
  const calls = setup({ operations: true })
  workspace('cashbook')
  fireEvent.change(await screen.findByLabelText('Fiscal period'), { target: { value: '7' } })
  const ledger = () => calls.find(c => c.pathname.endsWith('/reports/general-ledger'))
  expect(ledger()).toBeUndefined()
  const account = screen.getByLabelText('Cash account')
  expect(Array.from(account.options, o => o.value)).toEqual(['', '8'])
  fireEvent.change(account, { target: { value: '8' } })
  await waitFor(()=>expect(ledger()).toBeTruthy())
  expect(ledger().searchParams.get('accountId')).toBe('8')
  expect(ledger().searchParams.get('periodId')).toBe('7')
})

test('missing payroll data is an error and cannot produce a payslip', async () => {
  setup({ operations: true, incompletePayroll: true })
  workspace('my-payroll')
  await screen.findByText(/Payroll summary unavailable/)
  expect(screen.queryByText('No payslips available')).toBeNull()
  expect(screen.queryByRole('button', { name: 'View Payslip' })).toBeNull()
})

test('asset register requires an explicit policy and saves an authenticated draft', async () => {
  const calls=setup({operations:true})
  workspace('asset-register')
  fireEvent.click(await screen.findByText('New Asset'))
  for (const [label,value] of [['Code / unique reference','A1'],['Name or description','Desk'],['Acquisition date','2026-02-01'],
    ['Category','Furniture'],['Acquisition cost','120'],[/Depreciation policy/,'STRAIGHT_LINE'],['Useful life in equal periods','12'],['Residual value','0']])
    fireEvent.change(screen.getByLabelText(label),{target:{value}})
  fireEvent.click(screen.getByText('Save draft'))
  await waitFor(()=>expect(calls.some(c=>c.pathname.endsWith('/workflows') && c.options.method==='POST' &&
    JSON.parse(c.options.body).entry.life===12 && c.options.headers['X-College-Id']==='118')).toBe(true))
})

test('editing a tax draft preserves both calendar dates returned as timestamps', async () => {
  setup({ operations: true, workflows: [{ id: 23, state: 'DRAFT', creator: 90, revision: 1,
    entry: { kind: 'Tax', code: 'APR-TAX', description: 'Tax register', category: 'GST',
      reference: 'Lab supplies', rate: 5, date: '2026-04-01T00:00:00', end: '2026-04-30T00:00:00' } }] })
  workspace('tax-compliance')
  fireEvent.click(await screen.findByText('Open APR-TAX'))
  fireEvent.click(screen.getByText('Edit draft'))
  expect(screen.getByLabelText('Effective from').value).toBe('2026-04-01')
  expect(screen.getByLabelText('Effective through').value).toBe('2026-04-30')
})

test.each([
  ['tax-compliance','Tax'],['reconciliation','Bank'],['funds-grants','Grant'],
  ['utilization-certificates','Grant'],['expenses','Expense'],['staff-claims','Claim'],
])('opens the %s workflow with a tenant-bound register', async (path,kind)=>{
  const calls=setup({operations:true})
  workspace(path)
  fireEvent.click(await screen.findByText('New '+kind))
  expect(screen.getByText('Save draft')).toBeTruthy()
  expect(calls.find(c=>c.pathname.endsWith('/workflows')).options.headers['X-College-Id']).toBe('118')
})

test('workflow view access alone does not allow asset creation',async()=>{
  setup({operations:false})
  workspace('asset-register')
  await screen.findByLabelText('Filter register')
  expect(screen.queryByText('New Asset')).toBeNull()
})

test('empty daily collections explain the absence of linked payments', async () => {
  setup()
  workspace('dashboard')
  await screen.findByText(/No payments linked to student fee assignments/)
  expect(screen.queryByRole('list', {name:'Daily fee collections'})).toBeNull()
})

test('dashboard renders dated daily payments and distinguishes category IDs', async () => {
  setup({collected:true})
  workspace('dashboard')
  const trend=await screen.findByRole('list',{name:'Daily fee collections'})
  expect(within(trend).getAllByRole('listitem')).toHaveLength(1)
  expect(screen.getByText('Category #7')).toBeTruthy()
})

test('refund request uses the remaining limit for the selected payment', async () => {
  const calls=setup({operations:true})
  workspace('refunds')
  const open=await screen.findByText('New refund request')
  await waitFor(()=>expect(open.disabled).toBe(false))
  fireEvent.click(open)
  await screen.findByText(/Remaining request limit/)
  const amount=screen.getByRole('spinbutton')
  expect(amount.max).toBe('0.19')
  expect(calls.find(c=>c.pathname.endsWith('/payments/2/request-limit')).options.headers['X-College-Id']).toBe('118')
})
