import { useEffect, useState } from 'react'
import { profileApi } from '../api/apiEndpoints.js'

export default function useAssignedCollegeName() {
  const [collegeName, setCollegeName] = useState('')

  useEffect(() => {
    let active = true

    profileApi.getProfile()
      .then(profile => {
        if (active) {
          setCollegeName(
            profile?.assignedOrganization?.collegeName?.trim() ||
            profile?.collegeName?.trim() ||
            ''
          )
        }
      })
      .catch(() => {
        if (active) setCollegeName('')
      })

    return () => {
      active = false
    }
  }, [])

  return collegeName
}
