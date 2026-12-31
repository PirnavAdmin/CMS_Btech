export const driveTransitions = {
  DRAFT: ['PUBLISHED'],
  PUBLISHED: ['REGISTRATION_OPEN'],
}

export const applicationTransitions = {
  INITIATED: ['APPLIED', 'WITHDRAWN'],
  APPLIED: ['UNDER_REVIEW', 'ON_HOLD', 'WITHDRAWN'],
  UNDER_REVIEW: ['SHORTLISTED', 'ON_HOLD', 'WITHDRAWN'],
  SHORTLISTED: ['ON_HOLD', 'WITHDRAWN'],
  INTERVIEW_SCHEDULED: ['ON_HOLD', 'WITHDRAWN'],
  IN_PROGRESS: ['ON_HOLD', 'WITHDRAWN'],
  ON_HOLD: ['UNDER_REVIEW', 'SHORTLISTED', 'WITHDRAWN'],
}

export const offerTransitions = {
  NOT_ISSUED: ['ISSUED'],
  ISSUED: ['ACCEPTED', 'DECLINED', 'EXPIRED', 'REVOKED'],
  ACCEPTED: ['REVOKED'],
}

// Placement DTOs use UTC, while datetime-local controls use the browser timezone.
export function placementDate(value) {
  if (!value) return null
  const string = String(value)
  const date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(string) ? string : `${string}Z`)
  return Number.isFinite(date.getTime()) ? date : null
}

export function placementLocalInput(value) {
  const date = placementDate(value)
  if (!date) return ''
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function placementUtc(value) {
  if (!value) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value).trim())) return String(value).trim()
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) throw new Error('Enter a valid date and time.')
  return date.toISOString()
}

export function placementDateLabel(value) {
  return placementDate(value)?.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) || '—'
}

export function placementDateOnlyLabel(value) {
  if (!value) return '—'
  const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/)
  if (match) {
    const [y, m, d] = match[1].split('-').map(Number)
    return new Date(y, m - 1, d).toLocaleDateString([], { dateStyle: 'medium' })
  }
  return placementDate(value)?.toLocaleDateString([], { dateStyle: 'medium' }) || '—'
}

export function placementMoney(value, currency = 'INR') {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—'
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(Number(value))
}

export function placementMoneyRange(min, max, currency = 'INR') {
  const hasMin = min != null && min !== '' && Number.isFinite(Number(min))
  const hasMax = max != null && max !== '' && Number.isFinite(Number(max))
  if (!hasMin && !hasMax) return '—'
  if (hasMin && hasMax && Number(min) !== Number(max)) return `${placementMoney(min, currency)} – ${placementMoney(max, currency)}`
  return placementMoney(hasMax ? max : min, currency)
}

export function placementLpaHint(value, currency = 'INR') {
  if (value == null || value === '' || (currency || 'INR') !== 'INR') return ''
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric <= 0) return ''
  if (numeric < 1000) return `Entered ₹${numeric}/year — for ${numeric} LPA enter ${Math.round(numeric * 100000).toLocaleString('en-IN')}`
  return `≈ ${(numeric / 100000).toFixed(2)} LPA`
}

