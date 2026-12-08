import { useEffect, useState } from 'react'
import { getAccessToken, getUserCollegeId } from '../auth/auth.js'
import { isPortalPreview } from '../auth/portalPreview.js'
import { profileApi } from '../api/apiEndpoints.js'

let collegeNameRequest

function loadCollegeName(sessionKey, authenticatedCollegeId) {
  if (collegeNameRequest?.sessionKey === sessionKey) return collegeNameRequest.promise

  // The layouts can remount as users navigate between portal modules.
  const entry = { sessionKey, name: '' }
  entry.promise = profileApi.getProfile().then(profile => {
    const profileCollegeId = String(profile?.collegeId ?? '').trim()
    if (!authenticatedCollegeId || !profileCollegeId || profileCollegeId === authenticatedCollegeId) {
      entry.name = String(profile?.collegeName ?? '').trim()
    }
    if (!entry.name && collegeNameRequest === entry) collegeNameRequest = undefined
    return entry.name
  }).catch(() => {
      if (collegeNameRequest === entry) collegeNameRequest = undefined
      return ''
  })

  collegeNameRequest = entry
  return entry.promise
}

export default function useAssignedCollegeName(enabled = true) {
  const token = enabled && !isPortalPreview() ? getAccessToken() : null
  const collegeId = token ? String(getUserCollegeId() ?? '').trim() : ''
  const sessionKey = token ? JSON.stringify([token, collegeId]) : null
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!sessionKey) return
    let active = true

    loadCollegeName(sessionKey, collegeId).then(name => {
      if (active) setResult({ sessionKey, name })
    })

    return () => { active = false }
  }, [sessionKey, collegeId])

  if (!sessionKey) return ''
  if (collegeNameRequest?.sessionKey === sessionKey) return collegeNameRequest.name
  return result?.sessionKey === sessionKey ? result.name : ''
}
