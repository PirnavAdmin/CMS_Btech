export const COLLEGE_BRANDING_EVENT = 'college-branding-changed'

const STORAGE_PREFIX = 'pirnav_college_branding:'

export const BRANDING_DEFAULTS = Object.freeze({
  logoDataUrl: '',
  logoSize: 38,
  firstLineText: '',
  firstLineColor: '#111827',
  firstLineSize: 14,
  firstLineWeight: '700',
  firstLineAlign: 'left',
  secondLineText: 'College Administration',
  secondLineColor: '#4b5563',
  secondLineSize: 11,
  secondLineWeight: '500',
  secondLineAlign: 'left',
  taglineText: '',
  taglineColor: '#6b7280',
  taglineSize: 10,
  taglineWeight: '600',
  taglineAlign: 'left',
})

function keyFor(collegeId) {
  return `${STORAGE_PREFIX}${collegeId || 'default'}`
}

function clamp(value, min, max, fallback) {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function validHex(value, fallback) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim() : fallback
}

function validWeight(value, fallback) {
  const s = String(value ?? '')
  return ['400', '500', '600', '700', '800'].includes(s) ? s : fallback
}

function validAlign(value, fallback) {
  return ['left', 'center', 'right'].includes(value) ? value : fallback
}

export function normalizeBranding(raw = {}, defaultCollegeName = '') {
  const fallbackFirst = (defaultCollegeName || '').trim()
  return {
    logoDataUrl: typeof raw.logoDataUrl === 'string' ? raw.logoDataUrl : '',
    logoSize: clamp(raw.logoSize, 28, 56, BRANDING_DEFAULTS.logoSize),
    firstLineText: typeof raw.firstLineText === 'string' && raw.firstLineText.trim()
      ? raw.firstLineText
      : fallbackFirst,
    firstLineColor: validHex(raw.firstLineColor, BRANDING_DEFAULTS.firstLineColor),
    firstLineSize: clamp(raw.firstLineSize, 11, 22, BRANDING_DEFAULTS.firstLineSize),
    firstLineWeight: validWeight(raw.firstLineWeight, BRANDING_DEFAULTS.firstLineWeight),
    firstLineAlign: validAlign(raw.firstLineAlign, BRANDING_DEFAULTS.firstLineAlign),
    secondLineText: typeof raw.secondLineText === 'string'
      ? raw.secondLineText
      : BRANDING_DEFAULTS.secondLineText,
    secondLineColor: validHex(raw.secondLineColor, BRANDING_DEFAULTS.secondLineColor),
    secondLineSize: clamp(raw.secondLineSize, 9, 16, BRANDING_DEFAULTS.secondLineSize),
    secondLineWeight: validWeight(raw.secondLineWeight, BRANDING_DEFAULTS.secondLineWeight),
    secondLineAlign: validAlign(raw.secondLineAlign, BRANDING_DEFAULTS.secondLineAlign),
    taglineText: typeof raw.taglineText === 'string' ? raw.taglineText : '',
    taglineColor: validHex(raw.taglineColor, BRANDING_DEFAULTS.taglineColor),
    taglineSize: clamp(raw.taglineSize, 8, 14, BRANDING_DEFAULTS.taglineSize),
    taglineWeight: validWeight(raw.taglineWeight, BRANDING_DEFAULTS.taglineWeight),
    taglineAlign: validAlign(raw.taglineAlign, BRANDING_DEFAULTS.taglineAlign),
  }
}

export function readCollegeBranding(collegeId, defaultCollegeName = '') {
  try {
    const raw = localStorage.getItem(keyFor(collegeId))
    if (!raw) return normalizeBranding({}, defaultCollegeName)
    return normalizeBranding(JSON.parse(raw), defaultCollegeName)
  } catch {
    return normalizeBranding({}, defaultCollegeName)
  }
}

export function saveCollegeBranding(collegeId, branding, defaultCollegeName = '') {
  const normalized = normalizeBranding(branding, defaultCollegeName)
  try {
    localStorage.setItem(keyFor(collegeId), JSON.stringify(normalized))
    window.dispatchEvent(new CustomEvent(COLLEGE_BRANDING_EVENT, { detail: { collegeId, branding: normalized } }))
  } catch {
    // Ignore storage quota errors
  }
  return normalized
}

export function resetCollegeBranding(collegeId, defaultCollegeName = '') {
  try {
    localStorage.removeItem(keyFor(collegeId))
    const defaults = normalizeBranding({}, defaultCollegeName)
    window.dispatchEvent(new CustomEvent(COLLEGE_BRANDING_EVENT, { detail: { collegeId, branding: defaults } }))
    return defaults
  } catch {
    return normalizeBranding({}, defaultCollegeName)
  }
}