export function isHttpUrl(value) {
  const trimmed = String(value || '').trim()
  if (!trimmed) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function applyTimePreset(currentValue, timeHHMM, fallbackDateValue = '', offsetDays = 0) {
  const existingDate = String(currentValue || '').match(/^(\d{4}-\d{2}-\d{2})/)?.[1]
  const baseDate = existingDate || String(fallbackDateValue || '').match(/^(\d{4}-\d{2}-\d{2})/)?.[1]
  let dateStr = baseDate
  if (!dateStr) {
    const d = new Date()
    d.setDate(d.getDate() + offsetDays)
    const pad = n => String(n).padStart(2, '0')
    dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  } else if (offsetDays && !existingDate) {
    const [y, m, day] = dateStr.split('-').map(Number)
    const d = new Date(y, m - 1, day + offsetDays)
    const pad = n => String(n).padStart(2, '0')
    dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }
  if (timeHHMM === 'now') {
    const d = new Date()
    const pad = n => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  return `${dateStr}T${timeHHMM}`
}

export function canFinalizeSelection(application, interviews = []) {
  const code = String(application?.applicationStatus || application?.status || '').toUpperCase().replace(/\s+/g, '_')
  if (!['IN_PROGRESS', 'ON_HOLD'].includes(code)) return false
  if (!interviews.length) return true
  const rounds = interviews.filter(item => String(item.applicationId) === String(application?.applicationId || application?.id))
  return rounds.length > 0 && rounds.every(item => String(item.interviewStatus || '').toUpperCase() === 'COMPLETED' && String(item.interviewResult || '').toUpperCase() === 'PASSED')
}

export function validatePlacementForm(type, form, data = {}, edit = false) {
  const errors = {}
  const required = (key, message) => { if (!String(form[key] ?? '').trim()) errors[key] = message }
  if (type === 'company') {
    const name = String(form.name ?? '').trim()
    const industries = ['IT', 'Core', 'Banking', 'Manufacturing', 'Other']
    required('name', 'Enter the company name.')
    if (name && (name.length < 2 || name.length > 100)) errors.name = 'Company name must be 2–100 characters.'
    if (name && data.companies?.some(row =>
      String(row.companyId ?? row.id) !== String(form.companyId ?? form.id ?? '') &&
      String(row.name ?? row.companyName ?? '').trim().toLocaleLowerCase() === name.toLocaleLowerCase()
    )) errors.name = 'A company with this name already exists.'
    required('industry', 'Select an industry.')
    if (form.industry && !industries.includes(form.industry)) errors.industry = 'Select a valid industry.'
    required('contactPerson', 'Enter the contact person.')
    if (form.contactPerson && !/^[\p{L} .]+$/u.test(String(form.contactPerson).trim())) errors.contactPerson = 'Use letters, spaces, and dots only.'
    required('contactEmail', 'Enter the contact email.')
    if (form.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(form.contactEmail).trim())) errors.contactEmail = 'Enter a valid email address.'
    required('contactPhone', 'Enter the contact phone number.')
    if (form.contactPhone) {
      const phone = String(form.contactPhone).trim()
      const digits = phone.replace(/\D/g, '')
      const tenDigitIndianMobile = digits.length === 10 && /^[6-9]\d{9}$/.test(digits)
      const tenDigitLandline = digits.length === 10 && digits.startsWith('0')
      const countryCodeIndianMobile = digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))
      const otherPhone = digits.length >= 7 && digits.length <= 15 && /^\+?[\d\s().-]+$/.test(phone) && (digits.length !== 10 || tenDigitLandline)
      if (!tenDigitIndianMobile && !tenDigitLandline && !countryCodeIndianMobile && !otherPhone) errors.contactPhone = 'Enter a valid 10-digit Indian mobile, landline, or international phone number.'
    }
    if (form.website && !isHttpUrl(form.website)) errors.website = 'Enter a valid website URL starting with http:// or https://.'
    if (String(form.hq ?? '').length > 250) errors.hq = 'Address must be 250 characters or fewer.'
    required('status', 'Select a status.')
    if (form.status && !['Active', 'Inactive'].includes(form.status)) errors.status = 'Select Active or Inactive.'
  }
  if (type === 'drive') {
    required('title', 'Enter a drive title.')
    required('role', 'Enter the job role.')
    required('companyId', 'Select a saved company.')
    required('driveStartAt', 'Select the drive date and time.')
    required('venue', 'Enter the drive venue.')
    required('ctcMax', 'Enter the drive package.')
    required('applicationOpenAt', 'Select the registration start date and time.')
    required('applicationCloseAt', 'Select the registration end date and time.')
    if (form.driveEndAt && new Date(form.driveEndAt) < new Date(form.driveStartAt)) errors.driveEndAt = 'End must be on or after the start.'
    if (form.applicationCloseAt && new Date(form.applicationCloseAt) > new Date(form.driveEndAt || form.driveStartAt)) errors.applicationCloseAt = 'Deadline must be on or before the drive ends.'
    if (form.applicationOpenAt && new Date(form.applicationOpenAt) > new Date(form.driveStartAt)) errors.applicationOpenAt = 'Applications must open before the drive starts.'
    if (form.applicationOpenAt && form.applicationCloseAt && new Date(form.applicationOpenAt) > new Date(form.applicationCloseAt)) errors.applicationCloseAt = 'Deadline must follow the opening date.'
    if (form.ctcMin !== '' && form.ctcMin != null && Number(form.ctcMin) < 0) errors.ctcMin = 'Minimum CTC cannot be negative.'
    if (form.ctcMax !== '' && form.ctcMax != null && Number(form.ctcMax) < 0) errors.ctcMax = 'Maximum CTC cannot be negative.'
    if (form.ctcMin !== '' && form.ctcMin != null && form.ctcMax !== '' && form.ctcMax != null && Number(form.ctcMin) > Number(form.ctcMax)) errors.ctcMax = 'Maximum CTC must be at least the minimum.'
    if (form.monthlyStipend !== '' && form.monthlyStipend != null && Number(form.monthlyStipend) < 0) errors.monthlyStipend = 'Monthly stipend cannot be negative.'
    if (form.vacancies !== '' && form.vacancies != null && (!Number.isInteger(Number(form.vacancies)) || Number(form.vacancies) <= 0)) errors.vacancies = 'Vacancies must be a positive whole number.'
    if (form.driveType === 'VIRTUAL') required('meetingUrl', 'Enter the online meeting URL.')
    if (form.meetingUrl && !isHttpUrl(form.meetingUrl)) errors.meetingUrl = 'Enter a valid http:// or https:// meeting URL.'
  }
  if (type === 'application') {
    required('driveId', 'Select a drive.')
    required('studentId', 'Select a saved student.')
    if (!edit && data.applications?.some(row => String(row.driveId) === String(form.driveId) && String(row.studentId) === String(form.studentId))) errors.studentId = 'This student already has an application for this drive.'
  }
  if (type === 'interview') {
    required('applicationId', 'Select an application.')
    required('roundName', 'Enter the round name.')
    required('scheduledAt', 'Select the interview date and time.')
    if (form.scheduledAt && new Date(form.scheduledAt) <= new Date()) errors.scheduledAt = 'Schedule the interview in the future.'
    const application = data.applications?.find(row => String(row.id) === String(form.applicationId))
    const drive = data.drives?.find(row => String(row.id) === String(application?.driveId))
    const scheduled = new Date(form.scheduledAt)
    if (drive && (scheduled < placementDate(drive.driveStartAt) || (drive.driveEndAt && scheduled > placementDate(drive.driveEndAt)))) errors.scheduledAt = 'Schedule the interview within the drive dates.'
    if (data.interviews?.some(row => String(row.id) !== String(form.id) && String(row.applicationId) === String(form.applicationId) && Number(row.roundNumber) === Number(form.roundNumber))) errors.roundNumber = 'This application already has that round number.'
    if (form.interviewMode === 'ONLINE') required('meetingUrl', 'Enter the meeting URL.')
    if (form.meetingUrl && !isHttpUrl(form.meetingUrl)) errors.meetingUrl = 'Enter a valid http:// or https:// meeting URL.'
    if (form.interviewMode === 'OFFLINE') required('venue', 'Enter the venue.')
  }
  if (type === 'offer') {
    required('applicationId', 'Select an application.')
    if (!edit) {
      const targetStatus = String(form.selectionStatus || 'SELECTED').toUpperCase()
      const application = data.applications?.find(row => String(row.id) === String(form.applicationId))
      if (targetStatus === 'SELECTED') {
        if (!String(form.role ?? '').trim()) errors.role = 'Enter the offered job title when marking selected.'
        if (application && !canFinalizeSelection(application, data.interviews || [])) {
          errors.selectionStatus = 'Complete and pass at least one interview round before marking Selected (or mark On Hold / Rejected).'
        }
      }
      if (form.offeredCtc !== '' && form.offeredCtc != null && Number(form.offeredCtc) < 0) errors.offeredCtc = 'Offered CTC cannot be negative.'
      if (form.expectedJoiningDate && new Date(`${form.expectedJoiningDate}T23:59:59`) < new Date().setHours(0, 0, 0, 0)) errors.expectedJoiningDate = 'Expected joining date cannot be in the past.'
    }
  }
  return errors
}
