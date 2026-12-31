import { GENERIC_ERROR_MESSAGE } from '../utils/userError.js'
import { EMAIL_LOCAL_PART_PATTERN } from '../utils/emailValidation.js'
import { notifyApiUnavailable } from './apiFailureNotice'

export const demoModules = ['College Management', 'Academic Years', 'Courses', 'Departments', 'Branches', 'Semesters', 'Sections', 'Student Admission', 'Student Profile', 'Student Promotion', 'Attendance', 'Examinations', 'Results']
export const demoRoles = ['College Administrator', 'Principal', 'Director', 'Registrar', 'HOD', 'Faculty', 'IT Administrator', 'Management', 'Other']
export const demoTimes = ['10:00 AM - 11:00 AM', '11:00 AM - 12:00 PM', '2:00 PM - 3:00 PM', '3:00 PM - 4:00 PM', '4:00 PM - 5:00 PM']
export const demoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
export const emptyDemo = { fullName: '', email: '', mobile: '', institution: '', role: '', otherRole: '', city: '', state: '', studentCount: '', interestedModules: [], preferredDate: '', preferredTime: '', message: '', consent: false }
const EMAIL_DOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z]{2,})+$/i
const INSTITUTION_NAME_PATTERN = /^(?=.*\p{L})[\p{L}\p{M} .,&'’()/-]+$/u
export function normalizeDemo(values) {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, key === 'studentCount' ? (value === '' ? null : Number(value)) : key === 'otherRole' && values.role !== 'Other' ? '' : typeof value === 'string' ? value.trim() : value]))
}
export function validateDemo(v) {
  const errors = {}
  const fullName = v.fullName.trim().replace(/\s+/g, ' ')
  if (fullName && !/^\p{L}[\p{L}\p{M} ]*$/u.test(fullName)) {
    errors.fullName = 'Full Name cannot contain special characters or numbers. Use only letters and spaces.'
  } else if (fullName.length < 2) {
    errors.fullName = 'Enter your full name (at least 2 characters).'
  } else if (fullName.length > 50) {
    errors.fullName = 'Full Name must not exceed 50 characters.'
  } else if (/\S{26,}/u.test(fullName) || /(.)\1{3,}/iu.test(fullName)) {
    errors.fullName = 'Please enter a valid full name (avoid long unbroken or repeated characters).'
  }
  const email = v.email.trim()
  const atIndex = email.indexOf('@')
  if (atIndex < 1 || !EMAIL_LOCAL_PART_PATTERN.test(email.slice(0, atIndex)) || !EMAIL_DOMAIN_PATTERN.test(email.slice(atIndex + 1))) {
    errors.email = 'Please enter a valid email address.'
  }
  const mobile = v.mobile.trim()
  if (!/^[6-9]\d{9}$/.test(mobile)) errors.mobile = 'Enter a 10-digit Indian mobile number starting with 6-9.'
  else if (/^(\d)\1{9}$/.test(mobile)) errors.mobile = 'Mobile number cannot have the same digit repeated 10 times.'
  const institution = v.institution.trim()
  if (!institution) errors.institution = 'Enter your organization or college name.'
  else if (!INSTITUTION_NAME_PATTERN.test(institution)) errors.institution = 'Please enter a valid organization or college name.'
  if (!demoRoles.includes(v.role)) errors.role = 'Select your role.'
  if (v.role === 'Other' && !v.otherRole.trim()) errors.otherRole = 'Enter your designation.'
  if (v.studentCount !== '' && (!Number.isInteger(Number(v.studentCount)) || Number(v.studentCount) < 1)) errors.studentCount = 'Enter a positive whole number.'
  if (v.preferredDate && (!/^\d{4}-\d{2}-\d{2}$/.test(v.preferredDate) || v.preferredDate < demoToday())) errors.preferredDate = 'Choose today or a future date.'
  if (!v.consent) errors.consent = 'Please agree to be contacted about your demo.'
  return errors
}
export async function submitDemoRequest(request) {
  if (Object.keys(validateDemo({ ...request, studentCount: request.studentCount ?? '' })).length) throw new Error('Please check your details and try again.')
  const values = normalizeDemo(request)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 30000)
  try {
    const response = await fetch(demoRequestUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'ngrok-skip-browser-warning': 'true' },
      signal: controller.signal,
      body: JSON.stringify({
        fullName: values.fullName,
        email: values.email,
        mobile: values.mobile,
        institutionName: values.institution,
        role: values.role === 'Other' ? values.otherRole : values.role,
        city: values.city || null,
        state: values.state || null,
        numberOfStudents: values.studentCount,
        agreeToContact: values.consent,
      }),
    })
    if (response.status >= 500) { notifyApiUnavailable({ status: response.status }); throw new Error(GENERIC_ERROR_MESSAGE) }
    const text = await response.text()
    let body = null
    try { body = text ? JSON.parse(text) : null } catch { /* Reject unexpected proxy or HTML responses below. */ }
    if (!response.ok || body?.success === false || body?.isSuccess === false) {
      const errors = body?.errors
      const details = errors && typeof errors === 'object' ? Object.values(errors).flat().filter(value => typeof value === 'string').join(' ') : ''
      throw new Error(details || body?.message || body?.detail || body?.title || 'Unable to submit your demo request. Please try again.')
    }
    if (response.status !== 204 && (!body || typeof body !== 'object')) throw new Error('Your request could not be confirmed. Please try again later.')
    const data = body?.data ?? body
    return { success: true, reference: data?.reference || data?.requestId || data?.id }
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The request timed out. Please try again shortly.')
    if (error instanceof TypeError) {
      notifyApiUnavailable()
      throw new Error(GENERIC_ERROR_MESSAGE)
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}
const demoRequestUrl = `${import.meta.env.DEV ? '' : (import.meta.env.VITE_API_BASE_URL || 'https://annotate-buckle-geometric.ngrok-free.dev').trim().replace(/\/+$/, '')}/api/v1/demo-requests`
