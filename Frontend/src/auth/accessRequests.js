import { authAccessApi } from '../api/apiEndpoints.js'
import { getAccessToken, getSessionRevision } from './auth.js'
import { validateEffectiveAccess } from './collegeAuthorization.js'

// Share only in-flight reads. Completed permissions are not cached indefinitely
// across role changes, retries, accounts or colleges.
const pending = new Map()
export function requestEffectiveAccess(collegeId) {
  const revision = getSessionRevision()
  const key = `${revision}:${getAccessToken() || ''}:${collegeId || ''}`
  if (!pending.has(key)) {
    const request = authAccessApi.get(collegeId || undefined).then(access => {
      if (revision !== getSessionRevision()) throw new DOMException('The signed-in account changed.', 'AbortError')
      return validateEffectiveAccess(access, collegeId)
    })
    pending.set(key, request)
    request.finally(() => { if (pending.get(key) === request) pending.delete(key) }).catch(() => {})
  }
  return pending.get(key)
}
