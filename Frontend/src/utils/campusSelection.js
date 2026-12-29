export const CAMPUS_SELECTION_EVENT = 'cms:campus-selection-changed'
const STORAGE_KEY = 'pirnav-campus-selection'
const MODE_KEY = 'pirnav-campus-mode'

export const getCampusModeActive = collegeId => {
  try {
    const value = JSON.parse(localStorage.getItem(MODE_KEY) || 'null')
    return value?.collegeId === String(collegeId) && value.active === true
  } catch { return false }
}

export const saveCampusMode = (collegeId, active) => {
  const next = { collegeId: String(collegeId), active: active === true }
  let previous = null
  try { previous = JSON.parse(localStorage.getItem(MODE_KEY) || 'null') } catch { /* ignore malformed old state */ }
  if (previous?.collegeId === next.collegeId && previous?.active === next.active) return
  localStorage.setItem(MODE_KEY, JSON.stringify(next))
  window.dispatchEvent(new CustomEvent(CAMPUS_SELECTION_EVENT, { detail: next }))
}

export const getCampusSelection = collegeId => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    return stored?.collegeId === String(collegeId) ? String(stored.campusId || '') : ''
  } catch {
    return ''
  }
}

export const saveCampusSelection = (collegeId, campusId) => {
  const selection = { collegeId: String(collegeId), campusId: String(campusId) }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(selection))
  window.dispatchEvent(new CustomEvent(CAMPUS_SELECTION_EVENT, { detail: selection }))
}
