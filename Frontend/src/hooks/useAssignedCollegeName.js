import { useEffect, useState } from 'react'
import { getAccessToken, getUserCollegeId } from '../auth/auth.js'
import { getCollegeById, unwrapCollegeRecord } from '../auth/collegeApi.js'
import { profileApi } from '../api/apiEndpoints.js'
import { isPortalPreview } from '../auth/portalPreview.js'
import { teachingService } from '../services/portals/teachingService.js'

let collegeNameRequest

function field(record, ...names) {
  const wanted = new Set(names.map(name => name.replace(/[^a-z0-9]/gi, '').toLowerCase()))
  const match = Object.entries(record || {}).find(([key]) => wanted.has(key.replace(/[^a-z0-9]/gi, '').toLowerCase()))
  return match?.[1]
}

function collegeDisplayName(record) {
  const name = field(record, 'collegeName', 'name', 'institutionName')
  return String(name ?? '').trim()
}

function loadCollegeName(sessionKey) {
  if (collegeNameRequest?.sessionKey === sessionKey) return collegeNameRequest.promise

  // The layouts can remount as users navigate between portal modules.
  const entry = { sessionKey, name: '' }
  entry.promise = Promise.resolve().then(() => {
    const authenticatedCollegeId = getUserCollegeId()
    return (async () => {
      if (authenticatedCollegeId) {
        try {
          const identity = await teachingService.getAuthenticatedIdentity()
          const identityCollegeId = String(field(identity, 'collegeId') ?? '')
          if (identityCollegeId === authenticatedCollegeId) entry.name = collegeDisplayName(identity)
        } catch { /* The authenticated profile and college record are fallback sources. */ }
      }
      if (!entry.name) {
        try {
          const profile = await profileApi.getProfile()
          const profileCollegeId = String(field(profile, 'collegeId') ?? '')
          if ((!authenticatedCollegeId || !profileCollegeId || profileCollegeId === authenticatedCollegeId) &&
              collegeDisplayName(profile)) entry.name = collegeDisplayName(profile)
        } catch { /* Continue to the assigned college record when available. */ }
      }
      if (!entry.name && authenticatedCollegeId) {
        try {
          const response = await getCollegeById(encodeURIComponent(authenticatedCollegeId))
          const record = unwrapCollegeRecord(response?.data ?? response)
          const recordId = String(field(record, 'collegeId', 'id') ?? '')
          if (recordId === authenticatedCollegeId) entry.name = collegeDisplayName(record)
        } catch { /* Keep the sidebar usable if college metadata is unavailable. */ }
      }
      if (!entry.name && collegeNameRequest === entry) collegeNameRequest = undefined
      return entry.name
    })()
  }).catch(() => {
      if (collegeNameRequest === entry) collegeNameRequest = undefined
      return ''
  })

  collegeNameRequest = entry
  return entry.promise
}

export default function useAssignedCollegeName(enabled = true) {
  const token = enabled && !isPortalPreview() ? getAccessToken() : null
  const sessionKey = token ? JSON.stringify([token, getUserCollegeId()]) : null
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!sessionKey) return
    let active = true

    loadCollegeName(sessionKey).then(name => {
      if (active) setResult({ sessionKey, name })
    })

    return () => { active = false }
  }, [sessionKey])

  if (!sessionKey) return ''
  if (collegeNameRequest?.sessionKey === sessionKey) return collegeNameRequest.name
  return result?.sessionKey === sessionKey ? result.name : ''
}
