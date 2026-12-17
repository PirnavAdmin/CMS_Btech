import { academicFeePlanApi, feeCollectionApi, feeConcessionApi, feeFinanceApi, feeRefundApi, facultyAttendanceApi, facultyLeaveApi, facultyPayrollApi, studentApi } from '../../api/apiEndpoints.js'
import { selectedCollegeId } from '../../utils/collegeScope.js'

const positiveId = (value, label) => {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`${label} must be a valid numeric ID.`)
  return id
}

const money = (value, label, { allowZero = true } = {}) => {
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount < 0 || (!allowZero && amount === 0) || Math.round(amount * 100) !== amount * 100) {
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
    const [fees, payments] = await Promise.all([
      feeCollectionApi.allPending({ studentId: id, pageSize: 100 }),
      feeCollectionApi.allHistory({ studentId: id, pageSize: 100 }),
    ])
    return { fees, payments }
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
  refundRequests: filters => feeRefundApi.all(filters),
  refundRequest: refundRequestId => feeRefundApi.get(positiveId(refundRequestId, 'Refund request ID')),
  createRefundRequest: payload => feeRefundApi.create({
    paymentId: positiveId(payload.paymentId, 'Payment ID'),
    requestedAmount: money(payload.requestedAmount, 'Requested refund amount', { allowZero: false }),
    reason: requiredText(payload.reason, 'Reason'),
  }),
  payroll: params => facultyPayrollApi.getAll(params),
  salaryRecords: params => facultyPayrollApi.getSalaryRecords(params),
  payslips: params => facultyPayrollApi.getPayslips(params),
  attendanceSelf: month => facultyAttendanceApi.getSelf(month ? { month: `${month}-01` } : undefined),
  attendanceCheckIn: () => facultyAttendanceApi.selfCheckIn(),
  attendanceCheckOut: () => facultyAttendanceApi.selfCheckOut(),
  leaveRequests: () => facultyLeaveApi.getRequests({ self: true }),
  leaveBalances: () => facultyLeaveApi.getBalances({ self: true }),
  leaveTypes: () => facultyLeaveApi.getTypes({ status: 'Active' }),
  createLeaveRequest: payload => facultyLeaveApi.createRequest({ ...payload, days: 0 }, true),
  cancelLeaveRequest: id => facultyLeaveApi.cancelSelf(positiveId(id, 'Leave request ID')),
}