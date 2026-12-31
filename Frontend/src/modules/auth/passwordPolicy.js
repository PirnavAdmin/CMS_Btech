const RULES = [
  { key: 'length', label: 'At least 8 characters', test: value => value.length >= 8 },
  { key: 'upper', label: 'At least one uppercase letter', test: value => /[A-Z]/.test(value) },
  { key: 'lower', label: 'At least one lowercase letter', test: value => /[a-z]/.test(value) },
  { key: 'number', label: 'At least one number', test: value => /\d/.test(value) },
  { key: 'special', label: 'At least one special character', test: value => /[^A-Za-z0-9]/.test(value) },
]

export const passwordRequirementResults = (password = '') =>
  RULES.map(rule => ({ ...rule, satisfied: rule.test(String(password)) }))

export const passwordStrength = (password = '') => {
  const count = passwordRequirementResults(password).filter(rule => rule.satisfied).length
  if (count <= 2) return 'Weak'
  if (count < RULES.length) return 'Medium'
  return 'Strong'
}

export const validateStrongPassword = (password = '') => {
  const failed = passwordRequirementResults(password).find(rule => !rule.satisfied)
  return failed ? failed.label : ''
}

