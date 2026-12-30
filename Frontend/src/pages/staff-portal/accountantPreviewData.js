const lastMonth = (() => {
  const date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() - 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
})()
const currentMonth = new Date().toISOString().slice(0, 7)

export const accountantPreviewData = {
  dashboard: {
    totalAssigned: 214000,
    totalCollected: 124000,
    totalPending: 90000,
    totalOverdue: 12000,
    studentsWithPending: 2,
    studentsOverdue: 1,
    paymentsCount: 3,
    collectionTrend: [
      { date: `${lastMonth}-04`, amount: 42000, paymentCount: 1 },
      { date: `${lastMonth}-12`, amount: 36000, paymentCount: 1 },
      { date: `${lastMonth}-21`, amount: 46000, paymentCount: 1 },
    ],
    byCategory: [
      { feeCategoryId: 1, categoryName: 'Tuition Fee', assigned: 150000, collected: 90000, pending: 60000 },
      { feeCategoryId: 2, categoryName: 'Laboratory Fee', assigned: 24000, collected: 14000, pending: 10000 },
      { feeCategoryId: 3, categoryName: 'Hostel Fee', assigned: 40000, collected: 20000, pending: 20000 },
    ],
  },
  fees: [
    { studentFeeId: 1001, studentId: 501, studentName: 'Poorna Sai', studentCode: '26REC0503', feeCode: 'ADM-2026-001', feeCategory: 'Tuition Fee', installmentNumber: 1, courseName: 'B.Tech', branchName: 'Computer Science', payableAmount: 90000, paidAmount: 45000, finePending: 0, balanceAmount: 45000, dueDate: `${lastMonth}-15`, daysOverdue: 0, overdue: false },
    { studentFeeId: 1002, studentId: 502, studentName: 'Bhavana Reddy', studentCode: '26REC0517', feeCode: 'ADM-2026-017', feeCategory: 'Tuition Fee', installmentNumber: 1, courseName: 'B.Tech', branchName: 'Electronics', payableAmount: 90000, paidAmount: 45000, finePending: 1200, balanceAmount: 46200, dueDate: `${lastMonth}-10`, daysOverdue: 20, overdue: true },
  ],
  fines: [
    { fineId: 2001, fineCode: 'FINE-2026-014', studentFeeId: 1002, studentName: 'Bhavana Reddy', studentCode: '26REC0517', feeCode: 'ADM-2026-017', fineType: 'LATE_PAYMENT', reason: 'Installment received after the due date', assessedOn: `${lastMonth}-11`, amount: 1200, waivedAmount: 0, pendingAmount: 1200, status: 'PENDING' },
  ],
  history: [
    { paymentId: 3001, receiptNumber: 'RCPT-2026-0412', paymentCode: 'PAY-2026-0412', studentFeeId: 1001, studentId: 501, studentName: 'Poorna Sai', studentCode: '26REC0503', feeCode: 'ADM-2026-001', feeCategory: 'Tuition Fee', paymentDate: `${lastMonth}-04`, paymentMode: 'UPI', feeAmount: 42000, fineAmount: 0, totalAmount: 42000, transactionReference: 'UPI2026120401' },
    { paymentId: 3002, receiptNumber: 'RCPT-2026-0419', paymentCode: 'PAY-2026-0419', studentFeeId: 1002, studentId: 502, studentName: 'Bhavana Reddy', studentCode: '26REC0517', feeCode: 'ADM-2026-017', feeCategory: 'Tuition Fee', paymentDate: `${lastMonth}-12`, paymentMode: 'BANK_TRANSFER', feeAmount: 36000, fineAmount: 0, totalAmount: 36000, transactionReference: 'BANK2026121202' },
    { paymentId: 3003, receiptNumber: 'RCPT-2026-0427', paymentCode: 'PAY-2026-0427', studentFeeId: 1001, studentId: 501, studentName: 'Poorna Sai', studentCode: '26REC0503', feeCode: 'ADM-2026-001', feeCategory: 'Tuition Fee', paymentDate: `${lastMonth}-21`, paymentMode: 'UPI', feeAmount: 46000, fineAmount: 0, totalAmount: 46000, transactionReference: 'UPI2026122103' },
  ],
  plans: [
    { feeStructureId: 4001, name: 'B.Tech Tuition 2026–27', code: 'TUITION-2627', version: 1, revision: 1, academicYearId: 2026, courseId: 1, branchId: 1, batch: '2026', quota: 'Regular', studentCategory: 'All students', feeCategoryId: 1, cycle: 'Annual', paymentMode: 'INSTALLMENTS', totalAmount: 90000, status: 'APPROVED' },
    { feeStructureId: 4002, name: 'Laboratory Fee 2026–27', code: 'LAB-2627', version: 1, revision: 1, academicYearId: 2026, courseId: 1, branchId: 1, batch: '2026', quota: 'Regular', studentCategory: 'All students', feeCategoryId: 2, cycle: 'Annual', paymentMode: 'ONE_TIME', totalAmount: 12000, status: 'SUBMITTED' },
  ],
  concessions: [
    { feeAssignmentId: 5001, studentId: 501, studentName: 'Poorna Sai', studentCode: '26REC0503', feeStructureName: 'B.Tech Tuition 2026–27', feeStructureCode: 'TUITION-2627', feeStructureId: 4001, academicYearId: 2026, assignedAmount: 90000, concessionAmount: 5000, netAmount: 85000, assignedOn: `${lastMonth}-01`, status: 'APPROVED', remarks: 'Merit scholarship' },
  ],
  vendors: [
    { vendorId: 6001, vendorCode: 'VEND-001', vendorName: 'ABC Educational Supplies', contactName: 'Ravi Kumar', email: 'accounts@abc-supplies.example', phone: '040-5550-0101', status: 'ACTIVE', createdAt: `${lastMonth}-02` },
    { vendorId: 6002, vendorCode: 'VEND-002', vendorName: 'Campus Stationers', contactName: 'Meera Das', email: 'billing@campus-stationers.example', phone: '040-5550-0102', status: 'ACTIVE', createdAt: `${lastMonth}-06` },
  ],
  expenses: [
    { expenseRequestId: 7001, requestCode: 'EXP-2026-018', category: 'Laboratory supplies', description: 'Microscope slides and safety consumables', vendorId: 6001, vendorName: 'ABC Educational Supplies', vendorCode: 'VEND-001', amount: 18500, status: 'SUBMITTED', createdAt: `${lastMonth}-18`, supportingDocuments: [], history: [] },
  ],
  claims: [
    { requestId: 8001, requestCode: 'CLM-2026-009', requesterName: 'Bhavana Reddy', requesterEmployeeId: 'STF-1042', requestType: 'CLAIM', category: 'Official travel', description: 'Department review meeting travel', amount: 3200, status: 'SUBMITTED', createdAt: `${lastMonth}-19` },
  ],
  payroll: [
    { payrollId: 9001, employeeId: 'STF-1042', fullName: 'Bhavana Reddy', designation: 'Senior Lecturer', payrollMonth: lastMonth, grossSalary: 68500, deductions: 5200, netSalary: 63300, status: 'PAID', payDate: `${lastMonth}-30`, collegeId: 1, revisionNo: 1 },
    { payrollId: 9002, employeeId: 'STF-1088', fullName: 'Manisha Rao', designation: 'Accountant', payrollMonth: lastMonth, grossSalary: 54200, deductions: 4100, netSalary: 50100, status: 'PROCESSED', payDate: `${lastMonth}-30`, collegeId: 1, revisionNo: 1 },
  ],
  currentPayroll: [
    { payrollId: 9101, employeeId: 'STF-1042', fullName: 'Bhavana Reddy', designation: 'Senior Lecturer', payrollMonth: currentMonth, grossSalary: 68500, deductions: 5200, netSalary: 63300, status: 'PROCESSED', payDate: `${currentMonth}-28`, collegeId: 'preview-college', revisionNo: 1 },
    { payrollId: 9102, employeeId: 'accountant-preview', fullName: 'Manisha Rao', designation: 'Accountant', payrollMonth: currentMonth, grossSalary: 54200, deductions: 4100, netSalary: 50100, status: 'DRAFT', payDate: `${currentMonth}-28`, collegeId: 'preview-college', revisionNo: 1 },
  ],
  salaryStructures: [
    { structureId: 9301, structureName: 'Teaching Staff 2026', staffType: 'Teaching', department: 'Computer Science', designation: 'Senior Lecturer', grossSalary: 68500, totalDeductions: 5200, netSalary: 63300, isActive: true },
    { structureId: 9302, structureName: 'Finance Staff 2026', staffType: 'Non-teaching', department: 'Finance', designation: 'Accountant', grossSalary: 54200, totalDeductions: 4100, netSalary: 50100, isActive: true },
  ],
  inventory: {
    vendors: [
      { vendorId: 6001, name: 'ABC Educational Supplies', vendorName: 'ABC Educational Supplies' },
      { vendorId: 6002, name: 'Campus Stationers', vendorName: 'Campus Stationers' },
    ],
    orders: [
      { purchaseOrderId: 14001, orderNumber: 'PO-2026-014', vendorId: 6001, totalAmount: 18500, status: 'RECEIVED' },
    ],
    receipts: [
      { receiptId: 15001, purchaseOrderId: 14001, receiptNumber: 'GRN-2026-014' },
    ],
    invoices: [
      { invoiceId: 16001, invoiceNumber: 'INV2026001', purchaseOrderId: 14001, orderNumber: 'PO-2026-014', vendorId: 6001, vendorName: 'ABC Educational Supplies', invoiceDate: `${lastMonth}-18`, total: 18500, paid: 5000, balance: 13500, status: 'VERIFIED', notes: 'Part payment approved' },
      { invoiceId: 16002, invoiceNumber: 'INV2026002', purchaseOrderId: 14001, orderNumber: 'PO-2026-014', vendorId: 6002, vendorName: 'Campus Stationers', invoiceDate: `${lastMonth}-21`, total: 7200, paid: 0, balance: 7200, status: 'SUBMITTED', notes: '' },
    ],
    paymentRequests: [
      { paymentRequestId: 17001, invoiceId: 16001, invoiceNumber: 'INV2026001', vendorName: 'ABC Educational Supplies', paymentDate: `${lastMonth}-24`, amount: 5000, method: 'NEFT', reference: 'UTR2026122401', status: 'SUBMITTED', notes: 'Awaiting approval' },
    ],
    payments: [
      { paymentId: 18001, invoiceId: 16001, invoiceNumber: 'INV2026001', vendorName: 'ABC Educational Supplies', paymentDate: `${lastMonth}-26`, amount: 5000, method: 'NEFT', reference: 'UTR2026122601' },
    ],
  },
  employees: [
    { employeeId: 'STF-1042', fullName: 'Bhavana Reddy', designation: 'Senior Lecturer', department: 'Computer Science', status: 'Active' },
    { employeeId: 'STF-1088', fullName: 'Manisha Rao', designation: 'Accountant', department: 'Finance', status: 'Active' },
  ],
  refunds: [
    { refundRequestId: 9501, refundRequestCode: 'REF-2026-006', studentId: 501, studentName: 'Poorna Sai', studentCode: '26REC0503', paymentId: 3001, paymentCode: 'PAY-2026-0412', originalPaymentAmount: 42000, requestedAmount: 3000, status: 'SUBMITTED', createdAt: `${lastMonth}-22` },
  ],
  workflowBook: {
    access: { canSubmit: false, canReview: false },
    items: [
      { id: 11001, revision: 1, state: 'APPROVED', entry: { kind: 'Asset', code: 'AST-2026-014', description: 'Teaching laboratory microscopes', date: `${lastMonth}-05`, amount: 186000, reference: 'STRAIGHT_LINE', life: 60, residual: 6000, location: 'Science Block · Lab 2', department: 'Science', custodian: 'STF-1088' } },
      { id: 11002, revision: 1, state: 'APPROVED', entry: { kind: 'Tax', code: 'GST-2026-Q4', description: 'Quarterly GST filing', category: 'GST', reference: 'GSTR-1', date: `${lastMonth}-01`, end: `${lastMonth}-30`, rate: 18 } },
      { id: 11003, revision: 1, state: 'APPROVED', entry: { kind: 'Transaction', code: 'TDS-2026-022', description: 'Monthly TDS deduction', parent: 11002, amount: 9200, reference: 'CH2026001' } },
      { id: 11004, revision: 1, state: 'APPROVED', entry: { kind: 'Deadline', code: 'TAX-DUE-2026-12', description: 'Monthly GST return due', parent: 11002, date: `${lastMonth}-20`, reference: 'GST portal' } },
      { id: 11005, revision: 1, state: 'APPROVED', entry: { kind: 'Bank', code: 'BANK-001', description: 'College operating account', link: 12001 } },
      { id: 11006, revision: 1, state: 'APPROVED', entry: { kind: 'Deposit', code: 'TXN20261221', description: 'Student fee collection deposit', parent: 11005, amount: 46000, period: 12002, credit: 12003 } },
      { id: 11007, revision: 1, state: 'APPROVED', entry: { kind: 'Statement', code: 'BANK123456', description: 'Bank statement entry · fee deposit', parent: 11005, amount: 46000, category: 'IN' } },
      { id: 11008, revision: 1, state: 'APPROVED', entry: { kind: 'Expense', code: 'EXP-2026-018', description: 'Laboratory supplies purchase', link: 7001, amount: 18500 } },
      { id: 11009, revision: 1, state: 'APPROVED', entry: { kind: 'Claim', code: 'CLM-2026-009', description: 'Department review meeting travel', link: 8001, amount: 3200 } },
      { id: 11010, revision: 1, state: 'APPROVED', entry: { kind: 'Grant', code: 'GRANT-2026-003', description: 'State laboratory modernization grant', link: 13001, amount: 250000, reference: 'STATE-EDU-26' } },
    ],
    accounts: [
      { id: 12001, code: 'BANK-001', description: 'College operating account', state: 'APPROVED', category: 'ASSET', isCash: true },
      { id: 12003, code: 'FEE-REV', description: 'Fee revenue', state: 'APPROVED', category: 'INCOME' },
    ],
    periods: [{ id: 12002, code: 'FY2026-27', description: 'Academic year 2026–2027', state: 'APPROVED' }],
    funds: [{ id: 13001, code: 'STATE-EDU-26', description: 'State laboratory modernization grant', state: 'APPROVED' }],
    files: [],
  },
  accounting: {
    periods: [{ id: 2201, code: 'FY2026-27', description: 'Academic year 2026–2027', state: 'APPROVED', startsOn: '2026-04-01', endsOn: '2027-03-31' }],
    accounts: [
      { id: 2202, code: 'BANK-001', description: 'College operating account', state: 'APPROVED', category: 'ASSET', isCash: true },
      { id: 2203, code: 'FEE-REV', description: 'Tuition fee revenue', state: 'APPROVED', category: 'INCOME', isCash: false },
      { id: 2204, code: 'LAB-EXP', description: 'Laboratory expenses', state: 'APPROVED', category: 'EXPENSE', isCash: false },
    ],
    funds: [{ id: 2205, code: 'STATE-EDU-26', description: 'State laboratory modernization grant', state: 'APPROVED' }],
    items: [
      { id: 2210, version: 1, revision: 1, code: 'BUD-2026-014', description: 'Laboratory equipment budget', state: 'APPROVED', periodId: 2201, fundId: 2205, accountId: 2204, allocation: 250000, utilized: 18500 },
      { id: 2211, version: 1, revision: 1, code: 'INV-2026-004', description: 'State Bank fixed deposit', state: 'APPROVED', institution: 'State Bank of India', instrument: 'FIXED_DEPOSIT', principal: 500000, startsOn: '2026-07-01', maturesOn: '2027-07-01' },
      { id: 2212, version: 1, revision: 1, code: 'AUD-2026-008', description: 'Attach supporting evidence to laboratory purchases', state: 'SUBMITTED', ownerId: 1088, dueOn: '2027-01-20', evidenceRef: 'INV2026001' },
      { id: 2213, version: 1, revision: 1, code: 'JRN-2026-041', description: 'Monthly tuition fee collection', state: 'APPROVED', periodId: 2201, entryDate: `${lastMonth}-30` },
    ],
    journalLines: [
      { lineNo: 1, accountId: 2202, debit: 124000, credit: 0, budgetId: null, flowClass: 'OPERATING' },
      { lineNo: 2, accountId: 2203, debit: 0, credit: 124000, budgetId: null, flowClass: 'OPERATING' },
    ],
    events: [{ version: 1, actorId: 1088, action: 'APPROVE', state: 'APPROVED', note: 'Supporting documents reviewed.', recordedAt: `${lastMonth}-30` }],
  },
}

export const ACCOUNTANT_PREVIEW_NOTE = 'Sample data preview. These records are for local review and are not saved to the college database.'
