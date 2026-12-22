import { Children, cloneElement, isValidElement, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import accountantOfficeBanner from '../../assets/accountant-office-banner.png'
import { Activity, ArrowDownToLine, ArrowRight, BadgeIndianRupee, Banknote, BookOpen, BriefcaseBusiness, CalendarDays, Check, CheckCircle2, ChevronDown, CircleAlert, CircleDollarSign, ClipboardCheck, Clock3, Download, Eye, FileCheck2, FileText, GraduationCap, HandCoins, Landmark, Plus, Printer, ReceiptText, Search, Settings2, ShieldCheck, Users, Wallet, X, TrendingUp } from 'lucide-react'
import { useStaffFinanceMode } from './StaffPortalLayout.jsx'
import { downloadFile } from '../../utils/exportUtils.js'
import { feeAccountingApi, feeCollectionApi, feeFinanceApi } from '../../api/apiEndpoints.js'
import { accountantApi } from './accountantApi.js'
import PaginatedTable, { PaginatedItems } from '../../components/PaginatedTable.jsx'
import './accountant-workspace.css'

const STORAGE_KEY = 'pirnav_accountant_workspace_demo_v1'
const initialData = {
  students: [
    { id: 'STU-2024-0182', name: 'Aarav Sharma', program: 'B.Tech Computer Science', year: '2nd Year', term: '2026–27', billed: 148000, paid: 108000, dueDate: '2026-10-15', status: 'Active', email: 'aarav.sharma@example.edu' },
    { id: 'STU-2023-0074', name: 'Diya Patel', program: 'B.Tech Electronics', year: '3rd Year', term: '2026–27', billed: 136000, paid: 136000, dueDate: '2026-10-15', status: 'Active', email: 'diya.patel@example.edu' },
    { id: 'STU-2025-0316', name: 'Kabir Reddy', program: 'B.Tech Mechanical', year: '1st Year', term: '2026–27', billed: 152000, paid: 72000, dueDate: '2026-11-30', status: 'Active', email: 'kabir.reddy@example.edu' },
    { id: 'STU-2022-0029', name: 'Meera Nair', program: 'B.Tech Civil', year: '4th Year', term: '2026–27', billed: 128000, paid: 98000, dueDate: '2026-09-30', status: 'Active', email: 'meera.nair@example.edu' },
    { id: 'STU-2024-0225', name: 'Ishaan Rao', program: 'B.Tech Computer Science', year: '2nd Year', term: '2026–27', billed: 148000, paid: 58000, dueDate: '2026-12-20', status: 'Active', email: 'ishaan.rao@example.edu' },
  ],
  receipts: [
    { id: 'DEMO-RCP-26010801', studentId: 'STU-2023-0074', amount: 36000, method: 'UPI', date: '2026-12-08', reference: 'DEMO-UPI-7482', status: 'Recorded' },
    { id: 'DEMO-RCP-26010502', studentId: 'STU-2022-0029', amount: 28000, method: 'Bank Transfer', date: '2026-12-05', reference: 'DEMO-NEFT-1826', status: 'Recorded' },
    { id: 'DEMO-RCP-26010203', studentId: 'STU-2024-0182', amount: 50000, method: 'Card', date: '2026-12-02', reference: 'DEMO-POS-2910', status: 'Recorded' },
  ],
  plans: [
    { name: 'B.Tech Computer Science', tuition: 90000, lab: 18000, development: 16000, exam: 12000, active: true },
    { name: 'B.Tech Electronics', tuition: 82000, lab: 16000, development: 16000, exam: 12000, active: true },
    { name: 'B.Tech Mechanical', tuition: 92000, lab: 22000, development: 16000, exam: 12000, active: true },
  ],
  concessions: [
    { id: 'CON-26014', studentId: 'STU-2024-0182', type: 'Merit scholarship', amount: 12000, status: 'Pending review' },
    { id: 'CON-26009', studentId: 'STU-2023-0074', type: 'Institutional scholarship', amount: 18000, status: 'Approved' },
    { id: 'CON-26017', studentId: 'STU-2025-0316', type: 'Need-based concession', amount: 10000, status: 'Pending review' },
  ],
  refunds: [
    { id: 'DEMO-REF-026', studentId: 'STU-2022-0029', reason: 'Caution deposit refund', amount: 5000, requestedOn: '2026-12-04', status: 'Pending review' },
    { id: 'DEMO-REF-019', studentId: 'STU-2024-0182', reason: 'Excess fee adjustment', amount: 2500, requestedOn: '2026-12-01', status: 'Pending review' },
  ],
  paymentPlans: [
    { id: 'DEMO-PLN-112', studentId: 'STU-2024-0182', label: 'Semester fee · 2 of 4 instalments paid', instalment: 4, paid: 2, amount: 10000, nextDue: '2027-01-10', status: 'Active' },
    { id: 'DEMO-PLN-125', studentId: 'STU-2025-0316', label: 'Annual fee · 1 of 4 instalments paid', instalment: 4, paid: 1, amount: 20000, nextDue: '2026-12-18', status: 'Active' },
  ],
  expenses: [
    { id: 'DEMO-VCH-021', payee: 'Engineering Lab Supplies', category: 'Laboratory supplies', amount: 18400, dueDate: '2026-12-14', status: 'Pending approval', reference: 'DEMO-INV-882' },
    { id: 'DEMO-VCH-019', payee: 'Campus Utilities', category: 'Utilities', amount: 32600, dueDate: '2026-12-10', status: 'Approved', reference: 'DEMO-INV-764' },
  ],
  staffClaims: [
    { id: 'DEMO-CLM-008', claimant: 'Sample staff member A', type: 'Local travel reimbursement', department: 'Academic department', amount: 1850, submittedOn: '2026-12-06', status: 'Pending approval' },
    { id: 'DEMO-CLM-004', claimant: 'Sample staff member B', type: 'Laboratory purchase advance settlement', department: 'Engineering department', amount: 4200, submittedOn: '2026-12-02', status: 'Approved' },
  ],
  payroll: [
    { id: 'DEMO-PAY-2611-01', employee: 'Sample faculty member A', employeeId: 'EMP-DEMO-014', department: 'Computer Science', month: 'Nov 2026', gross: 84600, deductions: 12300, net: 72300, status: 'Paid' },
    { id: 'DEMO-PAY-2611-02', employee: 'Sample faculty member B', employeeId: 'EMP-DEMO-027', department: 'Electronics', month: 'Nov 2026', gross: 72800, deductions: 9800, net: 63000, status: 'Pending review' },
    { id: 'DEMO-PAY-2611-03', employee: 'Sample staff member C', employeeId: 'EMP-DEMO-041', department: 'Administration', month: 'Nov 2026', gross: 48200, deductions: 5100, net: 43100, status: 'Approved' },
    { id: 'DEMO-PAY-2610-01', employee: 'Sample faculty member A', employeeId: 'EMP-DEMO-014', department: 'Computer Science', month: 'Oct 2026', gross: 84600, deductions: 12300, net: 72300, status: 'Paid' },
    { id: 'DEMO-PAY-2609-01', employee: 'Sample faculty member B', employeeId: 'EMP-DEMO-027', department: 'Electronics', month: 'Sep 2026', gross: 72800, deductions: 9800, net: 63000, status: 'Paid' },
  ],
  staffDirectory: [],
  salaryRecords: [],
  budgets: [
    { name: 'Laboratory operations', owner: 'Engineering departments', allocated: 1800000, spent: 1124500 },
    { name: 'Student scholarships', owner: 'Student affairs', allocated: 950000, spent: 624000 },
    { name: 'Campus utilities', owner: 'Facilities', allocated: 1250000, spent: 1082500 },
  ],
  grants: [
    { id: 'DEMO-GRT-026', source: 'AICTE', scheme: 'Modernisation of laboratories', sanction: 'AICTE/MOD/2026/114', sanctioned: 1800000, received: 1350000, opening: 0, spent: 812000, interest: 18400, interestReturned: 0, advances: 65000, ucDue: '2027-06-30', ucStatus: 'In progress' },
    { id: 'DEMO-GRT-019', source: 'UGC', scheme: 'Minor Research Project · Embedded Systems', sanction: 'UGC/MRP/2025/086', sanctioned: 950000, received: 950000, opening: 42000, spent: 684500, interest: 9700, interestReturned: 9700, advances: 28000, ucDue: '2027-03-31', ucStatus: 'Due soon' },
    { id: 'DEMO-FND-008', source: 'Endowment', scheme: 'Smt. Lakshmi Narayan merit scholarship fund', sanction: 'END/2024/08', sanctioned: 600000, received: 600000, opening: 0, spent: 120000, interest: 32000, interestReturned: 0, advances: 0, ucDue: '2027-04-30', ucStatus: 'Not required' },
  ],
  cashbook: [
    { id: 'DEMO-CB-108', date: '2026-12-09', type: 'Receipt', head: 'Student fee counter collection', mode: 'Cash', reference: 'DEMO-CASH-9108', amount: 18500 },
    { id: 'DEMO-CB-107', date: '2026-12-08', type: 'Payment', head: 'Electrical lab petty cash', mode: 'Cash', reference: 'DEMO-PC-042', amount: 4200 },
    { id: 'DEMO-CB-106', date: '2026-12-07', type: 'Receipt', head: 'Duplicate ID and transcript fees', mode: 'UPI', reference: 'DEMO-UPI-7781', amount: 6800 },
    { id: 'DEMO-CB-105', date: '2026-12-05', type: 'Payment', head: 'Examination stationery', mode: 'Cash', reference: 'DEMO-PC-039', amount: 2350 },
  ],
  investments: [
    { id: 'DEMO-FD-014', bank: 'State Bank of India · Campus Branch', principal: 2500000, rate: 7.1, placed: '2026-07-01', maturity: '2027-06-30', purpose: 'Corpus reserve', status: 'Active' },
    { id: 'DEMO-FD-009', bank: 'Canara Bank · University Branch', principal: 1200000, rate: 6.85, placed: '2025-12-15', maturity: '2026-12-15', purpose: 'Caution deposit reserve', status: 'Maturity due' },
    { id: 'DEMO-FD-005', bank: 'Punjab National Bank · Tech Park', principal: 800000, rate: 6.6, placed: '2026-04-01', maturity: '2027-03-31', purpose: 'Research contingency', status: 'Active' },
  ],
  auditFindings: [
    { id: 'DEMO-AUD-021', area: 'Grants', finding: 'Reconcile unadjusted project advances before UC preparation', owner: 'Project accounts', due: '2027-01-15', status: 'In progress' },
    { id: 'DEMO-AUD-018', area: 'Fixed assets', finding: 'Complete physical verification of workshop equipment', owner: 'Mechanical department', due: '2027-01-31', status: 'Open' },
  ],
  incomeLines: [
    { head: 'Tuition and academic fees', amount: 28400000 }, { head: 'Hostel and transport receipts', amount: 6200000 },
    { head: 'Research and consultancy grants', amount: 1800000 }, { head: 'Research and consultancy income', amount: 900000 },
    { head: 'Interest on deposits', amount: 420000 }, { head: 'Other academic receipts', amount: 1600000 },
  ],
  expenditureLines: [
    { head: 'Employee salaries and benefits', amount: 19800000 }, { head: 'Academic and laboratory operations', amount: 5800000 },
    { head: 'Scholarships and student aid', amount: 2400000 }, { head: 'Utilities and campus services', amount: 1800000 },
    { head: 'Depreciation', amount: 1400000 }, { head: 'Repairs and maintenance', amount: 1200000 },
    { head: 'Administration and governance', amount: 2800000 },
  ],
  balanceLines: [
    { section: 'Assets', head: 'Fixed assets, net', amount: 74000000 }, { section: 'Assets', head: 'Cash and bank balances', amount: 13500000 },
    { section: 'Assets', head: 'Fixed deposits and investments', amount: 4500000 }, { section: 'Assets', head: 'Student fee receivables', amount: 2400000 },
    { section: 'Assets', head: 'Grant receivables', amount: 1600000 }, { section: 'Liabilities', head: 'Corpus and accumulated funds', amount: 89400000 },
    { section: 'Liabilities', head: 'Student caution and security deposits', amount: 2800000 }, { section: 'Liabilities', head: 'Unspent restricted grants', amount: 2700000 },
    { section: 'Liabilities', head: 'Statutory deductions payable', amount: 600000 }, { section: 'Liabilities', head: 'Trade payables', amount: 500000 },
  ],
  cashflowLines: [
    { activity: 'Operating activities · net cash generated', amount: 6200000, direction: 'Inflow' },
    { activity: 'Investing activities · equipment and infrastructure', amount: -3800000, direction: 'Outflow' },
    { activity: 'Financing activities · restricted grants received', amount: 1400000, direction: 'Inflow' },
  ],
  vendors: [
    { id: 'DEMO-VND-011', name: 'Engineering Lab Supplies', category: 'Laboratory equipment', contact: 'accounts@vendor.example', terms: 'Net 30', status: 'Active' },
    { id: 'DEMO-VND-014', name: 'Campus Utility Services', category: 'Utilities', contact: 'billing@utility.example', terms: 'Net 15', status: 'Active' },
    { id: 'DEMO-VND-021', name: 'Technical Books & Journals', category: 'Library and learning', contact: 'finance@books.example', terms: 'Net 30', status: 'Review' },
  ],
  journal: [
    { id: 'DEMO-JE-1221', date: '2026-12-08', account: 'Student fee receivables', reference: 'DEMO-RCP-26010801', debit: 36000, credit: 0 },
    { id: 'DEMO-JE-1222', date: '2026-12-08', account: 'Student fee collections', reference: 'DEMO-RCP-26010801', debit: 0, credit: 36000 },
    { id: 'DEMO-JE-1217', date: '2026-12-05', account: 'Student fee receivables', reference: 'DEMO-RCP-26010502', debit: 28000, credit: 0 },
    { id: 'DEMO-JE-1218', date: '2026-12-05', account: 'Student fee collections', reference: 'DEMO-RCP-26010502', debit: 0, credit: 28000 },
  ],
  compliance: [
    { id: 'DEMO-CMP-01', title: 'GST return preparation', period: 'Dec 2026', dueDate: '2027-01-11', owner: 'Finance office', status: 'In progress' },
    { id: 'DEMO-CMP-02', title: 'TDS payment and statement review', period: 'Dec 2026', dueDate: '2027-01-07', owner: 'Finance office', status: 'Pending' },
    { id: 'DEMO-CMP-03', title: 'Quarterly statutory reconciliation', period: 'Q3 2026–27', dueDate: '2027-01-20', owner: 'Finance office', status: 'Pending' },
  ],
  assets: [
    { id: 'DEMO-AST-301', name: 'CNC training machine', department: 'Mechanical Engineering', acquired: '2025-06-12', cost: 680000, condition: 'Operational', status: 'In service' },
    { id: 'DEMO-AST-318', name: 'Electronics test bench', department: 'Electronics Engineering', acquired: '2024-08-04', cost: 245000, condition: 'Operational', status: 'In service' },
    { id: 'DEMO-AST-332', name: 'Engineering workstation set', department: 'Computer Science', acquired: '2024-01-18', cost: 420000, condition: 'Review due', status: 'In service' },
  ],
  documents: [
    { id: 'DEMO-DOC-001', name: 'Fee collection procedure', category: 'Finance circular', date: '2026-11-18', status: 'Available' },
    { id: 'DEMO-DOC-002', name: 'Academic year 2026–27 fee schedule', category: 'Fee schedule', date: '2026-06-01', status: 'Available' },
    { id: 'DEMO-DOC-003', name: 'Vendor invoice review checklist', category: 'Accounts checklist', date: '2026-10-12', status: 'Available' },
  ],
  bankItems: [
    { id: 'DEMO-BNK-001', date: '2026-12-08', description: 'Student fee settlement batch', amount: 36000, reference: 'DEMO-UPI-7482', matched: true },
    { id: 'DEMO-BNK-002', date: '2026-12-06', description: 'Online collection settlement', amount: 24000, reference: 'DEMO-BANK-6619', matched: false },
    { id: 'DEMO-BNK-003', date: '2026-12-05', description: 'Student fee transfer', amount: 28000, reference: 'DEMO-NEFT-1826', matched: true },
  ],
  audit: [
    { id: 'AUD-001', date: '2026-12-08T10:15:00', action: 'Sample receipt recorded', detail: 'DEMO-RCP-26010801 · ₹36,000 · UPI' },
    { id: 'AUD-002', date: '2026-12-05T14:22:00', action: 'Sample receipt recorded', detail: 'DEMO-RCP-26010502 · ₹28,000 · Bank Transfer' },
    { id: 'AUD-003', date: '2026-12-03T11:08:00', action: 'Concession approved', detail: 'CON-26009 · Institutional scholarship' },
  ],
}

const nav = [
  ['dashboard', 'Finance overview', Activity], ['my-profile', 'Accountant profile', BriefcaseBusiness], ['student-accounts', 'Student accounts', GraduationCap],
  ['staff-accounts', 'Staff Accounts', Users], ['payslips', 'Payslips', FileText], ['salary-structure', 'Salary Structure', BadgeIndianRupee],
  ['payroll-register', 'Payroll Register', FileText], ['tax-salary-deductions', 'Tax & Salary Deductions', ShieldCheck],
  ['fee-collection', 'Fee collection', BadgeIndianRupee], ['pending-fees', 'Outstanding fees', Clock3],
  ['payment-receipts', 'Receipts', ReceiptText], ['student-ledger', 'Student ledger', BookOpen],
  ['fee-structures', 'Fee structures', Settings2], ['payment-plans', 'Instalment plans', CalendarDays],
  ['scholarships', 'Scholarships & concessions', HandCoins], ['refunds', 'Refunds & adjustments', ArrowDownToLine],
  ['expenses', 'Expenses & payables', Wallet], ['vendors', 'Vendor register', BriefcaseBusiness], ['staff-claims', 'Staff claims & advances', HandCoins], ['payroll', 'Payroll register', BadgeIndianRupee],
  ['budgets', 'Budgets & funds', Landmark], ['general-ledger', 'General ledger', BookOpen], ['trial-balance', 'Trial balance', FileCheck2],
  ['funds-grants', 'Grants & project funds', Landmark], ['utilization-certificates', 'Grant utilization certificates', FileCheck2],
  ['cashbook', 'Cash book', Banknote], ['investments', 'Fixed deposits', CircleDollarSign],
  ['reconciliation', 'Bank reconciliation', Banknote], ['tax-compliance', 'Tax & compliance', ShieldCheck],
  ['financial-statements', 'Financial statements', FileCheck2], ['income-expenditure', 'Income & expenditure', FileText], ['balance-sheet', 'Balance sheet', FileText], ['cash-flow', 'Cash flow statement', Activity], ['audit-findings', 'Audit observations', ClipboardCheck],
  ['asset-register', 'Fixed asset register', BriefcaseBusiness], ['fee-reports', 'Reports & audit', FileCheck2], ['documents', 'Finance documents', FileText],
]
const screenContent = Object.fromEntries(nav.map(([key, title]) => [key, title]))
Object.assign(screenContent, {
  fines: 'Student fines',
  'staff-bank-details': 'Staff Bank Details', payables: 'Payables', 'payroll-payments': 'Payroll Payments',
  'payment-history': 'Payment History', 'expense-categories': 'Expense Categories', approvals: 'Approvals',
})
const screenAliases = {
  'fee-collection': 'student-accounts', 'pending-fees': 'student-accounts', 'payment-receipts': 'student-accounts', fines: 'student-accounts',
  'student-ledger': 'student-accounts', 'fee-structures': 'student-accounts', 'payment-plans': 'student-accounts', payroll: 'staff-accounts',
  scholarships: 'student-accounts', refunds: 'student-accounts', 'staff-claims': 'staff-accounts', payslips: 'staff-accounts',
  'salary-structure': 'staff-accounts', 'payroll-register': 'staff-accounts', 'tax-salary-deductions': 'staff-accounts',
  'staff-bank-details': 'staff-accounts', payables: 'expenses', 'payroll-payments': 'expenses', 'payment-history': 'expenses',
  'expense-categories': 'expenses', approvals: 'expenses', vendors: 'expenses',
  'funds-grants': 'funds-grants', 'utilization-certificates': 'funds-grants', investments: 'cashbook',
  'income-expenditure': 'financial-statements', 'balance-sheet': 'financial-statements', 'cash-flow': 'financial-statements', 'audit-findings': 'fee-reports',
  budgets: 'expenses', 'general-ledger': 'expenses', 'trial-balance': 'expenses', 'asset-register': 'expenses', 'tax-compliance': 'tax-compliance', documents: 'fee-reports',
}
const workflowTabs = {
  'student-accounts': [['student-accounts', 'Accounts'], ['pending-fees', 'Outstanding'], ['fee-collection', 'Record payment'], ['payment-receipts', 'Receipts'], ['student-ledger', 'Student ledger'], ['fines', 'Fines'], ['fee-structures', 'Fee plans'], ['payment-plans', 'Instalments'], ['scholarships', 'Scholarships'], ['refunds', 'Refunds']],
  'staff-accounts': [['staff-accounts', 'Staff Accounts'], ['staff-bank-details', 'Staff Bank Details'], ['payroll', 'Payroll'], ['payslips', 'Payslips'], ['salary-structure', 'Salary Structure'], ['staff-claims', 'Advances & Reimbursements']],
  expenses: [['expenses', 'Expenses'], ['payables', 'Payables'], ['payroll-payments', 'Payroll Payments'], ['payment-history', 'Payment History'], ['expense-categories', 'Expense Categories'], ['approvals', 'Approvals']],
  'funds-grants': [['funds-grants', 'Fund register'], ['utilization-certificates', 'Utilization certificates']],
  cashbook: [['cashbook', 'Cash book'], ['investments', 'Fixed deposits']],
  'financial-statements': [['income-expenditure', 'Income & expenditure'], ['balance-sheet', 'Balance sheet'], ['cash-flow', 'Cash flow']],
  'fee-reports': [['fee-reports', 'MIS & audit trail'], ['audit-findings', 'Audit observations'], ['documents', 'Finance documents']],
}
const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value) || 0)
const payPeriodFinancialYear = month => {
  const parsed = new Date(`1 ${month}`)
  if (Number.isNaN(parsed.getTime())) return 'Unavailable'
  const start = parsed.getMonth() >= 3 ? parsed.getFullYear() : parsed.getFullYear() - 1
  return `${start}-${String(start + 1).slice(-2)}`
}
const payrollMonthLabel = month => {
  if (!/^\d{4}-\d{2}$/.test(String(month || ''))) return String(month || '')
  return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(new Date(`${month}-01T12:00:00`))
}
const financialYearForMonthInput = month => {
  if (!/^\d{4}-\d{2}$/.test(String(month || ''))) return ''
  const [year, monthNumber] = month.split('-').map(Number)
  const start = monthNumber >= 4 ? year : year - 1
  return `${start}–${String(start + 1).slice(-2)}`
}
const payrollComponentRows = row => [
  ['Basic Salary', row.basicSalary ?? row.basic],
  ['House Rent Allowance (HRA)', row.hra ?? row.houseRentAllowance],
  ['Dearness Allowance (DA)', row.da ?? row.dearnessAllowance],
  ['Other Allowances', row.otherAllowances],
  ['Gross Salary', row.gross],
  ['Provident Fund (PF)', row.pf ?? row.pfDeduction ?? row.providentFundDeduction],
  ['Professional Tax', row.professionalTax],
  ['TDS', row.tds ?? row.tdsDeduction],
  ['Other Deductions', row.otherDeductions],
  ['Total Deductions', row.deductions],
  ['Net Salary / Take-home Salary', row.net],
]
const payrollPdfText = value => String(value ?? '').normalize('NFKD').replace(/₹/g, 'INR ').replace(/[^\x20-\x7E]/g, '').replace(/([\\()])/g, '\\$1')
function payrollPayslipPdf(row) {
  const lines = [
    '0.06 0.53 0.50 rg 0 770 504 72 re f', '1 1 1 rg',
    `BT /F1 18 Tf 54 811 Td (${payrollPdfText('Pirnav Engineering College')}) Tj ET`,
    'BT /F1 12 Tf 54 789 Td (EMPLOYEE SALARY SLIP - PAYROLL SUMMARY) Tj ET', '0 0 0 rg',
    `BT /F1 10 Tf 54 744 Td (Employee: ${payrollPdfText(row.employee)}) Tj ET`,
    `BT /F1 10 Tf 54 725 Td (Employee ID: ${payrollPdfText(row.employeeId)}) Tj ET`,
    `BT /F1 10 Tf 54 706 Td (Department: ${payrollPdfText(row.department)}) Tj ET`,
    `BT /F1 10 Tf 54 687 Td (Designation: ${payrollPdfText(row.designation || 'Not provided in payroll data')}) Tj ET`,
    `BT /F1 10 Tf 54 668 Td (Payroll month: ${payrollPdfText(row.month)}     Financial year: ${payrollPdfText(payPeriodFinancialYear(row.month))}) Tj ET`,
    '0.91 0.94 0.97 rg 54 628 504 22 re f', '0 0 0 rg',
    'BT /F1 11 Tf 64 635 Td (PAYROLL AMOUNTS) Tj ET',
  ]
  let y = 610
  for (const [label, value] of payrollComponentRows(row)) {
    const displayed = value == null ? 'Not itemized in source record' : money(value)
    lines.push(`BT /F1 10 Tf 62 ${y} Td (${payrollPdfText(label)}) Tj ET`, `BT /F1 10 Tf 345 ${y} Td (${payrollPdfText(displayed)}) Tj ET`, `0.82 0.86 0.90 RG 54 ${y - 6} m 558 ${y - 6} l S`)
    y -= 24
  }
  lines.push(`BT /F1 9 Tf 54 95 Td (Status: ${payrollPdfText(row.status)}) Tj ET`, 'BT /F1 9 Tf 54 76 Td (Demonstration payroll data. Not an official salary record or payment.) Tj ET')
  const content = lines.join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 864] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${new TextEncoder().encode(content).length} >>\nstream\n${content}\nendstream`,
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (let index = 0; index < objects.length; index += 1) { offsets.push(new TextEncoder().encode(pdf).length); pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n` }
  const xrefOffset = new TextEncoder().encode(pdf).length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  return new Blob([pdf], { type: 'application/pdf' })
}
const dateText = value => { if (!value) return '—'; const date = new Date(`${value.slice(0, 10)}T00:00:00`); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date) }
const payrollPeriodKey = row => {
  const value = String(row.payrollMonth || '')
  if (/^\d{4}-\d{2}$/.test(value)) return value
  const date = new Date(`1 ${row.month || value}`)
  return Number.isNaN(date.getTime()) ? String(row.month || value).trim().toLowerCase() : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}
