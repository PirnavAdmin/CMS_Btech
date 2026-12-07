import { useEffect, useState } from 'react'
import { getAccessToken, getUserCollegeId } from '../auth/auth.js'
import { isPortalPreview } from '../auth/portalPreview.js'
import { teachingService } from '../services/portals/teachingService.js'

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
  entry.promise = Promise.resolve().then(() => {
    const authenticatedCollegeId = getUserCollegeId()
    if (!authenticatedCollegeId) return ''
    return teachingService.getAuthenticatedIdentity().then(identity => {
      const collegeId = String(identity.collegeId)
      if (collegeId !== authenticatedCollegeId) throw new Error('Faculty identity college does not match the authenticated college.')
      const recordId = String(field(identity, 'collegeId') ?? '')
      const name = String(field(identity, 'collegeName') ?? '').trim()
      if (recordId === authenticatedCollegeId) entry.name = name
      if (!entry.name && collegeNameRequest === entry) collegeNameRequest = undefined
      return entry.name
    })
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
