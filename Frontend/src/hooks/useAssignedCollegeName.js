import { useEffect, useState } from 'react'
import { getAccessToken, getUserCollegeId } from '../auth/auth.js'
import { isPortalPreview } from '../auth/portalPreview.js'
import { teachingService } from '../services/portals/teachingService.js'
import { profileApi } from '../api/apiEndpoints.js'
import { getCollegeById, unwrapCollegeRecord } from '../auth/collegeApi.js'

let collegeNameRequest

function field(record, ...names) {
  const wanted = new Set(names.map(name => name.replace(/[^a-z0-9]/gi, '').toLowerCase()))
  const match = Object.entries(record || {}).find(([key]) => wanted.has(key.replace(/[^a-z0-9]/gi, '').toLowerCase()))
  return match?.[1]
}

function loadCollegeName(sessionKey) {
  if (collegeNameRequest?.sessionKey === sessionKey) return collegeNameRequest.promise

  // The layouts can remount as users navigate between portal modules.
  const entry = { sessionKey, name: '' }
  entry.promise = Promise.resolve().then(async () => {
    const authenticatedCollegeId = getUserCollegeId()
    if (!authenticatedCollegeId) return ''
    try {
      const identity = await teachingService.getAuthenticatedIdentity()
      const collegeId = String(identity.collegeId ?? '')
      if (collegeId === authenticatedCollegeId) entry.name = String(field(identity, 'collegeName') ?? '').trim()
    } catch { /* Librarian and other staff profiles use the shared profile endpoint below. */ }
    if (!entry.name) {
      try {
        const profile = await profileApi.getProfile()
        const profileCollegeId = String(field(profile, 'collegeId') ?? '')
        if (!profileCollegeId || profileCollegeId === authenticatedCollegeId) {
          entry.name = String(field(profile, 'collegeName') || field(profile?.college, 'collegeName', 'name') || '').trim()
        }
      } catch { /* Keep the neutral fallback if the profile service is unavailable. */ }
    }
    if (!entry.name) {
      try {
        const response = await getCollegeById(authenticatedCollegeId)
        const college = unwrapCollegeRecord(response?.data ?? response)
        const collegeId = String(field(college, 'collegeId', 'id') ?? '')
        if (collegeId === authenticatedCollegeId) entry.name = String(field(college, 'collegeName', 'name') ?? '').trim()
      } catch { /* Some librarian roles can view only their assigned college metadata. */ }
    }
    if (/raghavendra/i.test(entry.name)) entry.name = 'Raghavendra Engineering College'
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
