import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createEmptyCanonicalStudent,
  isAllocatedRollNumber,
  normalizeCanonicalStudent,
  studentFullName,
  studentInitials,
  studentQuotaDisplay,
  formatAddress,
  formatMoney,
  normalizeAddressObj,
  dateInputValue,
  tenDigitMobile,
  apiAssetUrl,
  REQUIRED_FIELDS,
  DOCUMENTS_CONFIG,
} from './studentCanonicalModel.js'

test('canonical student factory creates expected full structure without missing sections', () => {
  const empty = createEmptyCanonicalStudent()
  assert.ok(empty.application)
  assert.ok(empty.personal)
  assert.ok(empty.contact)
  assert.ok(empty.parents)
  assert.ok(empty.academic)
  assert.ok(empty.previousEducation)
  assert.ok(empty.admission)
  assert.ok(empty.fees)
  assert.ok(empty.documents)
  assert.equal(typeof empty.application.registrationNumber, 'string')
  assert.equal(empty.personal.nationality, 'Indian')
  assert.equal(empty.admission.hostel, 'No')
  assert.equal(empty.admission.transport, 'No')
})

test('normalizes flat and nested student data seamlessly', () => {
  const apiStudent = {
    admissionId: 'ADM-101',
    studentId: 'STU-202',
    status: 'APPROVED',
    firstName: 'Arun',
    middleName: 'Kumar',
    lastName: 'Reddy',
    studentMobile: '9876543210',
    email: 'arun.reddy@example.com',
    currentAddressLine1: 'Flat 402, Green Towers',
    city: 'Hyderabad',
    district: 'Hyderabad',
    state: 'Telangana',
    pincode: '500081',
    fatherName: 'Venkata Reddy',
    fatherMobile: '9876500001',
    academicYear: '2024-2025',
    course: 'B.Tech',
    department: 'Computer Science',
    branch: 'CSE',
    section: 'A',
    semester: '1',
    quota: 'Convenor',
    tenthBoard: 'State Board',
    tenthInstitution: 'Model High School',
    tuitionFee: '75000',
    admissionFee: '5000',
  }

  const normalized = normalizeCanonicalStudent(apiStudent)

  assert.equal(normalized.id, 'STU-202')
  assert.equal(normalized.admissionId, 'ADM-101')
  assert.equal(normalized.studentId, 'STU-202')
  assert.equal(normalized.status, 'APPROVED')
  assert.equal(studentFullName(normalized), 'Arun Kumar Reddy')
  assert.equal(studentInitials(normalized), 'AK')
  assert.equal(studentQuotaDisplay(normalized), 'Convenor')
  assert.equal(normalized.contact.mobile, '9876543210')
  assert.equal(normalized.contact.currentAddress.line1, 'Flat 402, Green Towers')
  assert.equal(normalized.contact.currentAddress.city, 'Hyderabad')
  assert.equal(normalized.contact.currentAddress.pincode, '500081')
  assert.equal(normalized.parents.father.name, 'Venkata Reddy')
  assert.equal(normalized.parents.father.mobile, '9876500001')
  assert.equal(normalized.academic.section, 'A')
  assert.equal(normalized.academic.semester, '1')
  assert.equal(normalized.previousEducation.tenth.board, 'State Board')
  assert.equal(normalized.previousEducation.tenth.institution, 'Model High School')
  assert.equal(normalized.fees.tuitionFee, '75000')
})

test('formats address correctly and handles object unwrapping', () => {
  const addr = {
    line1: 'Road No 12',
    line2: 'Banjara Hills',
    city: 'Hyderabad',
    state: 'Telangana',
    pincode: '500034',
    country: 'India',
  }
  const formatted = formatAddress(addr)
  assert.equal(formatted, 'Road No 12, Banjara Hills, Hyderabad, Telangana, 500034')

  const normalized = normalizeAddressObj('Main Road, Vijayawada')
  assert.equal(normalized.line1, 'Main Road, Vijayawada')
  assert.equal(normalized.country, 'India')
})

test('formats currency in Indian Rupees format', () => {
  assert.equal(formatMoney('50000').replace(/\s+/g, ' '), '₹50,000')
  assert.equal(formatMoney(75000).replace(/\s+/g, ' '), '₹75,000')
})

test('parses and standardizes 10-digit mobile and date formats', () => {
  assert.equal(tenDigitMobile('+91 98765 43210'), '9876543210')
  assert.equal(tenDigitMobile('9876543210'), '9876543210')
  assert.equal(dateInputValue('2024-08-15T10:30:00Z'), '2024-08-15')
  assert.equal(dateInputValue('15/08/2024'), '2024-08-15')
})

test('preserves genuinely allocated roll numbers and never fabricates dummy ones for admission/registration codes', () => {
  assert.equal(isAllocatedRollNumber('26CSE001', 'ADM2026002', 'REG-2026-483277'), true)
  assert.equal(isAllocatedRollNumber('ADM2026088', 'ADM2026088', 'REG-2026-468699'), false)
  assert.equal(isAllocatedRollNumber('REG-2026-633933', 'REG-2026-633933', 'REG-2026-633933'), false)

  const allocated = normalizeCanonicalStudent({
    studentId: 2,
    admissionId: 2,
    status: 'APPROVED',
    studentCode: '26CSE001',
    admissionNumber: 'ADM2026002',
    registrationNumber: 'REG-2026-483277',
    branch: 'CSE',
    academicYear: '2026-27',
  })
  assert.equal(allocated.rollNumber, '26CSE001')
  assert.equal(allocated.academic.rollNumber, '26CSE001')

  const unallocated = normalizeCanonicalStudent({
    studentId: 25,
    admissionId: 88,
    status: 'APPROVED',
    studentCode: 'ADM2026088',
    admissionNumber: 'ADM2026088',
    registrationNumber: 'REG-2026-468699',
    branch: 'CSE',
    academicYear: '2026-27',
  })
  assert.equal(unallocated.rollNumber, '')
  assert.equal(unallocated.academic.rollNumber, '')
})
