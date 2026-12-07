import { useEffect, useState } from 'react'

export function usePortalData(service, snapshotMethod = 'getSnapshot') {
  const [data, setData] = useState(null), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true)
  const refresh = async () => {
    setLoading(true)
    try {
      const next = await service[snapshotMethod]()
      setData(next)
      setError('')
      return next
    } catch (reason) {
      setError(reason.message)
      throw reason
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { let active = true; setLoading(true); service[snapshotMethod]().then(next => { if (active) { setData(next); setError('') } }).catch(reason => { if (active) setError(reason.message) }).finally(() => { if (active) setLoading(false) }); return () => { active = false } }, [service, snapshotMethod])
  const act = async (action, message) => {
    if (busy) return false
    setBusy(true); setError(''); setNotice('')
    try { await action(); await refresh(); setNotice(message); return true }
    catch (reason) { setError(reason.message); return false }
    finally { setBusy(false) }
  }
  return { data, error, notice, busy, loading, act, refresh }
}
