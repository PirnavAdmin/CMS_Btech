import { calculateCompletion, completionSchemas } from '../../../utils/recordCompletion'
import { CompletionSummary } from '../../../components/RecordCompletion'
import FilterPanel from '../../../components/FilterPanel'
import StudentDocumentActions from '../../../components/StudentDocumentActions'
import { studentIntegrationFees } from '../../../utils/studentIntegrationFees'
import PageHeader from '../../../components/PageHeader'
import ViewDialog from '../../../components/ViewDialog'
import { useScreenAccess } from '../../../auth/ScreenAccess'
import { uploadAdmissionDocuments, admissionDecisionAllowed } from '../../../utils/admissionDocumentWorkflow'
import { ADMISSION_QUOTAS } from '../../../utils/admissionQuotaOptions'
import { ProjectSelect } from '../../../components/SearchableSelect'
import { Link } from 'react-router-dom'

import useCollegeState from '../../../hooks/useCollegeState'
import { admissionPreview } from '../../../utils/admissionPreview'
import { newestFirst, rememberCreated } from '../../../utils/newestFirst'
import { admissionDetailSections } from '../../../utils/recordDetailSections'
import useToastState from '../../../hooks/useToastState'
import { isApiResult } from '../../../utils/exportProvenance'
import ExportMenu, { PrintDetailsButton } from '../../../components/ExportMenu'
import { printSingleRecord } from '../../../utils/exportUtils'
import { admissionColumns } from '../../../utils/exportColumns'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FiAlertCircle, FiArrowLeft, FiArrowRight, FiBookOpen, FiCamera, FiCheck, FiCheckCircle, FiChevronLeft, FiChevronRight, FiClock, FiCreditCard, FiEdit2, FiEye, FiFileText, FiFilter, FiGrid, FiHome, FiInbox, FiPhone, FiPlus, FiPrinter, FiSave, FiSearch, FiShield, FiTrash2, FiUploadCloud, FiUser, FiUsers, FiX } from 'react-icons/fi'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import DashboardLayout from '../../../layouts/DashboardLayout'
import TablePagination, { PAGE_SIZE } from '../../../components/TablePagination'
import CompactSummary from '../../../components/CompactSummary'
import StatusBadge from '../../../components/StatusBadge'
import { academicYearApi, facilityFeePlanApi, admissionFeePlanApi, feeReimbursementApi, branchApi, courseApi, departmentApi, globalSettingsApi, lookupIndianPincode, studentAdmissionApi, studentAcademicDetailsApi, studentAdmissionStatusApi, studentDocumentApi, studentFeeApi, studentParentApi, studentPreviousEducationApi } from '../../../api/apiEndpoints'
import { getDemoAdmissionById, mergeWithDemoAdmissions } from './demoAdmissions'
import { EMAIL_LOCAL_PART_PATTERN } from '../../../utils/emailValidation.js'
import { getOperationalAcademicYearOptions } from '../../../utils/academicYearUtils'
import { calculateCourseBatch, normalizedCourseDurationYears } from '../../../utils/courseDuration'
import { matchRegulationForBatch } from '../../../utils/regulationUtils'
import { admissionSemesterOptions, resolveAdmissionAcademicIds, currentAdmissionSemester, admissionSemesterError, resetAdmissionAcademicDependents } from '../../../utils/admissionAcademicMapping'
import { getColleges, getSemesters } from '../../../auth/collegeApi'
import eventBus, { ERP_EVENTS } from '../../../services/eventBus'
import {
  apiAssetUrl,
  blankAddress,
  createEmptyCanonicalStudent,
  dateInputValue,
  DOCUMENTS_CONFIG,
  formatAddress,
  formatDateTime,
  formatDisplay,
  formatMoney,
  HOSTEL_FEES_DEFAULT,
  normalizeAddressObj,
  normalizeAdmissionStatus,
  normalizeCanonicalStudent,
  readAdmissionPhoto,
  REQUIRED_FIELDS,
  saveAdmissionPhoto,
  studentFullName,
  studentInitials,
  studentQuotaDisplay,
  tenDigitMobile,
} from '../../../utils/studentCanonicalModel'
import { useAcademic } from '../../../context/AcademicContext'
import { readFeeWorkspace, readHostelStructures, readTransportStructures, matchingAdmissionFeeStructures, feeTotal, feeMoney, quotaMatches } from '../../../services/feeStructureService'
import './StudentAdmission.css'


const STEPS = ['Personal Details', 'Academic Details', 'Parent Details', 'Documents', 'Fee Information', 'Review']
const LEGACY_STEP_TO_MAIN = [0, 1, 2, 0, 1, 1, 4, 3]
const STEP_ICONS = [FiUser, FiPhone, FiUsers, FiBookOpen, FiFileText, FiHome, FiInbox, FiUploadCloud]
const STATUS = { DRAFT: 'Draft', PENDING: 'Pending', SUBMITTED: 'Submitted', APPLICATION_SUBMITTED: 'Submitted', UNDER_REVIEW: 'Under Review', VERIFIED: 'Verified', APPROVED: 'Approved', CORRECTION_REQUIRED: 'Correction Required', REJECTED: 'Rejected' }
const normalizeStatus = raw => normalizeAdmissionStatus(raw)
const formatFeeStatus = value => String(value || 'Pending').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\b\w/g, character => character.toUpperCase())
const admissionFeeStatus = value => {
  const status = String(value ?? '').trim()
  return !status || status.toLowerCase() === 'unavailable' ? 'In Progress' : status
}
const formatPaymentPreference = value => {
  if (!value) return 'Full Payment'
  const val = String(value).trim().toUpperCase()
  if (val === 'ONE_TIME' || val === 'FULL_PAYMENT' || val === 'ANNUAL') return 'Full Payment'
  if (val === 'TERM_WISE' || val === 'INSTALLMENT' || val === 'SEMESTER_WISE' || val === 'TERM-WISE PAYMENT') return 'Term-wise Payment'
  return String(value).replace(/[_-]+/g, ' ').toLowerCase().replace(/\b\w/g, character => character.toUpperCase())
}
// Activation is owned by the backend. Only surface an email confirmation when
// the approval response explicitly supplies one; never infer delivery.
const approvalNotice = result => {
  const data = result && typeof result === 'object' ? result : {}
  const emailSent = [
    data.activationEmailSent,
    data.emailSent,
    data.activation?.emailSent,
    data.accountActivation?.emailSent,
    data.credentialDeliveryStatus === 'Sent'
  ].some(value => value === true)
  return emailSent
    ? 'Admission approved successfully. An account activation email has been sent to the student’s registered email address.'
    : data.credentialDeliveryStatus === 'FailedEmailDelivery'
      ? 'Admission approved successfully. Note: Account setup email delivery failed (verify SMTP credentials).'
      : data.credentialDeliveryStatus === 'FailedNoStudentEmail'
        ? 'Admission approved successfully. Note: Student does not have an email address for account setup.'
        : 'Admission approved successfully. Account activation email delivery was not confirmed by the backend.'
}
const FILTERS = [
  ['status', 'Admission Status'], ['course', 'Program'],
  ['branch', 'Branch'], ['admissionType', 'Admission Type'], ['feeStatus', 'Fee Status'],
]
const DETAIL_TABS = [
  ['overview', 'Overview', FiGrid],
  ['personal', 'Personal & Contact', FiUser],
  ['academic', 'Academic', FiBookOpen],
  ['education', 'Education', FiFileText],
  ['services', 'Services', FiHome],
  ['fees', 'Fees', FiInbox],
  ['documents', 'Documents', FiFileText],
  ['activity', 'Activity', FiClock],
]
const DETAIL_TABS_APPROVAL = [
  ['decision', 'Decision', FiCheckCircle],
  ...DETAIL_TABS,
]
const DOCUMENTS = DOCUMENTS_CONFIG
const ADMISSION_TYPES = ['Regular / Counselling','Management','Spot Admission','Lateral Entry','Transfer','Direct Admission','Re-Admission','International Admission']

const HOSTEL_FEES = HOSTEL_FEES_DEFAULT
const TRANSPORT_FEES = { 'Route 1': 18000, 'Route 2': 22000, 'Route 3': 26000, 'Route 4': 30000 }
const normalizeHostelRoomType = value => {
  const label = String(value ?? '').trim().replace(/\s+/g, ' ')
  const key = label.toLowerCase()
  if (key === 'single sharing' || key === 'single') return 'Single Sharing'
  if (key === 'double sharing' || key === 'double') return 'Double Sharing'
  if (key === 'triple sharing' || key === 'triple') return 'Triple Sharing'
  if (key === 'four sharing' || key === 'quadruple sharing' || key === 'four') return 'Four Sharing'
  if (key === 'single room') return 'Single Room'
  if (key === 'double room') return 'Double Room'
  if (key === 'triple room') return 'Triple Room'
  return label
}

const empty = () => ({
  ...createEmptyCanonicalStudent(),
  fees: { ...studentIntegrationFees(), paymentPlan: 'Full Payment' },
})

const merge = row => {
  const base = empty()
  return normalizeCanonicalStudent({ ...base, ...row })
}

const admissionFromApi = row => {
  if (!row) return empty()
  const normalized = normalizeCanonicalStudent(row)
  return { ...normalized, fees: { ...normalized.fees, ...studentIntegrationFees(row.feeSummary, row.feeStructure) } }
}

const documentsFromApi = rows => {
  const mapped = { ...Object.fromEntries(DOCUMENTS.map(([key]) => [key, null])), otherCertificates: [] }
  for (const row of Array.isArray(rows) ? rows : []) {
    const type = String(row.documentType ?? row.type ?? '').replace(/[^a-z0-9]/gi, '').toLowerCase()
    const key = DOCUMENTS.find(([candidate, label]) => [candidate, label].some(value => String(value).replace(/[^a-z0-9]/gi, '').toLowerCase() === type))?.[0]
    const document = { ...row, id: row.documentId ?? row.id, name: row.fileName ?? row.name ?? row.originalFileName, data: apiAssetUrl(row.data ?? row.fileUrl ?? row.documentUrl ?? row.downloadUrl ?? row.url), uploadedAt: row.uploadedAt ?? row.createdAt, uploaded: true }
    if (key) mapped[key] = document
    else mapped.otherCertificates.push(document)
  }
  return mapped
}
const mergeDocumentStatuses = (savedDocuments, uploadedDocuments) => {
  const uploaded = uploadedDocuments || {}
  const merged = { ...(savedDocuments || {}) }
  DOCUMENTS.forEach(([key]) => {
    if (uploaded[key]) merged[key] = uploaded[key]
  })
  if (Array.isArray(uploaded.otherCertificates) && uploaded.otherCertificates.length) merged.otherCertificates = uploaded.otherCertificates
  return merged
}
const documentStatus = document => {
  const savedStatus = typeof document === 'object' ? document?.status : document
  if (text(savedStatus)) return String(savedStatus)
  return document?.uploaded || document?.file || document?.data || document?.id ? 'Submitted' : 'Not Submitted'
}
const idsFromApi = (row = {}, fallbackAdmissionId = null) => ({
  admissionId: row.admissionId ?? row.studentAdmissionId ?? row.admission?.admissionId ?? row.id ?? fallbackAdmissionId,
  studentId: row.studentId ?? row.student?.studentId ?? row.student?.id ?? row.studentDetails?.studentId ?? row.personalInformation?.studentId ?? null,
  academicId: row.academicId ?? row.academicInformationId ?? row.academicInformation?.academicId ?? row.academicDetails?.academicId ?? null,
})
const read = (object, path) => path.split('.').reduce((value, key) => value?.[key], object)
const setPath = (object, path, value) => { const clone = structuredClone(object); const keys = path.split('.'); let cursor = clone; keys.slice(0, -1).forEach(key => { if (!cursor[key]) cursor[key] = {}; cursor = cursor[key] }); cursor[keys.at(-1)] = value; return clone }
const text = value => String(value ?? '').trim()
const same = (left,right) => String(left ?? '') === String(right ?? '')
const editableAdmission = status => ['DRAFT', 'REGISTERED', 'CORRECTION_REQUIRED'].includes(normalizeStatus(status))
const admissionQuota = academic => text(academic.quota === 'Other' ? academic.quotaOther : academic.quota)
const feeCategoryMatches = (planCategory, studentCategory) => {
  const plan = text(planCategory).toLowerCase()
  const student = text(studentCategory).toLowerCase()
  const wildcards = ['all', 'all students', 'all categories', 'not specified', 'any']
  return !plan || plan === student || Boolean(student && (wildcards.includes(plan) || wildcards.includes(student)))
}
const clearAdmissionFeeSelection = fees => ({
  ...fees, feeStructureId: '', structureId: '', structureName: '', planName: '', configured: false,
  components: [], installments: [], tuitionFee: 0, admissionFee: 0, totalFee: 0,
})
const studentName = student => studentFullName(student)
const display = value => formatDisplay(value)
const money = value => formatMoney(value)
const dateTime = value => formatDateTime(value)
const quota = student => studentQuotaDisplay(student)
const matchingFeeStructures = (academic = {}, admission = {}, serverPlans = []) => {
  const collegeId = admission.collegeId || academic.collegeId;
  const candidates = Array.isArray(serverPlans) ? serverPlans : [];

  // Admission uses the same exact scope matcher as fee-plan assignment. The
  // admission wizard stores display names alongside IDs, so pass both forms.
  const scopedAcademic = {
    ...academic,
    academicYear: academic.academicYear || academic.academicYearName,
    course: academic.courseId || academic.course,
    branch: academic.branchId || academic.branch,
    semester: academic.semesterId || academic.semester,
    quota: academic.quota || academic.studentCategory,
  };
  const uniquePlans = [...new Map(candidates.filter(plan => plan?.id != null).map(plan => [String(plan.id), plan])).values()];
  const scope = { ...admission, collegeId }
  const exactMatches = matchingAdmissionFeeStructures(uniquePlans, scopedAcademic, scope)
  return exactMatches
};
const findMatchingFeeStructure = (academic, admission, selectedId) => {
  const plans = matchingFeeStructures(academic, admission);
  return plans.find(plan => String(plan.id) === String(selectedId)) || plans[0] || null;
};

const getResolvedHostelFee = (_admission = {}, fees = {}) => Number(fees.hostelFee ?? 0)
const getResolvedTransportFee = (_admission = {}, fees = {}) => Number(fees.transportFee ?? fees.transportationFee ?? 0)
const normalizeFeeSummary = response => {
  if (!response || typeof response !== 'object') return {}
  const nested = response.feeSummary ?? response.summary ?? response.feeDetails ?? response.feeStructure ?? {}
  const summary = { ...(typeof nested === 'object' ? nested : {}), ...response }
  const componentSource = summary.components ?? summary.feeComponents ?? summary.feeHeads ?? summary.feeHeadDetails ?? summary.feeStructureDetails ?? summary.feeBreakdown ?? summary.breakdown ?? summary.feeItems ?? summary.items ?? summary.fees ?? []
  const components = (Array.isArray(componentSource) ? componentSource : []).map(item => ({ ...item, name: item.name ?? item.feeHeadName ?? item.feeName ?? item.componentName ?? item.description, amount: Number(item.amount ?? item.feeAmount ?? item.amountPayable ?? item.totalAmount ?? item.value ?? item.fee ?? 0) }))
  const componentAmount = pattern => components.filter(item => pattern.test(String(item.name || ''))).reduce((total,item) => total + Number(item.amount || 0),0)
  const componentsTotal = components.reduce((total,item) => total + Number(item.amount || 0),0)
  const tuition = Number(summary.tuitionFee ?? summary.tuitionAmount ?? summary.academicFee) > 0 ? Number(summary.tuitionFee ?? summary.tuitionAmount ?? summary.academicFee) : (componentAmount(/tuition|academic/i) || componentsTotal)
  const admission = Number(summary.admissionFee ?? summary.admissionAmount ?? summary.registrationFee ?? summary.oneTimeFee) > 0 ? Number(summary.admissionFee ?? summary.admissionAmount ?? summary.registrationFee ?? summary.oneTimeFee) : componentAmount(/admission|registration/i)
  const hostel = Number((summary.hostelFee ?? summary.hostelAmount) || 0)
  const transport = Number((summary.transportFee ?? summary.transportationFee ?? summary.transportAmount) || 0)
  const scholarship = Number((summary.scholarshipAmount ?? summary.discountAmount ?? summary.concessionAmount) || 0)
  const computedTotal = Math.max(0, tuition + admission + hostel + transport - scholarship)
  const total = (tuition > 0 || componentsTotal > 0) && computedTotal > 0
    ? computedTotal
    : Number(summary.firstYearTotal ?? summary.totalFee ?? summary.totalAmount ?? summary.grandTotal ?? summary.netPayable ?? summary.totalPayable ?? summary.netAmount ?? summary.payableAmount) > 0
      ? Number(summary.firstYearTotal ?? summary.totalFee ?? summary.totalAmount ?? summary.grandTotal ?? summary.netPayable ?? summary.totalPayable ?? summary.netAmount ?? summary.payableAmount)
      : computedTotal
  const hasConfig = components.length > 0 || tuition > 0 || total > 0;
  return {
    ...summary,
    feeStructureId: summary.feeStructureId ?? summary.structureId ?? summary.feeStructure?.feeStructureId ?? summary.feeStructure?.id ?? '',
    structureId: summary.structureId ?? summary.feeStructureId ?? summary.feeStructure?.id ?? '',
    structureName: summary.structureName ?? summary.name ?? summary.feePlanName ?? '',
    planName: summary.planName ?? summary.structureName ?? summary.name ?? '',
    configured: hasConfig,
    components: Array.isArray(components) ? components : [],
    tuitionFee: tuition,
    admissionFee: admission,
    hostelFee: hostel,
    transportFee: transport,
    scholarshipAmount: scholarship,
    totalFee: total,
    paymentStatus: summary.paymentStatus || 'Pending',
    paymentPlan: summary.paymentPlan || 'Full Payment',
  }
}
const hasFeeSummary = response => {
  const summary = normalizeFeeSummary(response)
  const componentAmount = summary.components.reduce((total, item) => total + Number(item.amount ?? item.feeAmount ?? item.value ?? 0), 0)
  const summaryAmount = [summary.tuitionFee, summary.admissionFee, summary.totalFee].reduce((total, value) => total + Number(value || 0), 0)
  return componentAmount > 0 || summaryAmount > 0
}
const mergeFeeResponses = (summaryResponse, structureResponse) => {
  const summary = normalizeFeeSummary(summaryResponse)
  const structure = normalizeFeeSummary(structureResponse)
  const amount=(summaryValue,structureValue)=>Number(summaryValue)>0?summaryValue:structureValue
  return normalizeFeeSummary({ ...structure, ...summary, components: structure.components.length ? structure.components : summary.components, feeComponents: structure.feeComponents?.length ? structure.feeComponents : summary.feeComponents,tuitionFee:amount(summary.tuitionFee,structure.tuitionFee),admissionFee:amount(summary.admissionFee,structure.admissionFee),hostelFee:amount(summary.hostelFee,structure.hostelFee),transportFee:amount(summary.transportFee,structure.transportFee),scholarshipAmount:amount(summary.scholarshipAmount,structure.scholarshipAmount),totalFee:amount(summary.totalFee,structure.totalFee) })
}
const defaultFeeSummary = data => {
  const matchedPlan = findMatchingFeeStructure(data.academic, data.admission, data.fees?.structureId);
  const hostelFee = getResolvedHostelFee(data.admission, data.fees, data.academic)
  const transportFee = getResolvedTransportFee(data.admission, data.fees, data.academic)
  const scholarshipAmount = Number(data.fees?.scholarshipAmount || 0)

  if (matchedPlan) {
    const rawComps = Array.isArray(matchedPlan.components) ? matchedPlan.components : Array.isArray(matchedPlan.feeComponents) ? matchedPlan.feeComponents : [];
    const components = rawComps.map(item => ({
      ...item,
      name: item.name ?? item.feeHeadName ?? item.componentName ?? 'Fee Component',
      amount: Number(item.amount ?? item.feeAmount ?? 0)
    }));
    const tuition = components.filter(c => !/admission|registration/i.test(c.name)).reduce((sum, c) => sum + Number(c.amount || 0), 0) || Number(matchedPlan.amount || 0);
    const admissionComp = components.find(c => /admission|registration/i.test(c.name));
    const admissionFee = admissionComp ? Number(admissionComp.amount || 0) : Number(data.fees?.admissionFee || 0);
    const total = Math.max(0, tuition + admissionFee + hostelFee + transportFee - scholarshipAmount);

    return {
      configured: true,
      structureId: matchedPlan.id,
      structureName: matchedPlan.name,
      planName: matchedPlan.name,
      tuitionFee: tuition,
      admissionFee,
      hostelFee,
      transportFee,
      scholarshipAmount,
      totalFee: total,
      components,
      installments: matchedPlan.installments || matchedPlan.paymentPlan?.installments || [],
      paymentStatus: data.fees?.paymentStatus || 'Pending',
      paymentPlan: matchedPlan.plan || matchedPlan.paymentPlan?.mode || data.fees?.paymentPlan || 'Full Payment',
      source: 'matchedPlan'
    };
  }

  if (data.fees?.components?.length || Number(data.fees?.tuitionFee) > 0) {
    const tuition = Number(data.fees?.tuitionFee || 0);
    const admissionFee = Number(data.fees?.admissionFee || 0);
    const total = Math.max(0, tuition + admissionFee + hostelFee + transportFee - scholarshipAmount);
    return {
      configured: true,
      structureId: data.fees?.structureId || '',
      structureName: data.fees?.structureName || 'Academic Fee Plan',
      planName: data.fees?.structureName || 'Academic Fee Plan',
      tuitionFee: tuition,
      admissionFee,
      hostelFee,
      transportFee,
      scholarshipAmount,
      totalFee: total,
      components: data.fees.components || [],
      installments: data.fees.installments || [],
      paymentStatus: data.fees?.paymentStatus || 'Pending',
      paymentPlan: data.fees?.paymentPlan || 'Full Payment',
      source: 'existing'
    };
  }

  return {
    configured: false,
    structureId: '',
    structureName: '',
    planName: '',
    tuitionFee: 0,
    admissionFee: 0,
    hostelFee,
    transportFee,
    scholarshipAmount,
    totalFee: Math.max(0, hostelFee + transportFee - scholarshipAmount),
    components: [],
    installments: [],
    paymentStatus: data.fees?.paymentStatus || 'Pending',
    paymentPlan: 'Full Payment',
    source: 'unconfigured'
  };
}
const resolveFeeSummary = (_data, summaryResponse, structureResponse) => studentIntegrationFees(summaryResponse, structureResponse)
const normalizeEmail = value => text(value).toLowerCase()
const validEmail = value => { const email = normalizeEmail(value); return /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+$/i.test(email) && !email.includes('..') }
const academicEndYear = data => Number(String(data.academic.academicYear || new Date().getFullYear()).slice(0,4)) || new Date().getFullYear()
const validStudentEmail = value => {
  const email = normalizeEmail(value)
  return validEmail(email) && EMAIL_LOCAL_PART_PATTERN.test(email.split('@')[0])
}
const validPassingYear = (value, data, level) => { if (!/^\d{4}$/.test(text(value))) return 'Enter a valid 4-digit passing year.'; const year=Number(value), limit=academicEndYear(data); if(year>limit)return 'Year of passing cannot be in the future.'; const birthYear=data.personal.dob?new Date(`${data.personal.dob}T00:00:00`).getFullYear():null; if(birthYear&&year<birthYear+(level==='tenth'?14:16))return 'Year of passing is not valid for the student date of birth.'; if(level==='intermediate'&&data.previousEducation.tenth.passingYear&&year<Number(data.previousEducation.tenth.passingYear))return 'Qualification year cannot be earlier than the 10th passing year.'; return '' }
const validScore = item => { const value=text(item.score); if(!value)return ''; const scoreType = item.scoreType || 'Percentage'; if(!/^\d+(\.\d{1,2})?$/.test(value))return `Enter a valid ${scoreType.toLowerCase()}.`; const number=Number(value), max=scoreType==='CGPA'?10:100; return number<0||number>max?`${scoreType} must be between 0 and ${max}.`:'' }