const todayKey = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
const accountingApiScreens = new Set(['payment-history', 'approvals', 'budgets', 'general-ledger', 'trial-balance', 'funds-grants', 'cashbook', 'investments', 'tax-compliance', 'income-expenditure', 'balance-sheet', 'cash-flow', 'audit-findings', 'asset-register'])
const feeApiScreens = new Set(['dashboard', 'student-accounts', 'fee-collection', 'pending-fees', 'payment-receipts', 'student-ledger', 'fines'])
const feeFinanceScreens = new Set(['expenses', 'payables', 'vendors', 'staff-claims', 'fee-reports'])
const demoId = (prefix, width = 8) => `${prefix}-${Date.now().toString().slice(-width)}`
const appendAudit = (audit, action, detail) => [{ id: demoId('AUD'), date: new Date().toISOString(), action, detail }, ...(Array.isArray(audit) ? audit : [])].slice(0, 200)
const safeGet = key => { try { return window.localStorage?.getItem(key) ?? null } catch { return null } }
const safeSet = (key, value) => { try { window.localStorage?.setItem(key, value); return true } catch { return false } }
const readData = () => {
  try {
    const parsed = JSON.parse(safeGet(STORAGE_KEY) || '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return initialData
    return Object.fromEntries(Object.entries(initialData).map(([key, seed]) => [key, Array.isArray(seed) ? (Array.isArray(parsed[key]) && parsed[key].every(row => row && typeof row === 'object' && !Array.isArray(row)) ? parsed[key] : seed) : seed]))
  } catch { return initialData }
}
const initials = value => String(value || '').split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()

function Field({ label, children, ...props }) { return <label className="acct-field" {...props}><span>{label}</span>{children}</label> }
function Metric({ label, value, icon: Icon, tone = 'teal', note }) { return <article className="acct-metric"><span className={`acct-metric__icon acct-tone--${tone}`}><Icon size={19} /></span><div><small>{label}</small><strong>{value}</strong>{note && <em>{note}</em>}</div></article> }
function paginatePanelTables(node) {
  if (Array.isArray(node)) return node.map(paginatePanelTables)
  if (!isValidElement(node)) return node
  if (node.type === 'div' && String(node.props.className || '').split(/\s+/).includes('acct-table-wrap')) {
    return <PaginatedTable className={node.props.className}>{node.props.children}</PaginatedTable>
  }
  if (node.type === 'table') return <PaginatedTable className="acct-table-wrap">{node}</PaginatedTable>
  if (typeof node.type === 'string' || node.type === Symbol.for('react.fragment')) {
    return cloneElement(node, undefined, Children.map(node.props.children, paginatePanelTables))
  }
  return node
}

function Panel({ title, subtitle, icon: Icon, action, children, className = '' }) { return <section className={`acct-panel ${className}`}><header className="acct-panel__head"><div className="acct-panel__title"><span className="acct-panel__icon"><Icon size={18} /></span><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>{action}</header>{paginatePanelTables(children)}</section> }

function StatementTable({ title, rows, total, signed = false, incomeExpenditure = false }) {
  return <section className={`acct-panel${incomeExpenditure ? ' acct-statement-table-card' : ''}`}><h3 className="acct-subheading">{title}</h3><PaginatedTable className={incomeExpenditure ? 'acct-table-wrap acct-statement-table-wrap' : undefined} countPlacement={incomeExpenditure ? 'below' : 'above'}><table className="acct-table"><thead><tr><th>Account head</th><th>Amount (₹)</th></tr></thead><tbody>{rows.map((row,index) => <tr key={`${row.head}-${index}`}><td>{row.head}</td><td>{signed && row.amount < 0 ? `( ${money(Math.abs(row.amount))} )` : money(row.amount)}</td></tr>)}</tbody><tfoot><tr><th>Total</th><th>{money(total)}</th></tr></tfoot></table></PaginatedTable></section>
}
function Empty({ children = 'No matching records.' }) { return <div className="acct-empty"><FileText size={22} /><span>{children}</span></div> }
function AccountingApiPanel({ screen, result, onDecide, onHistory, onCreate, query, onQuery }) {
  if (result.loading) return <Panel title="College accounting records" subtitle="Loading records from the accounting service" icon={BookOpen}><div className="acct-empty">Loading accounting data…</div></Panel>
  if (result.error) return <Panel title="College accounting records" subtitle="The accounting service could not provide this screen" icon={CircleAlert}><div className="acct-info-callout"><strong>Accounting data is unavailable</strong><span>{result.error}</span></div></Panel>
  const workflows = Array.isArray(result.workflows?.items) ? result.workflows.items : []
  const matches = row => !query?.trim() || JSON.stringify(row).toLowerCase().includes(query.trim().toLowerCase())
  const registerRows = (Array.isArray(result.register?.items) ? result.register.items : []).filter(matches)
  const report = result.report?.statement || {}
  const reportRows = screen === 'general-ledger'
    ? (Array.isArray(result.report?.items) ? result.report.items : []).filter(matches)
    : (Array.isArray(report.rows) ? report.rows : []).filter(matches)
  const title = {
    expenses: 'College expenses', payables: 'Payables', 'payment-history': 'Payment history', approvals: 'Accounting approvals',
    budgets: 'Approved budgets', 'general-ledger': 'General ledger', 'trial-balance': 'Trial balance', 'funds-grants': 'Accounting funds',
    cashbook: 'Cash and bank workflows', investments: 'Investments', 'tax-compliance': 'Tax and compliance workflows',
    'income-expenditure': 'Income & expenditure statement', 'balance-sheet': 'Balance sheet', 'cash-flow': 'Cash flow statement',
    'audit-findings': 'Audit observations', 'asset-register': 'Asset workflows',
  }[screen] || 'College accounting records'
  const kindForScreen = {
    expenses: ['Expense'], payables: ['Expense'], 'payment-history': ['Payment', 'Release', 'Transaction'],
    'tax-compliance': ['Tax', 'Transaction', 'Deadline'], cashbook: ['Bank', 'Deposit', 'Statement', 'Match', 'Unmatch', 'Reverse'],
    'asset-register': ['Asset', 'Disposal', 'Depreciation'],
  }[screen]
  const workflowRows = kindForScreen ? workflows.filter(item => kindForScreen.includes(item.entry?.kind) && matches(item)) : screen === 'approvals' ? workflows.filter(item => ['SUBMITTED', 'REVIEWED'].includes(item.state) && matches(item)) : []
  const approvalRows = screen === 'approvals' ? [
    ...workflowRows.map(item => ({ ...item, source: 'workflow' })),
    ...(Array.isArray(result.approvalRecords) ? result.approvalRecords.filter(matches) : []),
  ] : workflowRows
  const dateValue = value => value ? dateText(String(value).slice(0, 10)) : '—'
  const amountValue = value => Number.isFinite(Number(value)) ? money(Number(value)) : '—'
  const activeRows = screen === 'approvals' ? approvalRows : kindForScreen ? workflowRows : registerRows
  const isReport = ['general-ledger', 'trial-balance', 'income-expenditure', 'balance-sheet', 'cash-flow'].includes(screen)
  const createKind = ({ budgets: 'budget', 'funds-grants': 'fund', investments: 'investment', 'audit-findings': 'observation', 'general-ledger': 'journal' })[screen]
  const supportsSearch = ['expenses', 'payables', 'payment-history', 'approvals', 'audit-findings', 'asset-register'].includes(screen)
  return <Panel title={title} subtitle={`Live records from the college accounting service${result.period ? ` · ${result.period.code}` : ''}`} icon={isReport ? FileCheck2 : BookOpen} action={<div className="acct-inline-actions">{supportsSearch && <SearchBox value={query} onChange={onQuery} placeholder="Search accounting records" />}{createKind && <button type="button" className="acct-button acct-button--primary" onClick={() => onCreate(createKind)}><Plus size={16} /> Add {createKind}</button>}{screen === 'budgets' && <><button type="button" className="acct-button acct-button--secondary" onClick={() => onCreate('account')}>Add account</button><button type="button" className="acct-button acct-button--secondary" onClick={() => onCreate('period')}>Add period</button></>}</div>}>
    {isReport && !result.report && <div className="acct-info-callout"><strong>No approved accounting period is available</strong><span>Create and approve a period before requesting ledger reports.</span></div>}
    {isReport && result.report && <>
      {screen === 'income-expenditure' && <div className="acct-summary-strip"><span>Income<strong>{amountValue(report.income)}</strong></span><span>Expenditure<strong>{amountValue(report.expenditure)}</strong></span><span>Surplus<strong>{amountValue(report.surplus)}</strong></span></div>}
      {screen === 'balance-sheet' && <div className="acct-summary-strip"><span>Assets<strong>{amountValue(report.assets)}</strong></span><span>Liabilities<strong>{amountValue(report.liabilities)}</strong></span><span>Equity<strong>{amountValue(report.equity)}</strong></span><span>Accumulated result<strong>{amountValue(report.accumulatedResult)}</strong></span></div>}
      {screen === 'cash-flow' && <div className="acct-summary-strip"><span>Opening<strong>{amountValue(report.opening)}</strong></span><span>Operating<strong>{amountValue(report.operating)}</strong></span><span>Investing<strong>{amountValue(report.investing)}</strong></span><span>Financing<strong>{amountValue(report.financing)}</strong></span><span>Closing<strong>{amountValue(report.closing)}</strong></span></div>}
      <div className="acct-table-wrap"><table className="acct-table"><thead><tr>{screen === 'general-ledger' ? <><th>Journal</th><th>Date</th><th>Account</th><th>Description</th><th>Line</th><th>Debit</th><th>Credit</th></> : <><th>Account code</th><th>Account head</th><th>Category</th><th>Opening</th><th>Debit</th><th>Credit</th><th>Closing</th></>}</tr></thead><tbody>{reportRows.map((row, index) => screen === 'general-ledger' ? <tr key={`${row.journalId}-${row.lineNo}-${index}`}><td><strong>{row.code}</strong></td><td>{dateText(String(row.entryDate || '').slice(0, 10))}</td><td>{row.accountCode}</td><td>{row.description}</td><td>{row.lineNo}</td><td>{amountValue(row.debit)}</td><td>{amountValue(row.credit)}</td></tr> : <tr key={`${row.accountId || row.code || row.name}-${index}`}><td>{row.code || row.accountCode || '—'}</td><td><strong>{row.name || row.account || row.description || '—'}</strong></td><td>{row.category || row.flowClass || '—'}</td><td>{amountValue(row.opening)}</td><td>{amountValue(row.debit)}</td><td>{amountValue(row.credit)}</td><td>{amountValue(row.closing ?? (Number(row.opening || 0) + Number(row.debit || 0) - Number(row.credit || 0)))}</td></tr>)}</tbody></table>{!reportRows.length && <Empty>No posted accounting records are available for this period.</Empty>}</div>
    </>}
    {!isReport && <div className="acct-table-wrap"><table className="acct-table"><thead><tr>{screen === 'investments' ? <><th>Code</th><th>Institution</th><th>Instrument</th><th>Principal</th><th>Starts</th><th>Maturity</th><th>Status</th></> : screen === 'audit-findings' ? <><th>Code</th><th>Observation</th><th>Owner</th><th>Due date</th><th>Evidence</th><th>Status</th></> : screen === 'budgets' ? <><th>Code</th><th>Budget</th><th>Period</th><th>Fund</th><th>Account</th><th>Allocation</th><th>Utilized</th><th>Status</th></> : screen === 'funds-grants' ? <><th>Code</th><th>Fund</th><th>Description</th><th>Status</th><th>Created</th></> : screen === 'general-ledger' ? <><th>Journal</th><th>Date</th><th>Code</th><th>Description</th><th>Line</th><th>Debit</th><th>Credit</th></> : screen === 'trial-balance' ? <><th>Account code</th><th>Account</th><th>Category</th><th>Opening</th><th>Debit</th><th>Credit</th><th>Closing</th></> : <><th>Code</th><th>Record</th><th>Date</th><th>Amount</th><th>State</th><th>Action</th></>}</tr></thead><tbody>
      {screen === 'investments' && registerRows.map(row => <tr key={row.id}><td><strong>{row.code}</strong></td><td>{row.institution}</td><td>{row.instrument}</td><td>{amountValue(row.principal)}</td><td>{dateValue(row.startsOn)}</td><td>{dateValue(row.maturesOn)}</td><td><Status value={row.state} /></td></tr>)}
      {screen === 'audit-findings' && registerRows.map(row => <tr key={row.id}><td><strong>{row.code}</strong></td><td>{row.description}</td><td>{row.ownerId}</td><td>{dateValue(row.dueOn)}</td><td>{row.evidenceRef}</td><td><Status value={row.state} /></td></tr>)}
      {screen === 'budgets' && registerRows.map(row => <tr key={row.id}><td><strong>{row.code}</strong></td><td>{row.description}</td><td>{row.periodId}</td><td>{row.fundId}</td><td>{row.accountId}</td><td>{amountValue(row.allocation)}</td><td>{amountValue(row.utilized)}</td><td><Status value={row.state} /></td></tr>)}
      {screen === 'funds-grants' && registerRows.map(row => <tr key={row.id}><td><strong>{row.code}</strong></td><td>{row.description}</td><td>{row.currencyCode}</td><td><Status value={row.state} /></td><td>{dateValue(row.createdAt)}</td></tr>)}
      {screen === 'general-ledger' && registerRows.map((row, index) => <tr key={`${row.journalId}-${row.lineNo}-${index}`}><td><strong>{row.code}</strong></td><td>{dateValue(row.entryDate)}</td><td>{row.accountCode}</td><td>{row.description}</td><td>{row.lineNo}</td><td>{amountValue(row.debit)}</td><td>{amountValue(row.credit)}</td></tr>)}
      {screen === 'trial-balance' && reportRows.map(row => <tr key={row.accountId}><td><strong>{row.code}</strong></td><td>{row.name}</td><td>{row.category}</td><td>{amountValue(row.opening)}</td><td>{amountValue(row.debit)}</td><td>{amountValue(row.credit)}</td><td>{amountValue(row.closing)}</td></tr>)}
      {(kindForScreen || screen === 'approvals') && activeRows.map(item => <tr key={`${item.source || item.entry?.kind || 'accounting'}-${item.id}`}><td><strong>{item.entry?.code || item.code || item.id}</strong></td><td>{item.entry?.description || item.description || item.entry?.kind || item.kind}</td><td>{dateValue(item.entry?.date || item.createdAt)}</td><td>{amountValue(item.entry?.amount ?? item.allocation ?? item.principal)}</td><td><Status value={item.state} /></td><td>{item.source === 'record' && item.state === 'SUBMITTED' && <><button className="acct-inline-button" type="button" onClick={() => onDecide(item, 'APPROVE')}>Approve</button><button className="acct-danger-link" type="button" onClick={() => onDecide(item, 'REJECT')}>Reject</button></>}{item.source !== 'record' && item.state === 'SUBMITTED' && <button className="acct-inline-button" type="button" onClick={() => onDecide(item, 'REVIEW')}>Review</button>}{item.source !== 'record' && item.state === 'REVIEWED' && <><button className="acct-inline-button" type="button" onClick={() => onDecide(item, 'APPROVE')}>Approve</button><button className="acct-danger-link" type="button" onClick={() => onDecide(item, 'REJECT')}>Reject</button></>}<button className="acct-text-link" type="button" onClick={() => onHistory(item.id)}>History</button></td></tr>)}
      </tbody></table>{!activeRows.length && !isReport && <Empty>No accounting records are available.</Empty>}</div>}
    <p className="acct-form-footnote">Records and balances above are returned by the authenticated accounting API for this college.</p>
  </Panel>
}
function Modal({ title, children, onClose, showCloseButton = true, className = '' }) { return <div className="acct-modal-scrim" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}><section className={`acct-modal ${className}`} role="dialog" aria-modal="true" aria-label={title}><header><h2>{title}</h2>{showCloseButton && <button type="button" className="acct-icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button>}</header>{children}</section></div> }

export default function AccountantWorkspace({ screen: requestedScreen = 'dashboard', employee = {} }) {
  const navigate = useNavigate()
  const [screen, setScreen] = useState(requestedScreen === 'financial-statements' ? 'income-expenditure' : requestedScreen)
  const accountingApiScreen = accountingApiScreens.has(screen)
  const [data, setData] = useState(readData)
  const [accountingApiState, setAccountingApiState] = useState({ loading: false, error: '', register: null, report: null, workflows: null, period: null })
  const [accountingRefresh, setAccountingRefresh] = useState(0)
  const [feeApiState, setFeeApiState] = useState({ loading: false, error: '', dashboard: null, pending: [], history: [], fines: [] })
  const [feeFinanceState, setFeeFinanceState] = useState({ loading: false, error: '', vendors: [], expenses: [], staffRequests: [], audit: [], documents: [] })
  const [query, setQuery] = useState('')
  const [studentId, setStudentId] = useState(() => { try { return sessionStorage.getItem(`${STORAGE_KEY}:selected-student`) || data.students[0]?.id || '' } catch { return data.students[0]?.id || '' } })
  const [period, setPeriod] = useState('2026–27')
  const [payrollMonth, setPayrollMonth] = useState('Nov 2026')
  const [financialYear, setFinancialYear] = useState('2026–27')
  const [modal, setModal] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState('All')
  const [form, setForm] = useState({})
  const [staffFormError, setStaffFormError] = useState('')
  const [staffPickerOpen, setStaffPickerOpen] = useState(false)
  const [staffPickerQuery, setStaffPickerQuery] = useState('')
  const staffPickerRef = useRef(null)
  const [receiptView, setReceiptView] = useState(null)
  const [selectedPayrollSlip, setSelectedPayrollSlip] = useState(null)
  const [payrollSlipMode, setPayrollSlipMode] = useState('view')
  const [profile, setProfile] = useState(() => {
    try { return { name: employee.name || 'Accountant', email: employee.email || '', phone: '', designation: employee.designation || 'Accountant', department: employee.department || 'Accounts & Finance', employeeId: employee.employeeId || 'Not assigned', ...(JSON.parse(safeGet(`${STORAGE_KEY}:profile`) || '{}')) } } catch { return { name: employee.name || 'Accountant', email: employee.email || '', phone: '', designation: employee.designation || 'Accountant', department: employee.department || 'Accounts & Finance', employeeId: employee.employeeId || 'Not assigned' } }
  })
  const [profileForm, setProfileForm] = useState({})
  const [saved, setSaved] = useState(() => Boolean(safeGet(STORAGE_KEY)))
  const persist = next => { setData(next); setSaved(safeSet(STORAGE_KEY, JSON.stringify(next))); if (!safeGet(STORAGE_KEY)) setNotice('Changes are active for this session; browser storage is unavailable.') }
  const isStaffSection = useStaffFinanceMode() === 'staff'
  const title = screen === 'dashboard' && isStaffSection ? 'Staff finance overview' : screenContent[screen] || 'Finance overview'
  const workflow = workflowTabs[screenAliases[screen] || screen]
  const usesFinancialYear = ['expenses', 'payables', 'payroll-payments', 'payment-history', 'expense-categories', 'approvals', 'vendors', 'staff-claims', 'budgets', 'general-ledger', 'trial-balance', 'funds-grants', 'utilization-certificates', 'cashbook', 'investments', 'reconciliation', 'tax-compliance', 'financial-statements', 'income-expenditure', 'balance-sheet', 'cash-flow', 'audit-findings', 'asset-register'].includes(screen)
  const selectedStudent = data.students.find(student => student.id === studentId) || data.students[0]
  const students = useMemo(() => data.students.filter(student => `${student.name} ${student.id} ${student.program}`.toLowerCase().includes(query.toLowerCase())), [data.students, query])
  const outstanding = data.students.reduce((sum, student) => sum + Math.max(0, student.billed - student.paid), 0)
  const trialBalanceRows = useMemo(() => {
    const accounts = new Map()
    for (const entry of data.journal) {
      const balance = accounts.get(entry.account) || { account: entry.account, debit: 0, credit: 0 }
      balance.debit += Number(entry.debit) || 0
      balance.credit += Number(entry.credit) || 0
      accounts.set(entry.account, balance)
    }
    return [...accounts.values()].map(row => ({ ...row, debitBalance: Math.max(0, row.debit - row.credit), creditBalance: Math.max(0, row.credit - row.debit) }))
  }, [data.journal])
  const collectionTotal = Math.max(0, data.receipts.reduce((sum, receipt) => sum + Number(receipt.amount), 0) - data.refunds.filter(refund => refund.status === 'Approved').reduce((sum, refund) => sum + Number(refund.amount), 0))
  const openExpenses = data.expenses.filter(expense => expense.status !== 'Paid').reduce((sum, expense) => sum + Number(expense.amount), 0)
  const payrollByPeriod = new Map()
  for (const row of [...data.payroll, ...(data.salaryRecords || [])]) payrollByPeriod.set(`${row.employeeId}::${payrollPeriodKey(row)}`, row)
  const payrollRecords = [...payrollByPeriod.values()]
  const staffPayroll = payrollRecords.filter(row => row.month === payrollMonth)
  const monthlyPayrollRows = staffPayroll
  const bankRowsByEmployee = new Map()
  for (const row of payrollRecords) if (row.bankAccountNumber) bankRowsByEmployee.set(row.employeeId, row)
  for (const row of data.staffDirectory || []) if (row.bankAccountNumber) bankRowsByEmployee.set(row.employeeId, row)
  const staffBankRows = [...bankRowsByEmployee.values()]
  const staffDirectoryRows = (data.staffDirectory || []).filter(row => !staffPayroll.some(payrollRow => payrollRow.employeeId === row.employeeId)).map(row => {
    const hasSalaryDetails = row.grossSalary != null || row.basicSalary != null
    const gross = hasSalaryDetails ? Number(row.grossSalary ?? (Number(row.basicSalary || 0) + Number(row.allowances || 0))) : null
    const deductions = hasSalaryDetails ? Number(row.totalDeductions ?? row.deductions ?? 0) : null
    return { ...row, gross, deductions, net: hasSalaryDetails ? Number(row.netSalary ?? gross - deductions) : null }
  })
  const filteredStaffPayroll = [...staffPayroll, ...staffDirectoryRows].filter(row => `${row.employee} ${row.employeeId} ${row.department}`.toLowerCase().includes(query.trim().toLowerCase()))
  const payrollMonthOptions = [...new Set(['Nov 2026', 'Oct 2026', 'Sep 2026', ...data.payroll.map(row => row.month), ...(data.salaryRecords || []).map(row => row.month)])]
    .sort((left, right) => new Date(`1 ${right}`).getTime() - new Date(`1 ${left}`).getTime())
  const filteredPayrollRecords = payrollRecords.filter(row => `${row.employee} ${row.employeeId} ${row.department}`.toLowerCase().includes(query.trim().toLowerCase()))
  const filteredPayrollPayments = payrollRecords.filter(row => `${row.employee} ${row.employeeId} ${row.department} ${row.month}`.toLowerCase().includes(query.trim().toLowerCase()))
  const releasedPayrollRecords = payrollRecords.filter(row => row.status === 'Paid' && row.month === payrollMonth && `${row.employee} ${row.employeeId} ${row.department}`.toLowerCase().includes(query.trim().toLowerCase()))
  const openPayables = data.expenses.filter(row => row.status !== 'Paid').filter(row => `${row.id} ${row.payee} ${row.category}`.toLowerCase().includes(query.trim().toLowerCase()))
  const payrollApprovalRows = payrollRecords.filter(row => ['Pending review', 'Pending', 'Locally recorded', 'On Hold'].includes(row.status))
  const paymentHistoryRows = [
    ...payrollRecords.filter(row => row.status === 'Paid').map(row => ({ id: row.id, kind: 'Payroll', payee: row.employee, reference: row.employeeId, date: row.paymentDate, amount: row.net, status: row.status })),
    ...data.expenses.filter(row => row.status === 'Paid').map(row => ({ id: row.id, kind: 'Expense', payee: row.payee, reference: row.reference, date: row.paymentDate, amount: row.amount, status: row.status })),
    ...data.cashbook.filter(row => row.type === 'Payment').map(row => ({ id: row.id, kind: 'Cash book payment', payee: row.head, reference: row.reference, date: row.date, amount: row.amount, status: 'Recorded' })),
  ].filter(row => `${row.id} ${row.kind} ${row.payee} ${row.reference}`.toLowerCase().includes(query.trim().toLowerCase()))
  const staffGrossPayroll = staffPayroll.reduce((sum, row) => sum + Number(row.gross || 0), 0)
  const staffDeductions = staffPayroll.reduce((sum, row) => sum + Number(row.deductions || 0), 0)
  const staffNetPayroll = staffPayroll.reduce((sum, row) => sum + Number(row.net || 0), 0)
  const unsettledStaffClaims = data.staffClaims.filter(row => !['Settled', 'Declined'].includes(row.status))
  const unsettledStaffClaimTotal = unsettledStaffClaims.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const totalIncome = data.incomeLines.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const totalExpenses = data.expenditureLines.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const totalStaff = new Set(data.payroll.map(row => row.employeeId)).size
  const feeMonths = useMemo(() => {
    const yearStart = Number(period.slice(0, 4))
    return Array.from({ length: 12 }, (_, index) => {
      const date = new Date(yearStart, 3 + index, 1)
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      const collected = data.receipts.filter(row => row.date?.slice(0, 7) === key).reduce((sum, row) => sum + Number(row.amount || 0), 0)
      const pending = data.students.filter(student => student.dueDate?.slice(0, 7) === key).reduce((sum, student) => sum + Math.max(0, Number(student.billed || 0) - Number(student.paid || 0)), 0)
      return { label: new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(date), collected, pending }
    })
  }, [data.receipts, data.students, period])
  const grantAvailable = grant => Number(grant.opening || 0) + Number(grant.received || 0) + Number(grant.interest || 0) - Number(grant.interestReturned || 0) - Number(grant.spent || 0)
  const cashReceipts = data.cashbook.filter(row => row.type === 'Receipt').reduce((sum, row) => sum + Number(row.amount), 0)
  const cashPayments = data.cashbook.filter(row => row.type === 'Payment').reduce((sum, row) => sum + Number(row.amount), 0)
  const cashClosing = 145000 + cashReceipts - cashPayments
  const studentFor = id => data.students.find(student => student.id === id)
  const dueFor = student => Math.max(0, student.billed - student.paid)
  const filteredReceipts = data.receipts.filter(receipt => `${receipt.id} ${receipt.studentId} ${receipt.method}`.toLowerCase().includes(query.toLowerCase()))
  const filteredExpenses = data.expenses.filter(expense => `${expense.id} ${expense.payee} ${expense.category}`.toLowerCase().includes(query.toLowerCase()))
  const closeModal = () => { setModal(''); setForm({}); setStaffFormError(''); setStaffPickerOpen(false); setStaffPickerQuery('') }
  const openAddStaff = () => {
    setStaffFormError('')
    setStaffPickerOpen(false)
    setStaffPickerQuery('')
    setForm({ employeeId: '', accountType: 'Savings', bankAccountNumber: '', confirmAccountNumber: '' })
    setModal('add-staff')
  }
  const staffCandidates = [...data.payroll, ...(data.salaryRecords || []), ...(data.staffDirectory || [])].reduce((staff, row) => {
    if (!staff.some(item => String(item.employeeId).toLowerCase() === String(row.employeeId).toLowerCase())) staff.push(row)
    return staff
  }, [])
  const chooseBankAccountHolder = staff => {
    const employeeId = String(staff.employeeId)
    const bank = (data.staffDirectory || []).find(row => String(row.employeeId) === employeeId) || payrollRecords.find(row => String(row.employeeId) === employeeId)
    setForm({
      employeeId, bankAccountHolderName: staff.employee,
      bankName: bank?.bankName || '', branchName: bank?.branchName || '',
      bankAccountNumber: bank?.bankAccountNumber || '', confirmAccountNumber: bank?.bankAccountNumber || '',
      ifscCode: bank?.ifscCode || '', accountType: bank?.accountType || 'Savings',
      bankBranchAddress: bank?.bankBranchAddress || '',
    })
    setStaffPickerQuery('')
    setStaffPickerOpen(false)
  }
  const openAddSalaryRecord = () => {
    const firstEmployee = staffCandidates[0]
    const now = new Date()
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    setForm({ employeeId: firstEmployee?.employeeId || '', employeeName: firstEmployee?.employee || '', department: firstEmployee?.department || '', designation: firstEmployee?.designation || '', payrollMonth: month, basicSalary: '', hra: '0', da: '0', otherAllowances: '0', pf: '0', professionalTax: '0', tds: '0', otherDeductions: '0' })
    setModal('add-salary-record')
  }
  const saveSalaryRecord = event => {
    event.preventDefault()
    const duplicatePayroll = data.payroll.some(row => row.employeeId === form.employeeId && row.month === payrollMonthLabel(form.payrollMonth))
    const duplicateLocal = (data.salaryRecords || []).some(row => row.employeeId === form.employeeId && row.payrollMonth === form.payrollMonth)
    if (duplicatePayroll || duplicateLocal) {
      setNotice(`A salary record already exists for this employee in ${payrollMonthLabel(form.payrollMonth)}.`)
      return
    }
    const selected = staffCandidates.find(row => row.employeeId === form.employeeId)
    if (!selected) { setNotice('Select an employee from the existing staff directory.'); return }
    const grossSalary = Number(form.basicSalary) + Number(form.hra || 0) + Number(form.da || 0) + Number(form.otherAllowances || 0)
    const totalDeductions = Number(form.pf || 0) + Number(form.professionalTax || 0) + Number(form.tds || 0) + Number(form.otherDeductions || 0)
    const salaryRecord = {
      id: `SALARY-${Date.now()}`, employeeId: selected.employeeId, employee: selected.employee,
      department: selected.department, designation: selected.designation || '', payrollMonth: form.payrollMonth,
      month: payrollMonthLabel(form.payrollMonth), financialYear: financialYearForMonthInput(form.payrollMonth),
      basicSalary: Number(form.basicSalary), hra: Number(form.hra || 0), da: Number(form.da || 0),
      otherAllowances: Number(form.otherAllowances || 0), gross: grossSalary,
      pf: Number(form.pf || 0), professionalTax: Number(form.professionalTax || 0), tds: Number(form.tds || 0),
      otherDeductions: Number(form.otherDeductions || 0), deductions: totalDeductions, net: grossSalary - totalDeductions,
      employmentStatus: selected.employmentStatus || 'Active', status: 'Locally recorded',
    }
    persist({ ...data, salaryRecords: [...(data.salaryRecords || []), salaryRecord] })
    setPayrollMonth(salaryRecord.month)
    setModal('')
    setForm({})
    setNotice(`Salary record saved locally for ${salaryRecord.employee} · ${salaryRecord.month}.`)
  }
  const saveStaff = event => {
    event.preventDefault()
    setStaffFormError('')
    const employeeId = String(form.employeeId || '').trim()
    const selected = staffCandidates.find(row => String(row.employeeId || '').trim() === employeeId)
    if (!selected) { setStaffFormError('Select an existing staff member before adding bank details.'); return }
    const requiredValues = [form.bankAccountHolderName, form.bankName, form.branchName, form.bankAccountNumber, form.confirmAccountNumber, form.ifscCode, form.accountType, form.bankBranchAddress]
    if (requiredValues.some(value => !String(value || '').trim())) { setStaffFormError('Complete all required bank account fields.'); return }
    const bankAccountNumber = String(form.bankAccountNumber || '').trim()
    const confirmAccountNumber = String(form.confirmAccountNumber || '').trim()
    const ifscCode = String(form.ifscCode || '').trim().toUpperCase()
    if (!/^\d{9,18}$/.test(bankAccountNumber)) { setStaffFormError('Enter a valid bank account number containing 9 to 18 digits.'); return }
    if (bankAccountNumber !== confirmAccountNumber) { setStaffFormError('Account Number and Confirm Account Number must match.'); return }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)) { setStaffFormError('Enter a valid 11-character IFSC code.'); return }
    const directory = data.staffDirectory || []
    const existingIndex = directory.findIndex(row => String(row.employeeId || '').trim() === employeeId)
    const existingRecord = existingIndex >= 0 ? directory[existingIndex] : null
    const bankDetails = {
      bankAccountHolderName: String(form.bankAccountHolderName).trim(), bankName: String(form.bankName).trim(),
      branchName: String(form.branchName).trim(), bankAccountNumber, ifscCode, accountType: form.accountType,
      bankBranchAddress: String(form.bankBranchAddress).trim(),
    }
    const staffRecord = {
      ...(existingRecord || {}), id: existingRecord?.id || selected.id,
      employee: existingRecord?.employee || selected.employee, employeeId,
      department: existingRecord?.department || selected.department || '',
      designation: existingRecord?.designation || selected.designation || '', ...bankDetails,
    }
    if (existingIndex >= 0) {
      persist({ ...data, staffDirectory: directory.map((row, index) => index === existingIndex ? staffRecord : row) })
    } else {
      const matchingPayroll = data.payroll.some(row => String(row.employeeId || '').trim() === employeeId)
      const matchingSalary = (data.salaryRecords || []).some(row => String(row.employeeId || '').trim() === employeeId)
      if (!matchingPayroll && !matchingSalary) { setStaffFormError('The selected staff member is no longer available.'); return }
      persist({
        ...data,
        payroll: matchingPayroll ? data.payroll.map(row => String(row.employeeId || '').trim() === employeeId ? { ...row, ...bankDetails } : row) : data.payroll,
        salaryRecords: matchingSalary ? (data.salaryRecords || []).map(row => String(row.employeeId || '').trim() === employeeId ? { ...row, ...bankDetails } : row) : data.salaryRecords,
      })
    }
    setModal('')
    setForm({})
    setNotice(`Bank details saved locally for ${selected.employee} (${employeeId}).`)
  }
  const openPayrollSlip = (row, mode = 'view') => { setSelectedPayrollSlip(row); setPayrollSlipMode(mode); setModal('payroll-slip') }
  const downloadPayrollSlip = row => {
    try { downloadFile(payrollPayslipPdf(row), `payslip-${row.employeeId}-${row.month.replace(/\s+/g, '-')}.pdf`, 'application/pdf') }
    catch { setNotice(`The payslip PDF for ${row.employee} could not be prepared.`) }
  }
  useEffect(() => {
    if (!modal) return undefined
    const onKeyDown = event => { if (event.key === 'Escape') { if (staffPickerOpen) setStaffPickerOpen(false); else closeModal() } }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modal, staffPickerOpen])
  useEffect(() => {
    if (!staffPickerOpen) return undefined
    const closeOnOutsideClick = event => { if (!staffPickerRef.current?.contains(event.target)) setStaffPickerOpen(false) }
    document.addEventListener('mousedown', closeOnOutsideClick)
    return () => document.removeEventListener('mousedown', closeOnOutsideClick)
  }, [staffPickerOpen])
  useEffect(() => setScreen(requestedScreen === 'financial-statements' ? 'income-expenditure' : requestedScreen), [requestedScreen])
  useEffect(() => {
    if (!feeApiScreens.has(screen)) return undefined
    let current = true
    const load = async () => {
      setFeeApiState(previous => ({ ...previous, loading: true, error: '' }))
      try {
        const state = { loading: false, error: '', dashboard: null, pending: [], history: [], fines: [], loaded: true }
        if (screen === 'dashboard') state.dashboard = await feeCollectionApi.dashboard({})
        if (['student-accounts', 'fee-collection', 'pending-fees', 'student-ledger'].includes(screen)) state.pending = await feeCollectionApi.allPending({})
        if (['payment-receipts', 'student-ledger'].includes(screen)) state.history = await feeCollectionApi.allHistory({})
        if (screen === 'fines') state.fines = await feeCollectionApi.allFines({})
        if (current) setFeeApiState(state)
      } catch (error) {
        if (current) setFeeApiState({ loading: false, error: error?.message || 'Unable to load fee collection data.', dashboard: null, pending: [], history: [], fines: [], loaded: false })
      }
    }
    load()
    return () => { current = false }
  }, [screen, accountingRefresh])
  useEffect(() => {
    if (!feeFinanceScreens.has(screen)) return undefined
    let current = true
    const load = async () => {
      setFeeFinanceState(previous => ({ ...previous, loading: true, error: '' }))
      try {
        const result = { loading: false, error: '', vendors: [], expenses: [], staffRequests: [], audit: [], documents: [], loaded: true }
        if (screen === 'vendors') result.vendors = await accountantApi.financeVendors({})
        if (['expenses', 'payables'].includes(screen)) {
          [result.expenses, result.vendors] = await Promise.all([accountantApi.expenseRequests({}), accountantApi.financeVendors({})])
        }
        if (screen === 'staff-claims') result.staffRequests = await accountantApi.staffFinanceRequests({})
        if (screen === 'fee-reports') {
          [result.audit, result.documents] = await Promise.all([feeFinanceApi.allRequestAudit({}), feeFinanceApi.allDocumentReferences({})])
        }
        if (current) setFeeFinanceState(result)
      } catch (error) {
        if (current) setFeeFinanceState({ loading: false, error: error?.message || 'Unable to load fee finance records.', vendors: [], expenses: [], staffRequests: [], audit: [], documents: [], loaded: false })
      }
    }
    load()
    return () => { current = false }
  }, [screen, accountingRefresh])
  useEffect(() => {
    if (!accountingApiScreens.has(screen)) return undefined
    let current = true
    const load = async () => {
      setAccountingApiState({ loading: true, error: '', register: null, report: null, workflows: null, period: null })
      try {
        const state = { loading: false, error: '', register: null, report: null, workflows: null, period: null }
        const registerScreens = {
          budgets: 'budgets', 'funds-grants': 'funds', investments: 'investments', 'audit-findings': 'observations',
        }
        if (registerScreens[screen]) state.register = await feeAccountingApi.getRegister(registerScreens[screen])
        if (screen === 'budgets') state.references = await Promise.all(['periods', 'funds', 'accounts'].map(register => feeAccountingApi.getRegister(register)))
        if (['expenses', 'payables', 'payment-history', 'approvals', 'tax-compliance', 'cashbook', 'asset-register'].includes(screen)) {
          state.workflows = await feeAccountingApi.getWorkflows()
        }
        if (screen === 'approvals') {
          const registers = await Promise.all(['periods', 'accounts', 'funds', 'budgets', 'journals', 'investments', 'observations'].map(register => feeAccountingApi.getRegister(register)))
          state.approvalRecords = registers.flatMap((payload, index) => (payload?.items || []).filter(record => record.state === 'SUBMITTED').map(record => ({ ...record, kind: ['periods', 'accounts', 'funds', 'budgets', 'journals', 'investments', 'observations'][index], source: 'record' })))
        }
        if (['general-ledger', 'trial-balance', 'income-expenditure', 'balance-sheet', 'cash-flow'].includes(screen)) {
          const periodsResult = await feeAccountingApi.getRegister('periods')
          const periods = Array.isArray(periodsResult?.items) ? periodsResult.items : []
          const yearStart = String(financialYear).slice(0, 4)
          const matching = periods.find(row => ['APPROVED', 'CLOSED'].includes(String(row.state).toUpperCase()) && String(row.startsOn || '').startsWith(yearStart))
            || periods.find(row => ['APPROVED', 'CLOSED'].includes(String(row.state).toUpperCase()))
          state.period = matching || null
          if (matching) {
            state.report = screen === 'general-ledger'
              ? await feeAccountingApi.getReport('general-ledger', { periodId: matching.id, page: 1, pageSize: 100 })
              : await feeAccountingApi.getReport(screen, { periodId: matching.id })
          }
        }
        if (current) setAccountingApiState(state)
      } catch (error) {
        if (current) setAccountingApiState({ loading: false, error: error?.message || 'Unable to load accounting data. Check your access and the API connection.', register: null, report: null, workflows: null, period: null })
      }
    }
    load()
    return () => { current = false }
  }, [screen, financialYear, accountingRefresh])

  const decideAccountingWorkflow = async (item, action) => {
    try {
      if (item.source === 'record') await feeAccountingApi.decideRecord(item.id, { version: item.version, action, note: `Accountant decision: ${action.toLowerCase()}.` })
      else await feeAccountingApi.updateWorkflow({ id: item.id, revision: item.revision, action })
      setNotice(action === 'REVIEW' ? 'Accounting workflow sent for review.' : `Accounting record ${action.toLowerCase()}d.`)
      setAccountingRefresh(value => value + 1)
    } catch (error) { setNotice(error?.message || 'The accounting workflow could not be updated.') }
  }
  const showAccountingHistory = async id => {
    try {
      const history = await feeAccountingApi.getHistory(id)
      setNotice(`Loaded ${history.length} accounting history event${history.length === 1 ? '' : 's'} for record ${id}.`)
    } catch (error) { setNotice(error?.message || 'Record history could not be loaded.') }
  }
  const openAccountingCreate = kind => {
    setForm({ accountingKind: kind, startsOn: todayKey(), entryDate: todayKey(), dueOn: todayKey(), instrument: 'FIXED_DEPOSIT' })
    setModal('accounting-record')
  }
  const saveAccountingRecord = async event => {
    event.preventDefault()
    const code = String(form.code || '').trim()
    const description = String(form.description || '').trim()
    try {
      const common = { Code: code, Description: description }
      if (form.accountingKind === 'fund') await feeAccountingApi.createFund(common)
      else if (form.accountingKind === 'account') await feeAccountingApi.createAccount({ ...common, Category: form.category || 'EXPENSE', IsCash: Boolean(form.isCash) })
      else if (form.accountingKind === 'period') await feeAccountingApi.createPeriod({ ...common, StartsOn: form.startsOn, EndsOn: form.endsOn })
      else if (form.accountingKind === 'budget') await feeAccountingApi.createBudget({ ...common, PeriodId: Number(form.periodId), FundId: Number(form.fundId), AccountId: Number(form.accountId), Allocation: Number(form.allocation) })
      else if (form.accountingKind === 'investment') await feeAccountingApi.createInvestment({ ...common, Institution: String(form.institution || '').trim(), Instrument: form.instrument || 'FIXED_DEPOSIT', Principal: Number(form.principal), StartsOn: form.startsOn, MaturesOn: form.maturesOn || null })
      else if (form.accountingKind === 'observation') await feeAccountingApi.createObservation({ ...common, OwnerId: Number(form.ownerId), DueOn: form.dueOn, EvidenceRef: String(form.evidenceRef || '').trim() })
      else if (form.accountingKind === 'journal') {
        const amount = Number(form.amount)
        await feeAccountingApi.createJournal({ ...common, PeriodId: Number(form.periodId), EntryDate: form.entryDate, Lines: [
          { AccountId: Number(form.debitAccountId), Debit: amount, Credit: 0, FlowClass: form.flowClass || 'OPERATING' },
          { AccountId: Number(form.creditAccountId), Debit: 0, Credit: amount, FlowClass: form.flowClass || 'OPERATING' },
        ] })
      }
      setModal('')
      setForm({})
      setNotice('Accounting record submitted to the college accounting service.')
      setAccountingRefresh(value => value + 1)
    } catch (error) { setNotice(error?.message || 'The accounting record could not be saved.') }
  }

  const addReceipt = async event => {
    event.preventDefault()
    if (feeApiScreens.has(screen)) {
      const row = feeApiState.pending.find(item => String(item.studentFeeId) === String(form.studentFeeId))
      const amount = Number(form.amount)
      if (!row || !Number.isFinite(amount) || amount <= 0 || amount > Number(row.balanceAmount)) { setNotice('Choose an outstanding fee and enter an amount within its current balance.'); return }
      try {
        const payment = await feeCollectionApi.collect({ StudentFeeId: Number(row.studentFeeId), FeeAmount: amount, FineAmount: Number(form.fineAmount || 0), FineId: form.fineId ? Number(form.fineId) : null, PaymentMode: form.method || 'UPI', TransactionReference: form.reference || null, PaymentDate: form.date || todayKey() })
        const receipt = await feeCollectionApi.paymentReceipt(payment.paymentId)
        setReceiptView(receipt); setModal('receipt'); setForm({}); setNotice(`Payment recorded. Receipt ${receipt.receiptNumber} is ready.`); setAccountingRefresh(value => value + 1)
      } catch (error) { setNotice(error?.message || 'Payment could not be recorded.') }
      return
    }
    const student = studentFor(form.studentId || studentId)
    const amount = Number(form.amount)
    if (!student || !Number.isFinite(amount) || amount <= 0 || amount > dueFor(student)) { setNotice('Enter an amount within the selected student’s outstanding balance.'); return }
    const id = demoId('DEMO-RCP')
    const receipt = { id, studentId: student.id, amount, method: form.method, date: form.date || new Date().toISOString().slice(0, 10), reference: form.reference || '—', status: 'Recorded' }
    const journalId = demoId('DEMO-JE')
    const next = { ...data, students: data.students.map(row => row.id === student.id ? { ...row, paid: row.paid + amount } : row), receipts: [receipt, ...data.receipts], journal: [{ id: `${journalId}-DR`, date: receipt.date, account: `${form.method} clearing`, reference: id, debit: amount, credit: 0 }, { id: `${journalId}-CR`, date: receipt.date, account: 'Student fee receivables', reference: id, debit: 0, credit: amount }, ...data.journal], audit: appendAudit(data.audit, 'Demo receipt recorded', `${id} · ${money(amount)} · ${form.method}`) }
    persist(next); setStudentId(student.id); setReceiptView(receipt); setModal('receipt'); setNotice('Demo payment recorded locally. No payment was processed.');
  }
  const addExpense = event => {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!form.payee?.trim() || !Number.isFinite(amount) || amount <= 0) return
    if (feeFinanceScreens.has(screen)) {
      accountantApi.createExpenseRequest({ category: form.category || 'General', description: form.description || form.payee, amount, vendorId: form.vendorId ? Number(form.vendorId) : undefined, supportingDocuments: form.reference ? [{ label: 'Invoice reference', referenceCode: form.reference }] : [] })
        .then(() => { closeModal(); setNotice('Expense request submitted.'); setAccountingRefresh(value => value + 1) })
        .catch(error => setNotice(error?.message || 'Expense request could not be submitted.'))
      return
    }
    const expense = { id: demoId('DEMO-VCH', 5), payee: form.payee.trim(), category: form.category || 'Other', amount, dueDate: form.dueDate || '', status: 'Pending approval', reference: form.reference || '—' }
    persist({ ...data, expenses: [expense, ...data.expenses], audit: appendAudit(data.audit, data.vendors.some(vendor => vendor.name === expense.payee) ? 'Vendor bill recorded' : 'College expense added', `${expense.id} · ${money(amount)} · ${expense.payee}`) }); closeModal(); setNotice('Demo voucher saved in this browser.')
  }
  const addGrant = event => {
    event.preventDefault()
    const sanctioned = Number(form.sanctioned)
    if (!form.scheme?.trim() || !Number.isFinite(sanctioned) || sanctioned <= 0) return
    const grant = { id: demoId('DEMO-GRT'), source: form.source || 'Institutional', scheme: form.scheme.trim(), sanction: form.sanction?.trim() || 'Pending sanction reference', sanctioned, received: Number(form.received) || 0, opening: 0, spent: 0, interest: 0, interestReturned: 0, advances: 0, ucDue: form.ucDue || '', ucStatus: 'Not started' }
    persist({ ...data, grants: [grant, ...data.grants], audit: appendAudit(data.audit, 'Demo grant or fund added', `${grant.id} · ${grant.scheme}`) })
    closeModal(); setNotice('Sample grant added to the restricted fund register.')
  }
  const updateGrantUc = (id, ucStatus) => {
    persist({ ...data, grants: data.grants.map(row => row.id === id ? { ...row, ucStatus } : row), audit: appendAudit(data.audit, `Demo utilization certificate ${ucStatus.toLowerCase()}`, id) })
    setNotice(`Sample utilization certificate marked ${ucStatus.toLowerCase()}.`)
  }
  const removeGrant = grant => {
    if (Number(grant.spent || 0) || Number(grant.received || 0)) { setNotice('A fund with receipts or expenditure cannot be removed.'); return }
    persist({ ...data, grants: data.grants.filter(row => row.id !== grant.id), audit: appendAudit(data.audit, 'Demo fund removed', `${grant.id} · ${grant.scheme}`) })
    setNotice('Unused sample fund removed locally.')
  }
  const updateAuditFinding = (id, status) => {
    persist({ ...data, auditFindings: data.auditFindings.map(row => row.id === id ? { ...row, status } : row), audit: appendAudit(data.audit, `Demo audit observation ${status.toLowerCase()}`, id) })
    setNotice(`Sample observation marked ${status.toLowerCase()}.`)
  }
  const addAuditFinding = event => {
    event.preventDefault()
    if (!form.finding?.trim()) return
    const finding = { id: demoId('DEMO-AUD'), area: form.area || 'General accounts', finding: form.finding.trim(), owner: form.owner?.trim() || 'Accounts office', due: form.due || '', status: 'Open' }
    persist({ ...data, auditFindings: [finding, ...data.auditFindings], audit: appendAudit(data.audit, 'Demo audit observation added', finding.id) })
    closeModal(); setNotice('Sample audit observation added locally.')
  }
  const removeCashTransaction = transaction => {
    const journalIds = data.journal.filter(entry => entry.reference === transaction.id).map(entry => entry.id)
    persist({ ...data, cashbook: data.cashbook.filter(row => row.id !== transaction.id), journal: data.journal.filter(entry => !journalIds.includes(entry.id)), audit: appendAudit(data.audit, 'Demo cashbook entry reversed', transaction.id) })
    setNotice('Sample cashbook entry removed and its local journal lines reversed.')
  }
  const addCashTransaction = event => {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!form.head?.trim() || !Number.isFinite(amount) || amount <= 0) return
    const transaction = { id: demoId('DEMO-CB'), date: form.date || todayKey(), type: form.type || 'Receipt', head: form.head.trim(), mode: form.mode || 'Bank transfer', reference: form.reference?.trim() || '—', amount }
    const journalId = demoId('DEMO-JE')
    const cashAccount = transaction.mode === 'Cash' ? 'Cash in hand' : 'Bank current account'
    const journalRows = transaction.type === 'Receipt'
      ? [{ id: `${journalId}-DR`, date: transaction.date, account: cashAccount, reference: transaction.id, debit: amount, credit: 0 }, { id: `${journalId}-CR`, date: transaction.date, account: transaction.head, reference: transaction.id, debit: 0, credit: amount }]
      : [{ id: `${journalId}-DR`, date: transaction.date, account: transaction.head, reference: transaction.id, debit: amount, credit: 0 }, { id: `${journalId}-CR`, date: transaction.date, account: cashAccount, reference: transaction.id, debit: 0, credit: amount }]
    persist({ ...data, cashbook: [transaction, ...data.cashbook], journal: [...journalRows, ...data.journal], audit: appendAudit(data.audit, `Demo cashbook ${transaction.type.toLowerCase()} entered`, `${transaction.id} · ${money(amount)}`) })
    closeModal(); setNotice('Sample cashbook entry saved and reflected in the local journal.')
  }
  const addInvestment = event => {
    event.preventDefault()
    const principal = Number(form.principal)
    if (!form.bank?.trim() || !Number.isFinite(principal) || principal <= 0 || !form.maturity) return
    const investment = { id: demoId('DEMO-FD'), bank: form.bank.trim(), principal, rate: Number(form.rate) || 0, placed: form.placed || todayKey(), maturity: form.maturity, purpose: form.purpose || 'General reserve', status: 'Active' }
    persist({ ...data, investments: [investment, ...data.investments], audit: appendAudit(data.audit, 'Demo fixed deposit added', `${investment.id} · ${money(principal)}`) })
    closeModal(); setNotice('Sample fixed deposit added locally.')
  }
  const renewInvestment = row => {
    const date = new Date(`${row.maturity}T12:00:00`)
    date.setFullYear(date.getFullYear() + 1)
    const maturity = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    persist({ ...data, investments: data.investments.map(item => item.id === row.id ? { ...item, placed: row.maturity, maturity, status: 'Renewed' } : item), audit: appendAudit(data.audit, 'Demo fixed deposit renewed', `${row.id} · ${money(row.principal)}`) })
    setNotice('Sample deposit renewed locally for one year.')
  }
  const removeCashInvestment = row => {
    persist({ ...data, investments: data.investments.filter(item => item.id !== row.id), audit: appendAudit(data.audit, 'Demo fixed deposit removed', row.id) })
    setNotice('Sample fixed deposit removed locally.')
  }
  const addVendor = async event => {
    event.preventDefault()
    if (!form.name?.trim()) return
    if (feeFinanceScreens.has(screen)) {
      try {
        const payload = { vendorCode: form.vendorCode, vendorName: form.name.trim(), contactName: form.contactName || null, email: form.contact || null, phone: form.phone || null, address: form.address || null, status: form.status || 'ACTIVE' }
        if (form.vendorId) await accountantApi.updateFinanceVendor(form.vendorId, payload)
        else await accountantApi.createFinanceVendor(payload)
        closeModal(); setNotice(form.vendorId ? 'Vendor updated.' : 'Vendor created.'); setAccountingRefresh(value => value + 1)
      } catch (error) { setNotice(error?.message || 'Vendor could not be saved.') }
      return
    }
    const vendor = { id: demoId('DEMO-VND'), name: form.name.trim(), category: form.category || 'General supplies', contact: form.contact?.trim() || 'Not provided', terms: form.terms || 'Net 30', status: 'Active' }
    persist({ ...data, vendors: [vendor, ...data.vendors], audit: appendAudit(data.audit, 'Demo vendor added', `${vendor.id} · ${vendor.name}`) })
    closeModal(); setNotice('Sample vendor added locally.')
  }
  const addStaffFinanceRequest = async event => {
    event.preventDefault()
    try {
      await accountantApi.createStaffFinanceRequest({ requestType: form.requestType || 'CLAIM', category: form.category, description: form.description, amount: form.amount, supportingDocuments: form.reference ? [{ label: form.documentLabel || 'Supporting reference', referenceCode: form.reference }] : [] })
      closeModal(); setNotice('Staff claim or advance submitted.'); setAccountingRefresh(value => value + 1)
    } catch (error) { setNotice(error?.message || 'Staff request could not be submitted.') }
  }
  const removeVendor = vendor => {
    persist({ ...data, vendors: data.vendors.filter(row => row.id !== vendor.id), audit: appendAudit(data.audit, 'Demo vendor removed', `${vendor.id} · ${vendor.name}`) })
    setNotice('Sample vendor removed locally.')
  }
  const saveProfile = event => {
    event.preventDefault()
    const nextProfile = { ...profile, ...profileForm }
    setProfile(nextProfile)
    safeSet(`${STORAGE_KEY}:profile`, JSON.stringify(nextProfile))
    setProfileForm({})
    setModal('')
    setNotice('Accountant profile saved in this browser.')
  }
  const addPlan = event => {
    event.preventDefault()
    if (!form.name?.trim()) return
    const plan = { name: form.name.trim(), tuition: Number(form.tuition) || 0, lab: Number(form.lab) || 0, development: Number(form.development) || 0, exam: Number(form.exam) || 0, active: true }
    persist({ ...data, plans: [...data.plans, plan], audit: appendAudit(data.audit, 'Demo fee plan added', plan.name) }); closeModal(); setNotice('Demo fee plan saved locally.')
  }
  const exportCsv = (name, rows) => {
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); link.download = `${name}.csv`; link.click(); URL.revokeObjectURL(link.href)
  }
  const changeStatus = (collection, id, status) => {
    const basePayrollRow = collection === 'payroll' ? data.payroll.find(item => item.id === id) : null
    const localPayrollRow = collection === 'payroll' ? (data.salaryRecords || []).find(item => item.id === id) : null
    const sourceRows = collection === 'payroll' ? [...data.payroll, ...(data.salaryRecords || [])] : data[collection]
    const row = sourceRows.find(item => item.id === id)
    if (!row) return
    const updatedRow = { ...row, status, ...(status === 'Paid' ? { paymentDate: row.paymentDate || todayKey() } : {}) }
    const nextCollection = sourceRows.map(item => item.id === id ? updatedRow : item)
    let students = data.students
    let journal = data.journal
    if (collection === 'concessions' && status === 'Approved') {
      students = data.students.map(student => student.id === row.studentId ? { ...student, billed: Math.max(student.paid, student.billed - Number(row.amount || 0)) } : student)
      const je = demoId('DEMO-JE')
      journal = [{ id: `${je}-DR`, date: todayKey(), account: 'Scholarship and fee concessions', reference: row.id, debit: Number(row.amount), credit: 0 }, { id: `${je}-CR`, date: todayKey(), account: 'Student fee receivables', reference: row.id, debit: 0, credit: Number(row.amount) }, ...journal]
    }
    if ((collection === 'expenses' && status === 'Paid' && row.status !== 'Paid') || (collection === 'staffClaims' && status === 'Settled' && row.status !== 'Settled') || (collection === 'payroll' && status === 'Paid' && row.status !== 'Paid')) {
      const je = demoId('DEMO-JE')
      const amount = Number(row.amount || row.net || 0)
      const debitAccount = collection === 'expenses' ? row.category : collection === 'payroll' ? 'Staff salary expense' : 'Staff reimbursement expense'
      journal = [{ id: `${je}-DR`, date: todayKey(), account: debitAccount, reference: row.id, debit: amount, credit: 0 }, { id: `${je}-CR`, date: todayKey(), account: 'Bank payment clearing', reference: row.id, debit: 0, credit: amount }, ...journal]
    }
    const next = collection === 'payroll'
      ? { ...data, students, journal, payroll: basePayrollRow ? data.payroll.map(item => item.id === id ? updatedRow : item) : data.payroll, salaryRecords: localPayrollRow ? (data.salaryRecords || []).map(item => item.id === id ? updatedRow : item) : data.salaryRecords }
      : { ...data, students, journal, [collection]: nextCollection }
    next.audit = appendAudit(data.audit, collection === 'payroll' && status === 'Paid' ? 'Staff salary processed' : `${status} · ${row.id}`, `${row.payee || row.employee || row.type || ''}${row.amount || row.net ? ` · ${money(row.amount || row.net)}` : ''}`)
    persist(next); setNotice(`Demo record marked ${status.toLowerCase()}.`)
  }
  const changeComplianceDate = (id, dueDate) => {
    const next = { ...data, compliance: data.compliance.map(row => row.id === id ? { ...row, dueDate } : row), audit: appendAudit(data.audit, 'Demo compliance review date updated', id) }
    persist(next)
  }
  const decideRefund = (id, status) => {
    const refund = data.refunds.find(row => row.id === id)
    if (!refund) return
    const student = studentFor(refund.studentId)
    if (status === 'Approved' && (!student || student.paid < refund.amount)) { setNotice('The demo student account does not have enough recorded payments for this refund.'); return }
    const journalId = demoId('DEMO-JE')
    const next = {
      ...data,
      refunds: data.refunds.map(row => row.id === id ? { ...row, status, processedOn: new Date().toISOString().slice(0, 10) } : row),
      students: status === 'Approved' ? data.students.map(row => row.id === refund.studentId ? { ...row, paid: row.paid - refund.amount } : row) : data.students,
      journal: status === 'Approved' ? [{ id: `${journalId}-DR`, date: todayKey(), account: 'Student refund adjustment', reference: refund.id, debit: refund.amount, credit: 0 }, { id: `${journalId}-CR`, date: todayKey(), account: 'Bank refund clearing', reference: refund.id, debit: 0, credit: refund.amount }, ...data.journal] : data.journal,
      audit: appendAudit(data.audit, `Demo refund ${status.toLowerCase()}`, `${refund.id} · ${money(refund.amount)} · ${refund.reason}`),
    }
    persist(next); setNotice(`Demo refund ${status.toLowerCase()} locally. No bank transfer was made.`)
  }

  return <main className="acct-workspace">
    {screen === 'dashboard' && !feeApiScreens.has(screen) && <div className="acct-office-banner"><img src={accountantOfficeBanner} alt="Accountant working with a calculator in a modern finance office" /><div className="acct-office-banner__greeting"><h1>Good day, {profile.name || 'Manisha'}!</h1><p>Here is your college financial overview for the selected academic year.</p><span className="acct-office-banner__accents" aria-hidden="true"><i /><i /></span></div></div>}
    {!accountingApiScreen && !feeApiScreens.has(screen) && <div className="acct-demo-banner"><span><ShieldCheck size={16} /> DEMO WORKSPACE</span><p>Fictional sample figures · local actions stay in this browser · no institutional records or payments are changed</p><span className={saved ? 'acct-save-state' : 'acct-save-state is-pending'}>{saved ? 'Browser data saved' : 'Sample data loaded'}</span></div>}
    {notice && <div className="acct-toast" role="status"><CheckCircle2 size={16} />{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss"><X size={15} /></button></div>}
    <header className="acct-page-heading"><div><p className="acct-eyebrow">INDIAN COLLEGE FINANCE · {usesFinancialYear ? `FINANCIAL YEAR ${financialYear}` : `ACADEMIC YEAR ${period}`}</p>{screen !== 'dashboard' && <><h1>{title}</h1><p>Institutional accounts, student finance and compliance workflows · INR.</p></>}{screen === 'dashboard' && !feeApiScreens.has(screen) && <p className="acct-current-date">{new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</p>}</div><div className="acct-heading-actions"><Field label={usesFinancialYear ? 'Financial year (Apr–Mar)' : 'Academic year'}><select value={usesFinancialYear ? financialYear : period} onChange={event => usesFinancialYear ? setFinancialYear(event.target.value) : setPeriod(event.target.value)}><option>2026–27</option><option>2025–26</option><option>2024–25</option></select></Field><button className="acct-button acct-button--secondary" type="button" onClick={() => exportCsv('accountant-demo-summary', [['Metric', 'Value'], ['Total students', data.students.length], ['Total staff', totalStaff], ['Total income', totalIncome], ['Total expenses', totalExpenses]])}><Download size={16} /> Export summary</button></div></header>
    {!accountingApiScreen && !feeApiScreens.has(screen) && <div className="acct-demo-note"><CircleAlert size={15} /> This interactive preview uses fictional demonstration records. Use your institution’s approved financial system for real transactions.</div>}

    {workflow && <nav className="acct-workflow-tabs" aria-label={`${title} workflow`}>{workflow.map(([key, label]) => <button key={key} type="button" className={screen === key ? 'is-active' : ''} aria-current={screen === key ? 'page' : undefined} onClick={() => { setScreen(key); setQuery(''); setFilter('All') }}>{label}</button>)}</nav>}
    {accountingApiScreen && <AccountingApiPanel screen={screen} result={accountingApiState} onDecide={decideAccountingWorkflow} onHistory={showAccountingHistory} onCreate={openAccountingCreate} query={query} onQuery={setQuery} />}
    {feeFinanceScreens.has(screen) && feeFinanceState.loading && <Panel title="Loading finance records" subtitle="Retrieving authenticated college data" icon={Clock3}><p className="acct-form-footnote">Please wait…</p></Panel>}
    {feeFinanceScreens.has(screen) && feeFinanceState.error && <Panel title="Finance records unavailable" icon={CircleAlert}><div className="acct-info-callout"><strong>Could not load records</strong><span>{feeFinanceState.error}</span></div><button className="acct-button acct-button--secondary" onClick={() => setAccountingRefresh(value => value + 1)}>Retry</button></Panel>}
    {feeFinanceState.loaded && screen === 'vendors' && <Panel title="Vendor register" subtitle="Institutional vendors from fee finance" icon={BriefcaseBusiness} action={<><SearchBox value={query} onChange={setQuery} placeholder="Search vendors" /><button className="acct-button acct-button--primary" onClick={() => { setForm({ status: 'ACTIVE' }); setModal('vendor') }}><Plus size={16} /> Add vendor</button></>}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Code</th><th>Vendor</th><th>Contact</th><th>Email / phone</th><th>Status</th><th>Action</th></tr></thead><tbody>{feeFinanceState.vendors.filter(row => `${row.vendorCode} ${row.vendorName} ${row.contactName || ''}`.toLowerCase().includes(query.toLowerCase())).map(row => <tr key={row.vendorId}><td><strong>{row.vendorCode}</strong></td><td>{row.vendorName}</td><td>{row.contactName || '—'}</td><td>{row.email || '—'}<small>{row.phone || ''}</small></td><td><Status value={row.status} /></td><td><button className="acct-inline-button" onClick={async () => { try { const detail = await feeFinanceApi.vendor(row.vendorId); setForm({ vendorId: detail.vendorId, vendorCode: detail.vendorCode, name: detail.vendorName, contactName: detail.contactName || '', contact: detail.email || '', phone: detail.phone || '', address: detail.address || '', status: detail.status }); setModal('vendor') } catch (error) { setNotice(error?.message || 'Vendor details could not be loaded.') } }}>View / edit</button></td></tr>)}</tbody></table>{!feeFinanceState.vendors.length && <Empty>No vendors are registered.</Empty>}</div></Panel>}
    {feeFinanceState.loaded && ['expenses', 'payables'].includes(screen) && <Panel title={screen === 'expenses' ? 'Expense requests' : 'Requested payables'} subtitle="Expense submissions recorded by fee finance" icon={Wallet} action={<><SearchBox value={query} onChange={setQuery} placeholder="Search requests" /><button className="acct-button acct-button--primary" onClick={() => { setForm({}); setModal('expense') }}><Plus size={16} /> New request</button></>}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Request</th><th>Category</th><th>Description</th><th>Vendor</th><th>Created</th><th>Amount</th><th>Status</th><th>Documents</th></tr></thead><tbody>{feeFinanceState.expenses.filter(row => `${row.requestCode} ${row.category} ${row.description} ${row.vendorName || ''}`.toLowerCase().includes(query.toLowerCase())).map(row => <tr key={row.expenseRequestId}><td><strong>{row.requestCode}</strong></td><td>{row.category}</td><td>{row.description}</td><td>{row.vendorName || '—'}</td><td>{dateText(row.createdAt)}</td><td><strong>{money(row.amount)}</strong></td><td><Status value={row.status} /></td><td>{row.supportingDocuments?.length || 0}</td></tr>)}</tbody></table>{!feeFinanceState.expenses.length && <Empty>No expense requests found.</Empty>}</div></Panel>}
    {feeFinanceState.loaded && screen === 'staff-claims' && <Panel title="Staff claims & advances" subtitle="Requests submitted through fee finance" icon={HandCoins} action={<><SearchBox value={query} onChange={setQuery} placeholder="Search staff requests" /><button className="acct-button acct-button--primary" onClick={() => { setForm({ requestType: 'CLAIM' }); setModal('staff-request') }}><Plus size={16} /> New request</button></>}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Request</th><th>Staff member</th><th>Type</th><th>Category</th><th>Description</th><th>Submitted</th><th>Amount</th><th>Details</th></tr></thead><tbody>{feeFinanceState.staffRequests.filter(row => `${row.requestCode} ${row.requesterName} ${row.category} ${row.description}`.toLowerCase().includes(query.toLowerCase())).map(row => <tr key={row.requestId}><td><strong>{row.requestCode}</strong></td><td>{row.requesterName}<small>{row.requesterEmployeeId}</small></td><td>{row.requestType}</td><td>{row.category}</td><td>{row.description}</td><td>{dateText(row.createdAt)}</td><td><strong>{money(row.amount)}</strong></td><td><button className="acct-inline-button" onClick={async () => { try { const [detail, history] = await Promise.all([feeFinanceApi.staffRequest(row.requestId), feeFinanceApi.staffRequestHistory(row.requestId)]); setNotice(`${detail.requestCode}: ${history.length} history event${history.length === 1 ? '' : 's'} · ${detail.supportingDocuments.length} supporting document reference${detail.supportingDocuments.length === 1 ? '' : 's'}.`) } catch (error) { setNotice(error?.message || 'Staff request details could not be loaded.') } }}>View history</button></td></tr>)}</tbody></table>{!feeFinanceState.staffRequests.length && <Empty>No staff claims or advances have been submitted.</Empty>}</div></Panel>}
    {feeFinanceState.loaded && screen === 'fee-reports' && <><Panel title="Request audit" subtitle="Status changes and actions across finance requests" icon={FileCheck2}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Recorded</th><th>Source</th><th>Request</th><th>Action</th><th>Status change</th><th>Actor</th></tr></thead><tbody>{feeFinanceState.audit.map(row => <tr key={`${row.source}-${row.eventId}`}><td>{dateText(row.recordedAt)}</td><td>{row.source}</td><td><strong>{row.recordCode}</strong></td><td>{row.eventType}</td><td>{row.previousStatus || '—'} → {row.currentStatus}</td><td>{row.actorId}</td></tr>)}</tbody></table>{!feeFinanceState.audit.length && <Empty>No finance request audit entries found.</Empty>}</div></Panel><Panel title="Document references" subtitle="Supporting document metadata attached to finance requests" icon={FileText}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Recorded</th><th>Source</th><th>Request</th><th>Label</th><th>Document type</th><th>Reference</th></tr></thead><tbody>{feeFinanceState.documents.map(row => <tr key={`${row.source}-${row.eventId}`}><td>{dateText(row.recordedAt)}</td><td>{row.source}</td><td><strong>{row.recordCode}</strong></td><td>{row.label}</td><td>{row.documentType || '—'}</td><td>{row.referenceCode || '—'}</td></tr>)}</tbody></table>{!feeFinanceState.documents.length && <Empty>No supporting document references found.</Empty>}</div></Panel></>}

    {feeApiScreens.has(screen) && feeApiState.loading && <Panel title="Loading fee records" subtitle="Retrieving records for your authenticated college" icon={Clock3}><p className="acct-form-footnote">Please wait…</p></Panel>}
    {feeApiScreens.has(screen) && feeApiState.error && <Panel title="Fee collection unavailable" subtitle="The authenticated fee service did not return usable records" icon={CircleAlert}><div className="acct-info-callout"><strong>Could not load fee records</strong><span>{feeApiState.error}</span></div><button className="acct-button acct-button--secondary" type="button" onClick={() => setAccountingRefresh(value => value + 1)}>Retry</button></Panel>}
    {feeApiState.loaded && screen === 'dashboard' && <Panel title="Fee collection overview" subtitle="Live totals returned by the college fee service" icon={GraduationCap}><div className="acct-metrics">{[['Total payable', feeApiState.dashboard.totalPayable], ['Collected', feeApiState.dashboard.totalCollected], ['Outstanding', feeApiState.dashboard.totalPending], ['Overdue', feeApiState.dashboard.totalOverdue]].map(([label, value]) => <Metric key={label} label={label} value={money(value)} icon={BadgeIndianRupee} />)}</div><p className="acct-form-footnote">{feeApiState.dashboard.paymentsCount} payments · {feeApiState.dashboard.receiptsCount} receipts · {feeApiState.dashboard.studentsWithPending} students with balances</p></Panel>}
    {feeApiState.loaded && ['student-accounts', 'pending-fees', 'student-ledger'].includes(screen) && <Panel title={screen === 'student-accounts' ? 'Outstanding student accounts' : 'Outstanding fee items'} subtitle="Student and fee balances returned by the authenticated service" icon={GraduationCap} action={<SearchBox value={query} onChange={setQuery} placeholder="Search student or fee" />}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Student</th><th>Fee</th><th>Due date</th><th>Payable</th><th>Paid</th><th>Fine pending</th><th>Balance</th><th /></tr></thead><tbody>{feeApiState.pending.filter(row => `${row.studentName} ${row.studentCode} ${row.feeCode} ${row.feeCategory}`.toLowerCase().includes(query.toLowerCase())).map(row => <tr key={row.studentFeeId}><td><strong>{row.studentName}</strong><small>{row.studentCode}</small></td><td>{row.feeCategory}<small>{row.feeCode} · instalment {row.installmentNumber}</small></td><td>{dateText(row.dueDate)}</td><td>{money(row.payableAmount)}</td><td>{money(row.paidAmount)}</td><td>{money(row.finePending)}</td><td><strong>{money(row.balanceAmount)}</strong><small>{row.overdue ? `${row.daysOverdue} days overdue` : 'Current'}</small></td><td><button className="acct-inline-button" type="button" onClick={() => { setForm({ studentFeeId: String(row.studentFeeId), amount: String(row.balanceAmount), method: 'UPI' }); navigate('/staff-portal/fee-collection') }}>Collect</button><button className="acct-text-link" type="button" onClick={async () => { const amount = Number(window.prompt('Fine amount (₹):')); if (!Number.isFinite(amount) || amount <= 0) return; const reason = window.prompt('Reason for fine:')?.trim(); if (!reason) return; try { await feeCollectionApi.createFine({ StudentFeeId: row.studentFeeId, FineType: 'LATE_PAYMENT', Reason: reason, Amount: amount, AssessedOn: todayKey() }); setNotice('Fine assessed.'); if (screen === 'fines') setAccountingRefresh(value => value + 1) } catch (error) { setNotice(error?.message || 'Fine could not be assessed.') } }}>Assess fine</button></td></tr>)}</tbody></table>{!feeApiState.pending.length && <Empty>No outstanding fee items.</Empty>}</div></Panel>}
    {feeApiState.loaded && screen === 'fee-collection' && <Panel title="Record fee payment" subtitle="Submit a payment against an outstanding fee item" icon={BadgeIndianRupee}><form className="acct-form" onSubmit={addReceipt}><Field label="Student fee item"><select required value={form.studentFeeId || ''} onChange={event => { const row = feeApiState.pending.find(item => String(item.studentFeeId) === event.target.value); setForm({ ...form, studentFeeId: event.target.value, amount: row ? String(row.balanceAmount) : '' }) }}><option value="">Select student and fee</option>{feeApiState.pending.map(row => <option key={row.studentFeeId} value={row.studentFeeId}>{row.studentName} · {row.studentCode} · {row.feeCategory} · balance {money(row.balanceAmount)}</option>)}</select></Field>{form.studentFeeId && <div className="acct-balance-callout"><span>Outstanding balance</span><strong>{money(feeApiState.pending.find(row => String(row.studentFeeId) === String(form.studentFeeId))?.balanceAmount)}</strong></div>}<Field label="Fee amount (₹)"><input type="number" min="0.01" step="0.01" max={feeApiState.pending.find(row => String(row.studentFeeId) === String(form.studentFeeId))?.balanceAmount || undefined} required value={form.amount || ''} onChange={event => setForm({ ...form, amount: event.target.value })} /></Field><Field label="Fine amount (₹)"><input type="number" min="0" step="0.01" value={form.fineAmount || '0'} onChange={event => setForm({ ...form, fineAmount: event.target.value })} /></Field><div className="acct-form-grid"><Field label="Payment method"><select value={form.method || 'UPI'} onChange={event => setForm({ ...form, method: event.target.value })}>{['UPI', 'BANK_TRANSFER', 'CARD', 'CASH', 'CHEQUE', 'ONLINE'].map(method => <option key={method}>{method}</option>)}</select></Field><Field label="Payment date"><input type="date" value={form.date || todayKey()} onChange={event => setForm({ ...form, date: event.target.value })} /></Field></div><Field label="Transaction reference (optional)"><input maxLength="150" value={form.reference || ''} onChange={event => setForm({ ...form, reference: event.target.value })} /></Field><button className="acct-button acct-button--primary" type="submit"><Plus size={16} /> Record payment</button></form></Panel>}
    {feeApiState.loaded && screen === 'payment-receipts' && <Panel title="Payment receipts" subtitle="Payments recorded by the fee collection service" icon={ReceiptText} action={<SearchBox value={query} onChange={setQuery} placeholder="Receipt, student or payment" />}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Receipt</th><th>Student</th><th>Date</th><th>Method</th><th>Reference</th><th>Amount</th><th>Action</th></tr></thead><tbody>{feeApiState.history.filter(row => `${row.receiptNumber} ${row.studentName} ${row.studentCode} ${row.paymentMode}`.toLowerCase().includes(query.toLowerCase())).map(row => <tr key={row.paymentId}><td><strong>{row.receiptNumber}</strong><small>{row.paymentCode}</small></td><td>{row.studentName}<small>{row.studentCode}</small></td><td>{dateText(row.paymentDate)}</td><td>{row.paymentMode}</td><td>{row.transactionReference || '—'}</td><td><strong>{money(row.totalAmount)}</strong></td><td><button className="acct-icon-button" aria-label={`View receipt ${row.receiptNumber}`} onClick={async () => { try { const receipt = await feeCollectionApi.receipt(row.receiptId); setReceiptView(receipt); setModal('receipt') } catch (error) { setNotice(error?.message || 'Receipt could not be loaded.') } }}><Printer size={15} /></button></td></tr>)}</tbody></table>{!feeApiState.history.length && <Empty>No payment receipts found.</Empty>}</div></Panel>}
    {feeApiState.loaded && screen === 'student-ledger' && <Panel title="Payment activity" subtitle="Confirmed payments and official receipt lookup" icon={BookOpen}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Student</th><th>Fee</th><th>Payment date</th><th>Method</th><th>Receipt</th><th>Amount</th><th /></tr></thead><tbody>{feeApiState.history.map(row => <tr key={row.paymentId}><td><strong>{row.studentName}</strong><small>{row.studentCode}</small></td><td>{row.feeCategory}<small>{row.feeCode}</small></td><td>{dateText(row.paymentDate)}</td><td>{row.paymentMode}</td><td>{row.receiptNumber}</td><td><strong>{money(row.totalAmount)}</strong></td><td><button className="acct-icon-button" aria-label={`View receipt ${row.receiptNumber}`} onClick={async () => { try { const receipt = await feeCollectionApi.paymentReceipt(row.paymentId); setReceiptView(receipt); setModal('receipt') } catch (error) { setNotice(error?.message || 'Receipt could not be loaded.') } }}><Printer size={15} /></button></td></tr>)}</tbody></table>{!feeApiState.history.length && <Empty>No confirmed payments found.</Empty>}</div></Panel>}
    {feeApiState.loaded && screen === 'fines' && <Panel title="Student fines" subtitle="Fines and balances returned by the fee collection service" icon={CircleAlert}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Student</th><th>Fine</th><th>Reason</th><th>Assessed</th><th>Amount</th><th>Pending</th><th>Status</th><th /></tr></thead><tbody>{feeApiState.fines.map(row => <tr key={row.fineId}><td><strong>{row.studentName}</strong><small>{row.studentCode}</small></td><td>{row.fineCode}<small>{row.fineType}</small></td><td>{row.reason}</td><td>{dateText(row.assessedOn)}</td><td>{money(row.amount)}</td><td>{money(row.pendingAmount)}</td><td><Status value={row.status} /></td><td>{row.pendingAmount > 0 && <button className="acct-inline-button" type="button" onClick={async () => { const raw = window.prompt(`Waive amount up to ${row.pendingAmount}. Enter a reason:`); if (raw === null) return; const reason = raw.trim(); if (!reason) { setNotice('A reason is required to waive a fine.'); return } try { await feeCollectionApi.waiveFine(row.fineId, { WaivedAmount: row.pendingAmount, Reason: reason }); setAccountingRefresh(value => value + 1); setNotice('Fine waiver recorded.') } catch (error) { setNotice(error?.message || 'Fine waiver could not be recorded.') } }}>Waive pending</button>}</td></tr>)}</tbody></table>{!feeApiState.fines.length && <Empty>No fines found.</Empty>}</div></Panel>}

    {screen === 'my-profile' && <Panel title="Accountant profile" subtitle="Local staff details for this demonstration workspace" icon={BriefcaseBusiness} action={<button className="acct-button acct-button--primary" type="button" onClick={() => { setProfileForm(profile); setModal('profile') }}>Edit profile</button>}><div className="acct-profile-grid">{[['Full name', profile.name], ['Employee ID', profile.employeeId], ['Designation', profile.designation], ['Department', profile.department], ['Official email', profile.email || 'Not provided'], ['Contact number', profile.phone || 'Not provided']].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><p className="acct-form-footnote">Profile edits are saved only in this browser. Employment and payroll details shown here are illustrative.</p></Panel>}

    {screen === 'dashboard' && !feeApiScreens.has(screen) && <>
      <div className="acct-metrics">
        <Metric label="Total Students" value={data.students.length.toLocaleString('en-IN')} icon={GraduationCap} note="Student accounts in this workspace" />
        <Metric label="Total Staff" value={totalStaff.toLocaleString('en-IN')} icon={Users} tone="blue" note="Staff represented in payroll records" />
        <Metric label="Total Income" value={money(totalIncome)} icon={TrendingUp} tone="teal" note="Income statement records" />
        <Metric label="Total Expenses" value={money(totalExpenses)} icon={Wallet} tone="violet" note="Expenditure statement records" />
      </div>
      <div className="acct-quick-actions" aria-label="Quick actions">
        <Link className="acct-button acct-button--secondary" to="/staff-portal/student-accounts"><GraduationCap size={16} /> Add Student</Link>
        <Link className="acct-button acct-button--secondary" to="/staff-portal/staff-accounts"><Users size={16} /> Add Staff</Link>
        <Link className="acct-button acct-button--primary" to="/staff-portal/fee-collection"><Plus size={16} /> Record Payment</Link>
        <Link className="acct-button acct-button--secondary" to="/staff-portal/fee-reports"><FileCheck2 size={16} /> View Reports</Link>
      </div>
      <Panel title="Fee collection overview" subtitle="Monthly receipts compared with unpaid balances by due month" icon={GraduationCap}>
        <div className="acct-chart-legend"><span><i className="is-collected" /> Collected <strong>{money(collectionTotal)}</strong></span><span><i className="is-pending" /> Current outstanding <strong>{money(outstanding)}</strong></span></div>
        <div className="acct-fee-chart" role="img" aria-label="Monthly fee collections and unpaid balances by due month">{feeMonths.map(month => { const scale = Math.max(1, ...feeMonths.flatMap(row => [row.collected, row.pending])); return <div className="acct-fee-chart__month" key={month.label} title={`${month.label}: collected ${money(month.collected)}, due balance ${money(month.pending)}`}><div className="acct-fee-chart__bars"><i className="is-collected" style={{ height: `${Math.max(month.collected ? 4 : 0, month.collected / scale * 100)}%` }} /><i className="is-pending" style={{ height: `${Math.max(month.pending ? 4 : 0, month.pending / scale * 100)}%` }} /></div><small>{month.label}</small></div> })}</div>
      </Panel>
      <Panel title="Recent financial activity" subtitle="Most recent entries in the local audit trail" icon={Activity} action={<Link to="/staff-portal/fee-reports" className="acct-text-link">View reports <ArrowRight size={14} /></Link>}><AuditList entries={data.audit.slice(0, 6)} /></Panel>
    </>}

    {screen === 'staff-accounts' && <>
      <div className="acct-metrics">
        <Metric label="Staff records" value={new Set([...staffPayroll, ...(data.staffDirectory || [])].map(row => row.employeeId)).size} icon={Users} note={`Payroll   ${payrollMonth}`} />
        <Metric label="Gross salary" value={money(staffGrossPayroll)} icon={BadgeIndianRupee} tone="blue" note="Sample monthly payroll" />
        <Metric label="Payroll deductions" value={money(staffDeductions)} icon={ArrowDownToLine} tone="amber" note="Illustrative deductions" />
        <Metric label="Advances & claims to settle" value={money(unsettledStaffClaimTotal)} icon={HandCoins} tone="violet" note={`${unsettledStaffClaims.length} local review items`} />
      </div>
      <Panel title="Staff Accounts" subtitle="Employee directory and monthly salary summary" icon={Users} action={<div className="acct-staff-toolbar"><SearchBox value={query} onChange={setQuery} placeholder="Search name, ID or department" /><button className="acct-button acct-button--primary" type="button" onClick={openAddStaff}><Plus size={16} /> Add Staff Account Details</button><button className="acct-button acct-button--primary" type="button" onClick={openAddSalaryRecord}><Plus size={16} /> Add Salary Record</button></div>}>
        <div className="acct-summary-strip">
          <span>Gross payroll<strong>{money(staffGrossPayroll)}</strong></span>
          <span>Deductions<strong>{money(staffDeductions)}</strong></span>
          <span>Net payable<strong>{money(staffNetPayroll)}</strong></span>
          <span>Payroll month<strong>{payrollMonth}</strong></span>
        </div>
        <div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Employee Name</th><th>Employee ID</th><th>Department</th><th>Designation</th><th>Gross Salary</th><th>Deductions</th><th>Net Salary</th><th>Employment Status</th></tr></thead><tbody>
          {filteredStaffPayroll.map(row => <tr key={row.id}><td><strong>{row.employee}</strong></td><td>{row.employeeId}</td><td>{row.department}</td><td>{row.designation || (/administration/i.test(row.department) ? 'Administrative staff' : 'Teaching faculty')}</td><td>{row.gross == null ? '—' : money(row.gross)}</td><td>{row.deductions == null ? '—' : money(row.deductions)}</td><td><strong>{row.net == null ? '—' : money(row.net)}</strong></td><td><Status value={row.employmentStatus || 'Active'} /></td></tr>)}
        </tbody></table>{!filteredStaffPayroll.length && <Empty>No staff records match this search.</Empty>}</div>
        <p className="acct-form-footnote">Fictional demonstration records only. Salary, deductions, and employment labels are sample data, not live employee or payment records.</p>
      </Panel>
    </>}

    {screen === 'staff-bank-details' && <Panel title="Staff Bank Details" subtitle="Bank details linked to existing staff and payroll records" icon={Landmark} action={<SearchBox value={query} onChange={setQuery} placeholder="Search employee, bank or IFSC" />}><div className="acct-demo-note"><CircleAlert size={15} /> Account numbers are masked. Confirmation is checked when a staff record is saved; the repeated account number is not stored.</div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Employee</th><th>Employee ID</th><th>Account holder</th><th>Bank</th><th>Branch</th><th>Account number</th><th>IFSC</th><th>Account type</th><th>Confirm account number</th></tr></thead><tbody>{staffBankRows.filter(row => `${row.employee} ${row.employeeId} ${row.bankName} ${row.ifscCode}`.toLowerCase().includes(query.trim().toLowerCase())).map(row => <tr key={row.id}><td><strong>{row.employee}</strong></td><td>{row.employeeId}</td><td>{row.bankAccountHolderName || '—'}</td><td>{row.bankName || '—'}</td><td>{row.branchName || row.bankBranchAddress || '—'}</td><td>{row.bankAccountNumber ? `•••• ${String(row.bankAccountNumber).slice(-4)}` : '—'}</td><td>{row.ifscCode || '—'}</td><td>{row.accountType || '—'}</td><td>{row.bankAccountNumber ? <Status value="Matched on save" /> : '—'}</td></tr>)}</tbody></table>{!staffBankRows.length && <Empty>No bank details have been saved for existing staff records.</Empty>}</div></Panel>}

    {screen === 'payslips' && <Panel title="Payslips" subtitle="Released sample payslips for the selected payroll month" icon={FileText} action={<><Field label="Payroll month"><select aria-label="Payroll month" value={payrollMonth} onChange={event => setPayrollMonth(event.target.value)}>{payrollMonthOptions.map(month => <option key={month}>{month}</option>)}</select></Field><SearchBox value={query} onChange={setQuery} placeholder="Search employee, ID or department" /></>}><div className="acct-demo-note"><CircleAlert size={15} /> Fictional payslip records only. These examples are not official salary slips or proof of payment.</div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Employee</th><th>Employee ID</th><th>Department</th><th>Pay period</th><th>Gross salary</th><th>Deductions</th><th>Net salary</th><th>Status</th></tr></thead><tbody>{releasedPayrollRecords.map(row => <tr key={row.id}><td><strong>{row.employee}</strong></td><td>{row.employeeId}</td><td>{row.department}</td><td>{row.month}</td><td>{money(row.gross)}</td><td>{money(row.deductions)}</td><td><strong>{money(row.net)}</strong></td><td><Status value={row.status} /></td></tr>)}</tbody></table>{!releasedPayrollRecords.length && <Empty>No sample payslips match this selection.</Empty>}</div></Panel>}

    {screen === 'salary-structure' && <Panel title="Salary Structure" subtitle="Compensation summaries from the sample staff payroll dataset" icon={BadgeIndianRupee} action={<SearchBox value={query} onChange={setQuery} placeholder="Search employee, ID or department" />}><div className="acct-info-callout"><strong>Component detail unavailable</strong><span>The fictional payroll dataset contains gross salary and aggregate deductions only. Basic pay, HRA, DA, PF and tax components are not itemized, so no component values are inferred.</span></div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Employee</th><th>Employee ID</th><th>Department</th><th>Payroll month</th><th>Gross salary</th><th>Aggregate deductions</th><th>Net salary</th></tr></thead><tbody>{payrollRecords.filter(row => `${row.employee} ${row.employeeId} ${row.department}`.toLowerCase().includes(query.trim().toLowerCase())).map(row => <tr key={row.id}><td><strong>{row.employee}</strong></td><td>{row.employeeId}</td><td>{row.department}</td><td>{row.month}</td><td>{money(row.gross)}</td><td>{money(row.deductions)}</td><td><strong>{money(row.net)}</strong></td></tr>)}</tbody></table></div></Panel>}

    {screen === 'payroll-register' && <Panel title="Payroll Register" subtitle="All sample payroll entries recorded in this browser" icon={FileText} action={<SearchBox value={query} onChange={setQuery} placeholder="Search employee, ID or department" />}><div className="acct-demo-note"><CircleAlert size={15} /> Demonstration payroll register. No institutional payroll records are loaded or changed.</div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Employee</th><th>Employee ID</th><th>Department</th><th>Payroll month</th><th>Gross salary</th><th>Deductions</th><th>Net salary</th><th>Payroll status</th></tr></thead><tbody>{filteredPayrollRecords.map(row => <tr key={row.id}><td><strong>{row.employee}</strong></td><td>{row.employeeId}</td><td>{row.department}</td><td>{row.month}</td><td>{money(row.gross)}</td><td>{money(row.deductions)}</td><td><strong>{money(row.net)}</strong></td><td><Status value={row.status} /></td></tr>)}</tbody></table>{!filteredPayrollRecords.length && <Empty>No sample payroll entries match this search.</Empty>}</div></Panel>}

    {screen === 'tax-salary-deductions' && <Panel title="Tax & Salary Deductions" subtitle={`Aggregate deductions for ${payrollMonth}`} icon={ShieldCheck} action={<><Field label="Payroll month"><select aria-label="Payroll month" value={payrollMonth} onChange={event => setPayrollMonth(event.target.value)}>{payrollMonthOptions.map(month => <option key={month}>{month}</option>)}</select></Field><SearchBox value={query} onChange={setQuery} placeholder="Search employee, ID or department" /></>}><div className="acct-info-callout"><strong>Deduction components are not itemized</strong><span>The sample data provides an aggregate deduction amount only. No TDS, PF, professional tax or other component split is represented.</span></div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Employee</th><th>Employee ID</th><th>Department</th><th>Gross salary</th><th>Aggregate deductions</th><th>Net salary</th></tr></thead><tbody>{filteredStaffPayroll.map(row => <tr key={row.id}><td><strong>{row.employee}</strong></td><td>{row.employeeId}</td><td>{row.department}</td><td>{money(row.gross)}</td><td>{money(row.deductions)}</td><td><strong>{money(row.net)}</strong></td></tr>)}</tbody></table>{!filteredStaffPayroll.length && <Empty>No sample payroll deductions match this selection.</Empty>}</div></Panel>}

    {screen === 'student-accounts' && !feeApiScreens.has(screen) && <Panel title="Student accounts" subtitle="Search sample B.Tech accounts and balances" icon={GraduationCap} action={<SearchBox value={query} onChange={setQuery} placeholder="Name, ID or programme" />}><StudentTable rows={students} onOpen={id => { sessionStorage.setItem(`${STORAGE_KEY}:selected-student`, id); navigate('/staff-portal/student-ledger') }} /></Panel>}
    {screen === 'fee-collection' && !feeApiScreens.has(screen) && <div className="acct-two-col"><Panel title="Record a demo payment" subtitle="Creates a local sample receipt only" icon={BadgeIndianRupee}><form className="acct-form" onSubmit={addReceipt}><Field label="Student account"><select required value={form.studentId || studentId} onChange={event => { setStudentId(event.target.value); setForm({ ...form, studentId: event.target.value }) }}>{data.students.map(student => <option key={student.id} value={student.id}>{student.name} · {student.id}</option>)}</select></Field>{selectedStudent && <div className="acct-balance-callout"><span>Outstanding balance</span><strong>{money(dueFor(studentFor(form.studentId) || selectedStudent))}</strong></div>}<Field label="Payment amount (₹)"><input type="number" min="1" max={dueFor(studentFor(form.studentId) || selectedStudent)} required value={form.amount || ''} onChange={event => setForm({ ...form, amount: event.target.value })} placeholder="Enter amount" /></Field><div className="acct-form-grid"><Field label="Payment method"><select value={form.method || 'UPI'} onChange={event => setForm({ ...form, method: event.target.value })}>{['UPI', 'NEFT / RTGS', 'Card / POS', 'Cash', 'Cheque / Demand Draft'].map(method => <option key={method}>{method}</option>)}</select></Field><Field label="Payment date"><input type="date" value={form.date || new Date().toISOString().slice(0, 10)} onChange={event => setForm({ ...form, date: event.target.value })} /></Field></div><Field label="Transaction reference (optional)"><input value={form.reference || ''} onChange={event => setForm({ ...form, reference: event.target.value })} placeholder="Bank / UPI reference" /></Field><button className="acct-button acct-button--primary" type="submit"><Plus size={16} /> Record demo payment</button><p className="acct-form-footnote">This simulates collection and receipt generation. It does not charge or transfer money.</p></form></Panel><Panel title="Collection controls" subtitle="Cashier checklist" icon={ShieldCheck}><div className="acct-checklist">{['Confirm the student account, programme, semester and fee head.', 'Verify the amount against the outstanding balance.', 'Record UPI, NEFT/RTGS, POS, cash or cheque reference as applicable.', 'Issue a sample receipt and retain the local audit entry.'].map(text => <div key={text}><CheckCircle2 size={17} /><span>{text}</span></div>)}</div><div className="acct-info-callout"><strong>Demo receipt numbering</strong><span>Receipts use a DEMO prefix and remain in this browser only.</span></div></Panel></div>}

    {screen === 'pending-fees' && !feeApiScreens.has(screen) && <Panel title="Outstanding student fees" subtitle="Sample dues with due date and follow-up status" icon={Clock3} action={<div className="acct-toolbar"><select aria-label="Filter dues" value={filter} onChange={event => setFilter(event.target.value)}><option>All</option><option>Overdue</option><option>Due soon</option><option>Settled</option></select><SearchBox value={query} onChange={setQuery} placeholder="Search accounts" /></div>}><StudentTable rows={students.filter(student => { const due = dueFor(student); const late = student.dueDate < new Date().toISOString().slice(0, 10); return filter === 'All' || filter === 'Overdue' && due > 0 && late || filter === 'Due soon' && due > 0 && !late || filter === 'Settled' && due === 0 })} showDue /></Panel>}
    {screen === 'payment-receipts' && !feeApiScreens.has(screen) && <Panel title="Payment receipts" subtitle="Search, inspect and print local demo receipts" icon={ReceiptText} action={<SearchBox value={query} onChange={setQuery} placeholder="Receipt, student or method" />}><ReceiptTable rows={filteredReceipts} students={data.students} onView={receipt => { setReceiptView(receipt); setModal('receipt') }} /></Panel>}
    {screen === 'student-ledger' && !feeApiScreens.has(screen) && <><Panel title="Student ledger" subtitle="Fee assessment, payments and running balance" icon={BookOpen} action={<Field label="Student account"><select value={studentId} onChange={event => { setStudentId(event.target.value); sessionStorage.setItem(`${STORAGE_KEY}:selected-student`, event.target.value) }}>{data.students.map(student => <option key={student.id} value={student.id}>{student.name} · {student.id}</option>)}</select></Field>}>{selectedStudent ? <Ledger student={selectedStudent} receipts={data.receipts.filter(row => row.studentId === selectedStudent.id)} /> : <Empty>No sample student accounts.</Empty>}</Panel></>}
    {screen === 'fee-structures' && <Panel title="Fee structures" subtitle="Sample programme assessment plans for the selected academic year" icon={Settings2} action={<button className="acct-button acct-button--primary" type="button" onClick={() => setModal('plan')}><Plus size={16} /> Add fee plan</button>}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Programme</th><th>Tuition</th><th>Laboratory</th><th>Development</th><th>Examination</th><th>Total</th><th>Status</th></tr></thead><tbody>{data.plans.map(plan => <tr key={plan.name}><td><strong>{plan.name}</strong><small>{period} · annual assessment</small></td><td>{money(plan.tuition)}</td><td>{money(plan.lab)}</td><td>{money(plan.development)}</td><td>{money(plan.exam)}</td><td><strong>{money(plan.tuition + plan.lab + plan.development + plan.exam)}</strong></td><td><span className="acct-status acct-status--good">{plan.active ? 'Active' : 'Draft'}</span></td></tr>)}</tbody></table></div></Panel>}
    {screen === 'payment-plans' && <Panel title="Instalment plans" subtitle="Monitor sample semester fee instalments and follow-up dates" icon={CalendarDays}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Plan</th><th>Student</th><th>Instalments</th><th>Next amount</th><th>Next due</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.paymentPlans.map(plan => <tr key={plan.id}><td><strong>{plan.label}</strong><small>{plan.id}</small></td><td>{studentFor(plan.studentId)?.name || plan.studentId}<small>{plan.studentId}</small></td><td>{plan.paid} of {plan.instalment} paid</td><td>{money(plan.amount)}</td><td>{dateText(plan.nextDue)}</td><td><Status value={plan.status} /></td><td><button className="acct-inline-button" onClick={() => { sessionStorage.setItem(`${STORAGE_KEY}:selected-student`, plan.studentId); navigate('/staff-portal/fee-collection') }}>Record payment</button></td></tr>)}</tbody></table></div><p className="acct-form-footnote">Opening collection preselects the student. The demo account balance check still applies.</p></Panel>}
    {screen === 'scholarships' && <Panel title="Scholarships & concessions" subtitle="Local review queue for sample student aid requests" icon={HandCoins} action={<select aria-label="Filter requests" value={filter} onChange={event => setFilter(event.target.value)}><option>All</option><option>Pending review</option><option>Approved</option><option>Declined</option></select>}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Request</th><th>Student</th><th>Type</th><th>Requested amount</th><th>Status</th><th>Decision</th></tr></thead><tbody>{data.concessions.filter(row => filter === 'All' || row.status === filter).map(row => <tr key={row.id}><td><strong>{row.id}</strong></td><td>{studentFor(row.studentId)?.name || row.studentId}<small>{row.studentId}</small></td><td>{row.type}</td><td>{money(row.amount)}</td><td><Status value={row.status} /></td><td>{row.status === 'Pending review' ? <div className="acct-inline-actions"><button type="button" onClick={() => changeStatus('concessions', row.id, 'Approved')}>Approve</button><button type="button" className="acct-danger-link" onClick={() => changeStatus('concessions', row.id, 'Declined')}>Decline</button></div> : <span className="acct-muted">Decision recorded</span>}</td></tr>)}</tbody></table></div></Panel>}
    {screen === 'refunds' && <Panel title="Refunds & fee adjustments" subtitle="Sample requests for deposits, excess payments and admission cancellations" icon={ArrowDownToLine}><div className="acct-demo-note"><CircleAlert size={15} /> Process real refunds only after checking the institution’s approved refund policy and required authorisations.</div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Request</th><th>Student</th><th>Reason</th><th>Requested on</th><th>Amount</th><th>Status</th><th>Decision</th></tr></thead><tbody>{data.refunds.map(row => <tr key={row.id}><td><strong>{row.id}</strong></td><td>{studentFor(row.studentId)?.name || row.studentId}<small>{row.studentId}</small></td><td>{row.reason}</td><td>{dateText(row.requestedOn)}</td><td><strong>{money(row.amount)}</strong></td><td><Status value={row.status} /></td><td>{row.status === 'Pending review' ? <div className="acct-inline-actions"><button type="button" onClick={() => decideRefund(row.id, 'Approved')}>Approve</button><button type="button" className="acct-danger-link" onClick={() => decideRefund(row.id, 'Declined')}>Decline</button></div> : <span className="acct-muted">{row.processedOn ? `Reviewed ${dateText(row.processedOn)}` : 'Decision recorded'}</span>}</td></tr>)}</tbody></table></div></Panel>}
    {!accountingApiScreen && !feeFinanceScreens.has(screen) && screen === 'payables' && <Panel title="Payables" subtitle="Expense vouchers awaiting approval or payment" icon={Wallet} action={<><SearchBox value={query} onChange={setQuery} placeholder="Payee or voucher" /><button className="acct-button acct-button--primary" type="button" onClick={() => setModal('expense')}><Plus size={16} /> New voucher</button></>}><div className="acct-summary-strip"><span>Open payables<strong>{money(openPayables.reduce((sum, row) => sum + Number(row.amount || 0), 0))}</strong></span><span>Awaiting approval<strong>{openPayables.filter(row => row.status === 'Pending approval').length}</strong></span><span>Approved for payment<strong>{openPayables.filter(row => row.status === 'Approved').length}</strong></span></div><ExpenseTable rows={openPayables} onStatus={changeStatus} /></Panel>}

    {screen === 'payroll-payments' && <Panel title="Payroll Payments" subtitle="Payments from the shared Staff Accounts payroll register" icon={BadgeIndianRupee} action={<SearchBox value={query} onChange={setQuery} placeholder="Employee, ID or month" />}><div className="acct-summary-strip"><span>Payroll records<strong>{filteredPayrollPayments.length}</strong></span><span>Gross payroll<strong>{money(filteredPayrollPayments.reduce((sum, row) => sum + Number(row.gross || 0), 0))}</strong></span><span>Deductions<strong>{money(filteredPayrollPayments.reduce((sum, row) => sum + Number(row.deductions || 0), 0))}</strong></span><span>Net payable<strong>{money(filteredPayrollPayments.reduce((sum, row) => sum + Number(row.net || 0), 0))}</strong></span></div><PayrollPaymentsTable rows={filteredPayrollPayments} onStatus={(row, status) => changeStatus('payroll', row.id, status)} onDetails={row => openPayrollSlip(row, 'details')} onPayslip={row => openPayrollSlip(row, 'view')} /><p className="acct-form-footnote">Records are read from the same browser workspace payroll source used by Staff Accounts. A salary record is listed once per employee and payroll month.</p></Panel>}

    {!accountingApiScreen && screen === 'payment-history' && <Panel title="Payment History" subtitle="Recorded outgoing payroll, expense and cash book payments" icon={ReceiptText} action={<SearchBox value={query} onChange={setQuery} placeholder="Enter voucher number or payee name" />}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Payment</th><th>Type</th><th>Payee</th><th>Reference</th><th>Payment date</th><th>Amount</th><th>Status</th></tr></thead><tbody>{paymentHistoryRows.map(row => <tr key={`${row.kind}-${row.id}`}><td><strong>{row.id}</strong></td><td>{row.kind}</td><td>{row.payee}</td><td>{row.reference || '—'}</td><td>{dateText(row.date)}</td><td><strong>{money(row.amount)}</strong></td><td><Status value={row.status} /></td></tr>)}</tbody></table>{!paymentHistoryRows.length && <Empty>No outgoing payments are recorded for this selection.</Empty>}</div></Panel>}

    {screen === 'expense-categories' && <Panel title="Expense Categories" subtitle="Category totals derived from the existing expense vouchers" icon={Settings2}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Category</th><th>Voucher count</th><th>Total amount</th><th>Open amount</th></tr></thead><tbody>{[...new Set(data.expenses.map(row => row.category))].map(category => { const rows = data.expenses.filter(row => row.category === category); return <tr key={category}><td><strong>{category}</strong></td><td>{rows.length}</td><td>{money(rows.reduce((sum, row) => sum + Number(row.amount || 0), 0))}</td><td>{money(rows.filter(row => row.status !== 'Paid').reduce((sum, row) => sum + Number(row.amount || 0), 0))}</td></tr> })}</tbody></table>{!data.expenses.length && <Empty>No expense categories are available until vouchers are recorded.</Empty>}</div></Panel>}

    {!accountingApiScreen && screen === 'approvals' && <div className="acct-approval-workspace"><Panel title="Expense Approvals" subtitle="Review expense vouchers awaiting a decision" icon={ClipboardCheck}><ExpenseTable rows={data.expenses.filter(row => ['Pending approval', 'Approved'].includes(row.status))} onStatus={changeStatus} /></Panel><Panel title="Payroll Approvals" subtitle="Review payroll records from Staff Accounts" icon={BadgeIndianRupee}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Employee</th><th>Employee ID</th><th>Payroll month</th><th>Net salary</th><th>Status</th><th>Action</th></tr></thead><tbody>{payrollApprovalRows.map(row => <tr key={row.id}><td><strong>{row.employee}</strong></td><td>{row.employeeId}</td><td>{row.month}</td><td><strong>{money(row.net)}</strong></td><td><Status value={row.status} /></td><td><div className="acct-inline-actions"><button type="button" onClick={() => changeStatus('payroll', row.id, 'Approved')}>{row.status === 'On Hold' ? 'Release' : 'Approve'}</button>{row.status !== 'On Hold' && <button type="button" onClick={() => changeStatus('payroll', row.id, 'On Hold')}>Hold</button>}</div></td></tr>)}</tbody></table>{!payrollApprovalRows.length && <Empty>No payroll records are awaiting approval.</Empty>}</div></Panel></div>}

    {!accountingApiScreen && !feeFinanceScreens.has(screen) && screen === 'expenses' && <Panel title="Expenses" subtitle="College expense voucher register" icon={Wallet} action={<><SearchBox value={query} onChange={setQuery} placeholder="Payee or voucher" /><button className="acct-button acct-button--primary" type="button" onClick={() => setModal('expense')}><Plus size={16} /> New voucher</button></>}><div className="acct-summary-strip"><span>Open payables<strong>{money(openExpenses)}</strong></span><span>Pending approval<strong>{data.expenses.filter(row => row.status === 'Pending approval').length}</strong></span><span>Approved<strong>{data.expenses.filter(row => row.status === 'Approved').length}</strong></span></div><ExpenseTable rows={filteredExpenses} onStatus={changeStatus} /></Panel>}
    {screen === 'payroll' && <Panel title="Payroll register" subtitle="Illustrative monthly salary, deductions and approval status" icon={BadgeIndianRupee} action={<Field label="Payroll month"><select aria-label="Payroll month" value={payrollMonth} onChange={event => setPayrollMonth(event.target.value)}>{payrollMonthOptions.map(month => <option key={month}>{month}</option>)}</select></Field>}><div className="acct-summary-strip"><span>Gross payroll<strong>{money(monthlyPayrollRows.reduce((sum, row) => sum + row.gross, 0))}</strong></span><span>Deductions<strong>{money(monthlyPayrollRows.reduce((sum, row) => sum + row.deductions, 0))}</strong></span><span>Net payable<strong>{money(monthlyPayrollRows.reduce((sum, row) => sum + row.net, 0))}</strong></span></div><div className="acct-table-wrap acct-payroll-table-wrap"><table className="acct-table acct-payroll-table"><thead><tr><th>Employee Name</th><th>Employee ID</th><th>Department</th><th>Payroll month</th><th>Gross salary</th><th>Deductions</th><th>Net salary</th><th>Status</th><th>Actions</th></tr></thead><tbody>{monthlyPayrollRows.map(row => <tr key={row.id}><td><strong>{row.employee}</strong><small>{row.id}</small></td><td>{row.employeeId}</td><td>{row.department}</td><td>{row.month}</td><td>{money(row.gross)}</td><td>{money(row.deductions)}</td><td><strong>{money(row.net)}</strong></td><td><Status value={row.status} />{row.status === 'Pending review' ? <div className="acct-inline-actions"><button type="button" onClick={() => changeStatus('payroll', row.id, 'Approved')}>Approve</button></div> : row.status === 'Approved' ? <button className="acct-inline-button" type="button" onClick={() => changeStatus('payroll', row.id, 'Paid')}>Mark paid</button> : <span className="acct-muted">Recorded</span>}</td><td><div className="acct-payroll-row-actions"><button type="button" onClick={() => openPayrollSlip(row, 'view')} aria-label={`View payslip for ${row.employee}`}><Eye size={14} />View</button><button type="button" onClick={() => downloadPayrollSlip(row)} aria-label={`Download payslip for ${row.employee}`}><Download size={14} />Download</button><button className="is-generate" type="button" onClick={() => openPayrollSlip(row, 'generate')} aria-label={`Generate payslip for ${row.employee}`}><FileText size={14} />Generate Payslip</button></div></td></tr>)}</tbody></table>{!monthlyPayrollRows.length && <Empty>No payroll sample records for this month.</Empty>}</div><p className="acct-form-footnote">Fictional payroll figures only. Verify applicable TDS, PF, ESI, professional tax and institutional policy before real payroll processing.</p></Panel>}
    {screen === 'vendors' && !feeFinanceScreens.has(screen) && <Panel title="Vendor register" subtitle="Sample supplier directory and payment terms" icon={BriefcaseBusiness} action={<><SearchBox value={query} onChange={setQuery} placeholder="Vendor or category" /><button className="acct-button acct-button--primary" type="button" onClick={() => { setForm({}); setModal('vendor') }}><Plus size={16} /> Add vendor</button></>}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Vendor</th><th>Category</th><th>Accounts contact</th><th>Payment terms</th><th>Open demo payables</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.vendors.filter(row => `${row.id} ${row.name} ${row.category}`.toLowerCase().includes(query.toLowerCase())).map(row => { const hasPayables = data.expenses.some(expense => expense.payee === row.name && expense.status !== 'Paid'); return <tr key={row.id}><td><strong>{row.name}</strong><small>{row.id}</small></td><td>{row.category}</td><td>{row.contact}</td><td>{row.terms}</td><td>{money(data.expenses.filter(expense => expense.payee === row.name && expense.status !== 'Paid').reduce((sum, expense) => sum + expense.amount, 0))}</td><td><Status value={row.status} /></td><td><button className="acct-danger-link" type="button" disabled={hasPayables} title={hasPayables ? 'Clear open demo payables before removing this vendor' : 'Remove sample vendor'} onClick={() => removeVendor(row)}>Remove</button></td></tr> })}</tbody></table>{!data.vendors.length && <Empty>No vendors yet. Add a sample supplier to begin the register.</Empty>}</div><p className="acct-form-footnote">Supplier names and contact addresses are fictional sample entries. Vendors with open payables cannot be removed.</p></Panel>}
    {screen === 'staff-claims' && !feeFinanceScreens.has(screen) && <Panel title="Staff claims & advances" subtitle="Local travel, examination duty and purchase advance settlements" icon={HandCoins}><div className="acct-demo-note"><CircleAlert size={15} /> Sample claims only. Approval and settlement buttons change browser-local demo status and do not initiate a bank transfer.</div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Claim</th><th>Claimant</th><th>Claim type</th><th>Department</th><th>Submitted</th><th>Amount</th><th>Status / action</th></tr></thead><tbody>{data.staffClaims.map(row => <tr key={row.id}><td><strong>{row.id}</strong></td><td>{row.claimant}</td><td>{row.type}</td><td>{row.department}</td><td>{dateText(row.submittedOn)}</td><td>{money(row.amount)}</td><td><Status value={row.status} />{row.status === 'Pending approval' ? <div className="acct-inline-actions"><button onClick={() => changeStatus('staffClaims', row.id, 'Approved')}>Approve</button><button className="acct-danger-link" onClick={() => changeStatus('staffClaims', row.id, 'Declined')}>Decline</button></div> : row.status === 'Approved' ? <button className="acct-inline-button" onClick={() => changeStatus('staffClaims', row.id, 'Settled')}>Mark settled</button> : <span className="acct-muted">Decision recorded</span>}</td></tr>)}</tbody></table></div></Panel>}
    {!accountingApiScreen && screen === 'budgets' && <Panel title="Budgets & funds" subtitle="Sample annual allocations and utilization by purpose" icon={Landmark}><div className="acct-budget-list">{data.budgets.map((budget, index) => <article className="acct-budget" key={budget.name}><div className="acct-budget__top"><div><strong>{budget.name}</strong><small>{budget.owner}</small></div><button type="button" className="acct-text-link" onClick={() => { setForm({ ...budget, index }); setModal('budget') }}>Edit allocation</button></div><div className="acct-budget__numbers"><span>Used <strong>{money(budget.spent)}</strong></span><span>Allocated <strong>{money(budget.allocated)}</strong></span><b>{Math.round((budget.spent / Math.max(1, budget.allocated)) * 100)}%</b></div><div className="acct-progress"><span style={{ width: `${Math.min(100, (budget.spent / Math.max(1, budget.allocated)) * 100)}%` }} /></div><small>{money(Math.max(0, budget.allocated - budget.spent))} remaining</small></article>)}</div></Panel>}
    {!accountingApiScreen && screen === 'funds-grants' && <Panel title="Restricted funds & grants" subtitle="Track each sanction separately, including balances, advances and interest" icon={Landmark} action={<><button className="acct-button acct-button--secondary" type="button" onClick={() => setScreen('utilization-certificates')}><FileCheck2 size={15} /> Utilization certificates</button><button className="acct-button acct-button--primary" type="button" onClick={() => { setForm({}); setModal('grant') }}><Plus size={16} /> Add fund</button></>}><div className="acct-summary-strip"><span>Sanctioned<strong>{money(data.grants.reduce((sum, row) => sum + row.sanctioned, 0))}</strong></span><span>Unspent / available<strong>{money(data.grants.reduce((sum, row) => sum + grantAvailable(row), 0))}</strong></span><span>UCs due or in progress<strong>{data.grants.filter(row => !['Submitted', 'Not required'].includes(row.ucStatus)).length}</strong></span></div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Fund / sanction</th><th>Source and purpose</th><th>Received</th><th>Spent</th><th>Unadjusted advances</th><th>Available</th><th>UC due / status</th><th>Action</th></tr></thead><tbody>{data.grants.map(row => <tr key={row.id}><td><strong>{row.id}</strong><small>{row.sanction}</small></td><td>{row.source}<small>{row.scheme}</small></td><td>{money(row.received)}</td><td>{money(row.spent)}</td><td>{money(row.advances)}</td><td><strong>{money(grantAvailable(row))}</strong></td><td>{dateText(row.ucDue)}<small><Status value={row.ucStatus} /></small></td><td>{row.ucStatus !== 'Submitted' && row.ucStatus !== 'Not required' && <button className="acct-inline-button" type="button" onClick={() => updateGrantUc(row.id, row.ucStatus === 'Prepared' ? 'Submitted' : 'Prepared')}>{row.ucStatus === 'Prepared' ? 'Mark submitted' : 'Prepare UC'}</button>}{!row.received && !row.spent && <button className="acct-danger-link" type="button" onClick={() => removeGrant(row)}>Remove</button>}</td></tr>)}</tbody></table>{!data.grants.length && <Empty>No restricted funds are registered. Add an approved grant or endowment.</Empty>}</div><p className="acct-form-footnote">Use grant-wise subsidiary records and reconcile unspent balance, bank interest and advances before preparing a utilization certificate. Sample values only.</p></Panel>}
    {screen === 'utilization-certificates' && <Panel title="Grant utilization certificates" subtitle="Local preparation checklist based on grant-wise receipts, expenditure and closing balances" icon={FileCheck2} action={<button className="acct-button acct-button--secondary" type="button" onClick={() => exportCsv('accountant-demo-utilization-certificates', [['Scheme','Sanction reference','Opening balance','Grant received','Interest earned','Interest returned','Expenditure','Unadjusted advances','Closing available','Due date','UC status'], ...data.grants.map(row => [row.scheme,row.sanction,row.opening,row.received,row.interest,row.interestReturned,row.spent,row.advances,grantAvailable(row),row.ucDue,row.ucStatus])])}><Download size={16} /> Export UC schedule</button>}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Scheme / sanction</th><th>Opening balance</th><th>Grant received</th><th>Interest earned / returned</th><th>Expenditure</th><th>Unadjusted advances</th><th>Closing available</th><th>Due / status</th><th>Action</th></tr></thead><tbody>{data.grants.map(row => <tr key={row.id}><td><strong>{row.scheme}</strong><small>{row.source} · {row.sanction}</small></td><td>{money(row.opening)}</td><td>{money(row.received)}</td><td>{money(row.interest)} / {money(row.interestReturned)}</td><td>{money(row.spent)}</td><td>{money(row.advances)}</td><td><strong>{money(grantAvailable(row))}</strong></td><td>{dateText(row.ucDue)}<small><Status value={row.ucStatus} /></small></td><td>{row.ucStatus !== 'Submitted' && row.ucStatus !== 'Not required' && <button className="acct-inline-button" type="button" onClick={() => updateGrantUc(row.id, row.ucStatus === 'Prepared' ? 'Submitted' : 'Prepared')}>{row.ucStatus === 'Prepared' ? 'Mark submitted' : 'Mark prepared'}</button>}</td></tr>)}</tbody></table></div><p className="acct-form-footnote">This screen prepares a fictional review schedule; it does not create or submit a government utilization certificate.</p></Panel>}
    {!accountingApiScreen && screen === 'general-ledger' && <Panel title="General ledger journal" subtitle="Balanced sample entries associated with local demonstration receipts" icon={BookOpen} action={<button className="acct-button acct-button--secondary" onClick={() => exportCsv('accountant-demo-journal', [['Journal', 'Date', 'Account', 'Reference', 'Debit', 'Credit'], ...data.journal.map(row => [row.id, row.date, row.account, row.reference, row.debit, row.credit])])}><Download size={16} /> Export journal</button>}><div className="acct-summary-strip"><span>Financial year<strong>{financialYear}</strong></span><span>Sample debits<strong>{money(data.journal.reduce((sum, row) => sum + row.debit, 0))}</strong></span><span>Sample credits<strong>{money(data.journal.reduce((sum, row) => sum + row.credit, 0))}</strong></span><span>Balance check<strong>{data.journal.reduce((sum, row) => sum + row.debit - row.credit, 0) === 0 ? 'Balanced' : 'Review'}</strong></span></div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Journal entry</th><th>Date</th><th>Account</th><th>Reference</th><th>Debit</th><th>Credit</th></tr></thead><tbody>{data.journal.map(row => <tr key={row.id}><td><strong>{row.id}</strong></td><td>{dateText(row.date)}</td><td>{row.account}</td><td>{row.reference}</td><td>{row.debit ? money(row.debit) : '—'}</td><td>{row.credit ? money(row.credit) : '—'}</td></tr>)}</tbody></table></div><p className="acct-form-footnote">This preview displays illustrative double-entry records. It does not post to a general ledger.</p></Panel>}
    {!accountingApiScreen && screen === 'trial-balance' && <Panel title="Trial balance" subtitle="Account balances derived from this browser’s illustrative journal entries" icon={FileCheck2} action={<button className="acct-button acct-button--secondary" type="button" onClick={() => exportCsv('accountant-demo-trial-balance', [['Account', 'Total debits', 'Total credits', 'Debit balance', 'Credit balance'], ...trialBalanceRows.map(row => [row.account, row.debit, row.credit, row.debitBalance, row.creditBalance])])}><Download size={16} /> Export trial balance</button>}><div className="acct-summary-strip"><span>Financial year<strong>{financialYear}</strong></span><span>Total debit balances<strong>{money(trialBalanceRows.reduce((sum, row) => sum + row.debitBalance, 0))}</strong></span><span>Total credit balances<strong>{money(trialBalanceRows.reduce((sum, row) => sum + row.creditBalance, 0))}</strong></span><span>Journal control<strong>{data.journal.reduce((sum, row) => sum + row.debit, 0) === data.journal.reduce((sum, row) => sum + row.credit, 0) ? 'Balanced' : 'Review entries'}</strong></span></div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Ledger account</th><th>Total debits</th><th>Total credits</th><th>Debit balance</th><th>Credit balance</th></tr></thead><tbody>{trialBalanceRows.map(row => <tr key={row.account}><td><strong>{row.account}</strong></td><td>{money(row.debit)}</td><td>{money(row.credit)}</td><td>{row.debitBalance ? money(row.debitBalance) : '—'}</td><td>{row.creditBalance ? money(row.creditBalance) : '—'}</td></tr>)}</tbody></table>{!trialBalanceRows.length && <Empty>No journal entries available for the selected period.</Empty>}</div><p className="acct-form-footnote">Illustrative report generated from local demo journal data. This is not a statutory financial statement.</p></Panel>}
    {!accountingApiScreen && screen === 'cashbook' && <Panel title="Daily cash book" subtitle="Illustrative cash and bank receipts and payments with a running cash balance" icon={Banknote} action={<><button type="button" className="acct-button acct-button--secondary" onClick={() => exportCsv('accountant-demo-cashbook', [['Date','Type','Particulars','Mode','Reference','Amount'], ...data.cashbook.map(row => [row.date,row.type,row.head,row.mode,row.reference,row.amount])])}><Download size={16} /> Export cash book</button><button type="button" className="acct-button acct-button--primary" onClick={() => { setForm({ type: 'Receipt', mode: 'Cash' }); setModal('cashbook-transaction') }}><Plus size={16} /> New entry</button></>}><div className="acct-summary-strip"><span>Opening balance<strong>{money(145000)}</strong></span><span>Receipts<strong>{money(cashReceipts)}</strong></span><span>Payments<strong>{money(cashPayments)}</strong></span><span>Closing cash balance<strong>{money(cashClosing)}</strong></span></div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Cash book no. / date</th><th>Particulars</th><th>Mode</th><th>Reference</th><th>Receipt</th><th>Payment</th><th>Action</th></tr></thead><tbody>{data.cashbook.map(row => <tr key={row.id}><td><strong>{row.id}</strong><small>{dateText(row.date)}</small></td><td>{row.head}</td><td>{row.mode}</td><td>{row.reference}</td><td>{row.type === 'Receipt' ? money(row.amount) : '—'}</td><td>{row.type === 'Payment' ? money(row.amount) : '·'}</td><td><button className="acct-danger-link" type="button" onClick={() => removeCashTransaction(row)}>Remove demo entry</button></td></tr>)}</tbody></table>{!data.cashbook.length && <Empty>No cash book entries. Add a receipt or payment to begin.</Empty>}</div><p className="acct-form-footnote">Each sample entry creates balanced local journal lines. Removing an entry removes its paired demo lines; no real cash or bank balance changes.</p></Panel>}
    {!accountingApiScreen && screen === 'investments' && <Panel title="Fixed deposits & investments" subtitle="Monitor institutional deposits, maturity dates and earmarked reserves" icon={CircleDollarSign} action={<button className="acct-button acct-button--primary" type="button" onClick={() => { setForm({ rate: '6.75', placed: todayKey() }); setModal('investment') }}><Plus size={16} /> Add deposit</button>}><div className="acct-summary-strip"><span>Principal under investment<strong>{money(data.investments.reduce((sum,row) => sum + Number(row.principal || 0),0))}</strong></span><span>Active deposits<strong>{data.investments.filter(row => row.status === 'Active').length}</strong></span><span>Maturity due<strong>{data.investments.filter(row => row.status === 'Maturity due').length}</strong></span></div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Deposit / bank</th><th>Purpose</th><th>Principal</th><th>Rate</th><th>Placed</th><th>Maturity</th><th>Status / action</th></tr></thead><tbody>{data.investments.map(row => <tr key={row.id}><td><strong>{row.id}</strong><small>{row.bank}</small></td><td>{row.purpose}</td><td>{money(row.principal)}</td><td>{Number(row.rate).toFixed(2)}% p.a.</td><td>{dateText(row.placed)}</td><td>{dateText(row.maturity)}</td><td><Status value={row.status} /><div className="acct-inline-actions">{row.status === 'Maturity due' && <button type="button" onClick={() => renewInvestment(row)}>Renew 1 year</button>}<button type="button" className="acct-danger-link" onClick={() => removeCashInvestment(row)}>Remove sample</button></div></td></tr>)}</tbody></table>{!data.investments.length && <Empty>No sample deposits recorded.</Empty>}</div><p className="acct-form-footnote">Fictional deposits for finance-office review. Renewal changes local dates only and does not instruct a bank.</p></Panel>}
    {!accountingApiScreen && screen === 'income-expenditure' && <Panel title="Income & expenditure statement" subtitle={`Illustrative annual statement · ${financialYear} · accrual presentation`} icon={FileText} action={<button className="acct-button acct-button--secondary" type="button" onClick={() => exportCsv('accountant-demo-income-expenditure', [['Section','Account head','Amount'], ...data.incomeLines.map(row => ['Income',row.head,row.amount]), ...data.expenditureLines.map(row => ['Expenditure',row.head,row.amount])])}><Download size={16} /> Export statement</button>}><div className="acct-two-col acct-statement-cards"><StatementTable title="Income" rows={data.incomeLines} total={data.incomeLines.reduce((sum,row) => sum + row.amount,0)} incomeExpenditure /><StatementTable title="Expenditure" rows={data.expenditureLines} total={data.expenditureLines.reduce((sum,row) => sum + row.amount,0)} incomeExpenditure /></div><div className="acct-summary-strip acct-statement-summary"><span>Excess of income over expenditure<strong>{money(data.incomeLines.reduce((sum,row) => sum + row.amount,0) - data.expenditureLines.reduce((sum,row) => sum + row.amount,0))}</strong></span><span>Financial year<strong>{financialYear}</strong></span></div><p className="acct-form-footnote">Illustrative management statement only. Figures are not audited or generated from a complete institutional ledger.</p></Panel>}
    {!accountingApiScreen && screen === 'balance-sheet' && <Panel title="Balance sheet" subtitle={`Illustrative statement of assets and liabilities · ${financialYear}`} icon={Landmark} action={<button className="acct-button acct-button--secondary" type="button" onClick={() => exportCsv('accountant-demo-balance-sheet', [['Section','Account head','Amount'], ...data.balanceLines.map(row => [row.section,row.head,row.amount])])}><Download size={16} /> Export statement</button>}><div className="acct-two-col"><StatementTable title="Assets" rows={data.balanceLines.filter(row => row.section === 'Assets')} total={data.balanceLines.filter(row => row.section === 'Assets').reduce((sum,row) => sum + row.amount,0)} /><StatementTable title="Funds & liabilities" rows={data.balanceLines.filter(row => row.section === 'Liabilities')} total={data.balanceLines.filter(row => row.section === 'Liabilities').reduce((sum,row) => sum + row.amount,0)} /></div><div className="acct-summary-strip"><span>Assets<strong>{money(data.balanceLines.filter(row => row.section === 'Assets').reduce((sum,row) => sum + row.amount,0))}</strong></span><span>Funds & liabilities<strong>{money(data.balanceLines.filter(row => row.section === 'Liabilities').reduce((sum,row) => sum + row.amount,0))}</strong></span><span>Control<strong>{data.balanceLines.filter(row => row.section === 'Assets').reduce((sum,row) => sum + row.amount,0) === data.balanceLines.filter(row => row.section === 'Liabilities').reduce((sum,row) => sum + row.amount,0) ? 'Balanced' : 'Difference to review'}</strong></span></div><p className="acct-form-footnote">Illustrative management statement only. Validate balances against audited schedules and the approved accounting basis.</p></Panel>}
    {!accountingApiScreen && screen === 'cash-flow' && <Panel title="Cash flow statement" subtitle={`Illustrative operating, investing and financing cash flows · ${financialYear}`} icon={Activity} action={<button className="acct-button acct-button--secondary" type="button" onClick={() => exportCsv('accountant-demo-cash-flow', [['Activity','Inflow / (outflow)','Direction'], ...data.cashflowLines.map(row => [row.activity,row.amount,row.direction])])}><Download size={16} /> Export statement</button>}><StatementTable title="Cash flows by activity" rows={data.cashflowLines.map(row => ({head: row.activity, amount: row.amount}))} total={data.cashflowLines.reduce((sum,row) => sum + row.amount,0)} signed /><div className="acct-summary-strip"><span>Net change in cash<strong>{money(data.cashflowLines.reduce((sum,row) => sum + row.amount,0))}</strong></span><span>Activities<strong>{data.cashflowLines.length}</strong></span><span>Financial year<strong>{financialYear}</strong></span></div><p className="acct-form-footnote">Illustrative cash flow summary; sample values are not linked to the cash book balance above.</p></Panel>}
    {!accountingApiScreen && screen === 'audit-findings' && <Panel title="Audit observations & corrective actions" subtitle="Track internal / statutory audit points, owners, due dates and closure evidence" icon={ClipboardCheck} action={<><SearchBox value={query} onChange={setQuery} placeholder="Finding, area or owner" /><button className="acct-button acct-button--primary" type="button" onClick={() => { setForm({ due: todayKey() }); setModal('audit-finding') }}><Plus size={16} /> Add observation</button></>}><div className="acct-summary-strip"><span>Open<strong>{data.auditFindings.filter(row => row.status !== 'Closed').length}</strong></span><span>In progress<strong>{data.auditFindings.filter(row => row.status === 'In progress').length}</strong></span><span>Closed<strong>{data.auditFindings.filter(row => row.status === 'Closed').length}</strong></span></div><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Observation</th><th>Area</th><th>Action owner</th><th>Due date</th><th>Status</th><th>Update</th></tr></thead><tbody>{data.auditFindings.filter(row => `${row.id} ${row.finding} ${row.area} ${row.owner}`.toLowerCase().includes(query.toLowerCase())).map(row => <tr key={row.id}><td><strong>{row.finding}</strong><small>{row.id}</small></td><td>{row.area}</td><td>{row.owner}</td><td>{dateText(row.due)}</td><td><Status value={row.status} /></td><td>{row.status !== 'Closed' ? <div className="acct-inline-actions"><button type="button" onClick={() => updateAuditFinding(row.id, row.status === 'Open' ? 'In progress' : 'Closed')}>{row.status === 'Open' ? 'Start action' : 'Close finding'}</button></div> : <span className="acct-muted">Closed</span>}</td></tr>)}</tbody></table>{!data.auditFindings.length && <Empty>No audit observations recorded.</Empty>}</div><p className="acct-form-footnote">Sample control log only. Retain official audit notes and evidence in your institution’s approved records repository.</p></Panel>}
    {screen === 'reconciliation' && <Panel title="Bank reconciliation" subtitle="Compare demonstration bank lines with local receipt references" icon={Banknote} action={<div className="acct-recon-total"><span>Unmatched</span><strong>{data.bankItems.filter(row => !row.matched).length}</strong></div>}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Bank line</th><th>Date</th><th>Reference</th><th>Amount</th><th>Receipt match</th><th>Action</th></tr></thead><tbody>{data.bankItems.map(row => { const match = data.receipts.find(receipt => receipt.reference === row.reference); return <tr key={row.id}><td><strong>{row.description}</strong><small>{row.id}</small></td><td>{dateText(row.date)}</td><td>{row.reference}</td><td>{money(row.amount)}</td><td>{row.matched ? <Status value="Reconciled" /> : match ? <span className="acct-status acct-status--warn">Possible match · {match.id}</span> : <Status value="Unmatched" />}</td><td>{row.matched ? <span className="acct-muted">Complete</span> : <button className="acct-inline-button" type="button" onClick={() => { persist({ ...data, bankItems: data.bankItems.map(item => item.id === row.id ? { ...item, matched: true } : item), audit: appendAudit(data.audit, 'Demo bank line reconciled', row.id) }); setNotice('Demo bank line marked reconciled locally.') }}>Mark reconciled</button>}</td></tr> })}</tbody></table></div><p className="acct-form-footnote">Sample reconciliation entries do not represent a live bank connection.</p></Panel>}
    {!accountingApiScreen && screen === 'tax-compliance' && <Panel title="Tax & compliance calendar" subtitle="GST, TDS and statutory review queue · sample values only" icon={ShieldCheck}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Compliance item</th><th>Tax period</th><th>Review / due date</th><th>Owner</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.compliance.map(row => <tr key={row.id}><td><strong>{row.title}</strong><small>{row.id}</small></td><td>{row.period}</td><td><input aria-label={`Set review date for ${row.title}`} type="date" value={row.dueDate || ''} onChange={event => changeComplianceDate(row.id, event.target.value)} /></td><td>{row.owner}</td><td><Status value={row.status} /></td><td>{row.status === 'Completed' ? <span className="acct-muted">Complete</span> : <button className="acct-inline-button" onClick={() => changeStatus('compliance', row.id, 'Completed')}>Mark reviewed</button>}</td></tr>)}</tbody></table></div><div className="acct-info-callout"><strong>India compliance checklist</strong><span>Use this local queue for GST return review, TDS deposit/statement tracking and applicable statutory checks. The dates are editable demo reminders, not filing advice. Confirm form names, tax treatment, registration coverage and deadlines with the institution’s tax professional and current official portals.</span><div className="acct-official-links"><a href="https://www.gst.gov.in/" target="_blank" rel="noreferrer">GST Portal <ArrowRight size={13} /></a><a href="https://www.incometax.gov.in/iec/foportal/" target="_blank" rel="noreferrer">Income Tax e-Filing <ArrowRight size={13} /></a></div></div></Panel>}
    {!accountingApiScreen && screen === 'asset-register' && <Panel title="Fixed asset register" subtitle="Sample institutional equipment inventory and purchase values" icon={BriefcaseBusiness} action={<SearchBox value={query} onChange={setQuery} placeholder="Asset or department" />}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Asset</th><th>Department</th><th>Acquisition date</th><th>Sample cost</th><th>Condition</th><th>Register status</th></tr></thead><tbody>{data.assets.filter(row => `${row.id} ${row.name} ${row.department}`.toLowerCase().includes(query.toLowerCase())).map(row => <tr key={row.id}><td><strong>{row.name}</strong><small>{row.id}</small></td><td>{row.department}</td><td>{dateText(row.acquired)}</td><td>{money(row.cost)}</td><td><Status value={row.condition} /></td><td><Status value={row.status} /></td></tr>)}</tbody></table></div><p className="acct-form-footnote">Illustrative asset records only. No depreciation or fixed-asset accounting entry is posted.</p></Panel>}
    {screen === 'documents' && <Panel title="Finance documents" subtitle="Sample circulars and working documents for the college accounts office" icon={FileText} action={<SearchBox value={query} onChange={setQuery} placeholder="Document, category or reference" />}><div className="acct-table-wrap"><table className="acct-table"><thead><tr><th>Document</th><th>Category</th><th>Reference</th><th>Updated</th><th>Status</th></tr></thead><tbody>{data.documents.filter(row => `${row.name} ${row.category} ${row.id}`.toLowerCase().includes(query.toLowerCase())).map(row => <tr key={row.id}><td><strong>{row.name}</strong></td><td>{row.category}</td><td>{row.id}</td><td>{dateText(row.date)}</td><td><Status value={row.status} /></td></tr>)}</tbody></table></div><p className="acct-form-footnote">Fictional sample index only. No institutional documents are stored or represented as official.</p></Panel>}
    {screen === 'fee-reports' && !feeFinanceScreens.has(screen) && <><div className="acct-metrics acct-metrics--three"><Metric label="Sample fees billed" value={money(data.students.reduce((sum, row) => sum + row.billed, 0))} icon={FileText} /><Metric label="Sample fees received" value={money(data.students.reduce((sum, row) => sum + row.paid, 0))} icon={CheckCircle2} tone="blue" /><Metric label="Sample outstanding" value={money(outstanding)} icon={Clock3} tone="amber" /></div><Panel title="Reports & audit" subtitle="Export the local demonstration data or review changes made in this browser" icon={FileCheck2} action={<div className="acct-toolbar"><select aria-label="Report period" value={period} onChange={event => setPeriod(event.target.value)}><option>2026–27</option><option>2025–26</option><option>2024–25</option></select><button className="acct-button acct-button--secondary" onClick={() => exportCsv('accountant-demo-fees', [['Student ID', 'Student', 'Programme', 'Billed', 'Paid', 'Balance', 'Due date'], ...data.students.map(row => [row.id, row.name, row.program, row.billed, row.paid, dueFor(row), row.dueDate])])}><Download size={16} /> Export dues CSV</button><button className="acct-button acct-button--secondary" onClick={() => exportCsv('accountant-demo-audit', [['Time', 'Action', 'Detail'], ...data.audit.map(row => [row.date, row.action, row.detail])])}><Download size={16} /> Export audit CSV</button></div>}><AuditList entries={data.audit} /></Panel></>}

    {modal === 'accounting-record' && <Modal title={`Add accounting ${form.accountingKind || 'record'}`} onClose={closeModal}><form className="acct-form" onSubmit={saveAccountingRecord}>
      <div className="acct-form-grid"><Field label="Record code"><input required maxLength="64" pattern="[A-Za-z0-9][A-Za-z0-9._/-]{0,63}" value={form.code || ''} onChange={event => setForm({ ...form, code: event.target.value })} /></Field><Field label="Description"><input required maxLength="500" value={form.description || ''} onChange={event => setForm({ ...form, description: event.target.value })} /></Field></div>
      {form.accountingKind === 'budget' && <><div className="acct-form-grid"><Field label="Accounting period ID"><input required type="number" min="1" value={form.periodId || ''} onChange={event => setForm({ ...form, periodId: event.target.value })} /></Field><Field label="Approved fund ID"><input required type="number" min="1" value={form.fundId || ''} onChange={event => setForm({ ...form, fundId: event.target.value })} /></Field></div><div className="acct-form-grid"><Field label="Expense account ID"><input required type="number" min="1" value={form.accountId || ''} onChange={event => setForm({ ...form, accountId: event.target.value })} /></Field><Field label="Allocation (₹)"><input required type="number" min="0.01" step="0.01" value={form.allocation || ''} onChange={event => setForm({ ...form, allocation: event.target.value })} /></Field></div></>}
      {form.accountingKind === 'account' && <div className="acct-form-grid"><Field label="Account category"><select value={form.category || 'EXPENSE'} onChange={event => setForm({ ...form, category: event.target.value })}>{['ASSET','LIABILITY','EQUITY','INCOME','EXPENSE'].map(value => <option key={value}>{value}</option>)}</select></Field><Field label="Cash account"><select value={form.isCash ? 'yes' : 'no'} onChange={event => setForm({ ...form, isCash: event.target.value === 'yes' })}><option value="no">No</option><option value="yes">Yes</option></select></Field></div>}
      {form.accountingKind === 'period' && <div className="acct-form-grid"><Field label="Starts on"><input required type="date" value={form.startsOn || ''} onChange={event => setForm({ ...form, startsOn: event.target.value })} /></Field><Field label="Ends on"><input required type="date" value={form.endsOn || ''} onChange={event => setForm({ ...form, endsOn: event.target.value })} /></Field></div>}
      {form.accountingKind === 'investment' && <><div className="acct-form-grid"><Field label="Institution"><input required maxLength="150" value={form.institution || ''} onChange={event => setForm({ ...form, institution: event.target.value })} /></Field><Field label="Instrument"><select value={form.instrument || 'FIXED_DEPOSIT'} onChange={event => setForm({ ...form, instrument: event.target.value })}><option value="FIXED_DEPOSIT">Fixed deposit</option><option value="OTHER">Other</option></select></Field></div><div className="acct-form-grid"><Field label="Principal (₹)"><input required type="number" min="0.01" step="0.01" value={form.principal || ''} onChange={event => setForm({ ...form, principal: event.target.value })} /></Field><Field label="Maturity date"><input type="date" value={form.maturesOn || ''} onChange={event => setForm({ ...form, maturesOn: event.target.value })} /></Field></div><Field label="Starts on"><input required type="date" value={form.startsOn || ''} onChange={event => setForm({ ...form, startsOn: event.target.value })} /></Field></>}
      {form.accountingKind === 'observation' && <><div className="acct-form-grid"><Field label="Assigned owner user ID"><input required type="number" min="1" value={form.ownerId || ''} onChange={event => setForm({ ...form, ownerId: event.target.value })} /></Field><Field label="Due on"><input required type="date" value={form.dueOn || ''} onChange={event => setForm({ ...form, dueOn: event.target.value })} /></Field></div><Field label="Evidence reference"><input required maxLength="200" value={form.evidenceRef || ''} onChange={event => setForm({ ...form, evidenceRef: event.target.value })} /></Field></>}
      {form.accountingKind === 'journal' && <><div className="acct-form-grid"><Field label="Approved period ID"><input required type="number" min="1" value={form.periodId || ''} onChange={event => setForm({ ...form, periodId: event.target.value })} /></Field><Field label="Entry date"><input required type="date" value={form.entryDate || ''} onChange={event => setForm({ ...form, entryDate: event.target.value })} /></Field></div><div className="acct-form-grid"><Field label="Debit account ID"><input required type="number" min="1" value={form.debitAccountId || ''} onChange={event => setForm({ ...form, debitAccountId: event.target.value })} /></Field><Field label="Credit account ID"><input required type="number" min="1" value={form.creditAccountId || ''} onChange={event => setForm({ ...form, creditAccountId: event.target.value })} /></Field></div><div className="acct-form-grid"><Field label="Balanced amount (₹)"><input required type="number" min="0.01" step="0.01" value={form.amount || ''} onChange={event => setForm({ ...form, amount: event.target.value })} /></Field><Field label="Cash flow class"><select value={form.flowClass || 'OPERATING'} onChange={event => setForm({ ...form, flowClass: event.target.value })}>{['OPERATING','INVESTING','FINANCING','TRANSFER'].map(value => <option key={value}>{value}</option>)}</select></Field></div></>}
      <div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">Save accounting record</button></div>
    </form></Modal>}
    {modal === 'grant' && <Modal title="Add restricted fund or grant" onClose={closeModal}><form className="acct-form" onSubmit={addGrant}><div className="acct-form-grid"><Field label="Funding source"><select value={form.source || 'AICTE'} onChange={event => setForm({ ...form, source: event.target.value })}>{['AICTE','UGC','DST','ICSSR','State Government','Institutional','Endowment','Other'].map(value => <option key={value}>{value}</option>)}</select></Field><Field label="Grant / scheme"><input required value={form.scheme || ''} onChange={event => setForm({ ...form, scheme: event.target.value })} placeholder="Sanctioned project or fund" /></Field></div><Field label="Sanction reference"><input value={form.sanction || ''} onChange={event => setForm({ ...form, sanction: event.target.value })} /></Field><div className="acct-form-grid"><Field label="Sanctioned amount (₹)"><input required type="number" min="1" value={form.sanctioned || ''} onChange={event => setForm({ ...form, sanctioned: event.target.value })} /></Field><Field label="Amount received (₹)"><input type="number" min="0" value={form.received || '0'} onChange={event => setForm({ ...form, received: event.target.value })} /></Field></div><Field label="Utilization certificate due"><input type="date" value={form.ucDue || ''} onChange={event => setForm({ ...form, ucDue: event.target.value })} /></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">Add sample fund</button></div></form></Modal>}
    {modal === 'cashbook-transaction' && <Modal title="Add cash book entry" onClose={closeModal}><form className="acct-form" onSubmit={addCashTransaction}><div className="acct-form-grid"><Field label="Entry type"><select value={form.type || 'Receipt'} onChange={event => setForm({ ...form, type: event.target.value })}><option>Receipt</option><option>Payment</option></select></Field><Field label="Payment mode"><select value={form.mode || 'Cash'} onChange={event => setForm({ ...form, mode: event.target.value })}>{['Cash','Bank transfer','UPI','Cheque'].map(value => <option key={value}>{value}</option>)}</select></Field></div><Field label="Particulars / account head"><input required value={form.head || ''} onChange={event => setForm({ ...form, head: event.target.value })} placeholder="Student fee collection, stationery, etc." /></Field><div className="acct-form-grid"><Field label="Amount (₹)"><input required type="number" min="1" value={form.amount || ''} onChange={event => setForm({ ...form, amount: event.target.value })} /></Field><Field label="Date"><input required type="date" value={form.date || todayKey()} onChange={event => setForm({ ...form, date: event.target.value })} /></Field></div><Field label="Reference"><input value={form.reference || ''} onChange={event => setForm({ ...form, reference: event.target.value })} /></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">Save sample entry</button></div></form></Modal>}
    {modal === 'investment' && <Modal title="Add fixed deposit" onClose={closeModal}><form className="acct-form" onSubmit={addInvestment}><Field label="Bank and branch"><input required value={form.bank || ''} onChange={event => setForm({ ...form, bank: event.target.value })} placeholder="Bank · Branch" /></Field><div className="acct-form-grid"><Field label="Principal (₹)"><input required type="number" min="1" value={form.principal || ''} onChange={event => setForm({ ...form, principal: event.target.value })} /></Field><Field label="Interest rate (% p.a.)"><input type="number" min="0" step="0.01" value={form.rate || ''} onChange={event => setForm({ ...form, rate: event.target.value })} /></Field></div><div className="acct-form-grid"><Field label="Placement date"><input required type="date" value={form.placed || todayKey()} onChange={event => setForm({ ...form, placed: event.target.value })} /></Field><Field label="Maturity date"><input required type="date" value={form.maturity || ''} onChange={event => setForm({ ...form, maturity: event.target.value })} /></Field></div><Field label="Purpose / fund"><input value={form.purpose || ''} onChange={event => setForm({ ...form, purpose: event.target.value })} placeholder="Corpus reserve" /></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">Add sample deposit</button></div></form></Modal>}
    {modal === 'audit-finding' && <Modal title="Add audit observation" onClose={closeModal}><form className="acct-form" onSubmit={addAuditFinding}><div className="acct-form-grid"><Field label="Audit area"><select value={form.area || 'General accounts'} onChange={event => setForm({ ...form, area: event.target.value })}>{['Payables','Grants','Student fees','Payroll','Fixed assets','Banking','Statutory compliance','General accounts'].map(value => <option key={value}>{value}</option>)}</select></Field><Field label="Action owner"><input value={form.owner || ''} onChange={event => setForm({ ...form, owner: event.target.value })} placeholder="Section / officer" /></Field></div><Field label="Observation and corrective action"><textarea required rows="3" value={form.finding || ''} onChange={event => setForm({ ...form, finding: event.target.value })} placeholder="Record the finding and required action" /></Field><Field label="Target closure date"><input type="date" value={form.due || ''} onChange={event => setForm({ ...form, due: event.target.value })} /></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">Save observation</button></div></form></Modal>}
    {modal === 'expense' && <Modal title={feeFinanceScreens.has(screen) ? 'Submit expense request' : 'Create demo expense voucher'} onClose={closeModal}><form className="acct-form" onSubmit={addExpense}>{feeFinanceScreens.has(screen) ? <><Field label="Vendor (optional)"><select value={form.vendorId || ''} onChange={event => { const vendor = feeFinanceState.vendors.find(row => String(row.vendorId) === event.target.value); setForm({ ...form, vendorId: event.target.value, payee: vendor?.vendorName || '' }) }}><option value="">Select vendor (optional)</option>{feeFinanceState.vendors.map(vendor => <option key={vendor.vendorId} value={vendor.vendorId}>{vendor.vendorCode} · {vendor.vendorName}</option>)}</select></Field><Field label="Request description"><textarea required rows="3" value={form.description || ''} onChange={event => setForm({ ...form, description: event.target.value, payee: event.target.value })} /></Field></> : <Field label="Payee / supplier"><input required value={form.payee || ''} onChange={event => setForm({ ...form, payee: event.target.value })} placeholder="e.g., ABC Scientific Supplies" /></Field>}<div className="acct-form-grid"><Field label="Category"><input required maxLength="100" value={form.category || ''} onChange={event => setForm({ ...form, category: event.target.value })} /></Field><Field label="Amount (₹)"><input required type="number" min="0.01" step="0.01" value={form.amount || ''} onChange={event => setForm({ ...form, amount: event.target.value })} /></Field></div>{!feeFinanceScreens.has(screen) && <Field label="Due date"><input type="date" value={form.dueDate || ''} onChange={event => setForm({ ...form, dueDate: event.target.value })} /></Field>}<Field label="Invoice / supporting reference"><input maxLength="200" value={form.reference || ''} onChange={event => setForm({ ...form, reference: event.target.value })} /></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">{feeFinanceScreens.has(screen) ? 'Submit request' : 'Save demo voucher'}</button></div></form></Modal>}
    {modal === 'vendor' && <Modal title={form.vendorId ? 'Update vendor' : 'Add vendor'} onClose={closeModal}><form className="acct-form" onSubmit={addVendor}><div className="acct-form-grid"><Field label="Vendor code"><input required maxLength="40" value={form.vendorCode || ''} onChange={event => setForm({ ...form, vendorCode: event.target.value })} /></Field><Field label="Vendor name"><input required maxLength="200" value={form.name || ''} onChange={event => setForm({ ...form, name: event.target.value })} /></Field></div><Field label="Contact name"><input maxLength="150" value={form.contactName || ''} onChange={event => setForm({ ...form, contactName: event.target.value })} /></Field><div className="acct-form-grid"><Field label="Email"><input type="email" maxLength="254" value={form.contact || ''} onChange={event => setForm({ ...form, contact: event.target.value })} /></Field><Field label="Phone"><input maxLength="40" value={form.phone || ''} onChange={event => setForm({ ...form, phone: event.target.value })} /></Field></div><Field label="Address"><textarea maxLength="500" rows="2" value={form.address || ''} onChange={event => setForm({ ...form, address: event.target.value })} /></Field><Field label="Status"><select value={form.status || 'ACTIVE'} onChange={event => setForm({ ...form, status: event.target.value })}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">{form.vendorId ? 'Save vendor' : 'Create vendor'}</button></div></form></Modal>}
    {modal === 'staff-request' && <Modal title="Submit staff claim or advance" onClose={closeModal}><form className="acct-form" onSubmit={addStaffFinanceRequest}><Field label="Request type"><select value={form.requestType || 'CLAIM'} onChange={event => setForm({ ...form, requestType: event.target.value })}><option value="CLAIM">Claim / reimbursement</option><option value="ADVANCE">Advance</option></select></Field><Field label="Category"><input required maxLength="100" value={form.category || ''} onChange={event => setForm({ ...form, category: event.target.value })} /></Field><Field label="Description"><textarea required maxLength="1000" rows="3" value={form.description || ''} onChange={event => setForm({ ...form, description: event.target.value })} /></Field><Field label="Amount (₹)"><input required type="number" min="0.01" step="0.01" value={form.amount || ''} onChange={event => setForm({ ...form, amount: event.target.value })} /></Field><Field label="Supporting reference (optional)"><input maxLength="200" value={form.reference || ''} onChange={event => setForm({ ...form, reference: event.target.value })} /></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">Submit request</button></div></form></Modal>}
    {modal === 'add-salary-record' && <Modal title="Add Salary Record" onClose={closeModal} showCloseButton={false} className="acct-modal--salary-record">
      <form className="acct-form acct-add-salary-form" onSubmit={saveSalaryRecord}>
        <div className="acct-salary-modal-body">
        <div className="acct-form-grid">
          <Field label="Employee Name"><select required value={form.employeeId || ''} onChange={event => { const staff = staffCandidates.find(row => row.employeeId === event.target.value); setForm({ ...form, employeeId: staff?.employeeId || '', employeeName: staff?.employee || '', department: staff?.department || '', designation: staff?.designation || '' }) }}><option value="">Select an employee</option>{staffCandidates.map(staff => <option key={staff.employeeId} value={staff.employeeId}>{staff.employee}</option>)}</select></Field>
          <Field label="Employee ID"><input readOnly value={form.employeeId || ''} placeholder="Select employee" /></Field>
          <Field label="Department"><input readOnly value={form.department || ''} placeholder="Select employee" /></Field>
          <Field label="Designation"><input readOnly value={form.designation || 'Not provided in staff data'} /></Field>
          <Field label="Payroll Month"><input required type="month" value={form.payrollMonth || ''} onChange={event => setForm({ ...form, payrollMonth: event.target.value })} /></Field>
          <Field label="Financial Year"><input readOnly value={financialYearForMonthInput(form.payrollMonth)} placeholder="Set payroll month" /></Field>
          <Field label="Basic Salary"><input required type="number" min="0" step="0.01" placeholder="e.g. 35000" value={form.basicSalary ?? ''} onChange={event => setForm({ ...form, basicSalary: event.target.value })} /></Field>
          <Field label="House Rent Allowance (HRA)"><input required type="number" min="0" step="0.01" placeholder="e.g. 14000" value={form.hra ?? ''} onChange={event => setForm({ ...form, hra: event.target.value })} /></Field>
          <Field label="Dearness Allowance (DA)"><input required type="number" min="0" step="0.01" placeholder="e.g. 5000" value={form.da ?? ''} onChange={event => setForm({ ...form, da: event.target.value })} /></Field>
          <Field label="Other Allowances"><input required type="number" min="0" step="0.01" placeholder="e.g. 6000" value={form.otherAllowances ?? ''} onChange={event => setForm({ ...form, otherAllowances: event.target.value })} /></Field>
          <Field label="Provident Fund (PF)"><input required type="number" min="0" step="0.01" placeholder="e.g. 4200" value={form.pf ?? ''} onChange={event => setForm({ ...form, pf: event.target.value })} /><small className="acct-field-helper">Employee provident fund contribution.</small></Field>
          <Field label="Professional Tax"><input required type="number" min="0" step="0.01" placeholder="e.g. 200" value={form.professionalTax ?? ''} onChange={event => setForm({ ...form, professionalTax: event.target.value })} /></Field>
          <Field label="TDS"><input required type="number" min="0" step="0.01" placeholder="e.g. 1500" value={form.tds ?? ''} onChange={event => setForm({ ...form, tds: event.target.value })} /><small className="acct-field-helper">Tax Deducted at Source (if applicable).</small></Field>
          <Field label="Other Deductions"><input required type="number" min="0" step="0.01" placeholder="e.g. 500" value={form.otherDeductions ?? ''} onChange={event => setForm({ ...form, otherDeductions: event.target.value })} /></Field>
          <div className="acct-salary-calculation-summary">
            <Field label="Gross Salary"><input readOnly value={money(Number(form.basicSalary || 0) + Number(form.hra || 0) + Number(form.da || 0) + Number(form.otherAllowances || 0))} /></Field>
            <Field label="Total Deductions"><input readOnly value={money(Number(form.pf || 0) + Number(form.professionalTax || 0) + Number(form.tds || 0) + Number(form.otherDeductions || 0))} /></Field>
            <Field label="Net Salary"><input readOnly value={money(Number(form.basicSalary || 0) + Number(form.hra || 0) + Number(form.da || 0) + Number(form.otherAllowances || 0) - Number(form.pf || 0) - Number(form.professionalTax || 0) - Number(form.tds || 0) - Number(form.otherDeductions || 0))} /></Field>
          </div>
        </div>
        </div>
        <div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button type="submit" className="acct-button acct-button--primary">Save</button></div>
      </form>
    </Modal>}
    {modal === 'add-staff' && <Modal title="Add Staff Account Details" onClose={closeModal} showCloseButton={false} className="acct-modal--staff-details">
      <form className="acct-form acct-add-staff-form" onSubmit={saveStaff}>
        {staffFormError && <p className="acct-staff-form-error" role="alert">{staffFormError}</p>}
        <section className="acct-staff-form-section">
          <h3>Bank Account Details</h3>
          <div className="acct-form-grid">
            <div className="acct-field acct-staff-picker-field" ref={staffPickerRef}><span>Account Holder Name</span><div className="acct-staff-picker"><button type="button" className="acct-staff-picker__trigger" aria-label="Search and select an existing staff member" aria-haspopup="listbox" aria-expanded={staffPickerOpen} onClick={() => { setStaffPickerQuery(''); setStaffPickerOpen(open => !open) }}><Search size={16} /><span>{form.bankAccountHolderName || 'Search existing staff'}</span>{form.employeeId && <small>{form.employeeId}</small>}<ChevronDown size={16} /></button>{staffPickerOpen && <div className="acct-staff-picker__menu"><label className="acct-staff-picker__search"><Search size={15} /><input type="search" autoFocus value={staffPickerQuery} onChange={event => setStaffPickerQuery(event.target.value)} placeholder="Search by employee name or ID" /></label><div className="acct-staff-picker__options" role="listbox" aria-label="Existing staff records">{staffCandidates.filter(staff => `${staff.employee || ''} ${staff.employeeId || ''}`.toLowerCase().includes(staffPickerQuery.trim().toLowerCase())).map(staff => <button type="button" role="option" aria-selected={form.employeeId === staff.employeeId} key={staff.employeeId} onClick={() => chooseBankAccountHolder(staff)}><span><strong>{staff.employee}</strong><small>{staff.employeeId}</small></span>{form.employeeId === staff.employeeId && <Check size={15} />}</button>)}{!staffCandidates.some(staff => `${staff.employee || ''} ${staff.employeeId || ''}`.toLowerCase().includes(staffPickerQuery.trim().toLowerCase())) && <p className="acct-staff-picker__empty">No existing staff match this search.</p>}</div></div>}</div></div>
            <Field label="Bank Name"><input required maxLength={120} value={form.bankName || ''} onChange={event => setForm({ ...form, bankName: event.target.value })} /></Field>
            <Field label="Branch Name"><input required maxLength={120} value={form.branchName || ''} onChange={event => setForm({ ...form, branchName: event.target.value })} /></Field>
            <Field label="Account Number"><input required type="password" inputMode="numeric" autoComplete="new-password" minLength={9} maxLength={18} pattern="[0-9]{9,18}" title="Enter 9 to 18 digits" value={form.bankAccountNumber || ''} onChange={event => setForm({ ...form, bankAccountNumber: event.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="Confirm Account Number"><input required type="password" inputMode="numeric" autoComplete="new-password" minLength={9} maxLength={18} pattern="[0-9]{9,18}" title="Re-enter the 9 to 18 digit account number" value={form.confirmAccountNumber || ''} onChange={event => setForm({ ...form, confirmAccountNumber: event.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="IFSC Code"><input required type="text" maxLength={11} minLength={11} pattern="[A-Z]{4}0[A-Z0-9]{6}" title="Enter a valid 11-character IFSC code, for example ABCD0123456" value={form.ifscCode || ''} onChange={event => setForm({ ...form, ifscCode: event.target.value.toUpperCase().replace(/\s/g, '') })} /></Field>
            <Field label="Account Type"><select required value={form.accountType || 'Savings'} onChange={event => setForm({ ...form, accountType: event.target.value })}><option>Savings</option><option>Current</option></select></Field>
            <Field label="Bank Branch Address"><input required maxLength={240} value={form.bankBranchAddress || ''} onChange={event => setForm({ ...form, bankBranchAddress: event.target.value })} /></Field>
          </div>
        </section>
        <div className="acct-modal-actions"><button type="submit" className="acct-button acct-button--primary">Save</button><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button></div>
      </form>
    </Modal>}
    {modal === 'profile' && <Modal title="Edit accountant profile" onClose={closeModal}><form className="acct-form" onSubmit={saveProfile}><Field label="Full name"><input required value={profileForm.name || ''} onChange={event => setProfileForm({ ...profileForm, name: event.target.value })} /></Field><Field label="Employee ID"><input readOnly value={profileForm.employeeId || ''} /></Field><Field label="Designation"><input value={profileForm.designation || ''} onChange={event => setProfileForm({ ...profileForm, designation: event.target.value })} /></Field><Field label="Department"><input value={profileForm.department || ''} onChange={event => setProfileForm({ ...profileForm, department: event.target.value })} /></Field><Field label="Official email"><input type="email" value={profileForm.email || ''} onChange={event => setProfileForm({ ...profileForm, email: event.target.value })} /></Field><Field label="Contact number"><input type="tel" value={profileForm.phone || ''} onChange={event => setProfileForm({ ...profileForm, phone: event.target.value })} /></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">Save profile</button></div></form></Modal>}
    {modal === 'plan' && <Modal title="Add sample fee plan" onClose={closeModal}><form className="acct-form" onSubmit={addPlan}><Field label="Programme"><input required value={form.name || ''} onChange={event => setForm({ ...form, name: event.target.value })} placeholder="B.Tech programme" /></Field><div className="acct-form-grid">{[['tuition', 'Tuition'], ['lab', 'Laboratory'], ['development', 'Development'], ['exam', 'Examination']].map(([key, label]) => <Field key={key} label={`${label} fee (₹)`}><input type="number" min="0" value={form[key] || ''} onChange={event => setForm({ ...form, [key]: event.target.value })} /></Field>)}</div><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">Add sample plan</button></div></form></Modal>}
    {modal === 'budget' && <Modal title="Update sample budget allocation" onClose={closeModal}><form className="acct-form" onSubmit={event => { event.preventDefault(); const updated = data.budgets.map((row, index) => index === form.index ? { ...row, allocated: Number(form.allocated) || row.allocated } : row); persist({ ...data, budgets: updated, audit: appendAudit(data.audit, 'Demo budget allocation updated', form.name) }); closeModal(); setNotice('Sample budget allocation saved locally.') }}><Field label="Budget"><input readOnly value={form.name || ''} /></Field><Field label="Annual allocation (₹)"><input type="number" min={form.spent || 0} value={form.allocated || ''} onChange={event => setForm({ ...form, allocated: event.target.value })} /></Field><div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Cancel</button><button className="acct-button acct-button--primary">Save allocation</button></div></form></Modal>}
    {modal === 'receipt' && receiptView && <Modal title={receiptView.receiptNumber ? 'Payment receipt' : 'Demo payment receipt'} onClose={closeModal}><div className="acct-receipt"><div className="acct-receipt__mark"><ReceiptText size={21} /><span>{receiptView.receiptNumber ? 'OFFICIAL RECEIPT' : 'DEMO RECEIPT'}</span></div><h3>Payment received</h3><strong className="acct-receipt__amount">{money(receiptView.totalAmount ?? receiptView.amount)}</strong><dl><div><dt>Receipt number</dt><dd>{receiptView.receiptNumber || receiptView.id}</dd></div><div><dt>Student</dt><dd>{receiptView.studentName || studentFor(receiptView.studentId)?.name || receiptView.studentId}</dd></div><div><dt>Student ID</dt><dd>{receiptView.studentCode || receiptView.studentId}</dd></div><div><dt>Payment method</dt><dd>{receiptView.paymentMode || receiptView.method}</dd></div><div><dt>Reference</dt><dd>{receiptView.transactionReference || receiptView.reference || '—'}</dd></div><div><dt>Date</dt><dd>{dateText(receiptView.issuedAt || receiptView.date)}</dd></div></dl>{!receiptView.receiptNumber && <p>Demonstration only. This receipt is not an official institutional payment record.</p>}</div><div className="acct-modal-actions"><button className="acct-button acct-button--secondary" onClick={closeModal}>Close</button><button className="acct-button acct-button--primary" onClick={() => window.print()}><Printer size={16} /> Print receipt</button></div></Modal>}
    {modal === 'payroll-slip' && selectedPayrollSlip && <Modal title={payrollSlipMode === 'generate' ? 'Generate Payslip' : payrollSlipMode === 'details' ? 'Payroll Payment Details' : 'View Payslip'} onClose={closeModal}>
      <article className="acct-payroll-slip">
        <header><span><FileText size={19} /></span><div><h3>EMPLOYEE SALARY SLIP</h3><p>Pirnav Engineering College</p></div></header>
        <p className="acct-payroll-slip__notice"><CircleAlert size={15} /> This is an existing demonstration payroll record. Itemized salary components and designation are not present in the source data; unavailable amounts are shown as such. This preview is not an official payslip or proof of payment.</p>
        <dl className="acct-payroll-slip__employee">
          {[
            ['Employee Name', selectedPayrollSlip.employee], ['Employee ID', selectedPayrollSlip.employeeId],
            ['Department', selectedPayrollSlip.department], ['Designation', selectedPayrollSlip.designation || 'Not provided in payroll data'],
            ['Payroll Month', selectedPayrollSlip.month], ['Financial Year', payPeriodFinancialYear(selectedPayrollSlip.month)],
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <div className="acct-payroll-slip__amounts">{payrollComponentRows(selectedPayrollSlip).map(([label, value]) => <div key={label} className={label.startsWith('Net Salary') ? 'is-net' : ''}><span>{label}</span><strong>{value == null ? 'Not itemized in source record' : money(value)}</strong></div>)}</div>
        <p className="acct-form-footnote">Payroll status: <Status value={selectedPayrollSlip.status} /></p>
        <div className="acct-modal-actions"><button type="button" className="acct-button acct-button--secondary" onClick={closeModal}>Close</button><button type="button" className="acct-button acct-button--primary" onClick={() => downloadPayrollSlip(selectedPayrollSlip)}><Download size={15} /> Download PDF</button></div>
      </article>
    </Modal>}
  </main>
}

function SearchBox({ value, onChange, placeholder }) { return <label className="acct-search"><Search size={15} /><input value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} /></label> }
function Status({ value }) { const tone = /locally recorded|pending|hold/i.test(value) ? 'warn' : /paid|approved|active|recorded|reconciled|confirmed/i.test(value) ? 'good' : /declined|overdue/i.test(value) ? 'bad' : 'warn'; return <span className={`acct-status acct-status--${tone}`}>{value}</span> }
function StudentTable({ rows, showDue = false, onOpen }) {
  return <PaginatedTable><table className="acct-table"><thead><tr><th>Student</th><th>Programme</th><th>Academic year</th><th>Fees billed</th><th>Paid</th><th>Balance</th>{showDue && <th>Due date</th>}<th>Status</th></tr></thead><tbody>{rows.map(row => { const due = Math.max(0, row.billed - row.paid); return <tr key={row.id}><td><button type="button" className="acct-student-link" onClick={() => onOpen?.(row.id)}><span className="acct-avatar">{initials(row.name)}</span><span><strong>{row.name}</strong><small>{row.id}</small></span></button></td><td>{row.program}<small>{row.year}</small></td><td>{row.term}</td><td>{money(row.billed)}</td><td>{money(row.paid)}</td><td><strong>{money(due)}</strong></td>{showDue && <td>{dateText(row.dueDate)}</td>}<td><Status value={row.status} /></td></tr>})}</tbody></table>{!rows.length && <Empty>No student accounts match these filters.</Empty>}</PaginatedTable>
}
function ReceiptTable({ rows, students, onView }) { return <PaginatedTable><table className="acct-table"><thead><tr><th>Receipt</th><th>Student</th><th>Date</th><th>Method</th><th>Reference</th><th>Amount</th><th>Status</th><th /></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td><strong>{row.id}</strong></td><td>{students.find(student => student.id === row.studentId)?.name || row.studentId}<small>{row.studentId}</small></td><td>{dateText(row.date)}</td><td>{row.method}</td><td>{row.reference}</td><td><strong>{money(row.amount)}</strong></td><td><Status value={row.status} /></td><td><button className="acct-icon-button" aria-label={`View ${row.id}`} onClick={() => onView(row)}><Printer size={15} /></button></td></tr>)}</tbody></table>{!rows.length && <Empty>No receipts match this search.</Empty>}</PaginatedTable> }
function ExpenseTable({ rows, onStatus }) { return <PaginatedTable><table className="acct-table"><thead><tr><th>Voucher</th><th>Payee</th><th>Category</th><th>Due date</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td><strong>{row.id}</strong><small>{row.reference}</small></td><td>{row.payee}</td><td>{row.category}</td><td>{dateText(row.dueDate)}</td><td><strong>{money(row.amount)}</strong></td><td><Status value={row.status} /></td><td>{row.status === 'Pending approval' ? <div className="acct-inline-actions"><button onClick={() => onStatus('expenses', row.id, 'Approved')}>Approve</button><button className="acct-danger-link" onClick={() => onStatus('expenses', row.id, 'Declined')}>Decline</button></div> : row.status === 'Approved' ? <button className="acct-inline-button" onClick={() => onStatus('expenses', row.id, 'Paid')}>Mark paid</button> : <span className="acct-muted">—</span>}</td></tr>)}</tbody></table>{!rows.length && <Empty>No expense vouchers match this search.</Empty>}</PaginatedTable> }
function PayrollPaymentsTable({ rows, onStatus, onDetails, onPayslip }) {
  return <PaginatedTable className="acct-table-wrap acct-payroll-payment-wrap"><table className="acct-table"><thead><tr><th>Employee</th><th>Employee ID</th><th>Payroll month</th><th>Gross salary</th><th>Deductions</th><th>Net salary</th><th>Payment status</th><th>Payment date</th><th>Action</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td><strong>{row.employee}</strong></td><td>{row.employeeId}</td><td>{row.month}</td><td>{money(row.gross)}</td><td>{money(row.deductions)}</td><td><strong>{money(row.net)}</strong></td><td><Status value={row.status} /></td><td>{dateText(row.paymentDate)}</td><td><div className="acct-payroll-payment-actions"><button type="button" onClick={() => onDetails(row)}>View Details</button><button type="button" onClick={() => onPayslip(row)}>View Payslip</button>{row.status === 'Approved' ? <button type="button" onClick={() => onStatus(row, 'Paid')}>Mark paid</button> : ['Pending review', 'Pending', 'Locally recorded', 'On Hold'].includes(row.status) ? <button type="button" onClick={() => onStatus(row, 'Approved')}>{row.status === 'On Hold' ? 'Release' : 'Approve'}</button> : null}</div></td></tr>)}</tbody></table>{!rows.length && <Empty>No payroll records match this search.</Empty>}</PaginatedTable>
}
function Ledger({ student, receipts }) {
  const activity = [{ id: `assessment-${student.id}`, kind: 'assessment', term: student.term, amount: student.billed }, ...receipts.map(receipt => ({ ...receipt, kind: 'payment' }))]
  return <div className="acct-ledger"><div className="acct-ledger__identity"><span className="acct-avatar acct-avatar--large">{initials(student.name)}</span><div><h3>{student.name}</h3><p>{student.id} · {student.program} · {student.year}</p></div><span className="acct-status acct-status--good">{student.status}</span></div><div className="acct-metrics acct-metrics--three"><Metric label="Assessed" value={money(student.billed)} icon={FileText} /><Metric label="Payments" value={money(student.paid)} icon={CheckCircle2} tone="blue" /><Metric label="Balance due" value={money(Math.max(0, student.billed - student.paid))} icon={Clock3} tone="amber" /></div><h3 className="acct-subheading">Account activity</h3><PaginatedItems items={activity} itemKey={item => item.id} recordLabel="activities" renderItem={item => item.kind === 'assessment' ? <div className="acct-ledger-entry" key={item.id}><span><CalendarDays size={17} /></span><div><strong>Academic year assessment · {item.term}</strong><small>Annual tuition and institutional fees</small></div><b>{money(item.amount)}</b></div> : <div className="acct-ledger-entry" key={item.id}><span><ArrowDownToLine size={17} /></span><div><strong>Payment recorded · {item.method}</strong><small>{dateText(item.date)} · {item.id}</small></div><b className="acct-positive">- {money(item.amount)}</b></div>} /></div>
}
function AuditList({ entries }) { return <PaginatedItems items={entries} itemKey={entry => entry.id} recordLabel="activities" className="acct-audit-list" renderItem={entry => <article key={entry.id}><span className="acct-audit-dot"><Check size={14} /></span><div><strong>{entry.action}</strong><small>{entry.detail}</small></div><time>{new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(entry.date))}</time></article>} /> }

