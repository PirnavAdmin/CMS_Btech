import { useEffect, useState } from 'react'

export default function useFacultyDashboard(service) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    service.getDashboardSnapshot()
      .then(snapshot => { if (active) setResult({ service, attempt, snapshot, error: '' }) })
      .catch(reason => {
        if (active) setResult({ service, attempt, snapshot: null, error: reason instanceof Error ? reason.message : String(reason) })
      })
    return () => { active = false }
  }, [service, attempt])

  const current = result?.service === service && result.attempt === attempt ? result : null
  return { snapshot: current?.snapshot, loading: !current, error: current?.error, retry: () => setAttempt(value => value + 1) }
}
