import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { FiRefreshCw } from 'react-icons/fi'

const LibrarianRefreshContext = createContext(null)

export function useLibrarianRefreshRegistration(refresh) {
  const context = useContext(LibrarianRefreshContext)
  const register = context?.register
  const action = useCallback(() => {
    const fn = typeof refresh === 'function' ? refresh : refresh?.current
    return fn?.()
  }, [refresh])

  useEffect(() => {
    if (!register || refresh == null) return undefined
    return register(action)
  }, [register, action, refresh])
}

export function LibrarianPageRefreshButton() {
  const context = useContext(LibrarianRefreshContext)
  if (!context?.refresh) return null
  return <button type="button" className="librarian-refresh-button" aria-label="Refresh this screen" title="Refresh this screen" onClick={() => context.refresh()}><FiRefreshCw aria-hidden="true" /><span>Refresh</span></button>
}

export function LibrarianRefreshProvider({ children }) {
  const [refresh, setRefresh] = useState(null)
  const register = useCallback(action => {
    const token = {}
    setRefresh(() => ({ token, action }))
    return () => setRefresh(current => current?.token === token ? null : current)
  }, [])
  const runRefresh = refresh?.action
  return <LibrarianRefreshContext.Provider value={{ register, refresh: runRefresh }}>{children}</LibrarianRefreshContext.Provider>
}
