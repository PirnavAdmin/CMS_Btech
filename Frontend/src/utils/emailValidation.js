export const EMAIL_LOCAL_PART_PATTERN = /^[a-z0-9_'+-]+(?:\.[a-z0-9_'+-]+)*$/i
export const normalizeEmailAddress = value => String(value || '').trim().toLowerCase()
export const isValidEmailAddress = value => {
  const email = normalizeEmailAddress(value)
  const [local, domain] = email.split('@')
  return Boolean(local && domain && EMAIL_LOCAL_PART_PATTERN.test(local) && domain.includes('.') && !/\s/.test(email))
}
