import { API_BASE_URL, profileApi } from '../../api/apiEndpoints.js'
import { getAccessToken, getAuthStorage, getUserCollegeId, getUserRole, getUserRoleDisplayName } from '../../auth/auth.js'
import { createTeachingService } from './teachingContract.js'
import { createTeachingTransport } from './teachingTransport.js'

const isHodAccount = () => {
  const storage = getAuthStorage()
  const label = `${storage?.getItem('btech-user-designation') || ''} ${storage?.getItem('btech-user-assigned-role') || ''} ${getUserRoleDisplayName() || ''}`
  return /\bHOD\b|head\s+of\s+department|department\s+head/i.test(label)
}

const request = createTeachingTransport({
  fetchResponse: (...args) => fetch(...args),
  baseUrl: API_BASE_URL,
  getToken: getAccessToken,
  authorize: () => {
    const role = getUserRole()
    if (role !== 'faculty' && !(role === 'staff' && isHodAccount())) {
      throw new Error('This workspace is available to faculty accounts only.')
    }
  },
  report: details => { if (import.meta.env.DEV) console.warn('Faculty data request unavailable', details) },
})
export const teachingService = createTeachingService({ request, getProfile: () => profileApi.getProfile(), collegeId: getUserCollegeId, getIdentity: () => getAuthStorage()?.getItem('btech-user-id') || '' })
