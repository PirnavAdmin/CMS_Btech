import { useEffect } from 'react'
export default function useLiveModuleSync({ eventName, onUpdate, intervalMs = 0 } = {}) {
  useEffect(() => {
    if (!intervalMs || typeof onUpdate !== 'function') return undefined
    const id = window.setInterval(onUpdate, intervalMs)
    return () => window.clearInterval(id)
  }, [eventName, intervalMs, onUpdate])
}
