const EMAIL_PATTERN = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+$/
const INDIAN_MOBILE_PATTERN = /^[6-9]\d{9}$/
const REPEATED_DIGITS_PATTERN = /^(\d)\1+$/
const EMPLOYEE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]{1,31}$/

export function validateLogin(values) {
  const identifier = String(values.identifier || '').trim()
  let identifierError = ''
  if (!identifier) identifierError = 'Please enter your registered mobile number, email ID or student ID.'
  else if (/^\d+$/.test(identifier) && (!INDIAN_MOBILE_PATTERN.test(identifier) || REPEATED_DIGITS_PATTERN.test(identifier))) identifierError = 'Please enter a valid 10-digit Indian mobile number.'
  else if (identifier.includes('@') && !EMAIL_PATTERN.test(identifier)) identifierError = 'Please enter a valid email address.'
  else if (!EMAIL_PATTERN.test(identifier) && !INDIAN_MOBILE_PATTERN.test(identifier) && !EMPLOYEE_ID_PATTERN.test(identifier)) {
    identifierError = 'Enter a valid email address, 10-digit mobile number or student ID.'
  }

  return {
    identifier: identifierError,
    // Login must accept existing credentials; the backend owns password
    // verification and may contain accounts created under older policies.
    password: String(values.password || '').trim().length === 0 ? 'Password is required.' : '',
  }
}