const _aadhaarChecksum = value => {
  const digits = text(value).replace(/\D/g, '')
  if (!/^\d{12}$/.test(digits) || /^(\d)\1{11}$/.test(digits)) return false
  const d = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]]
  const p = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]]
  return [...digits].reverse().reduce((checksum, digit, index) => d[checksum][p[index % 8][Number(digit)]], 0) === 0
}
const validAadhaar = value => /^\d{12}$/.test(text(value)) && !/^(\d)\1{11}$/.test(text(value))
const MIN_ADMISSION_AGE = 16
const birthDateError = value => {
  const dob = new Date(value + 'T00:00:00')
  if (Number.isNaN(dob.getTime()) || dob.getFullYear() < 1970) return 'Enter a valid date of birth.'
  const today = new Date()
  if (dob > today) return 'Date of birth cannot be in the future.'
  const birthday = new Date(dob.getFullYear() + MIN_ADMISSION_AGE, dob.getMonth(), dob.getDate())
  return today < birthday ? 'The student must be at least ' + MIN_ADMISSION_AGE + ' years old.' : ''
}
const REQUIRED = ['personal.firstName','personal.lastName','personal.gender','personal.dob','contact.mobile','contact.email','academic.academicYear','academic.admissionType','academic.course','academic.branch','admission.collegeId']
const requiredPaths = new Set(REQUIRED)
const studentNamePaths = ['personal.firstName', 'personal.middleName', 'personal.lastName']
const studentNamePattern = /^\p{L}[\p{L}\p{M} ]*$/u
const requiredAddressFields = ['line1', 'pincode', 'town', 'city', 'district', 'state', 'country']
const addressLinePattern = /^(?=.*\p{L})[\p{L}\p{M}\p{Nd} .,'’/#()&-]+$/u
const placeNamePattern = /^\p{L}[\p{L}\p{M}]*(?:(?: +|[.'’-] *| +& +)\p{L}[\p{L}\p{M}]*)*(?:\.| +\(\p{L}[\p{L}\p{M} ]*\))?$/u
const validationStep = path => {
  const prefixes = ['personal.','academic.','parents.','contact.','previousEducation.','admission.','fees.','documents.']
  const index = prefixes.findIndex(prefix => path.startsWith(prefix))
  return index < 0 ? 1 : LEGACY_STEP_TO_MAIN[index]
}
const validationLabel = path => {
  const labels = {
    'admission.hostelPreference':'Hostel preference',
    'admission.hostelRoomType':'Hostel room type',
    'admission.transportRoute':'Transport route',
  }
  return labels[path] || path.split('.').at(-1).replace(/([A-Z])/g,' $1').replace(/^./,value=>value.toUpperCase())
}
const validate = data => {
  const errors = {}
  REQUIRED.forEach(path => { if (!text(read(data, path))) errors[path] = 'This field is required.' })
  for (const path of studentNamePaths) {
    const name = text(read(data, path))
    if (name && !studentNamePattern.test(name)) errors[path] = 'Use only letters and spaces. Numbers and special characters are not allowed.'
  }
  const dobError = data.personal.dob && birthDateError(data.personal.dob)
  if (dobError) errors['personal.dob'] = dobError
  if (text(data.personal.aadhaar) && !validAadhaar(data.personal.aadhaar)) errors['personal.aadhaar'] = 'Enter a valid 12-digit Aadhaar number.'
  ;['contact.mobile','contact.alternateMobile','parents.father.mobile','parents.mother.mobile','parents.guardian.mobile'].forEach(path => { if (read(data, path) && !/^[6-9]\d{9}$/.test(read(data, path))) errors[path] = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.' })
  if (text(data.contact.email) && !validStudentEmail(data.contact.email)) {
    errors['contact.email'] = 'Enter a valid student email address, such as name@example.com.'
  }
  ;['contact.alternateEmail','parents.father.email','parents.mother.email','parents.guardian.email'].forEach(path => { if (text(read(data,path)) && !validEmail(read(data,path))) errors[path] = 'Enter a valid email address.' })
  if (text(data.contact.alternateMobile) && data.contact.mobile === data.contact.alternateMobile) errors['contact.alternateMobile'] = 'Alternate mobile number must be different from the student mobile number.'
  if (text(data.contact.alternateEmail) && text(data.contact.email).toLowerCase() === text(data.contact.alternateEmail).toLowerCase()) errors['contact.alternateEmail'] = 'Alternate email must be different from the student email.'
  ;[['tenth','tenth'],['intermediate','intermediate']].forEach(([key,level]) => { const item=data.previousEducation[key], yearError=item.passingYear?validPassingYear(item.passingYear,data,level):''; if(yearError)errors[`previousEducation.${key}.passingYear`]=yearError; const scoreError=validScore(item); if(scoreError)errors[`previousEducation.${key}.score`]=scoreError })
  if (data.academic.admissionType === 'Lateral Entry' && !text(data.academic.quota)) errors['academic.quota'] = 'Select the admission quota for lateral entry.'
  if (data.academic.admissionType === 'Lateral Entry' && data.academic.quota === 'Other' && !text(data.academic.quotaOther)) errors['academic.quotaOther'] = 'Enter the admission quota.'
  if (data.previousEducation.intermediate.stream === 'Other' && !text(data.previousEducation.intermediate.streamOther)) errors['previousEducation.intermediate.streamOther'] = 'Enter the stream name.'
  if (data.admission.hostel === 'Yes' && !text(data.admission.hostelPreference)) errors['admission.hostelPreference'] = 'Select a hostel preference.'
  if (data.admission.transport === 'Yes' && !text(data.admission.transportRoute)) errors['admission.transportRoute'] = 'Select a transport route.'
  ;['tuitionFee','admissionFee','scholarshipAmount','hostelFee','transportFee'].forEach(key => { if (text(data.fees[key]) && Number(data.fees[key]) < 0) errors[`fees.${key}`] = 'Amount cannot be negative.' })
  const grossFee = ['tuitionFee','admissionFee','hostelFee','transportFee'].reduce((sum,key) => sum + Number(data.fees[key] || 0), 0)
  if (Number(data.fees.scholarshipAmount || 0) > grossFee) errors['fees.scholarshipAmount'] = 'Scholarship cannot exceed the gross fee.'
  for (const section of ['currentAddress', 'permanentAddress']) {
    if (section === 'permanentAddress' && data.contact.sameAddress) continue
    const address = data.contact[section]
    const prefix = 'contact.' + section + '.'
    for (const key of requiredAddressFields) {
      if (!text(address[key])) errors[prefix + key] = 'This field is required.'
    }
    if (text(address.pincode) && !/^[1-9]\d{5}$/.test(address.pincode)) errors[prefix + 'pincode'] = 'Enter a valid 6-digit PIN code.'
    if (text(address.line1) && text(address.line1).length < 5) errors[prefix + 'line1'] = 'Enter a complete address.'
    for (const key of ['line1', 'line2']) {
      const value = text(address[key])
      if (!value) continue
      if (!addressLinePattern.test(value) || /[^\p{L}\p{M}\p{Nd} ]{3}/u.test(value)) {
        errors[prefix + key] = 'Include letters and remove unsupported special characters.'
      } else if (/\p{Nd}{7}/u.test(value)) {
        errors[prefix + key] = 'Use no more than 6 consecutive digits in an address.'
      }
    }
    for (const key of ['town', 'city', 'district', 'state', 'country']) {
      const value = text(address[key])
      if (value && !placeNamePattern.test(value)) {
        errors[prefix + key] = 'Enter a place name without numbers or unsupported special characters.'
      }
    }
  }
  return errors
}

const duplicateAdmissionMessage = (rows, candidate, currentAdmissionId = '') => {
  const digits = value => String(value || '').replace(/\D/g, '')
  const candidateId = String(currentAdmissionId || candidate.admissionId || candidate.studentAdmissionId || '')
  const match = rows.map(admissionFromApi).find((row) => {
    // Normalized admissions use `id` for the student profile when one exists;
    // compare the admission-specific ID first so editing this same record does
    // not report its Aadhaar/mobile as a duplicate of itself.
    const rowAdmissionId = String(row.admissionId ?? row.studentAdmissionId ?? row.id ?? '')
    if (candidateId && rowAdmissionId === candidateId) return false
    return (digits(candidate.personal?.aadhaar).length === 12 && digits(row.personal?.aadhaar) === digits(candidate.personal?.aadhaar))
      || (digits(candidate.contact?.mobile).length === 10 && digits(row.contact?.mobile) === digits(candidate.contact?.mobile))
  })
  if (!match) return ''
  if (digits(candidate.personal?.aadhaar).length === 12 && digits(match.personal?.aadhaar) === digits(candidate.personal?.aadhaar)) return 'An admission with this Aadhaar number already exists.'
  return 'An admission with this student mobile number already exists.'
}

function Badge({ value }) {
  const norm = normalizeStatus(value);
  const rawStr = String(value || '').trim();
  const lower = rawStr.toLowerCase();
  const isSubmitted = norm === 'SUBMITTED' || lower === 'submitted' || lower === 'verified';
  const isApproved = norm === 'APPROVED' || lower === 'approved';
  const isRejected = norm === 'REJECTED' || lower === 'rejected';
  const isPending = ['PENDING', 'UNDER_REVIEW', 'CORRECTION_REQUIRED'].includes(norm) || lower === 'pending' || lower === 'correction required';
  const isNotSubmitted = lower.includes('not submitted');

  const badgeClass = isSubmitted
    ? 'status-submitted'
    : isApproved
    ? 'status-approved'
    : isRejected
    ? 'status-rejected'
    : isPending
    ? 'status-pending'
    : isNotSubmitted
    ? 'status-not-submitted'
    : `status-${norm.toLowerCase().replaceAll('_', '-')}`;

  return (
    <span className={`sa-badge ${badgeClass}`}>
      <i />
      {STATUS[norm] || STATUS[value] || value}
    </span>
  );
}
function Button({ primary = false, danger = false, children, ...props }) { return <button type="button" className={danger ? 'sa-danger' : primary ? 'sa-primary' : 'sa-secondary'} {...props}>{children}</button> }
function ConfirmDialog({ icon: Icon = FiAlertCircle, title, confirmLabel = 'Confirm', onCancel, onConfirm, busy = false, error = null, children }) {
  return <ViewDialog title={title} icon={Icon} onClose={onCancel} busy={busy} showExport={false} hideFooter maxWidth="560px">
    {error && <p role="alert" className="sa-callout danger">{error}</p>}
    <div className="sa-dialog-copy">{children}</div>
    <footer className="sa-wizard-actions"><Button disabled={busy} onClick={onCancel}>Cancel</Button><Button primary disabled={busy} onClick={onConfirm}>{busy ? 'Processing...' : confirmLabel}</Button></footer>
  </ViewDialog>
}

function Section({ title, icon: Icon = FiFileText, hint, action, children, className = '' }) {
  const shownTitle = title === 'Application Information' ? 'Registration Details' : title;
  return (
    <section className={`sa-form-section ${className}`}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span><Icon /></span>
          <div>
            <h2>{shownTitle}</h2>
            {hint && <p>{hint}</p>}
          </div>
        </div>
        {action && <div className="sa-section-action">{action}</div>}
      </header>
      <div className="sa-form-grid">{children}</div>
    </section>
  )
}

function Field({ data, path, label, update, options, type = 'text', readOnly = false, error, placeholder, disabled = false, required, markTouched }) {
  const isRequired = required !== undefined ? required : (
    requiredPaths.has(path) ||
    (data?.academic?.admissionType === 'Lateral Entry' && path === 'academic.quota') ||
    (data?.academic?.admissionType === 'Lateral Entry' && data?.academic?.quota === 'Other' && path === 'academic.quotaOther') ||
    (data?.previousEducation?.intermediate?.stream === 'Other' && path === 'previousEducation.intermediate.streamOther') ||
    (data?.admission?.hostel === 'Yes' && ['admission.hostelPreference', 'admission.hostelRoomType'].includes(path)) ||
    (data?.admission?.transport === 'Yes' && path === 'admission.transportRoute')
  )
  const value = read(data, path) ?? ''
  const shownLabel = ({ 'Application Number': 'Registration Number', 'Application Date': 'Registration Date' })[label] || label
  const numeric = /mobile|pincode|aadhaar|passingYear/i.test(path)
  const maxLength = /aadhaar$/i.test(path) ? 12 : /pincode/i.test(path) ? 6 : /mobile/i.test(path) ? 10 : /passingYear/i.test(path) ? 4 : undefined
  const id = `sa-${path.replaceAll('.', '-')}`
  const change = event => {
    markTouched?.(path)
    update(path, numeric ? event.target.value.replace(/\D/g, '').slice(0, maxLength) : event.target.value)
  }
  const blur = () => {
    markTouched?.(path)
    if (/email/i.test(path) && value !== text(value)) update(path, text(value))
  }
  return (
    <label className={`sa-field ${error ? 'invalid' : ''}`} htmlFor={id}>
      <span>{shownLabel}{isRequired && <b> *</b>}</span>
      {options ? (
        <ProjectSelect id={id} value={value} disabled={disabled || readOnly} required={isRequired} onChange={change} onBlur={blur} aria-required={isRequired} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}>
          <option value="">{placeholder || `Select ${shownLabel}`}</option>
          {options.map(option => <option key={option}>{option}</option>)}
        </ProjectSelect>
      ) : (
        <input id={id} type={type} value={value} required={required} readOnly={readOnly || path === 'admission.batch'} disabled={disabled} inputMode={numeric ? 'numeric' : type === 'number' ? 'decimal' : undefined} min={type === 'number' ? 0 : undefined} maxLength={maxLength} placeholder={placeholder} onChange={change} onBlur={blur} aria-required={isRequired} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} />
      )}
      {error && <small id={`${id}-error`} role="alert">{error}</small>}
    </label>
  )
}
function AddressFields({ data, prefix, update, errors, markTouched }) {
  return [
    ['line1', 'Address Line 1'],
    ['line2', 'Landmark (Optional)'],
    ['pincode', 'PIN Code (Auto-fills Location)'],
    ['town', 'Village / Town'],
    ['city', 'City'],
    ['district', 'District'],
    ['state', 'State'],
    ['country', 'Country'],
  ].map(([key, label]) => (
    <Field
      key={key}
      data={data}
      path={`${prefix}.${key}`}
      required={requiredAddressFields.includes(key)}
      label={label}
      update={update}
      error={errors[`${prefix}.${key}`]}
      markTouched={markTouched}
    />
  ))
}
function Breadcrumb({ tail }) { return <div className="sa-breadcrumb"><span>Student Management</span><FiChevronRight /><span>Admissions</span>{tail && <><FiChevronRight /><strong>{tail}</strong></>}</div> }

function AdmissionFilters({ rows, query, setQuery, filters, setFilters, hidden = false }) {
  const options = key => {
    let sourceRows = rows
    if (key === 'branch' && filters.course) {
      sourceRows = rows.filter(item => (item.academic?.course || '').toLowerCase() === filters.course.toLowerCase())
    }
    return [...new Set(sourceRows.map(item => key === 'status' ? item.status : key === 'feeStatus' ? admissionFeeStatus(item.fees?.paymentStatus) : key === 'quota' ? quota(item) : item.academic?.[key]).filter(Boolean))].sort()
  }
  const active = Object.entries(filters).filter(([,value]) => value)
  const clear = () => { setQuery(''); setFilters(Object.fromEntries(FILTERS.map(([key]) => [key, '']))) }
  return (
    <section id="admission-filters" className="sa-admission-filters" aria-label="Search and filter admissions" hidden={hidden}>
      <div className="sa-direct-filter-box">
        <div className="sa-filter-search-row">
          <label className="sa-search">
            <FiSearch aria-hidden="true" />
            <input value={query} onChange={event => setQuery(event.target.value)} title="Search name, registration, admission, mobile or email" placeholder="Search name, registration, admission, mobile or email" />
          </label>
          {Boolean(query || active.length) && (
            <button type="button" className="sa-clear-filters" onClick={clear}><FiX aria-hidden="true" /> Clear filters</button>
          )}
        </div>
        <div className="sa-filter-grid">
          {FILTERS.map(([key,label]) => (
            <label key={key}>
              <span>{label}</span>
              <ProjectSelect value={filters[key]} onChange={event => setFilters(current => ({ ...current, [key]: event.target.value, ...(key === 'course' ? { branch: '' } : {}) }))}>
                <option value="">All {label}</option>
                {options(key).map(value => <option value={value} key={value}>{key === 'status' ? (STATUS[value] || value) : value}</option>)}
              </ProjectSelect>
            </label>
          ))}
        </div>
      </div>
      {active.length > 0 && <div className="sa-filter-chips">{active.map(([key,value]) => <button type="button" key={key} onClick={() => setFilters(current => ({ ...current, [key]: '' }))}>{FILTERS.find(item => item[0] === key)?.[1]}: {key === 'status' ? (STATUS[value] || value) : value} <FiX aria-hidden="true" /></button>)}</div>}
    </section>
  )
}
function EmptyState({ hasRows = false, filtered = false, onCreate, onClear }) {
  if (filtered) {
    return (
      <div className="sa-empty">
        <span><FiSearch /></span>
        <h3>No matching applications found</h3>
        <p>No admission applications match your current search query or filter selection.</p>
        {onClear && (
          <button type="button" className="cm-button secondary sa-empty-btn" onClick={onClear}>
            <FiX /> Reset All Filters
          </button>
        )}
      </div>
    )
  }
  return (
    <div className="sa-empty">
      <span><FiInbox /></span>
      <h3>No admission applications found</h3>
      <p>Create a new admission application to begin student enrollment.</p>
      {onCreate && (
        <button type="button" className="cm-button sa-empty-btn" onClick={onCreate}>
          <FiPlus /> New Admission
        </button>
      )}
    </div>
  )
}

export function PassportPhotoModal({ student, onClose, onPhotoUpload }) {
  const [currentPhoto, setCurrentPhoto] = useState(student?.personal?.photo || student?.personal?.photoUrl || '')
  if (!student) return null
  const sName = studentName(student)
  const regNo = student.application?.admissionNumber || student.application?.number || 'Pending'
  const course = display(student.academic?.course)
  const branch = display(student.academic?.branch)
  const normStat = normalizeStatus(student.status)

  const handleModalPhotoFile = event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      alert('Upload a JPG, PNG, or WebP photo.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      alert('Photo must be 2 MB or smaller.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      setCurrentPhoto(result)
      if (onPhotoUpload) onPhotoUpload(student, result)
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="sa-photo-modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Passport photo of ${sName}`}>
      <div className="sa-passport-modal-card" onClick={e => e.stopPropagation()}>
        <div className="sa-passport-modal-header">
          <div className="sa-passport-modal-title">
            <FiCamera aria-hidden="true" />
            <span>Student Passport Photo</span>
          </div>
          <button type="button" className="sa-passport-modal-close" onClick={onClose} aria-label="Close photo preview">
            <FiX aria-hidden="true" />
          </button>
        </div>

        <div className="sa-passport-modal-body">
          <div className="sa-passport-frame-container">
            {currentPhoto ? (
              <img src={currentPhoto} alt={`Passport photo of ${sName}`} className="sa-passport-img" />
            ) : (
              <div className="sa-passport-placeholder">
                <span className="sa-passport-initials">
                  {sName.split(' ').map(p => p[0]).slice(0, 2).join('')}
                </span>
                <span className="sa-passport-placeholder-tag">No Photo Uploaded</span>
              </div>
            )}
            <label
              className="sa-passport-camera-badge"
              title="Click to upload student photo from your device"
              aria-label="Upload photo from device"
            >
              <FiCamera aria-hidden="true" />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleModalPhotoFile}
                style={{ display: 'none' }}
              />
            </label>
            <div className="sa-passport-dimensions-badge">35mm × 45mm</div>
          </div>

          <div className="sa-passport-info">
            <h3 className="sa-passport-student-name">{sName}</h3>
            <div className="sa-passport-meta-tags">
              <span className="sa-passport-reg-badge">{regNo}</span>
              <StatusBadge value={STATUS[normStat] || normStat} />
            </div>
            <div className="sa-passport-details-list">
              <div className="sa-passport-detail-row">
                <span className="sa-passport-label">Program:</span>
                <strong className="sa-passport-val">{course}</strong>
              </div>
              <div className="sa-passport-detail-row">
                <span className="sa-passport-label">Branch:</span>
                <strong className="sa-passport-val">{branch}</strong>
              </div>
              {student.academic?.academicYear && (
                <div className="sa-passport-detail-row">
                  <span className="sa-passport-label">Academic Year:</span>
                  <span className="sa-passport-val">{student.academic.academicYear}</span>
                </div>
              )}
              {student.contact?.mobile && (
                <div className="sa-passport-detail-row">
                  <span className="sa-passport-label">Contact:</span>
                  <span className="sa-passport-val">{student.contact.mobile}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="sa-passport-modal-footer">
          <button type="button" className="cm-button secondary erp-btn erp-btn--secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

function AdmissionList() {
  const { canAction } = useScreenAccess()
  const canCreate = canAction('/student-management/admissions', 'create'), canEdit = canAction('/student-management/admissions', 'edit')
  const [loading, setLoading] = useState(true)
  const [loadError, setDirectoryError] = useState('')
  const requestSequence = useRef(0)
  const [sort, setSort] = useState('recent')
  const navigate = useNavigate()
  const { selectedCollegeId, selectedCollege, selectedAcademicYearId, selectedAcademicYear } = useAcademic()
  const [rows, setRows] = useCollegeState([])
  const [exportReady, setExportReady] = useState(false)
  const [query, setQuery] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [page, setPage] = useState(1)
  const initialFilters = Object.fromEntries(FILTERS.map(([key]) => [key, '']))
  const [filters, setFilters] = useState(initialFilters)
  const [statusTab, setStatusTab] = useState('ALL')
  const [photoStudent, setPhotoStudent] = useState(null)
  const activeFilterCount = Object.values(filters).filter(Boolean).length + Number(Boolean(query.trim()))

  useEffect(() => {
    const handleKeyDown = e => {
      if (e.key === 'Escape') setPhotoStudent(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
  const loadAdmissions = useCallback(() => {
    const requestId = ++requestSequence.current
    let active = true
    setLoading(true); setDirectoryError('')
    studentAdmissionApi.getAll({ collegeId: selectedCollegeId, academicYearId: selectedAcademicYearId }).then(items => {
      if (active && requestId === requestSequence.current) {
        setExportReady(true)
        const normalized = (items || []).map(row => ({
          ...admissionFromApi(row),
          completion: isApiResult(items) ? calculateCompletion(completionSchemas.admission, row) : null
        }))
        const merged = mergeWithDemoAdmissions(normalized, selectedCollege, selectedAcademicYear)
        setRows(newestFirst('admissions', merged))
      }
    }).catch(error => {
      if (active && requestId === requestSequence.current) {
        setRows([])
        setDirectoryError(error.message || 'Admissions could not be loaded.')
        setExportReady(true)
      }
    }).finally(() => { if (active && requestId === requestSequence.current) setLoading(false) })
    return () => { active = false }
  }, [selectedCollegeId, selectedAcademicYearId,
    selectedCollege?.id, selectedCollege?.collegeId, selectedCollege?.name, selectedCollege?.collegeName,
    selectedAcademicYear?.id, selectedAcademicYear?.academicYearId, selectedAcademicYear?.name, selectedAcademicYear?.academicYearName])

  useEffect(() => {
    const cancel = loadAdmissions()
    return cancel
  }, [loadAdmissions])

  useEffect(() => {
    const unsub = eventBus.on(ERP_EVENTS.STUDENT_UPDATED, () => {
      loadAdmissions()
    })
    return () => unsub?.()
  }, [loadAdmissions])

  const normYear = y => String(y || '').replace(/[^0-9]/g, '')
  const scopedRows = useMemo(() => {
    return rows.filter(item => {
      let collegeMatches = true
      if (selectedCollegeId) {
        const itemCollegeId = item.admission?.collegeId ?? item.collegeId ?? item.academic?.collegeId ?? ''
        const itemCollegeName = item.admission?.college ?? item.college ?? ''
        const matchById = itemCollegeId && String(itemCollegeId) === String(selectedCollegeId)
        const matchByName = selectedCollege?.name && itemCollegeName && itemCollegeName.trim().toLowerCase() === selectedCollege.name.trim().toLowerCase()
        collegeMatches = Boolean(matchById || matchByName)
      }

      let yearMatches = true
      if (selectedAcademicYearId) {
        const itemYearId = item.academic?.academicYearId ?? item.academicYearId ?? ''
        const itemYearName = item.academic?.academicYear ?? item.academicYear ?? ''
        const matchById = itemYearId && String(itemYearId) === String(selectedAcademicYearId)
        const matchByName = selectedAcademicYear?.name && itemYearName && (
          normYear(itemYearName) === normYear(selectedAcademicYear.name) ||
          itemYearName.trim().toLowerCase() === selectedAcademicYear.name.trim().toLowerCase()
        )
        yearMatches = Boolean(matchById || matchByName)
      }

      return collegeMatches && yearMatches
    })
  }, [rows, selectedCollegeId, selectedCollege, selectedAcademicYearId, selectedAcademicYear])

  const shown = useMemo(() => scopedRows.filter(item => {
    const needle = [studentName(item),item?.application?.number,item?.application?.admissionNumber,item?.application?.registrationNumber,item?.contact?.mobile,item?.contact?.email].join(' ').toLowerCase()
    const normStat = normalizeStatus(item?.status)
    const matchesTab =
      statusTab === 'ALL' ? true :
      statusTab === 'PENDING' ? ['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'VERIFIED', 'DOCUMENT_VERIFICATION'].includes(normStat) :
      statusTab === 'APPROVED' ? normStat === 'APPROVED' :
      statusTab === 'DRAFT' ? normStat === 'DRAFT' : true
    const values = { status: normStat, course: item?.academic?.course, department: item?.academic?.department, branch: item?.academic?.branch, semester: item?.academic?.semester, admissionType: item?.academic?.admissionType, quota: quota(item), feeStatus: admissionFeeStatus(item?.fees?.paymentStatus) }
    return matchesTab && needle.includes(query.trim().toLowerCase()) && Object.entries(filters).every(([key,value]) => !value || values[key] === value)
  }), [scopedRows, query, filters, statusTab])
  useEffect(() => { setPage(1) }, [query, filters, statusTab])
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const sortedRows = [...shown].sort((a, b) => sort === 'name' ? studentName(a).localeCompare(studentName(b)) : sort === 'registration' ? String(a.application.number).localeCompare(String(b.application.number), undefined, { numeric: true }) : 0)
  const pageRows = sortedRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const clear = () => { setQuery(''); setFilters(initialFilters); setStatusTab('ALL'); setPage(1) }
  const printAdmissionSlip = student => {
    try {
      const sName = studentName(student)
      const title = `Student Admission Slip - ${sName}`
      const sections = admissionDetailSections(student)
      printSingleRecord({ title, sections })
    } catch (err) {
      console.error('Print admission slip error:', err)
    }
  }
  const handleModalPhotoUpload = (targetStudent, newPhoto) => {
    const targetId = targetStudent.admissionId || targetStudent.id
    saveAdmissionPhoto(targetId, newPhoto)
    setRows(current => current.map(row => {
      const match = (row.admissionId && String(row.admissionId) === String(targetId)) || (row.id && String(row.id) === String(targetId))
      if (match) {
        return {
          ...row,
          personal: {
            ...(row.personal || {}),
            photo: newPhoto,
            photoUrl: newPhoto
          }
        }
      }
      return row
    }))
    const updatedPayload = { ...targetStudent, personal: { ...(targetStudent?.personal || {}), photo: newPhoto, photoUrl: newPhoto } }
    studentAdmissionApi.update(targetId, updatedPayload).catch(() => {})
    eventBus.emit(ERP_EVENTS.STUDENT_UPDATED, { admissionId: targetId, photo: newPhoto })
  }

  const stats = {
    total: scopedRows.length,
    approved: scopedRows.filter(item => normalizeStatus(item.status) === 'APPROVED').length,
    pending: scopedRows.filter(item => ['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'VERIFIED', 'DOCUMENT_VERIFICATION'].includes(normalizeStatus(item.status))).length,
    draft: scopedRows.filter(item => normalizeStatus(item.status) === 'DRAFT').length,
  }

  return (
    <>
      <PageHeader
        className="sa-directory-header"
        title="Student Admissions"
        subtitle="Manage registrations, review and approval in the selected college and academic year."
      />
      {photoStudent && (
        <PassportPhotoModal
          student={photoStudent}
          onClose={() => setPhotoStudent(null)}
          onPhotoUpload={handleModalPhotoUpload}
        />
      )}
      <section className="sa-directory cm-panel">
        <header className="sa-directory-header course-directory-heading">
          <div className="sa-header-title-block">
            <div className="sa-header-icon-badge">
              <FiUsers aria-hidden="true" />
            </div>
            <div className="sa-header-text-wrap">
              <div className="sa-header-headline-row">
                <h2 className="sa-header-title">Admissions Directory</h2>
                <span className="sa-header-records-pill">
                  <span className="sa-records-pulse-dot" aria-hidden="true" />
                  <strong>{shown.length}</strong> {shown.length === 1 ? 'Record' : 'Records'}
                  {scopedRows.length !== shown.length && (
                    <span className="sa-records-filtered-hint">(filtered from {scopedRows.length})</span>
                  )}
                </span>
              </div>
              <p className="sa-header-desc">
                Review, verify, and approve student admission enrollments
              </p>
            </div>
          </div>
          <div className="directory-export-actions">
            <ExportMenu rows={shown} columns={admissionColumns} recordSections={admissionDetailSections} title="Student Admissions" filename="student-admissions" loading={!exportReady} scope="Current filtered API results" />
            <button
              type="button"
              className={`sa-secondary sa-filter-toggle ${showFilters ? 'is-open' : ''} ${activeFilterCount ? 'has-filters' : ''}`}
              aria-expanded={showFilters}
              aria-controls="admission-filters"
              onClick={() => setShowFilters(value => !value)}
            >
              <FiFilter aria-hidden="true" />
              {showFilters ? 'Hide filters' : 'Filters'}
              {activeFilterCount > 0 && <span className="sa-filter-count" aria-label={`${activeFilterCount} active filter${activeFilterCount === 1 ? '' : 's'}`}>{activeFilterCount}</span>}
            </button>
            <button hidden={!canCreate} className="cm-button" type="button" onClick={() => navigate('/student-management/admissions/new')}>
              <FiPlus /> New Admission
            </button>
          </div>
        </header>
        <AdmissionFilters rows={scopedRows} query={query} setQuery={setQuery} filters={filters} setFilters={setFilters} hidden={!showFilters} />
        <div className="sa-quick-filter-bar">
          <div className="sa-status-tabs" role="tablist" aria-label="Filter by status">
            <button
              type="button"
              className={`sa-status-tab ${statusTab === 'ALL' ? 'is-active' : ''}`}
              onClick={() => setStatusTab('ALL')}
            >
              All ({scopedRows.length})
            </button>
            <button
              type="button"
              className={`sa-status-tab ${statusTab === 'PENDING' ? 'is-active' : ''}`}
              onClick={() => setStatusTab('PENDING')}
            >
              Awaiting Review ({stats.pending})
            </button>
            <button
              type="button"
              className={`sa-status-tab ${statusTab === 'APPROVED' ? 'is-active' : ''}`}
              onClick={() => setStatusTab('APPROVED')}
            >
              Approved ({stats.approved})
            </button>
            <button
              type="button"
              className={`sa-status-tab ${statusTab === 'DRAFT' ? 'is-active' : ''}`}
              onClick={() => setStatusTab('DRAFT')}
            >
              Drafts ({stats.draft})
            </button>
          </div>
          <label className="sa-sort">Sort by <select aria-label="Sort admissions" value={sort} onChange={event => { setSort(event.target.value); setPage(1) }}><option value="recent">Recently added</option><option value="name">Student name</option><option value="registration">Registration number</option></select></label>
        </div>
        {loading ? <p role="status" className="sa-empty">Loading admissions...</p> : loadError ? <div className="sa-empty" role="alert"><p>{loadError}</p><Button onClick={loadAdmissions}>Retry</Button></div> : !scopedRows.length || !shown.length ? (
          <EmptyState hasRows={Boolean(scopedRows.length)} filtered={Boolean(query || Object.values(filters).some(Boolean))} onCreate={() => navigate('/student-management/admissions/new')} onClear={clear} />
        ) : (
          <div className="sa-table-wrap" tabIndex={0} role="region" aria-label="Student admissions table">
            <table className="sa-admission-table">
              <caption className="sr-only">Student admission applications</caption>
              <thead>
                <tr>
                  <th style={{ width: '130px', minWidth: '115px' }}>Registration / Adm. No</th>
                  <th className="sa-col-student" style={{ width: '190px', minWidth: '170px' }}>Student</th>
                  <th style={{ width: '140px', minWidth: '125px' }}>Academic Enrollment</th>
                  <th style={{ width: '105px', minWidth: '90px' }}>Admission Type</th>
                  <th className="table-center" style={{ width: '90px', minWidth: '80px' }}>Fee Status</th>
                  <th className="table-center" style={{ width: '115px', minWidth: '105px' }}>Status</th>
                  <th className="table-center" style={{ width: '95px', minWidth: '85px' }}>Updated</th>
                  <th className="table-center sa-col-actions" style={{ width: '130px', minWidth: '120px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map(item => {
                  const normStat = normalizeStatus(item.status)
                  const feeStat = admissionFeeStatus(item.fees?.paymentStatus)
                  const isEditable = canEdit && ['DRAFT', 'CORRECTION_REQUIRED'].includes(normStat)
                  const isReviewable = canEdit && ['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'VERIFIED', 'DOCUMENT_VERIFICATION'].includes(normStat)
                  const targetId = item.admissionId || item.id || item.studentAdmissionId
                  const sName = studentName(item)
                  const sContact = item.contact.email || item.contact.mobile || 'Contact pending'
                  const regNo = item.application.number
                  const admNo = item.application.admissionNumber
                  const dateFormatted = dateTime(item.updatedAt || item.createdAt)
                  return (
                    <tr key={item.id}>
                      <td style={{ width: '135px', minWidth: '120px' }}>
                        <div className="table-primary-cell">
                          <strong title={`Registration Number: ${regNo}`}>{regNo}</strong>
                          {normStat === 'APPROVED' ? (
                            <span
                              className="sa-adm-allotted"
                              title={admNo ? `Official Admission Number: ${admNo}` : 'Admission Approved'}
                            >
                              Adm No: {admNo && admNo !== regNo ? admNo : (admNo || 'Allotted')}
                            </span>
                          ) : (
                            <span className="sa-adm-pending" title="Admission number will be allotted upon official approval">
                              Adm: Pending
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="sa-col-student" style={{ width: '190px', minWidth: '170px' }}>
                        <div className="sa-student-cell">
                          <button
                            type="button"
                            className="student-name-link"
                            title={sName}
                            aria-label={`View details for ${sName}`}
                            onClick={() => { if (targetId) navigate(`/student-management/admissions/${targetId}`) }}
                          >
                            {sName}
                          </button>
                          <small title={sContact}>{sContact}</small>
                        </div>
                      </td>
                      <td style={{ width: '140px', minWidth: '125px' }}>
                        <div className="table-primary-cell">
                          <strong title={display(item.academic.course)}>{display(item.academic.course)}</strong>
                          <small title={display(item.academic.branch)}>{display(item.academic.branch)}</small>
                        </div>
                      </td>
                      <td style={{ width: '105px', minWidth: '90px' }}><span className="table-cell-truncate" title={display(item.academic.admissionType)}>{display(item.academic.admissionType)}</span></td>
                      <td className="table-center" style={{ width: '90px', minWidth: '80px' }}><StatusBadge value={formatFeeStatus(feeStat)} /></td>
                      <td className="table-center" style={{ width: '115px', minWidth: '105px' }}>
                        <StatusBadge value={STATUS[normStat] || normStat} />
                      </td>
                      <td className="table-center" style={{ width: '95px', minWidth: '85px' }}><span className="sa-updated-compact" title={dateFormatted}>{dateFormatted}</span></td>
                      <td className="table-center sa-col-actions" style={{ width: '130px', minWidth: '120px' }}>
                        <div className="sa-icon-actions table-actions-group">
                          <button
                            type="button"
                            className="table-action-btn action-view"
                            title="View Application"
                            aria-label={`View application for ${sName}`}
                            onClick={() => { if (targetId) navigate(`/student-management/admissions/${targetId}`) }}
                          >
                            <FiEye />
                          </button>
                          <button
                            type="button"
                            className="table-action-btn action-print"
                            title="Print Admission Slip"
                            aria-label={`Print admission slip for ${sName}`}
                            onClick={() => printAdmissionSlip(item)}
                          >
                            <FiPrinter />
                          </button>
                          {isEditable && (
                            <button
                              type="button"
                              className="table-action-btn action-edit"
                              title={item.completion && !item.completion.complete ? 'Resume Setup / Edit Application' : 'Edit Application'}
                              aria-label={`Edit application for ${sName}`}
                              onClick={() => {
                                if (targetId) navigate(`/student-management/admissions/${targetId}/edit`)
                              }}
                            >
                              <FiEdit2 />
                            </button>
                          )}
                          {isReviewable && (
                            <button
                              type="button"
                              className="table-action-btn action-activate"
                              title="Review / Approve"
                              aria-label={`Review application for ${sName}`}
                              onClick={() => {
                                if (targetId) navigate(`/student-management/admissions/${targetId}/approval`)
                              }}
                            >
                              <FiCheckCircle />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {shown.length > 0 && <TablePagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />}
      </section>
    </>
  )
}

function PhotoUpload({ data, update, notify }) {
  const upload = event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) return notify('Upload a JPG, PNG or WebP student photo.', 'error')
    if (file.size > 1024 * 1024) return notify('Student photo must be 1 MB or smaller.', 'error')
    const reader = new FileReader()
    reader.onload = () => {
      update('personal.photo', reader.result)
      update('personal.photoUrl', reader.result)
      notify('Photo selected. Save the admission step to keep it.', 'info')
    }
    reader.onerror = () => notify('Unable to read the selected photo.', 'error')
    reader.readAsDataURL(file)
  }
  const photoSrc = data.personal.photo ? apiAssetUrl(data.personal.photo) : (data.personal.photoUrl ? apiAssetUrl(data.personal.photoUrl) : '')
  const initials = studentInitials(data)
  return (
    <div className="sa-photo-upload">
      <div className="sa-photo-preview">
        {photoSrc ? <img src={photoSrc} alt="Student live preview" /> : initials || <FiUser />}
      </div>
      <div className="sa-photo-meta">
        <strong>Student Photo</strong>
        <span>JPG, PNG or WebP | Maximum 1 MB</span>
        <div className="sa-photo-actions">
          <label className="sa-photo-button">
            <FiCamera />
            {photoSrc ? 'Change Photo' : 'Upload Photo'}
            <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload student photo" onChange={upload} />
          </label>
          {photoSrc && (
            <button
              type="button"
              className="sa-photo-remove"
              onClick={() => {
                update('personal.photo', '')
                update('personal.photoUrl', '')
              }}
            >
              <FiTrash2 className="module-action-icon module-action-icon--danger" /> Remove
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
function DocumentsUpload({ data, update, notify }) {
  const choose = (key, file) => {
    if (!file) return
    if (!/\.(pdf|jpe?g|png|webp)$/i.test(file.name) || file.size > 5 * 1024 * 1024) { notify('Choose a PDF, JPG, PNG or WEBP document up to 5 MB.', 'error'); return }
    update('documents.' + key, { ...(data.documents?.[key] || {}), file, name: file.name, uploaded: false, status: 'Submitted' })
  }
  return (
    <section className="sa-documents">
      <header>
        <h2>Supporting documents</h2>
        <p>Select files now. Each upload is confirmed by the server when the student identity is available.</p>
      </header>
      <div className="sa-document-grid">
        {DOCUMENTS.map(([key, label]) => {
          const document = data.documents?.[key]
          const hasFile = Boolean(document?.file || document?.id || document?.data)
          return (
            <article className="sa-document-item" key={key}>
              <FiFileText />
              <div className="sa-document-copy">
                <strong>{label}</strong>
                <span>{document?.file ? 'Selected — awaiting upload' : document?.uploaded || document?.id ? 'Uploaded' : document?.status || 'Not uploaded'}</span>
                <small>{document?.name}</small>
              </div>
              <div className="sa-document-actions">
                <label className="sa-document-picker" title={hasFile ? 'Replace existing file' : 'Choose file from computer'}>
                  <FiUploadCloud aria-hidden="true" />
                  <span>{hasFile ? 'Replace file' : 'Choose file'}</span>
                  <input
                    aria-label={label + ' file'}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={event => {
                      choose(key, event.target.files?.[0]);
                      event.target.value = ''
                    }}
                  />
                </label>
                <ProjectSelect
                  aria-label={label + ' status'}
                  value={document?.status || (hasFile ? 'Submitted' : '')}
                  onChange={event => update('documents.' + key, { ...(document || {}), status: event.target.value })}
                >
                  <option value="">Select status</option>
                  <option value="Submitted">Submitted</option>
                  <option value="Pending">Pending</option>
                </ProjectSelect>
                {(document?.id || document?.data) && <DocumentPreview document={document} studentId={data.studentId} />}
                {document?.file && (
                  <button
                    type="button"
                    className="sa-clear-file-btn"
                    title="Remove selected file"
                    onClick={() => update('documents.' + key, { ...document, file: undefined, name: undefined, status: 'Pending' })}
                  >
                    <FiTrash2 aria-hidden="true" /> Clear
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
function WizardStepper({ step, setStep, furthestStep, busy }) {
  const navRef = useRef(null), activeRef = useRef(null)
  useEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const revealActiveStep = () => {
      const active = activeRef.current
      if (!active) return
      const navBounds = nav.getBoundingClientRect()
      const activeBounds = active.getBoundingClientRect()
      const left = nav.scrollLeft + activeBounds.left - navBounds.left
        - (nav.clientWidth - activeBounds.width) / 2
      nav.scrollTo({
        left: Math.max(0, Math.min(left, nav.scrollWidth - nav.clientWidth)),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    }
    const frame = window.requestAnimationFrame(revealActiveStep)
    const observer = new ResizeObserver(revealActiveStep)
    observer.observe(nav)
    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [step])
  return (
    <nav ref={navRef} className="sa-reference-stepper" aria-label="Admission form steps">
      {STEPS.map((label, index) => {
        const isCompleted = index < step
        const isActive = index === step
        return (
          <button
            ref={isActive ? activeRef : null}
            key={label}
            type="button"
            className={isActive ? 'active' : isCompleted ? 'completed' : ''}
            onClick={() => setStep(index)}
            disabled={busy || index > Math.max(step, furthestStep)}
            aria-current={isActive ? 'step' : undefined}
            aria-controls="admission-step-content"
            aria-label={`Step ${index + 1} of ${STEPS.length}: ${label}${isActive ? ', current' : isCompleted ? ', completed' : ''}`}
          >
            <span>{isCompleted ? <FiCheck /> : index + 1}</span>
            {label}
          </button>
        )
      })}
    </nav>
  )
}
function FeeSummary({ data }) {
  const fees = data.fees || {}
  const components = Array.isArray(fees.components) ? fees.components : Array.isArray(fees.feeComponents) ? fees.feeComponents : []
  const tuition = Number(fees.tuitionFee) > 0 ? Number(fees.tuitionFee) : (components.filter(c => !/admission|registration/i.test(c.name || '')).reduce((sum, c) => sum + Number(c.amount || 0), 0))
  const admission = Number(fees.admissionFee !== undefined && fees.admissionFee !== '' ? fees.admissionFee : 0)
  const hostel = data.admission?.hostel === 'Yes' ? getResolvedHostelFee(data.admission, fees, data.academic) : 0
  const transport = data.admission?.transport === 'Yes' ? getResolvedTransportFee(data.admission, fees, data.academic) : 0
  const scholarship = data.admission?.scholarship === 'Yes' ? Number(fees.scholarshipAmount || 0) : 0
  const isConfigured = fees.configured !== false && (components.length > 0 || tuition > 0 || admission > 0)
  const rows = [
    ...(isConfigured ? [['Tuition Fee (per year)', tuition], ['Admission Fee (one-time)', admission]] : []),
    ...(data.admission?.hostel === 'Yes' ? [['Hostel Fee (per year)', hostel]] : []),
    ...(data.admission?.transport === 'Yes' ? [['Transportation Fee (per year)', transport]] : [])
  ]
  const gross = rows.reduce((sum, [, value]) => sum + Number(value || 0), 0)
  const net = Math.max(0, gross - scholarship)
  return (
    <aside className="sa-fee-summary">
      <header>
        <span><FiInbox /></span>
        <div>
          <h3>Fee Summary</h3>
          <p>{isConfigured ? (fees.structureName || fees.planName || 'Configured Fee Plan') : 'Fee Structure Not Configured'}</p>
        </div>
      </header>
      {isConfigured || hostel > 0 || transport > 0 ? (
        <>
          <dl>
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{money(value)}</dd>
              </div>
            ))}
            <div className="subtotal">
              <dt>Gross Fee</dt>
              <dd>{money(gross)}</dd>
            </div>
            {scholarship > 0 && (
              <div className="deduction">
                <dt>Scholarship Deduction</dt>
                <dd>− {money(scholarship)}</dd>
              </div>
            )}
          </dl>
          <footer>
            <span>
              Net Payable
              <small>After applicable deductions</small>
            </span>
            <strong>{money(net > 0 ? net : (Number(data.fees?.totalFee) || 0))}</strong>
          </footer>
        </>
      ) : (
        <div style={{ padding: '16px', color: 'var(--text-muted)', fontSize: '12px' }}>
          No active fee plan configured for the selected academic program.
        </div>
      )}
    </aside>
  )
}
/* oxlint-disable-next-line react-hooks/exhaustive-deps -- update is intentionally triggered only when academic matching inputs change */
function ApplicantFeeStructure({ data, update, error, batchError, assignedPlan, feePlanReplacement, setStep, children }) {
  const fees = data.fees || {}
  const collegeId = Number(data.admission.collegeId)
  const academicYearId = Number(data.academic.academicYearId)
  const courseId = Number(data.academic.courseId)
  const branchId = Number(data.academic.branchId)
  const semesterId = data.academic.semesterId ? Number(data.academic.semesterId) : null
  const batch = data.admission.batch

  const quota = admissionQuota(data.academic)
  const studentCategory = String(data.academic?.studentCategory || '').trim()

  const missingAcademicFields = []
  if (!courseId) missingAcademicFields.push('Program (Course)')
  if (!branchId) missingAcademicFields.push('Branch / Specialization')
  if (!academicYearId) missingAcademicFields.push('Academic Year')

  const [lookup, setLookup] = useState({ key: '', plans: [], error: '' })
  const [lookupAttempt, setLookupAttempt] = useState(0)
  const lookupKey = JSON.stringify([collegeId, academicYearId, courseId, branchId, semesterId, batch, quota, studentCategory, lookupAttempt])

  const hasAcademicScope = [collegeId, academicYearId, courseId, branchId].every(value => Number.isSafeInteger(value) && value > 0) &&
    (semesterId === null || (Number.isSafeInteger(semesterId) && semesterId > 0)) && Boolean(batch) && !batchError

  useEffect(() => {
    let active = true
    const scope = { collegeId, academicYearId, courseId, branchId, semesterId, batch, quota, studentCategory }
    if (!hasAcademicScope) return undefined
    admissionFeePlanApi.getMatching(scope).then(rows => {
      if (!active) return
      const plans = (Array.isArray(rows) ? rows : []).map(plan => {
        const id = String(plan.feeStructureId ?? '')
        const mode = String(plan.paymentMode ?? plan.plan ?? '').toUpperCase()
        const paymentMode = /INSTALLMENT|TERM|SEMESTER/.test(mode) ? 'Term-wise Payment' : 'Full Payment'
        const components = (Array.isArray(plan.components) ? plan.components : plan.feeComponents || []).map(item => ({
          ...item,
          name: item.name ?? item.feeHeadName ?? item.componentName ?? item.code ?? 'Fee Component',
          amount: Number(item.amount ?? item.feeAmount ?? 0),
        }))
        return {
          ...plan,
          id,
          name: plan.name ?? plan.planName ?? plan.code ?? `Fee Plan ${id}`,
          amount: Number(plan.totalAmount ?? plan.amount ?? 0),
          components,
          installments: Array.isArray(plan.installments) ? plan.installments : [],
          plan: paymentMode,
          paymentPlan: { mode: paymentMode, installments: Array.isArray(plan.installments) ? plan.installments : [] },
        }
      }).filter(plan => /^[1-9]\d*$/.test(plan.id) && String(plan.status).toUpperCase() === 'PUBLISHED')
      setLookup({ key: lookupKey, plans, error: '' })
    }).catch(fetchError => {
      if (!active) return
      setLookup({ key: lookupKey, plans: [], error: fetchError.message || 'Unable to fetch published fee plans.' })
    })
    return () => { active = false }
  }, [hasAcademicScope, collegeId, academicYearId, courseId, branchId, semesterId, batch, quota, studentCategory, lookupKey])

  const lookupComplete = hasAcademicScope && lookup.key === lookupKey
  const serverPlanState = { loading: hasAcademicScope && !lookupComplete, error: lookupComplete ? lookup.error : '' }
  // The admission endpoint already applies the authoritative scope and effective-date rules.
  const matchingPlans = lookupComplete ? lookup.plans : []
  const assignedComponents = Array.isArray(fees.components) ? fees.components : Array.isArray(fees.feeComponents) ? fees.feeComponents : []
  const hasAssignedPlan = !batchError && assignedPlan && same(assignedPlan.feeStructureId, fees.structureId)
  const currentAssignedPlan = hasAssignedPlan && !feePlanReplacement ? {
    id: String(fees.structureId),
    name: fees.structureName || fees.planName || 'Currently assigned fee plan',
    status: 'Assigned',
    amount: Number(fees.totalFee || fees.tuitionFee || 0),
    components: assignedComponents,
    installments: Array.isArray(fees.installments) ? fees.installments : [],
    plan: fees.paymentPlan || 'Full Payment',
  } : null
  const availablePlans = currentAssignedPlan && !matchingPlans.some(plan => String(plan.id) === currentAssignedPlan.id)
    ? [...matchingPlans, currentAssignedPlan]
    : matchingPlans
  const selectedPlan = availablePlans.find(plan => String(plan.id) === String(fees.structureId))
  const planMatchesSelectedSemester = plan => {
    const semesterSpecific = plan.cycle === 'Semester-wise' || plan.feePeriod === 'Per Semester' || String(plan.cycle || '').toUpperCase() === 'SEMESTER'
    if (!semesterId || !semesterSpecific) return true
    if (plan.semesterId != null && String(plan.semesterId)) return String(plan.semesterId) === String(semesterId)
    return String(plan.semesterName || '').trim().toLowerCase() === String(data.academic?.semester || '').trim().toLowerCase()
  }
  const matchedPlan = selectedPlan || (!feePlanReplacement && availablePlans.length === 1 && planMatchesSelectedSemester(availablePlans[0]) ? availablePlans[0] : null)
  const planSelector = (
    <section className="sa-fee-card sa-fee-assignment" aria-labelledby="sa-fee-assignment-title">
      <header className="sa-fee-card-header">
        <h2 id="sa-fee-assignment-title"><FiInbox aria-hidden="true" /> Assign Fee Plan</h2>
        <Link to="/fees/structures" target="_blank" rel="noopener noreferrer">Manage fee plans</Link>
      </header>
      <ProjectSelect aria-label="Assign admission fee plan" value={matchedPlan?.id || ''} onChange={event => update('fees', { ...fees, configured: false, feeStructureId: event.target.value, structureId: event.target.value })} disabled={!availablePlans.length}>
        {availablePlans.length > 0 && !matchedPlan && <option value="">Select a fee plan</option>}
        {!availablePlans.length && <option value="">{serverPlanState.loading ? 'Loading matching fee plans…' : 'No matching published fee plans'}</option>}
        {availablePlans.map(plan => <option key={plan.id} value={plan.id}>{plan.name || plan.planName} — {feeMoney(feeTotal(plan))}{plan.status === 'Assigned' ? ' (currently assigned)' : ''}</option>)}
      </ProjectSelect>
      <ul className="sa-fee-context" aria-label="Fee plan criteria">
        {[['Program', data.academic.course], ['Branch', data.academic.branch], ['Batch', batch], ['Semester', data.academic.semester], ['Quota', quota], ['Category', studentCategory]]
          .filter(([, value]) => value)
          .map(([label, value]) => <li key={label}><span>{label}</span> {value}</li>)}
      </ul>
      {availablePlans.length > 1 && (!semesterId || availablePlans.some(plan => !planMatchesSelectedSemester(plan))) && (
        <p className="sa-fee-help">Choose a plan for the correct semester. Set the semester in Academic Details to narrow the list.</p>
      )}
      {batchError && <p className="sa-fee-error" role="alert">{batchError}</p>}
      {children}
    </section>
  )

  // Sync matched plan to form state if needed
  useEffect(() => {
    if (matchedPlan && (!fees.configured || String(fees.structureId) !== String(matchedPlan.id))) {
      const rawComps = Array.isArray(matchedPlan.components) ? matchedPlan.components : Array.isArray(matchedPlan.feeComponents) ? matchedPlan.feeComponents : []
      const components = rawComps.map(item => ({
        ...item,
        name: item.name ?? item.feeHeadName ?? item.componentName ?? 'Fee Component',
        amount: Number(item.amount ?? item.feeAmount ?? 0)
      }))
      const tuition = components.filter(c => !/admission|registration/i.test(c.name)).reduce((sum, c) => sum + Number(c.amount || 0), 0) || Number(matchedPlan.amount || 0)
      const admissionComp = components.find(c => /admission|registration/i.test(c.name))
      const admissionFee = admissionComp ? Number(admissionComp.amount || 0) : Number(fees.admissionFee || 0)
      const hostel = getResolvedHostelFee(data.admission, fees, data.academic)
      const transport = getResolvedTransportFee(data.admission, fees, data.academic)
      const scholarship = Number(fees.scholarshipAmount ?? fees.discountAmount ?? 0)
      const total = Math.max(0, tuition + admissionFee + hostel + transport - scholarship)

      update('fees', {
        ...fees,
        configured: true,
        feeStructureId: matchedPlan.id,
        structureId: matchedPlan.id,
        structureName: matchedPlan.name,
        planName: matchedPlan.name,
        tuitionFee: String(tuition),
        admissionFee: String(admissionFee),
        hostelFee: String(hostel),
        transportFee: String(transport),
        totalFee: String(total),
        components,
        installments: matchedPlan.installments || matchedPlan.paymentPlan?.installments || [],
        paymentPlan: matchedPlan.plan || matchedPlan.paymentPlan?.mode || fees.paymentPlan || 'Full Payment',
      })
    } else if (!matchedPlan && !fees.components?.length && Number(fees.tuitionFee) === 0 && fees.configured !== false) {
      update('fees.configured', false)
    }
  }, [data.academic.academicYear, data.academic.course, data.academic.branch, data.admission.batch, data.academic.quota, matchedPlan?.id, fees.structureId, fees.configured])

  const [reimbState, setReimbState] = useState({ loading: false, result: null, error: '' })
  const [reimbRefreshTick, setReimbRefreshTick] = useState(0)
  const hallTicketNo = String(data.application?.hallTicketNo || '').trim()
  const entranceExam = String(data.application?.entranceExam || '').trim()
  const lookupStructureId = matchedPlan?.id

  useEffect(() => {
    if (!collegeId || !hallTicketNo) {
      setReimbState({ loading: false, result: null, error: '' })
      return undefined
    }
    let active = true
    setReimbState({ loading: true, result: null, error: '' })
    const timer = setTimeout(() => {
      feeReimbursementApi.lookup({
        collegeId,
        hallTicketNo,
        entranceExam: entranceExam || undefined,
        academicYearId: academicYearId || undefined,
        feeStructureId: lookupStructureId || undefined,
      }).then(result => {
        if (!active) return
        setReimbState({ loading: false, result, error: '' })
      }).catch(err => {
        if (!active) return
        setReimbState({ loading: false, result: null, error: err?.message || 'Unable to verify fee reimbursement.' })
      })
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [collegeId, hallTicketNo, entranceExam, academicYearId, lookupStructureId, reimbRefreshTick])

  const components = Array.isArray(fees.components) ? fees.components : Array.isArray(fees.feeComponents) ? fees.feeComponents : []
  const componentName = item => item.name ?? item.feeHeadName ?? item.componentName ?? item.description ?? 'Fee Component'
  const isConfigured = Boolean(!batchError && (matchedPlan ||
    (!feePlanReplacement && (fees.configured || (components.length > 0 && Number(fees.tuitionFee || 0) > 0)))))

  if (!isConfigured) {
    const needsSelection = !serverPlanState.loading && !serverPlanState.error && availablePlans.length > 0
    const heading = serverPlanState.loading ? 'Finding matching fee plans…'
      : serverPlanState.error ? 'Unable to load fee plans'
      : !hasAcademicScope ? 'Academic details required'
      : needsSelection ? 'Choose a fee plan' : 'No matching published fee plans'

    return (
      <div className="sa-fee-structure-view">
        {planSelector}
        <section className="sa-fee-card sa-fee-state" aria-labelledby="sa-fee-state-title">
          <h2 id="sa-fee-state-title"><FiAlertCircle aria-hidden="true" /> {heading}</h2>
          {serverPlanState.error && <p className="sa-fee-error" role="alert">{serverPlanState.error}</p>}
          {!hasAcademicScope && (
            <p>Complete {missingAcademicFields.join(', ') || 'the required academic details'} to find matching fee plans.</p>
          )}
          {needsSelection && <p>Select one of the matching plans above to review its charges and payment options.</p>}
          {hasAcademicScope && !serverPlanState.loading && !serverPlanState.error && !needsSelection && (
            <p>Check the quota and category below, or publish a matching plan in Fee Management. You can save this admission as a draft in the meantime.</p>
          )}
          <div className="sa-fee-state-fields">
            <label className="sa-field">
              <span>Admission Quota</span>
              <ProjectSelect value={data.academic?.quota || ''} onChange={event => update('academic.quota', event.target.value)}>
                <option value="">Select quota</option>
                {data.academic?.quota && !ADMISSION_QUOTAS.includes(data.academic.quota) &&
                  <option value={data.academic.quota}>{data.academic.quota}</option>}
                {ADMISSION_QUOTAS.map(option => <option key={option}>{option}</option>)}
              </ProjectSelect>
            </label>
            {data.academic?.quota === 'Other' && <label className="sa-field">
              <span>Specify Admission Quota</span>
              <input value={data.academic.quotaOther || ''} onChange={event => update('academic.quotaOther', event.target.value)} />
            </label>}
            <label className="sa-field">
              <span>Student Category</span>
              <ProjectSelect value={studentCategory} onChange={event => update('academic.studentCategory', event.target.value)}>
                <option value="">Select category</option>
                {[...new Set(['General', 'SC', 'ST', 'BC', 'EWS', 'Other', studentCategory].filter(Boolean))].map(option => <option key={option}>{option}</option>)}
              </ProjectSelect>
            </label>
          </div>
          <div className="sa-fee-state-actions">
            {!hasAcademicScope && setStep && <button type="button" className="sa-btn sa-btn-secondary" onClick={() => setStep(1)}>
              <FiArrowLeft aria-hidden="true" /> Academic Details
            </button>}
            {hasAcademicScope && !needsSelection && <button type="button" className="sa-btn sa-btn-secondary"
              disabled={serverPlanState.loading} onClick={() => setLookupAttempt(attempt => attempt + 1)}>
              {serverPlanState.loading ? 'Checking plans…' : 'Refresh fee plans'}
            </button>}
          </div>
        </section>
      </div>
    )
  }

  const admissionComponents = components.filter(item => /admission|registration/i.test(componentName(item)))
  const shownComponents = components.filter(item => !/admission|hostel|transport|scholarship|discount/i.test(componentName(item)) && Number(item.amount ?? item.feeAmount ?? 0) > 0)
  const tuition = Number(fees.tuitionFee ?? fees.academicFee ?? 0) > 0 ? Number(fees.tuitionFee ?? fees.academicFee) : (shownComponents.length ? shownComponents.reduce((sum, c) => sum + Number(c.amount ?? 0), 0) : 0)
  const admission = Number(fees.admissionFee !== undefined && fees.admissionFee !== '' ? fees.admissionFee : 0)
  const hostel = getResolvedHostelFee(data.admission, fees, data.academic)
  const transport = getResolvedTransportFee(data.admission, fees, data.academic)
  const scholarship = Number(fees.scholarshipAmount ?? fees.discountAmount ?? 0)
  const firstYear = Number(fees.totalFee ?? matchedPlan?.totalAmount ?? matchedPlan?.amount ?? 0)
  const reimbursement = Number(reimbState.result?.approvedReimbursement || 0)
  const reimbursementPending = reimbState.loading || Boolean(reimbState.error)
  const plan = String(fees.paymentPlan || 'Full Payment').toUpperCase()
  const termWise = plan.includes('TERM') || plan.includes('INSTALLMENT') || plan === 'SEMESTER_WISE'
  const installments = fees.installments || matchedPlan?.installments || matchedPlan?.paymentPlan?.installments || []

  return (
    <div className="sa-fee-structure-view">
      {planSelector}
      <div className="sa-fee-columns">
        <div className="sa-fee-column">
          <section className="sa-fee-card" aria-labelledby="sa-fee-charges-title">
            <header className="sa-fee-card-header"><h2 id="sa-fee-charges-title">Fee breakdown</h2></header>
            <dl className="sa-fee-lines">
              {shownComponents.length ? shownComponents.map((item, index) => (
                <div key={item.feeComponentId ?? item.id ?? index}>
                  <dt>{componentName(item)}</dt><dd>{feeMoney(item.amount ?? item.feeAmount)}</dd>
                </div>
              )) : <div><dt>Tuition Fee (per year)</dt><dd>{feeMoney(tuition)}</dd></div>}
              {(admissionComponents.length > 0 || admission > 0) && (
                <div className="sa-fee-editable-line">
                  <dt><label htmlFor="sa-admission-fee">
                    {componentName(admissionComponents[0] || { name: 'Admission Fee' })}
                    <small>One-time charge</small>
                  </label></dt>
                  <dd className="sa-fee-amount-control">
                    <span aria-hidden="true">₹</span>
                    <input id="sa-admission-fee" type="number" min="0" step="1" value={fees.admissionFee ?? admission}
                      onChange={event => update('fees.admissionFee', event.target.value)} />
                  </dd>
                </div>
              )}
              {hostel > 0 && <div>
                <dt>Hostel Fee (per year){data.admission.hostelRoomType && <small>{data.admission.hostelRoomType}</small>}</dt>
                <dd>{feeMoney(hostel)}</dd>
              </div>}
              {transport > 0 && <div>
                <dt>Transportation Fee (per year){data.admission.transportRoute && <small>{data.admission.transportRoute}</small>}</dt>
                <dd>{feeMoney(transport)}</dd>
              </div>}
              {scholarship > 0 && <div><dt>Scholarship / Discount</dt><dd>− {feeMoney(scholarship)}</dd></div>}
            </dl>
          </section>
          <section className="sa-fee-card" aria-labelledby="sa-fee-reimbursement-title">
            <header className="sa-fee-card-header"><h2 id="sa-fee-reimbursement-title">Fee reimbursement</h2></header>
            <div className="sa-fee-lookup">
              <label className="sa-field">
                <span>Hall Ticket / Application No.</span>
                <input type="text" aria-label="Hall Ticket Number for reimbursement lookup" value={data.application?.hallTicketNo || ''}
                  onChange={event => update('application.hallTicketNo', event.target.value)} />
              </label>
              <label className="sa-field">
                <span>Entrance Exam (Optional)</span>
                <input type="text" aria-label="Entrance Exam for reimbursement lookup" value={data.application?.entranceExam || ''}
                  onChange={event => update('application.entranceExam', event.target.value)} />
              </label>
              <button type="button" className="sa-btn sa-btn-secondary" disabled={!hallTicketNo || reimbState.loading}
                onClick={() => setReimbRefreshTick(value => value + 1)}>
                {reimbState.loading ? 'Checking…' : 'Check Reimbursement'}
              </button>
            </div>
            {reimbState.error && <p className="sa-fee-error" role="alert">{reimbState.error}</p>}
            {!reimbState.error && hallTicketNo && reimbState.result && (
              <p className="sa-fee-help" role="status">
                {reimbState.result.verificationNotice}
                {reimbState.result.reimbursement?.verificationStatus && <> · {reimbState.result.reimbursement.verificationStatus}</>}
                {reimbState.result.reimbursement?.reimbursementReferenceNo && <> · {reimbState.result.reimbursement.reimbursementReferenceNo}</>}
                {reimbState.result.planValidationWarning && <> · {reimbState.result.planValidationWarning}</>}
              </p>
            )}
          </section>
        </div>
        <div className="sa-fee-column">
          <section className="sa-fee-card sa-fee-payable" aria-labelledby="sa-fee-payable-title">
            <header className="sa-fee-card-header"><h2 id="sa-fee-payable-title">Payment summary</h2></header>
            <dl className="sa-fee-lines">
              <div><dt>Assigned payable amount</dt><dd>{feeMoney(firstYear)}</dd></div>
              <div><dt>Approved reimbursement</dt><dd>{reimbursementPending ? '—' : <>{reimbursement > 0 ? '− ' : ''}{feeMoney(reimbursement)}</>}</dd></div>
              <div className="sa-fee-payable-total">
                <dt>Student-funded payable</dt><dd>{reimbursementPending ? '—' : feeMoney(Math.max(0, firstYear - reimbursement))}</dd>
              </div>
              <div><dt>Paid amount</dt><dd>{fees.paidAmount != null ? feeMoney(fees.paidAmount) : 'Unavailable'}</dd></div>
              <div><dt>Outstanding balance</dt><dd>{fees.balanceAmount != null ? feeMoney(fees.balanceAmount) : 'Unavailable'}</dd></div>
            </dl>
          </section>
          <section className="sa-fee-card" aria-labelledby="sa-fee-payment-title">
            <header className="sa-fee-card-header"><h2 id="sa-fee-payment-title">Payment Preference</h2></header>
            <div className="sa-fee-payment-options" role="group" aria-labelledby="sa-fee-payment-title">
              <label className={!termWise ? 'selected' : undefined}>
                <input type="radio" name="paymentPlan" checked={!termWise} onChange={() => update('fees.paymentPlan', 'Full Payment')} />
                <span><strong>Full Payment</strong><small>Pay the annual fee in one payment</small></span>
              </label>
              <label className={termWise ? 'selected' : undefined}>
                <input type="radio" name="paymentPlan" checked={termWise} onChange={() => update('fees.paymentPlan', 'Term-wise Payment')} />
                <span><strong>Term-wise / Installments</strong><small>Pay according to the fee plan schedule</small></span>
              </label>
            </div>
            {termWise && (installments.length > 0 ? (
              <div className="sa-fee-schedule">
                <table>
                  <caption>Installment schedule</caption>
                  <thead><tr><th scope="col">Installment</th><th scope="col">Due date</th><th scope="col">Amount</th></tr></thead>
                  <tbody>{installments.map((installment, index) => (
                    <tr key={installment.id || index}>
                      <th scope="row">Installment {index + 1}</th>
                      <td>{installment.dueDate || '—'}</td>
                      <td>{installment.amount != null ? feeMoney(installment.amount) : 'Unavailable'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="sa-fee-help">No installment schedule is available for this fee plan.</p>)}
            {error && <p className="sa-fee-error" role="alert">{error}</p>}
          </section>
        </div>
      </div>
    </div>
  )
}
function ReviewSection({ title, icon: Icon, step, edit, items }) {
  const terms = { 'Application Number': 'Registration Number', 'Application Date': 'Registration Date' }
  const titles = {
    'Student Information': 'Student Information',
    'Contact Information': 'Contact & Address',
    'Parent / Guardian': 'Parent / Guardian Details',
    'Academic Enrollment': 'Academic Enrollment',
    'Previous Education': 'Previous Education History',
    'Admission & Services': 'Admission & Campus Services',
    'Fee Summary': 'Fee Structure & Payment Summary',
    'Uploaded Documents': 'Supporting Documents'
  }
  const normalized = items.map(([label, value, hideEmpty, fullWidth]) => [terms[label] || label, value, hideEmpty, fullWidth])
  const visible = normalized.filter(([, value, hideEmpty]) => !hideEmpty || (text(value) && text(value) !== '-' && text(value) !== 'N/A'))
  if (!visible.length) return null
  return (
    <section className="sa-review-card">
      <header className="sa-review-card-header">
        <div className="sa-card-header-title">
          {Icon && <span className="sa-card-header-icon"><Icon /></span>}
          <h3>{titles[title] || title}</h3>
          <span className="sa-card-count-badge">{visible.length}</span>
        </div>
        {edit && (
          <button type="button" className="sa-card-edit-btn" onClick={() => edit(LEGACY_STEP_TO_MAIN[step] ?? step)}>
            <FiEdit2 size={12} /> Edit
          </button>
        )}
      </header>
      <div className="sa-card-kv-grid">
        {visible.map(([label, value, , fullWidth]) => (
          <div key={label} className={`sa-kv-cell ${fullWidth ? 'sa-kv-full' : ''}`}>
            <span className="sa-kv-label">{label}</span>
            <strong className="sa-kv-val">{display(value)}</strong>
          </div>
        ))}
      </div>
    </section>
  )
}
function CoreReview({ data, edit }) {
  const address = value => formatAddress(value)
  const parentName = data.parents?.father?.name || data.parents?.guardian?.name || data.parents?.mother?.name || ''
  const parentMobile = data.parents?.father?.mobile || data.parents?.guardian?.mobile || data.parents?.mother?.mobile || ''
  const parentRel = data.parents?.guardian?.relationship === 'Other'
    ? data.parents?.guardian?.relationshipOther
    : (data.parents?.guardian?.relationship || (data.parents?.father?.name ? 'Father' : data.parents?.mother?.name ? 'Mother' : (data.parents?.primaryContact || 'Parent / Guardian')))
  const familyIncome = data.parents?.father?.income || data.parents?.mother?.income || data.parents?.guardian?.income || ''
  const inter = data.previousEducation?.intermediate || {}
  const tenth = data.previousEducation?.tenth || {}
  const interScore = inter.score ? `${inter.score} ${inter.scoreType || '%'}` : ''
  const tenthScore = tenth.score ? `${tenth.score} ${tenth.scoreType || '%'}` : ''

  return (
    <div className="sa-review-columns">
      <div className="sa-review-col">
        <ReviewSection
          title="Student Information"
          icon={FiUser}
          step={0}
          edit={edit}
          items={[
            ['Student Name', studentName(data)],
            ['Gender', data.personal?.gender],
            ['Date of Birth', data.personal?.dob],
            ['Aadhaar Number', data.personal?.aadhaar],
          ]}
        />
        <ReviewSection
          title="Contact Information"
          icon={FiPhone}
          step={1}
          edit={edit}
          items={[
            ['Student Mobile', data.contact?.mobile],
            ['Student Email', data.contact?.email],
            ['Current Address', address(data.contact?.currentAddress), false, true],
          ]}
        />
        <ReviewSection
          title="Parent / Guardian"
          icon={FiUsers}
          step={2}
          edit={edit}
          items={[
            ['Parent / Guardian Name', parentName || 'Not provided'],
            ['Relationship', parentRel || 'Parent'],
            ['Parent Mobile', parentMobile || 'Not provided'],
            ['Annual Family Income', familyIncome ? money(familyIncome) : 'Not specified', true],
            ['Emergency Contact', data.parents?.emergencyMobile || parentMobile || data.contact?.mobile || 'Not provided'],
          ]}
        />
        {(() => {
          const rHostel = data.admission?.hostel === 'Yes' ? getResolvedHostelFee(data.admission, data.fees, data.academic) : 0
          const rTransport = data.admission?.transport === 'Yes' ? getResolvedTransportFee(data.admission, data.fees, data.academic) : 0
          const rTuition = Number(data.fees?.tuitionFee || 0)
          const rAdmission = Number(data.fees?.admissionFee || 0)
          const rScholarship = Number(data.fees?.scholarshipAmount || 0)
          const rCalc = Math.max(0, rTuition + rAdmission + rHostel + rTransport - rScholarship)
          const rTotal = rCalc > 0 ? rCalc : Number(data.fees?.totalFee || 0)
          const rPlan = formatPaymentPreference(data.fees?.paymentPlan)
          const isTerm = /term|installment|semester/i.test(String(data.fees?.paymentPlan || ''))
          return (
            <ReviewSection
              title="Fee Summary"
              icon={FiCreditCard}
              step={4}
              edit={edit}
              items={[
                ['Tuition Fee (per year)', money(rTuition)],
                ['Admission Fee (one-time)', money(rAdmission)],
                ['Scholarship Deduction', rScholarship ? `- ${money(rScholarship)}` : '', true],
                ...(data.admission?.hostel === 'Yes' ? [['Hostel Fee (per year)', money(rHostel)]] : []),
                ...(data.admission?.transport === 'Yes' ? [['Transportation Fee (per year)', money(rTransport)]] : []),
                ['Estimated First-Year Total', money(rTotal)],
                ['Estimated Entire 4-Year Total', money(Math.max(0, (rTuition + rHostel + rTransport) * 4 + rAdmission - rScholarship))],
                ['Payment Preference', rPlan],
                ['Estimated Amount per Term', isTerm ? money(Math.ceil(rTotal / 2)) : '', true],
              ]}
            />
          )
        })()}
      </div>
      <div className="sa-review-col">
        <ReviewSection
          title="Academic Enrollment"
          icon={FiBookOpen}
          step={1}
          edit={edit}
          items={[
            ['Academic Year', data.academic?.academicYear],
            ['Admission Type', data.academic?.admissionType],
            ['Quota', quota(data), true],
            ['Course / Program', data.academic?.course],
            ['Department', data.academic?.department, true],
            ['Branch / Specialization', data.academic?.branch],
            ['Student Category', data.academic?.studentCategory, true],
            ['Regulation', data.academic?.regulation, true],
          ]}
        />
        <ReviewSection
          title="Previous Education"
          icon={FiFileText}
          step={1}
          edit={edit}
          items={[
            ['Qualifying Examination', inter.qualification === 'Intermediate / 12th' ? 'Intermediate / 12th' : (inter.qualification || 'Intermediate / 12th'), true],
            ['Board / University', inter.board, true],
            ['College Name', inter.institution, true],
            ['Passing Year', inter.passingYear, true],
            ['Stream / Group', inter.stream === 'Other' ? inter.streamOther : inter.stream, true],
            ['Aggregate Score', interScore || '—', true],
            ['10th Board', tenth.board, true],
            ['10th School Name', tenth.institution, true],
            ['10th Passing Year & Score', [tenth.passingYear, tenthScore].filter(Boolean).join(' | ') || '—', true],
          ]}
        />
        <ReviewSection
          title="Admission & Services"
          icon={FiHome}
          step={1}
          edit={edit}
          items={[
            ['Registration Number', data.application?.registrationNumber || data.application?.number],
            ['Registration Date', data.application?.registrationDate || data.application?.date],
            ['Admission Number', normalizeStatus(data.status) === 'APPROVED' ? (data.application?.admissionNumber || 'Allotted') : 'Allotted upon approval', true],
            ['Admission Date', normalizeStatus(data.status) === 'APPROVED' ? (data.application?.admissionDate || data.updatedAt) : 'Recorded upon approval', true],
            ['Batch', data.admission?.batch],
            ['Hostel Required', data.admission?.hostel || 'No'],
            ...(data.admission?.hostel === 'Yes' ? [['Hostel Preference', data.admission?.hostelPreference, true]] : []),
            ['Transportation Required', data.admission?.transport || 'No'],
            ...(data.admission?.transport === 'Yes' ? [['Transport Route', data.admission?.transportRoute, true]] : []),
          ]}
        />
      </div>
    </div>
  )
}
function DocumentPreview({ document, studentId }) { return <StudentDocumentActions document={document} studentId={studentId} /> }
function DocumentReview({ data, edit, studentId }) {
  const documents = [
    ...DOCUMENTS.map(([key, label]) => ({ key, label, document: data.documents?.[key], ...(typeof data.documents?.[key] === 'object' ? data.documents[key] : {}) })),
    ...(data.documents?.otherCertificates || []).map(item => ({ key: item.id, label: 'Other Certificate', ...item }))
  ]
  return (
    <section className="sa-review-card sa-document-review-card">
      <header className="sa-review-card-header">
        <div className="sa-card-header-title">
          <span className="sa-card-header-icon"><FiShield /></span>
          <h3>Supporting Documents</h3>
          <span className="sa-card-count-badge">{documents.length}</span>
        </div>
        {edit && (
          <button type="button" className="sa-card-edit-btn" onClick={() => edit(3)}>
            <FiEdit2 size={12} /> Edit
          </button>
        )}
      </header>
      <div className="sa-doc-review-grid">
        {documents.map(document => {
          const ready = Boolean(document.uploaded || document.file || document.data || document.id)
          const status = documentStatus(document.document || document)
          return (
            <div key={document.key} className="sa-doc-review-item">
              <div className="sa-doc-item-icon">
                <FiFileText />
              </div>
              <div className="sa-doc-item-info">
                <strong className="sa-doc-item-name">{document.label}</strong>
              </div>
              <div className="sa-doc-item-status-action">
                <Badge value={status} />
                {ready && <DocumentPreview document={document} studentId={studentId} />}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
function FullReview({ data, edit, studentId }) {
  return (
    <div className="sa-review-content-wrap">
      <CoreReview data={data} edit={edit} />
      <DocumentReview data={data} edit={edit} studentId={studentId} />
    </div>
  )
}
function PreviewHeader({ data }) {
  const marked = DOCUMENTS.filter(([key]) => {
    const doc = data.documents?.[key]
    const status = documentStatus(doc)
    return status && status !== 'Not Submitted'
  }).length
  return (
    <section className="sa-preview-header">
      <div className="sa-preview-photo">
        <FiUser />
      </div>
      <div className="sa-preview-identity">
        <span>Admission Preview</span>
        <h2>{studentName(data)}</h2>
        <p>{data.application?.registrationNumber || data.application?.number} | {display(data.academic?.course)} | {display(data.academic?.branch)}</p>
      </div>
      <dl>
        <div>
          <dt>Academic Year</dt>
          <dd>{display(data.academic?.academicYear)}</dd>
        </div>
        <div>
          <dt>Payment Preference</dt>
          <dd>{display(data.fees?.paymentPlan)}</dd>
        </div>
        <div>
          <dt>Document Status</dt>
          <dd>{marked}/{DOCUMENTS.length} marked</dd>
        </div>
      </dl>
    </section>
  )
}

function AdmissionForm() {
  const { canAction } = useScreenAccess()
  const submittedRecord = useRef(null)
  const creationUncertain = useRef(false)
  const [formLoading, setFormLoading] = useState(false)
  const [formLoadError, setFormLoadError] = useState('')
  const [formWarnings, setFormWarnings] = useState([])
  const [formAttempt, setFormAttempt] = useState(0)
  const [masterAttempt, setMasterAttempt] = useState(0)
  const [furthestStep, setFurthestStep] = useState(0)
  const { id } = useParams(); const navigate = useNavigate(); const validId = (id && id !== 'undefined' && id !== 'null') ? id : null;
  const location = useLocation()
  const resume = location.state?.admissionWizard
  const initialStep = same(resume?.admissionId, validId) && Number.isInteger(resume?.step)
    ? Math.max(0, Math.min(resume.step, STEPS.length - 1)) : 0
  const wizardContentRef = useRef(null)
  const previousStepRef = useRef(initialStep)
  const locallySavedAdmission = useRef(null)
  const [saveError, setSaveError] = useState('')
  const [saveDiagnostic, setSaveDiagnostic] = useState(null)
  const { selectedCollegeId: globalCollegeId, selectedCollege: globalCollege, selectedAcademicYearId: globalAcademicYearId, selectedAcademicYear: globalAcademicYear } = useAcademic();
  const [formData, setData] = useState(() => {
    const init = empty();
    if (!validId) {
      init.previewEditedFields = {};
      if (globalCollegeId) {
        init.admission.collegeId = globalCollegeId;
        init.admission.college = globalCollege?.name || globalCollege?.collegeName || '';
      }
      if (globalAcademicYearId) {
        init.academic.academicYearId = globalAcademicYearId;
        init.academic.academicYear = globalAcademicYear?.name || globalAcademicYear?.academicYearName || '';
      }
    }
    return init;
  });
  const [recordIds, setRecordIds] = useState({ admissionId: validId, studentId: null, academicId: null })
  const [step, setStep] = useState(initialStep); const [errors, setErrors] = useToastState({}, 'error'); const [touched, setTouched] = useState({}); const [declared, setDeclared] = useState(false); const [, setToast] = useToastState(null, 'success'); const [pinResults, setPinResults] = useState({}); const [confirmSubmit, setConfirmSubmit] = useState(false); const [confirmCancel, setConfirmCancel] = useState(false); const [submitting, setSubmitting] = useState(false); const [savingDraft, setSavingDraft] = useState(false); const [savingStep, setSavingStep] = useState(false); const [feeState, setFeeState] = useState({ loading: false, loaded: false, error: '' })
  useEffect(() => {
    if (previousStepRef.current === step) return
    previousStepRef.current = step
    if (wizardContentRef.current) wizardContentRef.current.scrollTop = 0
    wizardContentRef.current?.focus({ preventScroll: true })
  }, [step])
  const markTouched = (path) => setTouched(current => ({ ...current, [path]: true }))
  const [masters,setMasters]=useState({years:[],courses:[],branches:[],departments:[],colleges:[],semesters:[],regulations:[]})
  const [courseBranches, setCourseBranches] = useState([])
  const [branchLoading, setBranchLoading] = useState(false)
  const [branchLoadError, setBranchLoadError] = useState('')
  const [assignedPlan, setAssignedPlan] = useState(null)
  const [feePlanChangeReason, setFeePlanChangeReason] = useState('')
  const [enrollmentYear, setEnrollmentYear] = useState(null)
  const [savedAcademicYear, setSavedAcademicYear] = useState(null)
  const editableBatch = editableAdmission(formData.status)
  const collegeId = formData.admission.collegeId
  const scopedMaster = row => !row?.collegeId || same(row.collegeId, collegeId)
  const durationCourse = masters.courses.find(row => scopedMaster(row) && same(row.courseId ?? row.id, formData.academic.courseId))
  const batchYear = [...masters.years, savedAcademicYear].find(row => row && scopedMaster(row) && same(row.academicYearId ?? row.id, formData.academic.academicYearId))
  const batch = editableBatch
    ? calculateCourseBatch(batchYear?.startDate || batchYear?.academicYearName || batchYear?.name, durationCourse)
    : formData.admission.batch
  const batchError = editableBatch && formData.academic.courseId && !batch
    ? !masters.loaded ? 'Wait for Course Configuration to load, or retry loading academic selections.'
      : !durationCourse ? 'The selected programme is unavailable in this college. Select a configured programme.'
        : !normalizedCourseDurationYears(durationCourse) ? 'Course duration is missing. Configure durationYears in Course Configuration.'
          : formData.academic.academicYearId ? 'The academic year has no valid start year for the admission batch.' : ''
    : ''
  const requiredBatchError = editableBatch && !batch ? 'Select an academic year and programme to calculate the batch.' : ''
  const selectedQuota = admissionQuota(formData.academic)
  const assignedQuota = text(assignedPlan?.quota)
  const feePlanReplacement = Boolean(editableBatch && batch && assignedPlan &&
    (!same(String(assignedPlan.batch).trim().replace(/^(\d{2})(\d{2})-(\d{2})$/, '$1$2-$1$3'), batch) ||
     (assignedPlan.collegeId && !same(collegeId, assignedPlan.collegeId)) ||
     ['academicYearId', 'courseId', 'branchId'].some(key => !same(formData.academic[key], assignedPlan[key])) ||
     (assignedPlan.semesterId && !same(formData.academic.semesterId, assignedPlan.semesterId)) ||
     (assignedQuota && (!selectedQuota || !quotaMatches(assignedQuota, selectedQuota) && !quotaMatches(selectedQuota, assignedQuota))) ||
     !feeCategoryMatches(assignedPlan.studentCategory, formData.academic.studentCategory)))
  const replacementSelected = feePlanReplacement && /^\d+$/.test(String(formData.fees.structureId ?? '')) &&
    !same(formData.fees.structureId, assignedPlan.feeStructureId)
  const replacementError = feePlanReplacement && (!replacementSelected || !feePlanChangeReason.trim())
    ? 'Select a matching published plan and enter a reason for replacing the assigned plan.'
    : ''
  const data = useMemo(() => ({
    ...formData,
    batch,
    feeStructureId: formData.fees.structureId,
    admission: { ...formData.admission, batch },
    academic: { ...formData.academic, batch },
  }), [formData, batch])
  const dataRef = useRef(data)
  useEffect(() => { dataRef.current = data }, [data])
  const lastAutoRegBatchRef = useRef('')
  useEffect(() => {
    if (!editableBatch || !masters.regulations?.length) return
    const batchKey = String(batch || formData.academic.academicYear || '').trim()
    if (!batchKey) return
    const matched = matchRegulationForBatch(masters.regulations, batchKey)
    if (!matched?.regulationCode) return
    if (!formData.academic.regulation || lastAutoRegBatchRef.current !== batchKey) {
      lastAutoRegBatchRef.current = batchKey
      if (formData.academic.regulation !== matched.regulationCode && (!validId || !formData.academic.regulation)) {
        setData(current => setPath(current, 'academic.regulation', matched.regulationCode))
      }
    }
  }, [editableBatch, masters.regulations, batch, formData.academic.academicYear, formData.academic.regulation, validId])
  useEffect(() => { if (!data.application.date) setData(current => ({ ...current, application: { ...current.application, date: new Date().toISOString().slice(0, 10) } })) }, [data.application.date])
  useEffect(() => {
    if (validId) return
    setData(current => {
      let next = current;
      if (globalCollegeId && !same(next.admission?.collegeId, globalCollegeId)) {
        next = setPath(next, 'admission.collegeId', globalCollegeId);
        next = setPath(next, 'admission.college', globalCollege?.name || globalCollege?.collegeName || next.admission?.college || '');
      }
      if (globalAcademicYearId && !same(next.academic?.academicYearId, globalAcademicYearId)) {
        next = setPath(next, 'academic.academicYearId', globalAcademicYearId);
        next = setPath(next, 'academic.academicYear', globalAcademicYear?.name || globalAcademicYear?.academicYearName || next.academic?.academicYear || '');
      }
      for (const path of ['admission.collegeId', 'academic.academicYearId']) {
        next = resetAdmissionAcademicDependents(next, current, path)
      }
      return next;
    });
  }, [validId, globalCollegeId, globalCollege, globalAcademicYearId, globalAcademicYear]);
  useEffect(() => {
    if (!masters.colleges.length) return;
    const college = masters.colleges.find(item =>
      (data.admission.collegeId && same(item.collegeId ?? item.id, data.admission.collegeId)) ||
      (data.admission.college && String(item.collegeName ?? item.name ?? item.institutionName ?? '').trim().toLowerCase() === String(data.admission.college).trim().toLowerCase())
    );
    if (!college) return;
    const collegeId = college.collegeId ?? college.id;
    const collegeName = college.collegeName ?? college.name ?? college.institutionName ?? '';
    if ((!data.admission.collegeId && collegeId) || (!data.admission.college && collegeName)) {
      setData(current => ({ ...current, admission: { ...current.admission, collegeId: current.admission.collegeId || collegeId, college: current.admission.college || collegeName } }));
    }
  }, [masters.colleges, data.admission.collegeId, data.admission.college]);
  useEffect(() => {
    if (data.admission.hostel !== 'Yes') return
    const preference = data.personal.gender === 'Male' ? 'Boys Hostel' : data.personal.gender === 'Female' ? 'Girls Hostel' : ''
    if (preference && data.admission.hostelPreference !== preference) setData(current => ({ ...current, admission: { ...current.admission, hostelPreference: preference } }))
  }, [data.admission.hostel, data.admission.hostelPreference, data.personal.gender])
  const notify = (message, tone = 'success') => setToast({ message, tone })
  useEffect(()=>{let active=true;Promise.all([academicYearApi.getAll(),courseApi.getAll(collegeId ? { collegeId } : undefined),branchApi.getAll(),departmentApi.getAll(),getColleges(),getSemesters(),collegeId ? globalSettingsApi.getRegulations(collegeId).catch(() => []) : Promise.resolve([])]).then(([years,courses,branches,departments,collegeResponse,semesterResponse,regulationsResponse])=>{if(!active)return;const list=response=>{let value=response;for(let depth=0;depth<5&&value&&typeof value==='object';depth+=1){if(Array.isArray(value))return value;const rows=value.items??value.content??value.results??value.records;if(Array.isArray(rows))return rows;value=value.data}return[]};const operationalYears = getOperationalAcademicYearOptions(years);setMasters({loaded: true, years: operationalYears.map(option => ({ ...years.find(year => same(year.academicYearId ?? year.id, option.id)), ...option })), courses, branches, departments:list(departments), colleges:list(collegeResponse), semesters:list(semesterResponse), regulations:Array.isArray(regulationsResponse) ? regulationsResponse : list(regulationsResponse)})}).catch(error=>{ if(active) {setMasters(current=>({...current,loaded:false,error:error.message||'Unable to load admission selections.'}));notify(error.message||'Unable to load admission selections.','error')} });return()=>{active=false}},[masterAttempt, globalCollegeId, collegeId])
  useEffect(() => {
    const courseId = data.academic.courseId
    let active = true
    setCourseBranches([])
    setBranchLoadError('')
    if (!courseId) {
      setBranchLoading(false)
      return () => { active = false }
    }

    setBranchLoading(true)
    branchApi.getByCourse(courseId)
      .then(rows => {
        if (active) setCourseBranches(Array.isArray(rows) ? rows : [])
      })
      .catch(error => {
        if (active) setBranchLoadError(error.message || 'Unable to load branches for this course.')
      })
      .finally(() => {
        if (active) setBranchLoading(false)
      })

    return () => { active = false }
  }, [data.academic.courseId])
  useEffect(() => {
    if (step !== 4 || editableBatch) return
    let active = true
    setFeeState({ loading: Boolean(recordIds.admissionId), loaded: false, error: '' })
    if (recordIds.admissionId) {
      Promise.allSettled([
        studentFeeApi.getSummary(recordIds.admissionId),
        studentFeeApi.getStructure(recordIds.admissionId)
      ]).then(results => {
        if (!active) return
        const failed = results.find(result => result.status === 'rejected')
        setFeeState({ loading: false, loaded: true, error: failed ? failed.reason?.message || 'Fee information unavailable.' : '' })
        if (failed) return
        const summaryResponse = results[0].status === 'fulfilled' ? results[0].value : null
        const structureResponse = results[1].status === 'fulfilled' ? results[1].value : null
        const summary = resolveFeeSummary(dataRef.current, summaryResponse, structureResponse)
        if (summary) {
          setData(current => ({
            ...current,
            fees: {
              ...current.fees,
              ...summary,
              structureId: summary.feeStructureId ?? summary.structureId ?? current.fees.structureId ?? '',
              tuitionFee: String(summary.tuitionFee ?? current.fees.tuitionFee ?? 0),
              admissionFee: String(summary.admissionFee ?? current.fees.admissionFee ?? 0),
              paymentPlan: current.fees.paymentPlan || summary.paymentPlan || 'Full Payment',
            }
          }))
        }
      }).catch(() => {})
    }
    return () => { active = false }
  }, [step, recordIds.admissionId, editableBatch])
  useEffect(() => { const n=Number(String(data.academic.semester).match(/\d+/)?.[0]||0), year=n?`${Math.ceil(n/2)}${['th','st','nd','rd'][Math.ceil(n/2)]||'th'} Year`:''; if(data.academic.yearOfStudy!==year)queueMicrotask(()=>setData(current=>({...current,academic:{...current.academic,yearOfStudy:year}}))) }, [data.academic.semester,data.academic.yearOfStudy])
  useEffect(() => { queueMicrotask(()=>setData(current => { let next=current; for(const key of ['tenth','intermediate']){const item=current.previousEducation[key],max=item.scoreType==='CGPA'?10:100;if(text(item.score)&&Number(item.score)>max)next=setPath(next,`previousEducation.${key}.score`,'')}return next })) }, [data.previousEducation.tenth.scoreType,data.previousEducation.intermediate.scoreType])
  useEffect(() => {
    const yearId = formData.academic.academicYearId
    if (!editableBatch || !yearId || batchYear) return
    let active = true
    academicYearApi.getById(yearId, { collegeId }).then(row => {
      if (active && row && same(row.collegeId, collegeId)) setSavedAcademicYear(row)
    }).catch(() => { /* Batch validation reports an unavailable year. */ })
    return () => { active = false }
  }, [editableBatch, formData.academic.academicYearId, batchYear, collegeId])
  useEffect(() => {
    if (!validId || same(locallySavedAdmission.current, validId)) return
    let active = true
    setFormLoading(true); setFormLoadError('')
    studentAdmissionApi.getById(validId).then(async row => {
      const loadedIds = idsFromApi(row, validId), admissionId = loadedIds.admissionId, studentId = loadedIds.studentId
      const sections = await Promise.allSettled([
        studentAcademicDetailsApi.get(admissionId),
        studentPreviousEducationApi.get(admissionId),
        studentId ? studentParentApi.get(studentId) : Promise.resolve(null),
        studentId ? studentDocumentApi.getAll(studentId) : Promise.resolve([]),
        studentFeeApi.getSummary(admissionId),
        studentFeeApi.getStructure(admissionId)
      ])
      if (!active) return
      setFormWarnings(sections.flatMap((result,index) => result.status === 'rejected' ? [(['Academic details','Previous education','Parent details','Documents','Fee summary','Fee structure'][index]) + ': ' + (result.reason?.message || 'Unable to load saved information.')] : []))
      const loaded = admissionFromApi({
        ...row,
        academicDetails: sections[0].status === 'fulfilled' && sections[0].value ? sections[0].value : row.academicDetails,
        previousEducation: sections[1].status === 'fulfilled' && sections[1].value ? sections[1].value : row.previousEducation,
        parents: sections[2].status === 'fulfilled' && sections[2].value ? sections[2].value : row.parents,
        documents: sections[3].status === 'fulfilled' ? mergeDocumentStatuses(row.documents, documentsFromApi(sections[3].value)) : row.documents
      })
      const feeSummary = resolveFeeSummary(loaded, sections[4].status === 'fulfilled' ? sections[4].value : row.feeSummary, sections[5].status === 'fulfilled' ? sections[5].value : null)
      const savedFees = row.academicFeePlan?.plan ?? null
      setAssignedPlan(savedFees)
      const baseLoaded = {
        ...loaded,
        fees: {
          ...loaded.fees, ...feeSummary,
          ...(savedFees ? { structureId: savedFees.feeStructureId } :
            editableAdmission(row.status) ? { structureId: '', feeStructureId: '', configured: false } : {}),
        },
      }

      let localDraft = null
      try {
        const stored = localStorage.getItem(`pirnav-draft-admission-${admissionId}`)
      if (stored && editableAdmission(row.status)) localDraft = JSON.parse(stored)
      } catch { /* ignore */ }

      const finalLoaded = localDraft
        ? normalizeCanonicalStudent({
            ...baseLoaded,
            ...localDraft,
            application: { ...baseLoaded.application, ...(localDraft.application || {}) },
            personal: { ...baseLoaded.personal, ...(localDraft.personal || {}) },
            contact: { ...baseLoaded.contact, ...(localDraft.contact || {}) },
            parents: { ...baseLoaded.parents, ...(localDraft.parents || {}) },
            academic: { ...baseLoaded.academic, ...(localDraft.academic || {}) },
            previousEducation: { ...baseLoaded.previousEducation, ...(localDraft.previousEducation || {}) },
            admission: { ...baseLoaded.admission, ...(localDraft.admission || {}) },
            fees: { ...baseLoaded.fees, ...(localDraft.fees || {}) },
            documents: { ...baseLoaded.documents, ...(localDraft.documents || {}) },
          })
        : baseLoaded

      setEnrollmentYear({
        id: baseLoaded.academic.academicYearId,
        name: baseLoaded.academic.academicYear,
        collegeId: baseLoaded.admission.collegeId,
      })
      // Browser drafts may predate a corrected enrollment or a changed global
      // year. Restore the server's academic mapping as one consistent unit.
      setData({
        ...finalLoaded,
        status: baseLoaded.status,
        academic: baseLoaded.academic,
        fees: { ...baseLoaded.fees, paymentPlan: localDraft?.fees?.paymentPlan || baseLoaded.fees.paymentPlan },
        admission: { ...finalLoaded.admission, batch: baseLoaded.admission.batch, collegeId: baseLoaded.admission.collegeId, college: baseLoaded.admission.college },
        previewEditedFields: localDraft?.previewEditedFields ?? row.formData?.previewEditedFields,
      })
      setRecordIds(loadedIds)
    }).catch(error => { if(active) { setFormLoadError(error.message || 'Unable to load this admission.'); notify(error.message || 'Unable to load this admission.', 'error') } }).finally(() => { if(active) setFormLoading(false) })
    return () => { active = false }
  }, [validId, formAttempt])
  const update = (path, value) => {
    setSaveError('')
    setData(current => {
      let next = resetAdmissionAcademicDependents(setPath(current, path, value), current, path);
      if (path === 'academic.semesterId') {
        const semester = masters.semesters.find(item => same(item.semesterId ?? item.id, value))
        next.academic = { ...next.academic, semester: semester?.semesterName ?? semester?.name ?? '', sectionId: '', section: '', requiresSemesterSelection: Boolean(value || current.academic.semesterId || current.academic.requiresSemesterSelection) }
      }
      if (current.previewEditedFields) next.previewEditedFields = { ...current.previewEditedFields, [path]: true };
      if (path === 'personal.gender') {
        if (next.admission.hostel === 'Yes') {
          next.admission.hostelPreference = (value === 'Male' ? 'Boys Hostel' : value === 'Female' ? 'Girls Hostel' : next.admission.hostelPreference || 'Boys Hostel');
        }
      }
      if (path === 'contact.sameAddress') {
        if (value) {
          next.contact.permanentAddress = { ...next.contact.currentAddress };
        } else {
          next.contact.permanentAddress = blankAddress();
        }
      }
      if (path.startsWith('contact.currentAddress.') && next.contact.sameAddress) next.contact.permanentAddress = { ...next.contact.currentAddress };
      if (path === 'academic.course' || path === 'academic.courseId') Object.assign(next.academic, { branch: '', branchId: '', branchCode: '' });
      if (path === 'academic.quota' && value !== 'Other') next.academic.quotaOther = '';
      if (editableBatch && ['academic.semesterId', 'academic.quota', 'academic.quotaOther', 'academic.studentCategory'].includes(path) &&
        !same(read(current, path), value) && !same(current.fees.structureId, assignedPlan?.feeStructureId)) {
        next.fees = clearAdmissionFeeSelection(next.fees)
      }
      if (path === 'parents.guardian.relationship' && value !== 'Other') next.parents.guardian.relationshipOther = '';
      if (path === 'previousEducation.intermediate.stream' && value !== 'Other') next.previousEducation.intermediate.streamOther = '';
      if (path === 'admission.scholarship' && value === 'No') { next.admission.scholarshipType = ''; next.fees.scholarshipAmount = '' }
      if (path === 'admission.hostel') {
        if (value === 'No') {
          next.admission.hostelPreference = '';
          next.admission.hostelRoomType = '';
          next.fees.hostelFee = '';
        } else if (value === 'Yes') {
          next.admission.hostelPreference = (current.personal?.gender === 'Male' ? 'Boys Hostel' : current.personal?.gender === 'Female' ? 'Girls Hostel' : 'Boys Hostel');
          if (next.admission.hostelRoomType) {
            next.fees.hostelFee = String(getResolvedHostelFee(next.admission, next.fees, next.academic) || '');
          }
        }
      }
      if (path === 'admission.hostelRoomType' || path === 'admission.hostelPreference') {
        next.fees.hostelFee = String(getResolvedHostelFee(next.admission, next.fees, next.academic) || '');
      }
      if (path === 'admission.transport') {
        if (value === 'No') {
          next.admission.transportRoute = '';
          next.fees.transportFee = '';
        } else if (next.admission.transportRoute) {
          next.fees.transportFee = String(getResolvedTransportFee(next.admission, next.fees, next.academic) || '');
        }
      }
      if (path === 'admission.transportRoute') {
        next.fees.transportFee = String(getResolvedTransportFee(next.admission, next.fees, next.academic) || '');
      }
      const matched = findMatchingFeeStructure(next.academic, next.admission, next.fees?.structureId);
      const tuition = Number(next.fees.tuitionFee) > 0 ? Number(next.fees.tuitionFee) : (matched ? Number(matched.amount || 0) : 0);
      const admission = Number(next.fees.admissionFee !== undefined && next.fees.admissionFee !== '' ? next.fees.admissionFee : 0);
      const hostel = getResolvedHostelFee(next.admission, next.fees, next.academic);
      const transport = getResolvedTransportFee(next.admission, next.fees, next.academic);
      const scholarship = Number(next.fees.scholarshipAmount || 0);
      const total = Math.max(0, tuition + admission + hostel + transport - scholarship);
      next.fees.tuitionFee = String(tuition);
      next.fees.admissionFee = String(admission);
      next.fees.hostelFee = String(hostel);
      next.fees.transportFee = String(transport);
      if (path.startsWith('fees.') || path.startsWith('admission.hostel') || path.startsWith('admission.transport')) next.fees.totalFee = String(total);
      return next;
    });
    setErrors(current => ({ ...current, [path]: '', ...(path === 'academic.semesterId' ? { 'academic.semester': '' } : {}) }));
  }
  const currentPincode = data.contact.currentAddress.pincode, permanentPincode = data.contact.permanentAddress.pincode, sameAddress = data.contact.sameAddress
  const lastPinLookupRef = useRef({ current: '', permanent: '' })
  useEffect(() => {
    const targets = [['contact.currentAddress','current',currentPincode], ...(!sameAddress ? [['contact.permanentAddress','permanent',permanentPincode]] : [])]
    let active = true
    const timer = window.setTimeout(async () => {
      await Promise.all(targets.map(async ([prefix, key, pin]) => {
        if (!/^\d{6}$/.test(pin)) { setPinResults(current => ({ ...current, [key]: '' })); lastPinLookupRef.current[key] = ''; return }
        if (lastPinLookupRef.current[key] === pin) return
        lastPinLookupRef.current[key] = ''

        setPinResults(current => ({ ...current, [key]: { pin, message: 'Fetching location...' } }))
        try {
          const location = await lookupIndianPincode(pin)
          if (!active) return
          setData(current => {
            if (read(current, `${prefix}.pincode`) !== pin) return current
            let next = current
            if (location.town) next = setPath(next, `${prefix}.town`, location.town)
            else if (location.city && !read(current, `${prefix}.town`)) next = setPath(next, `${prefix}.town`, location.city)
            if (location.city) next = setPath(next, `${prefix}.city`, location.city)
            if (location.district) next = setPath(next, `${prefix}.district`, location.district)
            if (location.state) next = setPath(next, `${prefix}.state`, location.state)
            next = setPath(next, `${prefix}.country`, location.country || 'India')
            if (prefix === 'contact.currentAddress' && next.contact.sameAddress) next.contact.permanentAddress = { ...next.contact.currentAddress }
            return next
          })
          setErrors(current => {
            const copy = { ...current }
            delete copy[`${prefix}.town`]
            delete copy[`${prefix}.city`]
            delete copy[`${prefix}.district`]
            delete copy[`${prefix}.state`]
            delete copy[`${prefix}.pincode`]
            return copy
          })
          lastPinLookupRef.current[key] = pin
          setPinResults(current => ({ ...current, [key]: { pin, state: location.state, message: 'Address details filled' } }))
        } catch (error) {
          if (active) setPinResults(current => ({ ...current, [key]: { pin, message: error.message || 'PIN code not found - enter manually' } }))
        }
      }))
    }, 350)
    return () => { active = false; window.clearTimeout(timer) }
  }, [currentPincode, permanentPincode, sameAddress])
  // An existing admission keeps its enrollment year, even when that year is
  // absent from the active-year list. Changing it would invalidate its semester.

  useEffect(() => {
    if (!masters.loaded) return
    setData(current => {
      const academic = resolveAdmissionAcademicIds(current.academic, masters.courses, [...masters.branches, ...courseBranches], current.admission.collegeId)
      if (['courseId','branchId','departmentId'].every(key => academic[key] === current.academic[key])) return current
      return {...current, academic}
    })
  }, [masters.loaded, masters.courses, masters.branches, courseBranches, data.academic.course, data.academic.branch, data.admission.collegeId])
  const semesterOptions = admissionSemesterOptions(masters.semesters, data.academic, data.admission.collegeId)
  useEffect(() => {
    if (!masters.loaded) return
    const isLateral = String(data.academic.admissionType || '').toLowerCase().includes('lateral')
    const matchingSem = isLateral
      ? (semesterOptions.find(s => /sem(ester)?\s*3\b/i.test(s.name) || s.name?.includes('3')) || semesterOptions[2] || semesterOptions[0])
      : (semesterOptions.find(s => /sem(ester)?\s*1\b/i.test(s.name) || s.name?.includes('1')) || semesterOptions[0])

    const currentSemName = String(data.academic.semester || '').toLowerCase()
    const needsLateralAdjustment = isLateral && (currentSemName.includes('semester 1') || currentSemName.includes('sem 1'))
    const needsRegularAdjustment = !isLateral && (currentSemName.includes('semester 3') || currentSemName.includes('sem 3'))
    const isCurrentSemValid = Boolean(data.academic.semesterId && semesterOptions.some(item => same(item.id, data.academic.semesterId)))

    if (matchingSem && (!data.academic.semesterId || !isCurrentSemValid || needsLateralAdjustment || needsRegularAdjustment)) {
      setData(current => ({
        ...current,
        academic: {
          ...current.academic,
          semesterId: String(matchingSem.id),
          semester: matchingSem.name
        }
      }))
    } else if (!isCurrentSemValid && data.academic.semesterId && !semesterOptions.length) {
      setData(current => ({
        ...current,
        academic: {
          ...current.academic,
          semesterId: '',
          semester: ''
        }
      }))
    }
  }, [masters.loaded, semesterOptions, data.academic.admissionType, data.academic.courseId, data.academic.branchId, data.academic.semesterId])
  const academicMappingReady = [data.admission?.collegeId, data.academic?.academicYearId, data.academic?.courseId, data.academic?.branchId, data.academic?.semesterId].every(value => Number.isInteger(Number(value)) && Number(value) > 0)
  const studentEmail = normalizeEmail(data.contact.email)
  const [emailCheck, setEmailCheck] = useState(null)
  const [emailAttempt, setEmailAttempt] = useState(0)
  useEffect(() => {
    setEmailCheck(null)
    if (!validStudentEmail(studentEmail)) return
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const { available } = await studentAdmissionApi.checkEmail(studentEmail, recordIds.admissionId)
        if (active) setEmailCheck({ email: studentEmail, duplicate: available === false })
      } catch (error) {
        if (!active) return
        let duplicate = error.code === 'EMAIL_IN_USE' || /email (?:is )?already in use/i.test(error.backendMessage || error.message)
        if (!duplicate) {
          try {
            const rows = await studentAdmissionApi.getAll()
            duplicate = rows.some(row => {
              const id = row.admissionId ?? row.studentAdmissionId ?? row.id
              if (recordIds.admissionId && String(id) === String(recordIds.admissionId)) return false
              return normalizeEmail(row.studentEmail || row.contact?.email || row.email) === studentEmail
            })
          } catch {
            // A failed lookup cannot establish availability.
          }
        }
        if (active) setEmailCheck({ email: studentEmail, duplicate, failed: !duplicate })
      }
    }, 350)
    return () => { active = false; window.clearTimeout(timer) }
  }, [studentEmail, emailAttempt, recordIds.admissionId])
  const checkingEmail = validStudentEmail(studentEmail) && emailCheck?.email !== studentEmail
  const emailCheckFailed = emailCheck?.email === studentEmail && emailCheck.failed
  const duplicateEmail = emailCheck?.email === studentEmail && emailCheck.duplicate
  const pinStatus = {}
  const stateErrors = {}
  for (const key of ['current', 'permanent']) {
    if (key === 'permanent' && sameAddress) continue
    const address = data.contact[key + 'Address']
    const result = pinResults[key]
    if (!result || result.pin !== address.pincode) continue
    const expected = text(result.state)
    if (expected && text(address.state).toLowerCase() !== expected.toLowerCase()) {
      stateErrors['contact.' + key + 'Address.state'] = 'Enter ' + expected + ' for PIN code ' + result.pin + '.'
    } else {
      pinStatus[key] = result.message
    }
  }
  const allErrors = validate(data)
  for (const [path, message] of Object.entries(stateErrors)) allErrors[path] ??= message
  const invalidAddressFields = Object.keys(allErrors).filter(path =>
    /^contact\.(current|permanent)Address\./.test(path) && text(read(data, path)))
  for (const key of ['current', 'permanent']) {
    if (pinStatus[key] === 'Address details filled' && invalidAddressFields.some(path => path.startsWith('contact.' + key + 'Address.'))) {
      delete pinStatus[key]
    }
  }
  const invalidAddress = invalidAddressFields[0]
  if (emailCheckFailed) allErrors['contact.email'] = 'Unable to verify this email. Retry before continuing.'
  if (duplicateEmail) allErrors['contact.email'] = 'Email already in use.'
  const blockPersonalDetailsConflict = () => {
    if (checkingEmail) {
      notify('Checking the student email. Please try again in a moment.', 'info')
      return true
    }
    const dobError = data.personal.dob && allErrors['personal.dob']
    const invalidName = studentNamePaths.find(path => text(read(data, path)) && allErrors[path])
    if (!invalidName && !dobError && !(studentEmail && allErrors['contact.email']) && !invalidAddress && !Object.keys(stateErrors).length) return false
    setConfirmCancel(false)
    setConfirmSubmit(false)
    setStep(0)
    notify(allErrors[invalidName] || dobError || allErrors[invalidAddress] || allErrors['contact.email'] || 'Correct the state for the entered PIN code.', 'error')
    return true
  }
  const semesterError = masters.loaded ? admissionSemesterError(data.academic, semesterOptions) : ''
  if (semesterError) allErrors['academic.semester'] = semesterError
  if (batchError) allErrors['academic.course'] = batchError
  else if (requiredBatchError) allErrors['admission.batch'] = requiredBatchError
  if (replacementError) allErrors['fees.structureId'] = replacementError
  const getFieldError = (path) => (path !== 'contact.email' && errors[path]) || (touched[path] ? allErrors[path] : (read(data, path) && allErrors[path] ? allErrors[path] : ''))
  const field = (path,label,options,type,readOnly,placeholder,disabled) => <Field {...{ data,path,label,options,type,readOnly,placeholder,disabled,update,markTouched }} error={getFieldError(path)} />
  const effectiveAddressErrors = Object.fromEntries(
    Object.keys(allErrors).map(path => [path, getFieldError(path)])
  )
  const courseCodeFallback = (name) => {
    if (!name) return ''
    const clean = String(name).trim()
    if (/bachelor of technology|^b\.?tech/i.test(clean)) return 'B.TECH'
    if (/master of technology|^m\.?tech/i.test(clean)) return 'M.TECH'
    if (/master of business administration|^mba/i.test(clean)) return 'MBA'
    if (/bachelor of pharmacy|^b\.?pharm/i.test(clean)) return 'B.PHARM'
    if (/master of computer applications|^mca/i.test(clean)) return 'MCA'
    return clean.split(/\s+/).map(w => w[0]).join('').toUpperCase()
  }

  const branchCodeFallback = (name) => {
    if (!name) return ''
    const clean = String(name).trim()
    if (/electrical and electronics/i.test(clean) || /^eee/i.test(clean)) return 'EEE'
    if (/electronics and communication/i.test(clean) || /^ece/i.test(clean)) return 'ECE'
    if (/computer science and engineering|computer science/i.test(clean) || /^cse/i.test(clean)) return 'CSE'
    if (/mechanical/i.test(clean) || /^mech/i.test(clean)) return 'MECH'
    if (/civil/i.test(clean)) return 'CIVIL'
    if (/information technology/i.test(clean) || /^it$/i.test(clean)) return 'IT'
    if (/artificial intelligence and machine learning|ai & ml|aiml/i.test(clean)) return 'AIML'
    if (/data science/i.test(clean) || /^ds$/i.test(clean)) return 'DS'
    if (/cyber security/i.test(clean) || /^cs$/i.test(clean)) return 'CS'
    return clean.split(/\s+/).filter(w => !['and', '&', 'of', 'in'].includes(w.toLowerCase())).map(w => w[0]).join('').toUpperCase()
  }

  const isItemActive = (item) => {
    if (!item) return false
    if (item.status !== undefined) {
      if (typeof item.status === 'boolean') return item.status
      if (typeof item.status === 'number') return item.status === 1
      const s = String(item.status).trim().toLowerCase()
      return s === 'active' || s === '1' || s === 'true' || s === 'current'
    }
    if (item.isActive !== undefined) return Boolean(item.isActive)
    return true
  }

  const academicOption=(item,idKeys,nameKeys)=>({id:idKeys.map(key=>read(item,key)).find(value=>value!=null&&value!==''),name:nameKeys.map(key=>read(item,key)).find(Boolean)||''})
  const yearOptions = masters.years.filter(scopedMaster).map(item => academicOption(item, ['academicYearId', 'id'], ['academicYearName', 'name'])).filter(item => item.id)
  // Keep the initial year selectable even when it isn't in the operational list.
  const initialYear = validId ? enrollmentYear : {
    id: globalAcademicYearId,
    name: globalAcademicYear?.name || globalAcademicYear?.academicYearName,
    collegeId: globalCollegeId,
  }
  for (const year of [initialYear, { id: data.academic.academicYearId, name: data.academic.academicYear }]) {
    if (year?.id && year.name && scopedMaster(year) && !yearOptions.some(item => same(item.id, year.id))) {
      yearOptions.push(year)
    }
  }
  const selectedCollegeId = data.admission.collegeId
  const departmentOptions = [...new Map(masters.departments.filter(isItemActive).map(item => ({
    id: item.departmentId ?? item.id,
    name: item.departmentName ?? item.name ?? item.deptName ?? item.department?.departmentName ?? item.department?.name ?? '',
    collegeId: item.collegeId ?? item.college?.collegeId ?? item.college?.id,
  })).filter(item => item.id && item.name && (!item.collegeId || same(item.collegeId, selectedCollegeId))).map(item => [String(item.id), item])).values()]
  const courseOptions=masters.courses.filter(isItemActive).map(item=>{
    const opt = academicOption(item,['courseId','id'],['courseName','name'])
    const code = item.courseCode || item.code || item.shortName || item.courseShortName || courseCodeFallback(opt.name)
    return { ...opt, code, collegeId:item.collegeId??item.college?.collegeId??item.college?.id }
  }).filter(item=>item.id&&(!selectedCollegeId||!item.collegeId||same(item.collegeId,selectedCollegeId)))
  const collegeCourseIds = new Set(courseOptions.map(item => String(item.id)))
  const courseMasterBranches = masters.branches.filter(item => !data.academic.courseId || !item.courseId || same(item.courseId, data.academic.courseId))
  const branchSource = courseBranches.length ? courseBranches : courseMasterBranches
  const branchOptions=branchSource.filter(isItemActive).map(item=>{
    const opt = academicOption(item,['branchId','id'],['branchName','name','branchShortName','shortName'])
    const specialization = item.specialization || item.Specialization || ''
    const displayName = specialization && !opt.name.toLowerCase().includes(specialization.toLowerCase())
      ? `${opt.name} - ${specialization}`
      : opt.name
    const code = item.branchCode || item.code || item.shortName || item.branchShortName || branchCodeFallback(opt.name)
    return { ...opt, name: displayName, rawName: opt.name, specialization, code, courseId:item.courseId??item.course?.courseId??item.course?.id, collegeId:item.collegeId??item.college?.collegeId??item.college?.id }
  }).filter(item=>item.id&&(!selectedCollegeId||same(item.collegeId,selectedCollegeId)||collegeCourseIds.has(String(item.courseId)))&&(data.academic.courseId&&same(item.courseId,data.academic.courseId)))
  const collegeOptions=masters.colleges.filter(isItemActive).map(item=>({id:item.collegeId??item.id,name:item.collegeName??item.name??item.institutionName??''})).filter(item=>item.id&&item.name)

  const [facilityPlans, setFacilityPlans] = useState({hostel: [], transport: [], error: ''})
  useEffect(() => {
    let active = true
    setFacilityPlans({hostel: [], transport: [], error: ''})
    if (Number(selectedCollegeId)) Promise.all([facilityFeePlanApi.list('hostel', selectedCollegeId), facilityFeePlanApi.list('transport', selectedCollegeId)]).then(([hostel, transport]) => {
      if (active) setFacilityPlans({hostel, transport, error: ''})
    }).catch(reason => { if (active) setFacilityPlans({hostel: [], transport: [], error: reason.message || 'Unable to load service fees.'}) })
    return () => { active = false }
  }, [selectedCollegeId])
  const servicePlans = type => facilityPlans[type].filter(row => String(row.collegeId) === String(selectedCollegeId) && String(row.academicYearId) === String(data.academic.academicYearId) && String(row.status).toLowerCase() === 'active')
  useEffect(() => {
    const rooms = servicePlans('hostel').filter(row => row.hostelType === data.admission.hostelPreference).flatMap(row => (row.roomPricing || [row]).filter(room => normalizeHostelRoomType(room.roomType) === normalizeHostelRoomType(data.admission.hostelRoomType)))
    const routes = servicePlans('transport').filter(row => row.route === data.admission.transportRoute)
    const hostel = data.admission.hostel === 'Yes' && rooms.length === 1 ? Number(rooms[0].fee) : data.admission.hostel === 'No' ? 0 : null
    const transport = data.admission.transport === 'Yes' && routes.length === 1 ? Number(routes[0].fee) : data.admission.transport === 'No' ? 0 : null
    setData(current => {
      const fees = {...current.fees}
      if (hostel != null && Number.isFinite(hostel)) fees.hostelFee = String(hostel)
      if (transport != null && Number.isFinite(transport)) fees.transportFee = String(transport)
      if (fees.hostelFee === current.fees.hostelFee && fees.transportFee === current.fees.transportFee) return current
      return {...current, fees: {...fees, totalFee: String(Math.max(0, Number(fees.tuitionFee || 0) + Number(fees.admissionFee || 0) + Number(fees.hostelFee || 0) + Number(fees.transportFee || 0) - Number(fees.scholarshipAmount || 0)))}}
    })
  }, [facilityPlans, selectedCollegeId, data.academic.academicYearId, data.admission.hostel, data.admission.hostelPreference, data.admission.hostelRoomType, data.admission.transport, data.admission.transportRoute, data.fees.hostelFee, data.fees.transportFee])
  const roomTypeOptions = useMemo(() => {
    const list = []
    const seen = new Set()
    const addRoomType = value => {
      const name = normalizeHostelRoomType(value)
      const key = name.toLowerCase()
      if (name && !seen.has(key)) {
        seen.add(key)
        list.push(name)
      }
    }
    try {
      const hostelPlans = servicePlans('hostel')
      if (Array.isArray(hostelPlans)) {
        hostelPlans.forEach(p => {
          if (Array.isArray(p.roomPricing)) {
            p.roomPricing.forEach(r => addRoomType(r.roomType))
          }
          addRoomType(p.roomType)
        })
      }
    } catch {}

    addRoomType(data.admission.hostelRoomType)
    return list
  }, [selectedCollegeId, data.admission.hostelRoomType, facilityPlans, data.academic.academicYearId])

  useEffect(() => {
    const roomType = data.admission.hostelRoomType
    const normalized = normalizeHostelRoomType(roomType)
    if (roomType && normalized !== roomType) {
      setData(current => ({ ...current, admission: { ...current.admission, hostelRoomType: normalized } }))
    }
  }, [data.admission.hostelRoomType])

  const transportRouteOptions = useMemo(() => {
    const list = []
    try {
      const transportPlans = servicePlans('transport')
      if (Array.isArray(transportPlans)) {
        transportPlans.forEach(p => {
          const rName = String(p.route || p.routeCode || p.name || '').trim()
          if (rName && !list.includes(rName)) list.push(rName)
        })
      }
    } catch {}
    return [...new Set([...list, data.admission.transportRoute].filter(Boolean))]
  }, [selectedCollegeId, facilityPlans, data.academic.academicYearId, data.admission.transportRoute])

  useEffect(() => {
    const targetCourse = courseOptions.find(c => same(c.id, data.academic.courseId) || same(c.name, data.academic.course))
    const expectedCourseCode = targetCourse?.code || courseCodeFallback(data.academic.course)
    const targetBranch = branchOptions.find(b => same(b.id, data.academic.branchId) || same(b.name, data.academic.branch) || same(b.rawName, data.academic.branch))
    const expectedBranchCode = targetBranch?.code || branchCodeFallback(data.academic.branch)

    if (data.academic.course && expectedCourseCode && (!data.academic.courseCode || data.academic.courseCode !== expectedCourseCode)) {
      setData(current => ({
        ...current,
        academic: { ...current.academic, courseCode: expectedCourseCode }
      }))
    }
    if (data.academic.branch && expectedBranchCode && (!data.academic.branchCode || data.academic.branchCode !== expectedBranchCode)) {
      setData(current => ({
        ...current,
        academic: { ...current.academic, branchCode: expectedBranchCode }
      }))
    }
  }, [data.academic.courseId, data.academic.course, data.academic.branchId, data.academic.branch, courseOptions, branchOptions])

  const masterField = (namePath, idPath, label, options, disabled = false, resets = [], isRequired = true) => {
    const id = `sa-${idPath.replaceAll('.', '-')}`;
    const masterError = errors[namePath] || ((touched[namePath] || touched[idPath] || read(data, idPath)) ? allErrors[namePath] : '');
    const branchField = idPath === 'academic.branchId'
    const departmentField = idPath === 'academic.departmentId'
    const placeholder = departmentField && !masters.loaded ? 'Loading departments...' : departmentField && !selectedCollegeId ? 'Select College first' : departmentField && !options.length ? 'No departments configured' : disabled ? 'Select Course first' : branchField && branchLoading ? 'Loading branches...' : branchField && !options.length ? branchLoadError ? 'Branches unavailable' : 'No branches configured' : `Select ${label}`
    return <label className={`sa-field ${masterError ? 'invalid' : ''}`} htmlFor={id}>
      <span>{label}{isRequired && <b> *</b>}</span>
      <ProjectSelect
        id={id}
        value={read(data, idPath) || ''}
        disabled={disabled || (branchField && branchLoading)}
        onChange={event => {
          setSaveError('')
          markTouched(namePath)
          markTouched(idPath)
          const option = options.find(item => same(item.id, event.target.value))
          setData(current => {
            let next = setPath(current, idPath, event.target.value)
            if (current.previewEditedFields) next.previewEditedFields = { ...current.previewEditedFields, [idPath]: true, [namePath]: true }
            next = setPath(next, namePath, option?.name || '')
            if (idPath === 'academic.courseId') next = setPath(next, 'academic.courseCode', option?.code || courseCodeFallback(option?.name))
            if (idPath === 'academic.branchId') {
              next = setPath(next, 'academic.branchCode', option?.code || branchCodeFallback(option?.name))
              const selectedBranchRecord = branchSource.find(b => same(b.branchId ?? b.id, event.target.value))
              const spec = option?.specialization || selectedBranchRecord?.specialization || selectedBranchRecord?.Specialization || ''
              next = setPath(next, 'academic.specialization', spec)
              const autoDeptId = selectedBranchRecord?.departmentId ?? selectedBranchRecord?.department?.departmentId ?? selectedBranchRecord?.department?.id
              if (autoDeptId) {
                const matchingDept = departmentOptions.find(d => same(d.id, autoDeptId))
                if (matchingDept) {
                  next = setPath(next, 'academic.departmentId', String(matchingDept.id))
                  next = setPath(next, 'academic.department', matchingDept.name)
                }
              }
            }
            resets.forEach(([resetId, resetName]) => { next = setPath(next, resetId, ''); next = setPath(next, resetName, '') })
            if (editableBatch && ['academic.academicYearId', 'academic.courseId', 'academic.branchId'].includes(idPath) &&
              !same(read(current, idPath), event.target.value) && !same(current.fees.structureId, assignedPlan?.feeStructureId)) {
              next.fees = clearAdmissionFeeSelection(next.fees)
            }
            return resetAdmissionAcademicDependents(next, current, idPath)
          })
          setErrors(current => ({ ...current, [namePath]: '' }))
        }}
        onBlur={() => { markTouched(namePath); markTouched(idPath) }}
      >
        <option value="">{placeholder}</option>
        {options.map(option => <option key={option.id} value={option.id}>{option.name}{option.code ? ` (${option.code})` : ''}</option>)}
      </ProjectSelect>
      {branchField && Boolean(data.academic.courseId) && !branchLoading && !options.length && <small role={branchLoadError ? 'alert' : 'status'}>{branchLoadError || 'Ask an administrator to add an active branch under this course.'}</small>}
      {masterError && <small role="alert">{masterError}</small>}
    </label>
  }
  const screens = [
    <Section key="identity" title="Student Identity" icon={FiUser} hint="Essential candidate identity and personal details.">{field('personal.firstName','First Name')}{field('personal.middleName','Middle Name (Optional)')}{field('personal.lastName','Last Name')}{field('personal.gender','Gender',['Male','Female','Other'])}{field('personal.dob','Date of Birth',null,'date')}{field('personal.aadhaar','Aadhaar Number (Optional)')}</Section>,
    <><Section title="Contact Information" icon={FiPhone}>{field('contact.mobile','Student Mobile')}{field('contact.email','Student Email',null,'email')}
      {emailCheckFailed && <button type="button" className="sa-btn sa-btn-secondary" onClick={() => setEmailAttempt(value => value + 1)}>Retry email check</button>}
    </Section><Section title="Current Address" icon={FiHome}><AddressFields data={data} prefix="contact.currentAddress" update={update} errors={effectiveAddressErrors} markTouched={markTouched} />{pinStatus.current && <p className={`sa-pincode-status ${pinStatus.current.includes('filled') ? 'success' : ''}`}>{pinStatus.current}</p>}</Section><Section title="Permanent Address" icon={FiHome} action={<label className="sa-same-addr-check" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 650, color: 'var(--brand, #125AA8)' }}><input type="checkbox" checked={Boolean(data.contact.sameAddress)} onChange={event => update('contact.sameAddress', event.target.checked)} style={{ width: '15px', height: '15px', accentColor: 'var(--brand, #125AA8)', cursor: 'pointer' }} /><span>Same as current address</span></label>}>{!data.contact.sameAddress && <><AddressFields data={data} prefix="contact.permanentAddress" update={update} errors={effectiveAddressErrors} markTouched={markTouched} />{pinStatus.permanent && <p className={`sa-pincode-status ${pinStatus.permanent.includes('filled') ? 'success' : ''}`}>{pinStatus.permanent}</p>}</>}</Section></>,
    <Section title="Parent / Guardian Contact" icon={FiUsers} hint="Essential parent or guardian details for university records, emergency communication, and scholarship verification.">{field('parents.primaryContact','Primary Contact',['Father','Mother','Guardian'])}{field('parents.father.name', data.parents?.primaryContact === 'Mother' ? 'Mother Name' : data.parents?.primaryContact === 'Guardian' ? 'Guardian Name' : 'Father Name')}{data.parents?.primaryContact !== 'Mother' && field('parents.mother.name', 'Mother Name (Optional)')}{field('parents.father.mobile','Parent Mobile Number')}{field('parents.father.occupation','Parent Occupation (Optional)')}{field('parents.father.income','Annual Family Income',null,'number')}{field('parents.emergencyMobile','Emergency Contact Mobile')}</Section>,
    <Section key="academic" title="Academic Enrollment" icon={FiBookOpen} hint="Select the academic program and branch placement for this student.">{editableBatch ? masterField('academic.academicYear','academic.academicYearId','Academic Year',yearOptions,!masters.loaded) : field('academic.academicYear','Academic Year',null,'text',true)}{field('academic.admissionType','Admission Type',ADMISSION_TYPES)}{field('academic.quota','Admission Quota',ADMISSION_QUOTAS)}{data.academic.quota === 'Other' && field('academic.quotaOther','Specify Admission Quota')}{masterField('academic.course','academic.courseId','Program (Course)',courseOptions,!selectedCollegeId,[['academic.branchId','academic.branch']],true)}{masterField('academic.branch','academic.branchId','Branch / Specialization',branchOptions,!data.academic.courseId,[],true)}{departmentOptions.length > 0 && masterField('academic.department','academic.departmentId',data.academic.branchId ? 'Department (Auto-assigned from Branch)' : 'Department (Auto-assigned / Optional)',departmentOptions,!selectedCollegeId || Boolean(data.academic.branchId),[],false)}<label className={`sa-field ${getFieldError('academic.semester') ? 'invalid' : ''}`}><span>Semester{data.academic.requiresSemesterSelection && <b> *</b>}</span><ProjectSelect value={data.academic.semesterId || ''} disabled={!masters.loaded || !data.academic.courseId || !data.academic.branchId} onChange={event => update('academic.semesterId', event.target.value)}><option value="">Select Semester</option>{data.academic.semesterId && !semesterOptions.some(item => same(item.id, data.academic.semesterId)) && <option value={data.academic.semesterId} disabled>{data.academic.semester || 'Saved semester'} (unavailable)</option>}{semesterOptions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</ProjectSelect>{getFieldError('academic.semester') && <small role="alert">{getFieldError('academic.semester')}</small>}{masters.loaded && data.academic.branchId && !semesterOptions.length && <small>No matching semesters are configured. Ask an administrator to configure a semester for this program, branch and academic year.</small>}</label>{field('academic.studentCategory','Student Category',['General','SC','ST','BC','EWS','Other'])}<label className="sa-field"><span>Regulation</span><ProjectSelect value={data.academic.regulation || ''} onChange={event => update('academic.regulation', event.target.value)}><option value="">Auto-match from Batch</option>{(masters.regulations || []).filter(r => String(r.status || 'Active').toLowerCase() === 'active' || r.regulationCode === data.academic.regulation).map(reg => <option key={reg.regulationId ?? reg.regulationCode} value={reg.regulationCode}>{reg.regulationCode} — {reg.regulationName} ({reg.effectiveFromYear}{reg.effectiveToYear ? `–${reg.effectiveToYear}` : '+'})</option>)}{data.academic.regulation && !(masters.regulations || []).some(r => r.regulationCode === data.academic.regulation) && <option value={data.academic.regulation}>{data.academic.regulation}</option>}</ProjectSelect><small>Auto-matched from batch year; override if needed.</small></label></Section>,
    <><Section title="10th / SSC (Optional Verification)" icon={FiBookOpen} hint="Secondary school verification details (can be entered during certificate verification).">{field('previousEducation.tenth.board','Board')}{field('previousEducation.tenth.institution','School Name')}{field('previousEducation.tenth.passingYear','Year of Passing')}{field('previousEducation.tenth.score','Percentage (0-100)',null,'number')}</Section><Section title="Intermediate / Diploma (Optional Verification)" icon={FiBookOpen} hint="Qualifying-education details for eligibility verification (can be entered during certificate verification).">{field('previousEducation.intermediate.board','Board / University')}{field('previousEducation.intermediate.institution','College Name')}{field('previousEducation.intermediate.passingYear','Year of Passing')}{field('previousEducation.intermediate.stream','Stream',['MPC','Other'])}{data.previousEducation.intermediate.stream === 'Other' && field('previousEducation.intermediate.streamOther','Specify Stream')}{field('previousEducation.intermediate.score','Percentage (0-100)',null,'number')}</Section></>,
    <><Section title="Application Information" icon={FiFileText} hint="Registration and entrance details (enter Hall Ticket / Application Number to auto-fetch uploaded fee reimbursement).">{field('application.number','Registration Number',null,'text',true)}{field('application.date','Registration Date',null,'date',false)}{field('application.hallTicketNo','Hall Ticket / Application Number (Optional)')}{field('application.entranceExam','Entrance Exam (Optional)',null,'text',false,'e.g. TG EAPCET, AP EAPCET, JEE Main, KCET, MHT CET')}{field('admission.batch','Batch')}</Section><Section title="Student Services" icon={FiHome}>{facilityPlans.error && <p role="alert">{facilityPlans.error}</p>}{field('admission.hostel','Hostel Required',['No','Yes'])}{data.admission.hostel === 'Yes' && field('admission.hostelPreference','Hostel Preference',data.personal.gender === 'Male' ? ['Boys Hostel'] : data.personal.gender === 'Female' ? ['Girls Hostel'] : ['Boys Hostel','Girls Hostel'],undefined,data.personal.gender === 'Male' || data.personal.gender === 'Female')}{data.admission.hostel === 'Yes' && field('admission.hostelRoomType','Hostel Room Type',roomTypeOptions)}{field('admission.transport','Transportation Required',['No','Yes'])}{data.admission.transport === 'Yes' && field('admission.transportRoute','Transport Route',transportRouteOptions)}</Section></>,
    <ApplicantFeeStructure key="fees" data={data} update={update} error={errors['fees.paymentPlan']} batchError={batchError} assignedPlan={assignedPlan} feePlanReplacement={feePlanReplacement} setStep={setStep}>
      {feePlanReplacement && <label className="sa-field">
        <span>Reason for replacing the assigned fee plan</span>
        <input value={feePlanChangeReason} maxLength={500} onChange={event => setFeePlanChangeReason(event.target.value)} aria-invalid={Boolean(replacementError)} />
        {replacementError && <small role="alert">{replacementError}</small>}
      </label>}
    </ApplicantFeeStructure>,
    <DocumentsUpload key="documents" data={data} update={update} errors={errors} notify={notify} />,
  ]
  const wizardScreens = [<>{screens[0]}{screens[1]}</>, <>{masters.error && <div role="alert"><p>{masters.error}</p><Button onClick={() => setMasterAttempt(current => current + 1)}>Retry academic selections</Button></div>}{!masters.loaded && !masters.error && <p role="status">Loading academic selections...</p>}{screens[3]}{screens[4]}{screens[5]}</>, screens[2], screens[7], <>{feeState.loading && <p role="status">Loading Student Integration fees...</p>}{feeState.error && <p role="alert">{feeState.error}</p>}{screens[6]}</>, <FullReview data={data} edit={setStep} studentId={recordIds.studentId} />]
  const uploadDocuments = async studentId => uploadAdmissionDocuments(studentId, dataRef.current.documents, DOCUMENTS, studentDocumentApi.upload, (item, saved) => {
    const current = dataRef.current
    const documents = { ...current.documents }
    if (item.index != null) documents.otherCertificates = (documents.otherCertificates || []).map((document, index) => index === item.index ? saved : document)
    else documents[item.key] = saved
    dataRef.current = { ...current, documents }
    setData(dataRef.current)
  })
  const updateAdmission = async (id, payload, options = {}) => {
    const result = await studentAdmissionApi.update(id, payload, { ...options, feePlanChangeReason: feePlanChangeReason.trim() || undefined })
    if (result?.academicFeePlan?.plan) {
      setAssignedPlan(result.academicFeePlan.plan)
      setFeePlanChangeReason('')
    }
    return result
  }
  const focusFirst = () => window.setTimeout(() => document.querySelector('.student-admission .sa-field.invalid :is(input,select)')?.focus({ preventScroll: false }), 0)
  const nextStep = async () => {
    if (savingStep || submitting || savingDraft) return
    if ((step !== 0 || checkingEmail) && blockPersonalDetailsConflict()) return
    if (!canAction('/student-management/admissions', recordIds.admissionId ? 'edit' : 'create')) { setSaveError('You do not have permission to save this admission.'); return }
    setSaveError('')
    if (step === 1 && !masters.loaded) {
      setSaveError('Academic selections have not loaded yet. Please retry after they load.')
      return
    }
    const prefixes = [['personal.','contact.'],['academic.','previousEducation.','application.','admission.'],['parents.'],['documents.'],['fees.'],[]][step]
    const relevant = Object.fromEntries(Object.entries(allErrors).filter(([path]) => prefixes.some(prefix => path.startsWith(prefix))))
    setTouched(current => {
      const next = { ...current }
      Object.keys(allErrors).forEach(path => {
        if (prefixes.some(prefix => path.startsWith(prefix))) next[path] = true
      })
      return next
    })
    setErrors(relevant)
    if (Object.keys(relevant).length) { notify('Correct the highlighted fields before continuing.', 'error'); focusFirst(); return }
    if (step === 0 && (!academicMappingReady || batchError)) {
      setSaveDiagnostic(null)
      setStep(1)
      setFurthestStep(current => Math.max(current, 1))
      notify('Complete Academic Details to save your admission. Your entries are retained.', 'info')
      return
    }
    if (batchError) { setSaveError(batchError); return }
    if (recordIds.admissionId && feePlanReplacement && step < 4) {
      setStep(step + 1)
      setFurthestStep(current => Math.max(current, step + 1))
      return
    }
    setSavingStep(true)
    try {
      let result, ids = recordIds
      if (!ids.admissionId) {
        if (creationUncertain.current) throw new Error('A previous creation returned without an admission identity. Check the directory before creating another application.');
        const duplicate = duplicateAdmissionMessage(await studentAdmissionApi.getAll(), data)
        if (duplicate) throw new Error(duplicate)
        result = await studentAdmissionApi.create(data)
        rememberCreated('admissions', idsFromApi(result).admissionId)
        ids = idsFromApi(result)
        if (!ids.admissionId) { creationUncertain.current = true; throw new Error('The admission was created but no admission ID was returned.') }
        setRecordIds(ids)
      } else if ([0, 1].includes(step)) result = await updateAdmission(ids.admissionId, data, { preserveAcademicMapping: step !== 1 })
      if (step === 1) {
        await studentAcademicDetailsApi.update(ids.admissionId, data)
        await studentPreviousEducationApi.update(ids.admissionId, data)
      } else if (step === 2) {
        if (ids.studentId) await studentParentApi.update(ids.studentId, data)
        else await updateAdmission(ids.admissionId, data, { preserveAcademicMapping: true })
      } else if (step === 3) {
        if (ids.studentId) await uploadDocuments(ids.studentId)
        await updateAdmission(ids.admissionId, dataRef.current)
      } else if (step === 4) {
        await updateAdmission(ids.admissionId, data)
        if (feePlanReplacement) {
          await studentPreviousEducationApi.update(ids.admissionId, data)
          if (ids.studentId) await studentParentApi.update(ids.studentId, data)
        }
      }
      if (data.personal?.photo) {
        saveAdmissionPhoto(ids.admissionId, data.personal.photo)
        if (ids.studentId) saveAdmissionPhoto(ids.studentId, data.personal.photo)
      }
      if (ids.admissionId) {
        try {
          localStorage.setItem(`pirnav-draft-admission-${ids.admissionId}`, JSON.stringify(data))
        } catch { /* storage fallback */ }
      }
      if (result) {
        const returnedIds = idsFromApi(result, ids.admissionId)
        if (data.personal?.photo) {
          saveAdmissionPhoto(returnedIds.admissionId ?? ids.admissionId, data.personal.photo)
          if (returnedIds.studentId ?? ids.studentId) saveAdmissionPhoto(returnedIds.studentId ?? ids.studentId, data.personal.photo)
        }
        setRecordIds(current => ({ admissionId: returnedIds.admissionId ?? current.admissionId, studentId: returnedIds.studentId ?? current.studentId, academicId: returnedIds.academicId ?? current.academicId }))
      }
      notify(
        step === 3 && !ids.studentId
            ? 'Documents are ready to upload when the admission is submitted.'
            : 'Admission step saved successfully.',
        step === 3 && !ids.studentId ? 'info' : 'success',
      )
      const next = Math.min(step + 1, STEPS.length - 1)
      setStep(next); setFurthestStep(current => Math.max(current, next))
      if (!recordIds.admissionId) {
        // Navigate only after saving the draft and preserve progress if the
        // new -> edit route transition remounts the form.
        locallySavedAdmission.current = ids.admissionId
        navigate(`/student-management/admissions/${ids.admissionId}/edit`, {
          replace: true,
          state: { admissionWizard: { admissionId: ids.admissionId, step: next } },
        })
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (error) {
      const message = error.message || 'Unable to save this step.'
      setSaveError(message)
      setSaveDiagnostic(error.admissionDiagnostic || null)
      notify(message, 'error')
    }
    finally { setSavingStep(false) }
  }
  const requestSubmit = () => {
    const entries=Object.entries(allErrors)
    setErrors(allErrors)
    if(entries.length){
      const [path,message]=entries[0]
      setStep(validationStep(path))
      notify(`${validationLabel(path)}: ${message}`, 'error')
      focusFirst()
      return
    }
    if (!declared) { notify('Confirm the declaration before submitting.', 'error'); return }
    setConfirmSubmit(true)
  }
  const skipCurrentStep = () => {
    if (step !== 2) return
    notify('Parent / guardian step skipped. Entered values are kept in this form.', 'info')
    setStep(current => current + 1)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const submit = async () => {
    if (blockPersonalDetailsConflict()) return
    if (submitting || !canAction('/student-management/admissions', recordIds.admissionId ? 'edit' : 'create')) return;
    if (batchError || requiredBatchError || replacementError) { setSaveError(batchError || requiredBatchError || replacementError); return }
    setSubmitting(true);
    try {
      let ids = recordIds;
      if (!ids.admissionId) {
        if (creationUncertain.current) throw new Error('A previous creation returned without an admission identity. Check the directory before creating another application.');
        const duplicate = duplicateAdmissionMessage(await studentAdmissionApi.getAll(), data);
        if (duplicate) throw new Error(duplicate);
        const result = await studentAdmissionApi.create(data);
        rememberCreated('admissions', idsFromApi(result).admissionId);
        ids = idsFromApi(result);
        if (!ids.admissionId) { creationUncertain.current = true; throw new Error('The admission was created but no admission ID was returned.') };
        setRecordIds(ids);
      } else if (!submittedRecord.current) {
        await updateAdmission(ids.admissionId, data);
      }
      const duplicate = duplicateAdmissionMessage(await studentAdmissionApi.getAll(), data, ids.admissionId);
      if (duplicate) throw new Error(duplicate);
      let submitted = submittedRecord.current;
      if (submitted?.admissionId !== ids.admissionId) {
        submitted = normalizeStatus(data.status) === 'CORRECTION_REQUIRED'
          ? await studentAdmissionStatusApi.update(ids.admissionId, { status: 'SUBMITTED' })
          : await studentAdmissionApi.submit(ids.admissionId);
      }
      submittedRecord.current = { ...submitted, admissionId: ids.admissionId };
      setRecordIds(current => ({ ...current, ...idsFromApi(submitted, ids.admissionId) }));
      const submittedIds = idsFromApi(submitted, ids.admissionId);
      const studentId = submittedIds.studentId ?? ids.studentId;
      rememberCreated('admissions', ids.admissionId);
      if (studentId) rememberCreated('student-profiles', studentId);
      const uploadedCount = await uploadDocuments(studentId);
      const latest = await studentAdmissionStatusApi.get(ids.admissionId);
      setData(current => ({ ...current, status: latest?.status ?? 'SUBMITTED' }));
      setRecordIds(current => ({ ...current, studentId: studentId ?? current.studentId }));
      setConfirmSubmit(false);
      try { localStorage.removeItem(`pirnav-draft-admission-${ids.admissionId}`) } catch { /* ignore */ }
      eventBus.emit(ERP_EVENTS.STUDENT_UPDATED, { admissionId: ids.admissionId, status: 'SUBMITTED' });
      notify(uploadedCount ? 'Admission submitted and documents uploaded successfully' : 'Admission application submitted successfully');
      navigate('/student-management/admissions');
    } catch (error) {
      setSaveError(error.message || 'Unable to submit this admission.');
      notify(error.message || 'Unable to submit this admission.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const saveAllDraftData = async (shouldNavigate = true) => {
    if (blockPersonalDetailsConflict()) return
    if (savingDraft || !canAction('/student-management/admissions', recordIds.admissionId ? 'edit' : 'create')) return;
    setSaveError('');
    setSavingDraft(true);
    let ids = recordIds || {};
    try {
      const hasBasicIdentity = text(data.personal?.firstName) && text(data.personal?.gender);

      // Pre-save to localStorage so progress is preserved immediately
      if (ids.admissionId) {
        try {
          localStorage.setItem(`pirnav-draft-admission-${ids.admissionId}`, JSON.stringify(data));
        } catch { /* storage fallback */ }
      }

      if (batchError || replacementError) throw new Error(batchError || replacementError);

      // Sanitize semesterId: If semester is inactive, do not pass an invalid semesterId that causes DB failure
      const isSemesterActive = Boolean(data.academic?.semesterId && semesterOptions.some(item => same(item.id, data.academic.semesterId)));
      const draftPayload = isSemesterActive
        ? data
        : {
            ...data,
            academic: {
              ...data.academic,
              semesterId: null,
            }
          };

      if (!ids.admissionId) {
        if (!hasBasicIdentity) {
          try {
            localStorage.setItem('pirnav-draft-admission-new', JSON.stringify(data));
          } catch { /* storage fallback */ }
          notify('Draft saved locally. Complete personal & academic details when you return.', 'info');
          setConfirmCancel(false);
          if (shouldNavigate) window.setTimeout(() => navigate('/student-management/admissions'), 300);
          return;
        }

        if (creationUncertain.current) throw new Error('A previous creation returned without an admission identity. Check the directory before creating another application.');
        const duplicate = duplicateAdmissionMessage(await studentAdmissionApi.getAll(), draftPayload);
        if (duplicate) throw new Error(duplicate);
        const result = await studentAdmissionApi.create(draftPayload);
        rememberCreated('admissions', idsFromApi(result).admissionId);
        ids = idsFromApi(result);
        if (!ids.admissionId) { creationUncertain.current = true; throw new Error('The admission was created but no admission ID was returned.') };
        setRecordIds(ids);
      } else {
        await updateAdmission(ids.admissionId, draftPayload);
      }

      if (ids.admissionId && (data.academic?.course || data.academic?.courseId)) {
        try {
          await studentAcademicDetailsApi.update(ids.admissionId, draftPayload);
        } catch { /* non-blocking academic draft sync */ }
      }

      if (ids.studentId && (data.parents?.father?.name || data.parents?.mother?.name || data.parents?.guardian?.name)) {
        try {
          await studentParentApi.update(ids.studentId, draftPayload);
        } catch { /* non-blocking parent draft sync */ }
      }

      if (ids.admissionId && (data.previousEducation?.tenth?.board || data.previousEducation?.tenth?.institution || data.previousEducation?.intermediate?.board)) {
        try {
          await studentPreviousEducationApi.update(ids.admissionId, draftPayload);
        } catch { /* non-blocking previous education draft sync */ }
      }

      if (data.personal?.photo) {
        saveAdmissionPhoto(ids.admissionId, data.personal.photo);
        if (ids.studentId) saveAdmissionPhoto(ids.studentId, data.personal.photo);
      }

      if (ids.admissionId) {
        try {
          localStorage.setItem(`pirnav-draft-admission-${ids.admissionId}`, JSON.stringify(data));
        } catch { /* storage fallback */ }
      }

      if (ids.studentId) {
        try {
          await uploadDocuments(ids.studentId);
        } catch { /* non-blocking document upload during draft */ }
      }

      eventBus.emit(ERP_EVENTS.STUDENT_UPDATED, { admissionId: ids.admissionId, status: data.status || 'Draft' });
      notify('Draft application saved successfully.', 'success');
      setConfirmCancel(false);
      if (shouldNavigate) {
        window.setTimeout(() => navigate('/student-management/admissions'), 400);
      }
    } catch (error) {
      if (ids?.admissionId) {
        try {
          localStorage.setItem(`pirnav-draft-admission-${ids.admissionId}`, JSON.stringify(data));
        } catch { /* storage fallback */ }
      }
      setConfirmCancel(false);
      if (shouldNavigate) {
        notify(`Draft saved locally. (Server sync note: ${error.message || 'pending'})`, 'warning');
        window.setTimeout(() => navigate('/student-management/admissions'), 400);
      } else {
        setSaveError(error.message || 'Unable to save draft to server.');
        setSaveDiagnostic(error.admissionDiagnostic || null);
        notify(error.message || 'Unable to save draft.', 'error');
      }
    } finally {
      setSavingDraft(false);
    }
  };

  const handleCancel = () => {
    const hasData = Boolean(
      data.personal?.firstName ||
      data.contact?.mobile ||
      data.contact?.email ||
      data.academic?.course ||
      data.parents?.father?.name ||
      recordIds.admissionId
    );
    if (hasData) {
      setConfirmCancel(true);
    } else {
      navigate('/student-management/admissions');
    }
  };

  if (formLoading) return <p role="status" className="sa-empty">Loading admission...</p>
  if (formLoadError) return <div role="alert" className="sa-empty"><p>{formLoadError}</p><Button onClick={() => setFormAttempt(current => current + 1)}>Retry</Button></div>
  if (!canAction('/student-management/admissions', validId ? 'edit' : 'create')) return <div role="alert" className="sa-empty"><h2>Admission access unavailable</h2><p>You do not have permission to change this admission.</p><Button onClick={() => navigate('/student-management/admissions')}>Back to admissions</Button></div>
  return (
    <>
      <ViewDialog
        title={id ? 'Edit Student Admission' : 'New Student Admission'}
        subtitle={`Registration Number ${data.application.number}`}
        onClose={handleCancel}
        busy={savingStep || submitting || savingDraft}
        showExport={false}
        hideFooter
        maxWidth="1000px"
        className="student-admission sa-admission-dialog"
      >
      {formWarnings.length > 0 && <div role="alert" className="sa-callout warning"><strong>Some saved sections could not be loaded.</strong>{formWarnings.map(message => <span key={message}>{message}</span>)}<Button onClick={() => setFormAttempt(current => current + 1)}>Retry saved sections</Button></div>}
      <div className="sa-admission-layout">
        <WizardStepper step={step} setStep={setStep} furthestStep={Math.max(furthestStep, initialStep)} busy={savingStep || submitting || savingDraft} />
        <form className="sa-wizard-card" noValidate aria-busy={savingStep || submitting || savingDraft} onSubmit={event => { event.preventDefault(); step < STEPS.length - 1 ? nextStep() : requestSubmit() }}>
          <div ref={wizardContentRef} id="admission-step-content" className="sa-wizard-content" role="region" aria-label={`${STEPS[step]} form section`} tabIndex={-1}>
            {wizardScreens[step]}
            {step === STEPS.length - 1 && (
              <label className="sa-declaration">
                <input type="checkbox" checked={declared} onChange={event => setDeclared(event.target.checked)} />
                <span><strong>Registration Declaration</strong>I confirm that the information entered above is correct.</span>
              </label>
            )}
          </div>
          <footer className="sa-wizard-actions erp-actions-bar">
            {saveError && <div role="alert" className="error"><p>{saveError}</p>{import.meta.env.DEV && saveDiagnostic && <details><summary>Save diagnostic details</summary><dl>{Object.entries(saveDiagnostic).map(([key,value]) => <div key={key}><dt>{key === 'courseId' ? 'Program ID' : key}</dt><dd>{String(value ?? 'Not sent')}</dd></div>)}</dl></details>}</div>}
            {saveError && /semester|course not found|branch.*invalid/i.test(saveError) && step !== 1 && <Button onClick={() => { setStep(1); setSaveError('') }}>Review academic details</Button>}
            <Button disabled={!step || submitting || savingStep || savingDraft} onClick={() => setStep(current => current - 1)} aria-label="Go to previous admission step">
              <FiArrowLeft /> Back
            </Button>
            <span />
            <Button onClick={() => saveAllDraftData(false)} disabled={savingDraft || savingStep || submitting} aria-label="Save admission as draft">
              <FiSave /> {savingDraft ? 'Saving Draft...' : 'Save as Draft'}
            </Button>
            {step === 2 && <Button disabled={submitting} onClick={skipCurrentStep}>Skip</Button>}
            {step < STEPS.length - 1 ? (
              <Button primary onClick={nextStep} disabled={savingStep || savingDraft || submitting}>
                {savingStep ? 'Saving...' : (step === 0 && (!academicMappingReady || batchError)) || (feePlanReplacement && step < 4) ? 'Continue' : 'Save & Continue'} <FiArrowRight />
              </Button>
            ) : (
              <Button primary disabled={!declared || submitting || savingDraft} onClick={requestSubmit}>
                {submitting ? 'Submitting...' : 'Submit Application'}
              </Button>
            )}
          </footer>
        </form>
      </div>

      </ViewDialog>

      {confirmSubmit && (
        <ConfirmDialog icon={FiCheckCircle} title="Confirm Registration Submission" confirmLabel="Confirm & Submit" busy={submitting} onCancel={() => setConfirmSubmit(false)} onConfirm={submit}>
          <p>Please verify the student details below. Once submitted, the registration will be sent to the admissions team for review.</p>
          <dl>
            <div><dt>Student</dt><dd>{studentName(data)}</dd></div>
            <div><dt>Registration Number</dt><dd>{data.application.number}</dd></div>
          </dl>
        </ConfirmDialog>
      )}

      {confirmCancel && (
        <ViewDialog title="Save Draft Before Leaving?" icon={FiSave} onClose={() => setConfirmCancel(false)} showExport={false} hideFooter busy={savingDraft} maxWidth="560px">
            <div className="sa-dialog-copy">
              <p>You have entered details in this admission application. Would you like to save your progress as a <strong>Draft</strong> before leaving? All your filled information across all steps will be saved so you can resume editing anytime.</p>
              <dl>
                <div><dt>Student</dt><dd>{studentName(data) || '-'}</dd></div>
                <div><dt>Registration Number</dt><dd>{data.application?.number || '-'}</dd></div>
              </dl>
            </div>
            <footer style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
              <Button danger onClick={() => { setConfirmCancel(false); navigate('/student-management/admissions') }}>
                Discard & Exit
              </Button>
              <Button onClick={() => setConfirmCancel(false)}>
                Keep Editing
              </Button>
              <Button primary onClick={() => saveAllDraftData(true)} disabled={savingDraft}>
                {savingDraft ? 'Saving Draft...' : 'Save Draft & Exit'}
              </Button>
            </footer>
        </ViewDialog>
      )}
    </>
  )
}

function InfoGrid({ title, icon: Icon, items }) {
  const terms = {
    'Application Date': 'Registration Date',
    'Application Overview': 'Registration Overview',
    'Admission & Services': 'Registration & Services',
    'Fee Record': 'Fee Structure & Payment'
  };
  const visible = items.filter(([, value]) => text(value) && text(value) !== '-' && text(value) !== 'N/A')
  if (!visible.length) return null
  return (
    <section className="sa-detail-panel sa-modern-panel">
      <header className="sa-panel-header">
        <div className="sa-panel-title-wrap">
          {Icon && <span className="sa-panel-icon"><Icon /></span>}
          <h2>{terms[title] || title}</h2>
        </div>
        <span className="sa-card-count-badge">{visible.length} {visible.length === 1 ? 'item' : 'items'}</span>
      </header>
      <div className="sa-card-kv-grid sa-detail-kv-grid">
        {visible.map(([label, value, fullWidth]) => (
          <div key={label} className={`sa-kv-cell ${fullWidth ? 'sa-kv-full' : ''}`}>
            <span className="sa-kv-label">{terms[label] || label}</span>
            <strong className="sa-kv-val">{display(value)}</strong>
          </div>
        ))}
      </div>
    </section>
  )
}

function DocumentDetails({ data }) {
  const documents = [
    ...DOCUMENTS.map(([key, label]) => [key, label, data.documents?.[key]]),
    ...(data.documents?.otherCertificates || []).map(item => [item.id, 'Other Certificate', item])
  ]
  return (
    <section className="sa-detail-panel sa-modern-panel">
      <header className="sa-panel-header">
        <div className="sa-panel-title-wrap">
          <span className="sa-panel-icon"><FiShield /></span>
          <h2>Document Status</h2>
        </div>
        <span className="sa-card-count-badge">{documents.length} {documents.length === 1 ? 'file' : 'files'}</span>
      </header>
      <div className="sa-doc-review-grid">
        {documents.map(([key, label, document]) => {
          const status = documentStatus(document)
          return (
            <div key={key} className="sa-doc-review-item">
              <div className="sa-doc-item-icon">
                <FiFileText />
              </div>
              <div className="sa-doc-item-info">
                <strong className="sa-doc-item-name">{label}</strong>
              </div>
              <div className="sa-doc-item-status-action">
                <Badge value={status} />
<StudentDocumentActions document={document} studentId={data.studentId} />
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function Timeline({ activity = [] }) {
  const list = Array.isArray(activity) ? activity : [];
  return (
    <section className="sa-detail-panel sa-modern-panel">
      <header className="sa-panel-header">
        <div className="sa-panel-title-wrap">
          <span className="sa-panel-icon"><FiClock /></span>
          <h2>Admission Activity Timeline</h2>
        </div>
        <span className="sa-card-count-badge">{list.length} {list.length === 1 ? 'event' : 'events'}</span>
      </header>
      <div className="sa-timeline-wrap">
        {!list.length ? (
          <div className="sa-timeline-empty">
            <FiClock />
            <p>No activity records logged for this admission yet.</p>
          </div>
        ) : (
          <div className="sa-timeline-list">
            {[...list].reverse().map((item, index) => {
              const isFirst = index === 0;
              return (
                <div key={`${item.date}-${index}`} className={`sa-timeline-item ${isFirst ? 'is-latest' : ''}`}>
                  <div className="sa-timeline-dot">
                    {isFirst ? <FiCheck /> : <FiClock />}
                  </div>
                  <div className="sa-timeline-body">
                    <div className="sa-timeline-row">
                      <strong className="sa-timeline-event">{item.label}</strong>
                      <span className="sa-timeline-date">{dateTime(item.date)}</span>
                    </div>
                    {item.remarks && (
                      <div className="sa-timeline-note">
                        {item.remarks}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  )
}

function DetailContent({ data, tab }) {
  const address = value => formatAddress(value)
  if (tab === 'personal') {
    const parentName = data.parents?.father?.name || data.parents?.guardian?.name || data.parents?.mother?.name || ''
    const parentMobile = data.parents?.father?.mobile || data.parents?.guardian?.mobile || data.parents?.mother?.mobile || ''
    const parentRel = data.parents?.guardian?.relationship === 'Other'
      ? data.parents?.guardian?.relationshipOther
      : (data.parents?.guardian?.relationship || (data.parents?.father?.name ? 'Father' : data.parents?.mother?.name ? 'Mother' : (data.parents?.primaryContact || 'Parent / Guardian')))
    const familyIncome = data.parents?.father?.income || data.parents?.mother?.income || data.parents?.guardian?.income || ''
    const currentAddr = address(data.contact?.currentAddress)
    const permAddr = address(data.contact?.permanentAddress)
    const showPermAddr = permAddr && !data.contact?.sameAddress && permAddr !== currentAddr

    return (
      <div className="sa-detail-grid-layout">
        <InfoGrid
          title="Personal Information"
          icon={FiUser}
          items={[
            ['Student Name', studentName(data)],
            ['Gender', data.personal?.gender],
            ['Date of Birth', data.personal?.dob],
            ['Aadhaar Number', data.personal?.aadhaar],
          ]}
        />
        <InfoGrid
          title="Contact & Address"
          icon={FiPhone}
          items={[
            ['Student Mobile', data.contact?.mobile],
            ['Student Email', data.contact?.email],
            ['Current Address', currentAddr, true],
            ...(showPermAddr ? [['Permanent Address', permAddr, true]] : []),
          ]}
        />
        <InfoGrid
          title="Parent / Guardian"
          icon={FiUsers}
          items={[
            ['Parent / Guardian Name', parentName || 'Not provided'],
            ['Relationship', parentRel || 'Parent'],
            ['Parent Mobile', parentMobile || 'Not provided'],
            ['Annual Family Income', familyIncome ? money(familyIncome) : 'Not specified'],
            ['Emergency Contact', data.parents?.emergencyMobile || parentMobile || data.contact?.mobile || 'Not provided'],
          ]}
        />
      </div>
    )
  }
  if (tab === 'academic') {
    return (
      <InfoGrid
        title="Academic Enrollment"
        icon={FiBookOpen}
        items={[
          ['Academic Year', data.academic?.academicYear],
          ['Admission Type', data.academic?.admissionType],
          ['Admission Quota', quota(data)],
          ['Course / Program', data.academic?.course],
          ['Department', data.academic?.department],
          ['Branch / Specialization', data.academic?.branch],
          ['Student Category', data.academic?.studentCategory || 'General'],
        ]}
      />
    )
  }
  if (tab === 'education') {
    const inter = data.previousEducation?.intermediate || {}
    const tenth = data.previousEducation?.tenth || {}
    const interScore = inter.score ? `${inter.score} ${inter.scoreType || '%'}` : ''
    const tenthScore = tenth.score ? `${tenth.score} ${tenth.scoreType || '%'}` : ''

    return (
      <div className="sa-detail-grid-layout">
        <InfoGrid
          title="Qualifying Examination (10+2 / Intermediate / Diploma)"
          icon={FiFileText}
          items={[
            ['Qualifying Examination', inter.qualification === 'Intermediate / 12th' ? 'Intermediate / 12th' : (inter.qualification || 'Intermediate / 12th')],
            ['Board / University', inter.board],
            ['College / Institution', inter.institution],
            ['Hall Ticket / Roll No', inter.rollNumber],
            ['Year of Passing', inter.passingYear],
            ['Stream / Group', inter.stream === 'Other' ? inter.streamOther : inter.stream],
            ['Aggregate Score', interScore || '—'],
          ]}
        />
        <InfoGrid
          title="Secondary School (10th / SSC)"
          icon={FiFileText}
          items={[
            ['Board', tenth.board],
            ['School Name', tenth.institution],
            ['Hall Ticket / Roll No', tenth.rollNumber],
            ['Year of Passing', tenth.passingYear],
            ['Score / Percentage', tenthScore || '—'],
          ]}
        />
      </div>
    )
  }
  if (tab === 'services') {
    return (
      <InfoGrid
        title="Admission & Services"
        icon={FiHome}
        items={[
          ['Registration Number', data.application?.registrationNumber || data.application?.number],
          ['Registration Date', data.application?.registrationDate || data.application?.date],
          ['Admission Number', normalizeStatus(data.status) === 'APPROVED' ? (data.application?.admissionNumber || 'Allotted') : 'Pending Approval'],
          ['Admission Date', normalizeStatus(data.status) === 'APPROVED' ? (data.application?.admissionDate || data.updatedAt) : 'Pending Approval'],
          ['Batch', data.admission?.batch],
          ['Hostel Required', data.admission?.hostel || 'No'],
          ...(data.admission?.hostel === 'Yes' ? [['Hostel Preference', data.admission?.hostelPreference]] : []),
          ['Transportation Required', data.admission?.transport || 'No'],
          ...(data.admission?.transport === 'Yes' ? [['Transport Route', data.admission?.transportRoute]] : []),
        ]}
      />
    )
  }
  if (tab === 'fees' && data.integrationFeeError) return <p role="alert">{data.integrationFeeError}</p>
  if (tab === 'fees') {
    const isConfigured = Boolean(data.fees?.configured || (data.fees?.components?.length > 0 && Number(data.fees?.tuitionFee || 0) > 0) || Number(data.fees?.totalFee || 0) > 0)
    if (!isConfigured) {
      return (
        <div className="sa-fee-unconfigured-card" style={{ margin: '16px 0' }}>
          <div className="sa-fee-unconfigured-icon">
            <FiAlertCircle />
          </div>
          <div className="sa-fee-unconfigured-body">
            <h3>Fee Structure Not Configured</h3>
            <p>
              No active fee plan has been configured for {studentFullName(data)} ({display(data.academic?.course)} - {display(data.academic?.branch)}).
            </p>
            <div className="sa-fee-unconfigured-hint">
              Academic fee structures can be configured and approved from <strong>Fee Management &gt; Fee Plans</strong>.
            </div>
          </div>
        </div>
      )
    }
    const resolvedH = getResolvedHostelFee(data.admission, data.fees, data.academic)
    const resolvedT = getResolvedTransportFee(data.admission, data.fees, data.academic)
    const tuition = Number(data.fees?.tuitionFee || 0)
    const admissionFee = Number(data.fees?.admissionFee || 0)
    const scholarship = Number(data.fees?.scholarshipAmount || 0)
    const calculatedTotal = Math.max(0, tuition + admissionFee + resolvedH + resolvedT - scholarship)
    const totalFee = calculatedTotal > 0 ? calculatedTotal : Number(data.fees?.totalFee || 0)
    const paidAmount = Number(data.fees?.paidAmount || (data.fees?.paymentStatus === 'Paid' ? totalFee : 0))
    const balance = Math.max(0, totalFee - paidAmount)
    const isOverdue = data.fees?.paymentStatus === 'Overdue'
    const statusLabel = isOverdue ? 'Overdue' : balance === 0 && totalFee > 0 ? 'Paid' : paidAmount > 0 ? 'Partially Paid' : 'Pending'
    const statusSlug = statusLabel.toLowerCase().replace(/\s+/g, '-')
    const formattedPaymentPlan = formatPaymentPreference(data.fees?.paymentPlan)
    const isTermWise = /term|installment|semester/i.test(String(data.fees?.paymentPlan || ''))

    return (
      <div className="sa-fees-detail-container">
        {/* Colorful Financial Summary KPI Cards */}
        <div className="fm-summary-cards-grid" style={{ marginBottom: '16px' }}>
          <div className="fm-summary-card fm-summary-card--blue">
            <div className="fm-summary-card__header">
              <span className="fm-summary-card__label">Total Fee</span>
              <span className="fm-summary-card__icon-box"><FiCreditCard /></span>
            </div>
            <strong className="fm-summary-card__value">{money(totalFee)}</strong>
            <span className="fm-summary-card__meta">{data.fees?.structureName || 'Applicable Fee Plan'}</span>
          </div>

          <div className="fm-summary-card fm-summary-card--green">
            <div className="fm-summary-card__header">
              <span className="fm-summary-card__label">Paid Amount</span>
              <span className="fm-summary-card__icon-box"><FiCheckCircle /></span>
            </div>
            <strong className="fm-summary-card__value">{money(paidAmount)}</strong>
            <span className="fm-summary-card__meta">Payments recorded</span>
          </div>

          <div className="fm-summary-card fm-summary-card--amber">
            <div className="fm-summary-card__header">
              <span className="fm-summary-card__label">Pending Balance</span>
              <span className="fm-summary-card__icon-box"><FiClock /></span>
            </div>
            <strong className="fm-summary-card__value">{money(balance)}</strong>
            <span className="fm-summary-card__meta">Outstanding balance</span>
          </div>

          <div className={`fm-summary-card ${isOverdue ? 'fm-summary-card--red' : 'fm-summary-card--blue'}`}>
            <div className="fm-summary-card__header">
              <span className="fm-summary-card__label">Fee Status</span>
              <span className="fm-summary-card__icon-box"><FiShield /></span>
            </div>
            <strong className="fm-summary-card__value" style={{ fontSize: '18px' }}>
              <span className={`fm-badge fm-badge--${statusSlug}`}>{statusLabel}</span>
            </strong>
            <span className="fm-summary-card__meta">Payment preference: {formattedPaymentPlan}</span>
          </div>
        </div>

        <div className="sa-detail-grid-layout">
          <InfoGrid
            title="Fee Plan & Charges"
            icon={FiCreditCard}
            items={[
              ['Plan Name', data.fees?.structureName || data.fees?.planName || 'Academic Fee Structure'],
              ['Tuition Fee (per year)', money(data.fees?.tuitionFee)],
              ['Admission Fee (one-time)', money(data.fees?.admissionFee)],
              ['Scholarship Deduction', data.fees?.scholarshipAmount ? `- ${money(data.fees?.scholarshipAmount)}` : 'None'],
              ...(data.admission?.hostel === 'Yes' ? [['Hostel Fee (per year)', money(resolvedH)]] : []),
              ...(data.admission?.transport === 'Yes' ? [['Transportation Fee (per year)', money(resolvedT)]] : []),
              ['Estimated First-Year Total', money(totalFee)],
              ['Estimated Entire 4-Year Total', money(Math.max(0, (tuition + resolvedH + resolvedT) * 4 + admissionFee - scholarship))],
              ['Payment Preference', formattedPaymentPlan],
              ['First Term Estimate', isTermWise ? money(Math.ceil(totalFee / 2)) : 'Not applicable'],
              ['Second Term Estimate', isTermWise ? money(Math.floor(totalFee / 2)) : 'Not applicable'],
            ]}
          />
          <FeeSummary data={data} />
        </div>
      </div>
    )
  }
  if (tab === 'documents') return <DocumentDetails data={data} />
  if (tab === 'activity') return <Timeline activity={data.activity} />

  const inter = data.previousEducation?.intermediate || {}
  const interScore = inter.score ? `${inter.score} ${inter.scoreType || '%'}` : (inter.qualification || '')
  const parentName = data.parents?.father?.name || data.parents?.guardian?.name || data.parents?.mother?.name || ''
  const parentMobile = data.parents?.father?.mobile || data.parents?.guardian?.mobile || data.parents?.mother?.mobile || ''
  const resolvedH = getResolvedHostelFee(data.admission, data.fees, data.academic)
  const resolvedT = getResolvedTransportFee(data.admission, data.fees, data.academic)
  const tuition = Number(data.fees?.tuitionFee || 0)
  const admissionFee = Number(data.fees?.admissionFee || 0)
  const scholarship = Number(data.fees?.scholarshipAmount || 0)
  const calculatedTotal = Math.max(0, tuition + admissionFee + resolvedH + resolvedT - scholarship)
  const totalFee = calculatedTotal > 0 ? calculatedTotal : Number(data.fees?.totalFee || 0)
  const submittedDocs = DOCUMENTS.filter(([key]) => {
    const doc = data.documents?.[key]
    const status = documentStatus(doc)
    return status && status !== 'Not Submitted'
  }).length

  return (
    <div className="sa-detail-grid-layout">
      <InfoGrid
        title="Application Overview"
        icon={FiGrid}
        items={[
          ['Registration Number', data.application?.registrationNumber || data.application?.number],
          ['Registration Date', data.application?.registrationDate || data.application?.date],
          ['Admission Number', normalizeStatus(data.status) === 'APPROVED' ? (data.application?.admissionNumber || 'Allotted') : 'Pending Approval'],
          ['Admission Date', normalizeStatus(data.status) === 'APPROVED' ? (data.application?.admissionDate || data.updatedAt) : 'Pending Approval'],
          ['Academic Year', data.academic?.academicYear],
          ['Admission Type', data.academic?.admissionType],
          ['Course / Program', data.academic?.course],
          ['Branch / Specialization', data.academic?.branch],
          ['Admission Quota', quota(data)],
          ['Student Category', data.academic?.studentCategory || 'General'],
          ['Admission Status', STATUS[data.status] || data.status],
        ]}
      />
      <InfoGrid
        title="Applicant & Merit Summary"
        icon={FiUser}
        items={[
          ['Student Mobile', data.contact?.mobile],
          ['Student Email', data.contact?.email],
          ['Gender / DOB', [data.personal?.gender, data.personal?.dob].filter(Boolean).join(' • ')],
          ['Parent / Guardian', [parentName, parentMobile].filter(Boolean).join(' • ') || 'Not provided'],
          ['Qualifying Examination', inter.qualification || 'Intermediate / 10+2'],
          ['Qualifying Score / %', interScore || '—'],
          ['Documents Submitted', `${submittedDocs} of ${DOCUMENTS.length} Verified / Uploaded`],
        ]}
      />
      <InfoGrid
        title="Fee & Facilities Snapshot"
        icon={FiInbox}
        items={[
          ['Assigned Fee Plan', data.fees?.structureName || data.fees?.planName || (totalFee > 0 ? 'Assigned Plan' : 'Pending Configuration')],
          ['First-Year Estimated Fee', totalFee > 0 ? money(totalFee) : 'Pending Allocation'],
          ['Fee Payment Status', data.fees?.paymentStatus || 'Pending'],
          ['Hostel Facility', data.admission?.hostel === 'Yes' ? `Required (${data.admission?.hostelPreference || 'Standard'})` : 'Not Required'],
          ['Transport Facility', data.admission?.transport === 'Yes' ? `Required (${data.admission?.transportRoute || 'Assigned'})` : 'Not Required'],
        ]}
      />
    </div>
  )
}
function StudentHeader({ data, onPhotoUpdate }) {
  const normStat = normalizeStatus(data.status);
  const initials = studentInitials(data);
  const photoSrc = data.personal?.photo ? apiAssetUrl(data.personal.photo) : (data.personal?.photoUrl ? apiAssetUrl(data.personal.photoUrl) : '');

  const handleHeaderPhotoFile = event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      alert('Upload a JPG, PNG, or WebP photo.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      alert('Photo must be 2 MB or smaller.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (onPhotoUpdate) onPhotoUpdate(reader.result)
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="cm-profile-banner">
      <div className="cm-profile-avatar-wrap">
        <div className="cm-profile-placeholder">{initials}</div>
      </div>
      <div className="cm-profile-header-info">
        <div className="cm-profile-badges">
          {(data.application?.registrationNumber || data.application?.number) && (
            <span className="cm-badge cm-badge-code">
              Reg No: {data.application.registrationNumber || data.application.number}
            </span>
          )}
          {normStat === 'APPROVED' && data.application?.admissionNumber && (
            <span className="cm-badge cm-badge-type">
              Adm No: {data.application.admissionNumber}
            </span>
          )}
          <span className={`cm-status-badge ${normStat === 'APPROVED' ? 'active' : 'inactive'}`}>
            {STATUS[normStat] || normStat}
          </span>
        </div>
        <h1 className="cm-profile-title"><span>{studentName(data)}</span></h1>
        <p className="cm-profile-subtitle">
          <span>{[display(data.academic?.course), display(data.academic?.branch), display(data.academic?.academicYear)].filter(Boolean).join(' - ')}</span>
        </p>
      </div>
    </div>
  );
}

function AdmissionDetails({ approval = false, inDialog = false }) {
  const { canAction } = useScreenAccess()
  const authorized = canAction('/student-management/admissions', 'edit')
  const [detailError, setDetailError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const { id } = useParams(); const navigate = useNavigate(); const validId = (id && id !== 'undefined' && id !== 'null') ? id : null; const [data, setData] = useState(null); const [loadingDetail, setLoadingDetail] = useState(Boolean(validId)); const [tab, setTab] = useState(approval ? 'decision' : 'overview'); const [remarks, setRemarks] = useState(''); const [toast, setToast] = useToastState(null, 'success'); const [confirmApproval, setConfirmApproval] = useState(false); const [reviewed, setReviewed] = useState(false); const [savingStatus, setSavingStatus] = useState(false)
  useEffect(() => {
    if (!validId) { setLoadingDetail(false); return }
    let active = true
    const demo = getDemoAdmissionById(validId)
    if (demo) {
      setData(demo)
      setLoadingDetail(false)
      return
    }
    studentAdmissionApi.getById(validId).then(async row => {
      const admissionId = row.admissionId ?? row.id ?? validId
      const studentId = idsFromApi(row, admissionId).studentId
      const optional = await Promise.allSettled([
        studentAcademicDetailsApi.get(admissionId),
        studentPreviousEducationApi.get(admissionId),
        studentFeeApi.getSummary(admissionId),
        studentAdmissionStatusApi.get(admissionId),
        studentId ? studentParentApi.get(studentId) : Promise.resolve(null),
        studentId ? studentDocumentApi.getAll(studentId) : Promise.resolve([])
      ])
      const uploadedDocs = optional[5].status === 'fulfilled' && Array.isArray(optional[5].value) && optional[5].value.length ? documentsFromApi(optional[5].value) : {}
      const rawDocs = row.documents || row.documentStatuses || (typeof row.formData === 'string' ? (() => { try { return JSON.parse(row.formData)?.documents } catch { return null } })() : row.formData?.documents) || {}
      const mergedDocs = mergeDocumentStatuses(rawDocs, uploadedDocs)
      const hydrated = admissionFromApi({
        ...row,
        academicDetails: optional[0].status === 'fulfilled' && optional[0].value ? optional[0].value : row.academicDetails,
        previousEducation: optional[1].status === 'fulfilled' && optional[1].value ? optional[1].value : row.previousEducation,
        feeSummary: optional[2].status === 'fulfilled' ? optional[2].value : null,
        status: optional[3].status === 'fulfilled' ? optional[3].value?.status ?? row.status : row.status,
        parents: optional[4].status === 'fulfilled' && optional[4].value ? optional[4].value : row.parents,
        documents: Object.keys(mergedDocs).length ? mergedDocs : (row.documents || row.documentStatuses),
      })
      if (active) setData({ ...hydrated, completion: calculateCompletion(completionSchemas.admission, row), integrationFeeError: optional[2].status === 'rejected' ? optional[2].reason?.message || 'Fee information unavailable.' : '' })
    }).catch(error => {
      if (active) {
        const fallback = getDemoAdmissionById(validId)
        if (fallback) {
          setData(fallback)
        } else {
          setDetailError(error.message || 'Unable to load admission.');
          setToast({ message: error.message || 'Unable to load admission.', tone: 'error' })
        }
      }
    }).finally(() => { if (active) setLoadingDetail(false) }); return () => { active = false } }, [validId, setToast, loadAttempt])
  if (loadingDetail) return <section className="sa-empty"><FiClock /><h2>Loading admission...</h2></section>
  if (!data) return <section className="sa-empty"><FiAlertCircle /><h2>{detailError || 'Admission not found'}</h2><Button onClick={() => setLoadAttempt(current => current + 1)}>Retry</Button><Button onClick={() => navigate('/student-management/admissions')}>Back</Button></section>
  const handlePhotoUpdate = newPhoto => {
    setData(current => ({
      ...current,
      personal: {
        ...(current?.personal || {}),
        photo: newPhoto,
        photoUrl: newPhoto
      }
    }))
    saveAdmissionPhoto(id, newPhoto)
    const targetStudentId = data?.studentId || idsFromApi(data, id).studentId
    if (targetStudentId) saveAdmissionPhoto(targetStudentId, newPhoto)
    const updatedPayload = { ...data, personal: { ...(data?.personal || {}), photo: newPhoto, photoUrl: newPhoto } }
    studentAdmissionApi.update(id, updatedPayload).catch(() => {})
    eventBus.emit(ERP_EVENTS.STUDENT_UPDATED, { admissionId: id, photo: newPhoto })
    setToast({ message: 'Student photo updated successfully!', tone: 'success' })
  }

  const transition = async status => { if (savingStatus || !admissionDecisionAllowed(normalizeStatus(data.status), status, authorized)) return; if (['CORRECTION_REQUIRED','REJECTED'].includes(status) && !text(remarks)) { setToast({ message: 'Admission officer remarks are required for this decision.', tone: 'error' }); return } setSavingStatus(true); try { const result = await studentAdmissionStatusApi.update(id, { status, remarks }); setData(current => ({ ...current, status: normalizeStatus(result.status), remarks })); setRemarks(''); eventBus.emit(ERP_EVENTS.STUDENT_UPDATED, { admissionId: id, status }); setToast({ message: status === 'APPROVED' ? approvalNotice(result) : `${STATUS[status] || status} saved successfully`, tone: 'success' }); setConfirmApproval(false); if (status === 'APPROVED') navigate('/student-management/profiles') } catch (error) { setToast({ message: error.message || 'Unable to update admission status.', tone: 'error' }) } finally { setSavingStatus(false) } }
  if (approval) {
    const markedDocs = DOCUMENTS.filter(([key]) => {
      const doc = data.documents?.[key]
      const status = documentStatus(doc)
      return status && status !== 'Not Submitted'
    }).length
    const photoSrc = data.personal?.photo ? apiAssetUrl(data.personal.photo) : (data.personal?.photoUrl ? apiAssetUrl(data.personal.photoUrl) : '')
    const initials = studentInitials(data)
    const studentId = idsFromApi(data, id).studentId

    return (
      <div className="cm-profile-view" data-export-record>
        <Breadcrumb tail="Admission Review" />
        {!inDialog && (
          <div className="cm-profile-top-bar">
            <ExportMenu
              mode="single"
              title="Student Admission"
              filename={`admission_${data.application?.admissionNumber || data.application?.number || id}`}
              recordSections={admissionDetailSections(data)}
            />
            {!approval && (
              <button
                type="button"
                className="cm-button secondary erp-btn erp-btn--secondary"
                onClick={() => navigate('/student-management/admissions')}
              >
                <FiArrowLeft /> Back
              </button>
            )}
          </div>
        )}

        <div className="cm-profile-card">
          <StudentHeader data={data} onPhotoUpdate={handlePhotoUpdate} />
          <nav className="sa-tabs">
            {DETAIL_TABS_APPROVAL.map(([value, label, Icon]) => (
              <button key={value} className={tab === value ? 'active' : ''} onClick={() => setTab(value)}>
                <Icon /> {label}
              </button>
            ))}
          </nav>

          <section className="sa-detail-card">
            {tab === 'decision' ? (
              <div className="sa-detail-grid-layout">
                <section className="sa-approval">
                  <header>
                    <div>
                      <h2>Review Decision</h2>
                      <p>Complete the application review before recording a workflow decision.</p>
                    </div>
                    <Badge value={data.status} />
                  </header>
                  <label className="sa-review-confirm">
                    <input type="checkbox" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />
                    <span>I have reviewed all admission sections and supporting information.</span>
                  </label>
                  <label className="sa-remarks">
                    <span>Admission Officer Remarks</span>
                    <textarea
                      maxLength="500"
                      value={remarks}
                      onChange={event => setRemarks(event.target.value)}
                      placeholder="Add verification, correction or decision remarks..."
                    />
                    <small>{remarks.length}/500</small>
                  </label>
                  <footer>
                    {authorized && ['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'VERIFIED', 'DOCUMENT_VERIFICATION'].includes(normalizeStatus(data.status)) && (
                      <><Button disabled={!reviewed || savingStatus || !remarks.trim()} onClick={() => transition('CORRECTION_REQUIRED')}>Request Correction</Button><Button danger disabled={!reviewed || savingStatus || !remarks.trim()} onClick={() => transition('REJECTED')}>
                        Reject
                      </Button></>
                    )}
                    {authorized && ['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'VERIFIED', 'DOCUMENT_VERIFICATION'].includes(normalizeStatus(data.status)) && (
                      <div className="sa-approve-btn-wrap">
                        <Button primary disabled={!reviewed || savingStatus} onClick={() => { setToast(null); setConfirmApproval(true) }}>
                          Approve Admission
                        </Button>
                        {!reviewed && (
                          <small className="sa-btn-helper-hint">
                            Tick review declaration above to enable approval
                          </small>
                        )}
                      </div>
                    )}
                    {data.status === 'APPROVED' && (
                      <span className="sa-approved-note">
                        <FiCheckCircle /> Admission approved as {data.application.admissionNumber}
                      </span>
                    )}
                  </footer>
                </section>
              </div>
            ) : (
              <DetailContent data={data} tab={tab} />
            )}
            {(() => {
              const tabs = DETAIL_TABS_APPROVAL.map(([v]) => v)
              const idx = tabs.indexOf(tab)
              const prevTabVal = idx > 0 ? tabs[idx - 1] : null
              const nextTabVal = idx < tabs.length - 1 ? tabs[idx + 1] : null
              const prevItem = prevTabVal ? DETAIL_TABS_APPROVAL.find(([v]) => v === prevTabVal) : null
              const nextItem = nextTabVal ? DETAIL_TABS_APPROVAL.find(([v]) => v === nextTabVal) : null
              return (
                <footer className="sa-tab-nav-footer sa-view-tab-nav-footer">
                  {prevItem ? (
                    <button
                      type="button"
                      className="cm-button secondary erp-btn erp-btn--secondary sa-nav-btn sa-nav-btn--prev"
                      onClick={() => {
                        setTab(prevItem[0]);
                        document.querySelector('.shared-view-dialog__body, .cm-profile-view')?.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <FiChevronLeft aria-hidden="true" />
                      <span>&larr; {prevItem[1]}</span>
                    </button>
                  ) : <span />}
                  {inDialog && (
                    <button
                      type="button"
                      className="cm-button secondary erp-btn erp-btn--secondary sa-nav-btn sa-nav-btn--close"
                      onClick={() => navigate('/student-management/admissions')}
                    >
                      Close
                    </button>
                  )}
                  {nextItem && (
                    <button
                      type="button"
                      className="cm-button primary erp-btn erp-btn--primary sa-nav-btn sa-nav-btn--next"
                      onClick={() => {
                        setTab(nextItem[0]);
                        document.querySelector('.shared-view-dialog__body, .cm-profile-view')?.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <span>{nextItem[1]} &rarr;</span>
                      <FiChevronRight aria-hidden="true" />
                    </button>
                  )}
                </footer>
              )
            })()}
          </section>
        </div>

        {confirmApproval && (
          <ConfirmDialog
            busy={savingStatus}
            error={toast?.tone === 'error' ? toast.message : null}
            title="Approve Student Admission?"
            confirmLabel="Approve Admission"
            onCancel={() => setConfirmApproval(false)}
            onConfirm={() => transition('APPROVED')}
          >
            <p>This will mark the student admission as approved and generate an admission number.</p>
            <dl>
              <div><dt>Student</dt><dd>{studentName(data)}</dd></div>
              <div><dt>Course / Branch</dt><dd>{data.academic?.course} | {data.academic?.branch}</dd></div>
              <div><dt>Academic Year</dt><dd>{data.academic?.academicYear}</dd></div>
              <div><dt>Fee Status</dt><dd>{data.fees?.paymentStatus}</dd></div>
            </dl>
          </ConfirmDialog>
        )}
      </div>
    )
  }
  const currentTabIndex = DETAIL_TABS.findIndex(([v]) => v === tab);
  const prevTab = currentTabIndex > 0 ? DETAIL_TABS[currentTabIndex - 1] : null;
  const nextTab = currentTabIndex >= 0 && currentTabIndex < DETAIL_TABS.length - 1 ? DETAIL_TABS[currentTabIndex + 1] : null;

  return (
    <div className="cm-profile-view" data-export-record>
      <Breadcrumb tail="Admission Details" />
      <CompletionSummary completion={data.completion} name={studentName(data)} to={authorized && ['DRAFT', 'CORRECTION_REQUIRED'].includes(normalizeStatus(data.status)) ? `/student-management/admissions/${id}/edit` : undefined} />
      {!inDialog && (
        <div className="cm-profile-top-bar">
          <ExportMenu mode="single" title="Student Admission" filename={`admission_${data.application.admissionNumber || data.application.number || id}`} recordSections={admissionDetailSections(data)} />
          <button type="button" className="cm-button secondary erp-btn erp-btn--secondary" onClick={() => navigate('/student-management/admissions')}>
            &larr; Back
          </button>
        </div>
      )}

      <div className="cm-profile-card">
        <StudentHeader data={data} onPhotoUpdate={handlePhotoUpdate} />
        <nav className="sa-tabs">
          {DETAIL_TABS.map(([value, label, Icon]) => (
            <button key={value} className={tab === value ? 'active' : ''} onClick={() => setTab(value)}>
              <Icon /> {label}
            </button>
          ))}
        </nav>

        <section className="sa-detail-card">
          <DetailContent data={data} tab={tab} />
        </section>

        <footer className="sa-view-tab-nav-footer">
          {prevTab ? (
            <button
              type="button"
              className="cm-button secondary erp-btn erp-btn--secondary sa-nav-btn sa-nav-btn--prev"
              onClick={() => {
                setTab(prevTab[0]);
                document.querySelector('.shared-view-dialog__body, .cm-profile-view')?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <FiChevronLeft aria-hidden="true" />
              <span>&larr; {prevTab[1]}</span>
            </button>
          ) : <span />}
          {inDialog && (
            <button
              type="button"
              className="cm-button secondary erp-btn erp-btn--secondary sa-nav-btn sa-nav-btn--close"
              onClick={() => navigate('/student-management/admissions')}
            >
              Close
            </button>
          )}
          {nextTab ? (
            <button
              type="button"
              className="cm-button primary erp-btn erp-btn--primary sa-nav-btn sa-nav-btn--next"
              onClick={() => {
                setTab(nextTab[0]);
                document.querySelector('.shared-view-dialog__body, .cm-profile-view')?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <span>{nextTab[1]} &rarr;</span>
              <FiChevronRight aria-hidden="true" />
            </button>
          ) : <span />}
        </footer>
      </div>
    </div>
  );
}

function AdmissionRouteDialog({ approval = false }) {
  const navigate = useNavigate()
  return (
    <ViewDialog
      title={approval ? 'Admission Review' : 'Admission Details'}
      icon={FiUser}
      onClose={() => navigate('/student-management/admissions')}
      maxWidth="1120px"
      showExport={false}
      hideFooter={true}
      className="sa-details-view-dialog"
    >
      <AdmissionDetails approval={approval} inDialog />
    </ViewDialog>
  );
}

export default function StudentAdmission() {
  const { pathname } = useLocation()
  let screen = <AdmissionList />
  if (pathname.endsWith('/new') || pathname.endsWith('/edit')) screen = <AdmissionForm />
  else if (pathname.endsWith('/approval')) screen = <><AdmissionList /><AdmissionRouteDialog approval /></>
  else if (/\/admissions\/[^/]+$/.test(pathname)) screen = <><AdmissionList /><AdmissionRouteDialog /></>
  return <DashboardLayout><main className="student-admission">{screen}</main></DashboardLayout>
}
