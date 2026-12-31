import test from 'node:test'
import assert from 'node:assert/strict'
import { validateDocument, documentCategories, normalizeDocumentCategory } from './staffDocumentsStore.js'
test('personal document upload accepts supported non-empty files up to 5 MB', () => {
  for (const type of ['application/pdf', 'image/jpeg', 'image/png']) assert.equal(validateDocument({ type, size: 5 * 1024 * 1024 }), '')
})
test('personal document upload rejects empty, oversized and unsupported files', () => {
  assert.match(validateDocument(null), /non-empty/)
  assert.match(validateDocument({ type: 'application/pdf', size: 0 }), /non-empty/)
  assert.match(validateDocument({ type: 'application/pdf', size: 5 * 1024 * 1024 + 1 }), /5 MB/)
  assert.match(validateDocument({ type: 'text/html', size: 100 }), /PDF, JPG or PNG/)
})
test('document categories cover non-teaching employment and payroll records', () => {
  assert.deepEqual(documentCategories, [
    'Identity Documents',
    'Educational Qualifications',
    'Employment & Service Records',
    'Salary & Payroll',
    'Leave & Medical Documents',
    'Training & Certifications',
    'Performance & Appraisal',
    'Other Documents',
  ])
})
test('document category normalization maps common document types', () => {
  assert.equal(normalizeDocumentCategory('Aadhaar Card'), 'Identity Documents')
  assert.equal(normalizeDocumentCategory('Academic Credentials'), 'Educational Qualifications')
  assert.equal(normalizeDocumentCategory('Appointment Letter'), 'Employment & Service Records')
  assert.equal(normalizeDocumentCategory('Monthly Payslip'), 'Salary & Payroll')
  assert.equal(normalizeDocumentCategory('Medical Certificate'), 'Leave & Medical Documents')
  assert.equal(normalizeDocumentCategory('Training Certificate'), 'Training & Certifications')
  assert.equal(normalizeDocumentCategory('Annual Performance Appraisal'), 'Performance & Appraisal')
  assert.equal(normalizeDocumentCategory('Miscellaneous'), 'Other Documents')
})
