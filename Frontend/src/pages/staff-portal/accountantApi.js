import { academicFeePlanApi, feeCollectionApi, feeConcessionApi, feeFinanceApi, feeRefundApi, facultyAttendanceApi, facultyLeaveApi, facultyPayrollApi, studentApi } from '../../api/apiEndpoints.js'
import { selectedCollegeId } from '../../utils/collegeScope.js'

const positiveId = (value, label) => {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`${label} must be a valid numeric ID.`)
  return id
}

// Compare the decimal round trip: 0.29 * 100 is not an integer in binary floating point.
export const validFeeAmount = amount => Number.isFinite(amount) && amount >= 0 &&
  amount <= 9999999999.99 && Math.round(amount * 100) / 100 === amount

const money = (value, label, { allowZero = true } = {}) => {
  const amount = Number(value)
  if (!validFeeAmount(amount) || (!allowZero && amount === 0)) {
    throw new Error(`${label} must be ${allowZero ? 'zero or greater' : 'greater than zero'} with at most two decimal places.`)
  }
  return amount
}

const requiredText = (value, label, maxLength = 500) => {
  const text = String(value ?? '').trim()
  if (!text || text.length > maxLength) throw new Error(`${label} is required and must be at most ${maxLength} characters.`)
  return text
}

export const accountantApi = {
  requestAudit: params => feeFinanceApi.requestAudit(params),
  documents: params => feeFinanceApi.documentReferences(params),
  payrollAudit: params => facultyPayrollApi.audit(params),
  paymentReferences: params => feeCollectionApi.history(params),
  studentDirectory: async () => {
    const collegeId = positiveId(selectedCollegeId(), 'College ID')
    const rows = []
    const seen = new Set()
    for (let pageNumber = 1; ; pageNumber += 1) {
      const pageRows = await studentApi.getAll({ collegeId, pageNumber, pageSize: 100 })
      for (const row of pageRows) {
        const id = positiveId(row.studentId, 'Student ID')
        if (seen.has(id)) throw new Error('Student directory pagination returned a repeated record.')
        seen.add(id)
        rows.push(row)
      }
      if (pageRows.length < 100) return rows
    }
  },
  feePlans: async () => {
    const collegeId = positiveId(selectedCollegeId(), 'College ID')
    const rows = []
    const seen = new Set()
    for (let page = 1; ; page += 1) {
      const pageRows = await academicFeePlanApi.list(collegeId, { page, pageSize: 100 })
      for (const row of pageRows) {
        const id = positiveId(row.feeStructureId, 'Fee plan ID')
        if (seen.has(id)) throw new Error('Fee plan pagination returned a repeated record.')
        seen.add(id)
        rows.push(row)
      }
      if (pageRows.length < 100) return rows
      if (!pageRows.length) throw new Error('Fee plan pagination did not complete.')
    }
  },
  approvePlan: async plan => {
    const collegeId = positiveId(selectedCollegeId(), 'College ID')
    if (plan.status !== 'SUBMITTED' || plan.collegeId !== collegeId) throw new Error('Select a submitted plan in this college.')
    const id = positiveId(plan.feeStructureId, 'Fee plan ID')
    const result = await academicFeePlanApi.transition(id, collegeId, 'approve', positiveId(plan.revision, 'Revision'))
    if (result?.feeStructureId !== id || result.collegeId !== collegeId || result.status !== 'APPROVED')
      throw new Error('Approval could not be verified. Refresh the fee plans before retrying.')
    return result
  },
  concessions: async filters => {
    const rows = []
    const seen = new Set()
    let expectedCount
    for (let page = 1; ; page += 1) {
      const result = await feeConcessionApi.list({ ...filters, page, pageSize: 100 })
      if (expectedCount !== undefined && result.totalCount !== expectedCount) throw new Error('Fee concession records changed while loading. Refresh to get a consistent view.')
      expectedCount = result.totalCount
      for (const row of result.items) {
        if (seen.has(row.feeAssignmentId)) throw new Error('Fee concession pagination returned a repeated record.')
        seen.add(row.feeAssignmentId)
        rows.push(row)
      }
      if (page >= result.totalPages) {
        if (rows.length !== expectedCount) throw new Error('Fee concession pagination is incomplete. Refresh to retry.')
        return rows
      }
      if (!result.items.length) throw new Error('Fee concession pagination did not complete.')
    }
  },
  financeVendors: async filters => {
    const rows = []
    const seen = new Set()
    let expectedCount
    for (let page = 1; ; page += 1) {
      const result = await feeFinanceApi.vendorList({ ...filters, page, pageSize: 100 })
      if (expectedCount !== undefined && result.totalCount !== expectedCount) throw new Error('Vendor records changed while loading. Refresh to get a consistent view.')
      expectedCount = result.totalCount
      for (const row of result.items) {
        if (seen.has(row.vendorId)) throw new Error('Vendor pagination returned a repeated record.')
        seen.add(row.vendorId)
        rows.push(row)
      }
      if (page >= result.totalPages) {
        if (rows.length !== expectedCount) throw new Error('Vendor pagination is incomplete. Refresh to retry.')
        return rows
      }
      if (!result.items.length) throw new Error('Vendor pagination did not complete.')
    }
  },
  createFinanceVendor: payload => feeFinanceApi.createVendor({
    vendorCode: requiredText(payload.vendorCode, 'Vendor code', 40),
    vendorName: requiredText(payload.vendorName, 'Vendor name', 200),
    contactName: payload.contactName?.trim() || null,
    email: payload.email?.trim() || null,
    phone: payload.phone?.trim() || null,
    address: payload.address?.trim() || null,
    status: payload.status || 'ACTIVE',
  }),
  updateFinanceVendor: (vendorId, payload) => feeFinanceApi.updateVendor(positiveId(vendorId, 'Vendor ID'), {
    vendorCode: requiredText(payload.vendorCode, 'Vendor code', 40),
    vendorName: requiredText(payload.vendorName, 'Vendor name', 200),
    contactName: payload.contactName?.trim() || null,
    email: payload.email?.trim() || null,
    phone: payload.phone?.trim() || null,
    address: payload.address?.trim() || null,
    status: payload.status || 'ACTIVE',
  }),
  expenseRequests: async filters => {
    const rows = []
    const seen = new Set()
    let expectedCount
    for (let page = 1; ; page += 1) {
      const result = await feeFinanceApi.expenseList({ ...filters, page, pageSize: 100 })
      if (expectedCount !== undefined && result.totalCount !== expectedCount) throw new Error('Expense requests changed while loading. Refresh to get a consistent view.')
      expectedCount = result.totalCount
      for (const row of result.items) {
        if (seen.has(row.expenseRequestId)) throw new Error('Expense request pagination returned a repeated record.')
        seen.add(row.expenseRequestId)
        rows.push(row)
      }
      if (page >= result.totalPages) {
        if (rows.length !== expectedCount) throw new Error('Expense request pagination is incomplete. Refresh to retry.')
        return rows
      }
      if (!result.items.length) throw new Error('Expense request pagination did not complete.')
    }
  },
  expenseRequest: requestId => feeFinanceApi.expense(positiveId(requestId, 'Expense request ID')),
  createExpenseRequest: payload => feeFinanceApi.createExpenseRequest({
    category: requiredText(payload.category, 'Category', 100),
    description: requiredText(payload.description, 'Description', 1000),
    amount: money(payload.amount, 'Amount', { allowZero: false }),
    ...(payload.vendorId ? { vendorId: positiveId(payload.vendorId, 'Vendor ID') } : {}),
    supportingDocuments: (payload.supportingDocuments || []).map(document => ({
      label: requiredText(document.label, 'Document label', 150),
      documentType: document.documentType?.trim() || null,
      referenceCode: document.referenceCode?.trim() || null,
    })),
  }),
  staffFinanceRequests: async filters => {
    const rows = []
    const seen = new Set()
    let expectedCount
    for (let page = 1; ; page += 1) {
      const result = await feeFinanceApi.staffRequestList({ ...filters, page, pageSize: 100 })
      if (expectedCount !== undefined && result.totalCount !== expectedCount) throw new Error('Staff requests changed while loading. Refresh to get a consistent view.')
      expectedCount = result.totalCount
      for (const row of result.items) {
        if (seen.has(row.requestId)) throw new Error('Staff request pagination returned a repeated record.')
        seen.add(row.requestId)
        rows.push(row)
      }
      if (page >= result.totalPages) {
        if (rows.length !== expectedCount) throw new Error('Staff request pagination is incomplete. Refresh to retry.')
        return rows
      }
      if (!result.items.length) throw new Error('Staff request pagination did not complete.')
    }
  },
  staffFinanceRequest: requestId => feeFinanceApi.staffRequest(positiveId(requestId, 'Staff request ID')),
  createStaffFinanceRequest: payload => feeFinanceApi.createStaffRequest({
    requestType: ['CLAIM', 'ADVANCE'].includes(String(payload.requestType).toUpperCase()) ? String(payload.requestType).toUpperCase() : (() => { throw new Error('Choose a claim or advance request.') })(),
    category: requiredText(payload.category, 'Category', 100),
    description: requiredText(payload.description, 'Description', 1000),
    amount: money(payload.amount, 'Amount', { allowZero: false }),
    supportingDocuments: (payload.supportingDocuments || []).map(document => ({
      label: requiredText(document.label, 'Document label', 150),
      documentType: document.documentType?.trim() || null,
      referenceCode: document.referenceCode?.trim() || null,
    })),
  }),
  dashboard: filters => feeCollectionApi.dashboard(filters),
  outstanding: filters => feeCollectionApi.allPending({ pageSize: 100, ...filters }),
  history: filters => feeCollectionApi.allHistory({ pageSize: 100, ...filters }),
  cashBookFeeReceipts: filters => feeCollectionApi.allHistory({ pageSize: 100, ...filters }),
  studentLedger: async studentId => {
    const id = positiveId(studentId, 'Student ID')
    const [fees, payments, assignments] = await Promise.all([
      feeCollectionApi.allPending({ studentId: id, pageSize: 100 }),
      feeCollectionApi.allHistory({ studentId: id, pageSize: 100 }),
      feeCollectionApi.studentLedger(id),
    ])
    if ([...fees, ...payments, ...assignments].some(row => row.studentId !== id))
      throw new Error('The ledger contains records for a different student.')
    return { fees, payments, assignments }
  },
  fines: filters => feeCollectionApi.allFines({ pageSize: 100, ...filters }),
  receipt: receiptId => feeCollectionApi.receipt(positiveId(receiptId, 'Receipt ID')),
  collect: payload => feeCollectionApi.collect({
    studentFeeId: positiveId(payload.studentFeeId, 'Student fee ID'),
    feeAmount: money(payload.feeAmount, 'Fee amount', { allowZero: false }),
    fineAmount: money(payload.fineAmount ?? 0, 'Fine amount'),
    ...(Number(payload.fineAmount) > 0 ? { fineId: positiveId(payload.fineId, 'Fine ID') } : {}),
    paymentMode: requiredText(payload.paymentMode, 'Payment mode', 30),
    ...(payload.transactionReference?.trim() ? { transactionReference: requiredText(payload.transactionReference, 'Transaction reference', 150) } : {}),
    ...(payload.remarks?.trim() ? { remarks: requiredText(payload.remarks, 'Remarks', 500) } : {}),
    ...(payload.paymentDate ? { paymentDate: payload.paymentDate } : {}),
  }),
  createFine: payload => feeCollectionApi.createFine({
    studentFeeId: positiveId(payload.studentFeeId, 'Student fee ID'),
    fineType: payload.fineType || 'LATE_PAYMENT',
    reason: requiredText(payload.reason, 'Reason'),
    amount: money(payload.amount, 'Fine amount', { allowZero: false }),
    ...(payload.assessedOn ? { assessedOn: payload.assessedOn } : {}),
  }),
  waiveFine: (fineId, payload) => feeCollectionApi.waiveFine(positiveId(fineId, 'Fine ID'), {
    waivedAmount: money(payload.waivedAmount, 'Waived amount', { allowZero: false }),
    reason: requiredText(payload.reason, 'Reason'),
  }),
  refundLimit: id => feeRefundApi.limit(id),
  refundRequests: filters => feeRefundApi.all(filters),
  refundRequest: refundRequestId => feeRefundApi.get(positiveId(refundRequestId, 'Refund request ID')),
  createRefundRequest: payload => feeRefundApi.create({
    paymentId: positiveId(payload.paymentId, 'Payment ID'),
    requestedAmount: money(payload.requestedAmount, 'Requested refund amount', { allowZero: false }),
    reason: requiredText(payload.reason, 'Reason'),
  }),
  payroll: params => facultyPayrollApi.getAll(params),
  payrollEmployees: () => facultyPayrollApi.employees(),
  salaryStructures: params => facultyPayrollApi.getSalaryStructures(params),
  createSalaryStructure: payload => facultyPayrollApi.createSalaryStructure({ ...payload, collegeId: positiveId(selectedCollegeId(), 'College ID') }),
  payrollDetail: id => facultyPayrollApi.getById(positiveId(id, 'Payroll ID')),
  downloadPayslip: id => facultyPayrollApi.downloadPdf(positiveId(id, 'Payroll ID')),
  payrollExport: month => facultyPayrollApi.export({ month }, {
    headers: { 'X-College-Id': String(positiveId(selectedCollegeId(), 'College ID')) },
  }),
  saveSalary: (row, form, month) => {
    const body = {
      collegeId: positiveId(selectedCollegeId(), 'College ID'),
      facultyId: positiveId(row?.facultyId ?? form.facultyId, 'Employee'),
      payrollMonth: month,
      grossSalary: money(form.grossSalary, 'Gross salary'),
      deductions: money(form.deductions, 'Deductions'),
      payDate: form.payDate,
    }
    if (!body.payDate || body.payDate < month + '-01' || body.deductions > body.grossSalary)
      throw new Error('Check the payday and deductions against the payroll month and gross salary.')
    if (!row) return facultyPayrollApi.createSalary(body)
    if (row.status !== 'Draft' || row.payrollMonth !== month) throw new Error('Only a current draft can be edited.')
    return facultyPayrollApi.updateSalary(positiveId(row.payrollId, 'Payroll ID'), {
      ...body, revisionNo: positiveId(row.revisionNo, 'Revision'),
    })
  },
  payrollTransition: (row, action, input) => {
    const id = positiveId(row.payrollId, 'Payroll ID')
    const revision = positiveId(row.revisionNo, 'Revision')
    if (action === 'process' && row.status === 'Draft') return facultyPayrollApi.process(id, revision)
    if (action === 'pay' && row.status === 'Processed')
      return facultyPayrollApi.confirmPayment(id, revision, requiredText(input, 'Payment reference', 120))
    if (action === 'hold' && ['Draft', 'Processed'].includes(row.status))
      return facultyPayrollApi.hold(id, requiredText(input, 'Hold reason', 1000), revision)
    if (action === 'release' && row.status === 'Hold') return facultyPayrollApi.releaseHold(id, revision)
    throw new Error('Payroll status has changed. Refresh the register.')
  },
  salaryRecords: params => facultyPayrollApi.getSalaryRecords(params),
  payslips: params => facultyPayrollApi.getPayslips({ ...params, management: true }),
  attendanceSelf: month => facultyAttendanceApi.getSelf(month ? { month: `${month}-01` } : undefined),
  attendanceCheckIn: () => facultyAttendanceApi.selfCheckIn(),
  attendanceCheckOut: () => facultyAttendanceApi.selfCheckOut(),
  leaveRequests: () => facultyLeaveApi.getRequests({ self: true }),
  leaveBalances: () => facultyLeaveApi.getBalances({ self: true }),
  leaveTypes: () => facultyLeaveApi.getTypes({ status: 'Active' }),
  createLeaveRequest: payload => facultyLeaveApi.createRequest({ ...payload, days: 0 }, true),
  cancelLeaveRequest: id => facultyLeaveApi.cancelSelf(positiveId(id, 'Leave request ID')),
}
