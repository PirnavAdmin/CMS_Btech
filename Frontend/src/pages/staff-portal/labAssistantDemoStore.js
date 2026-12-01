import { useCallback, useEffect, useState } from 'react'
import { LAB_SAMPLE_DATA } from './labAssistantSampleData.js'

const STORE_KEY = 'cms-lab-assistant-demo-v1'
const CHANGE_EVENT = 'cms-lab-assistant-demo-change'
const clone = value => JSON.parse(JSON.stringify(value))

export function readLabAssistantDemo() {
  try {
    const saved = localStorage.getItem(STORE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (parsed && Array.isArray(parsed.laboratories) && Array.isArray(parsed.equipment)) return parsed
    }
  } catch { /* Use the shipped demonstration records when browser storage is unavailable. */ }
  return { ...clone(LAB_SAMPLE_DATA), stockRequests: [], recentActivity: [] }
}

export function writeLabAssistantDemo(next) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(next)) } catch { /* Keep the current screen usable for this visit. */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }))
  return next
}

export function useLabAssistantDemo() {
  const [data, setData] = useState(readLabAssistantDemo)
  useEffect(() => {
    const sync = event => setData(event.detail || readLabAssistantDemo())
    const storage = event => { if (event.key === STORE_KEY) setData(readLabAssistantDemo()) }
    window.addEventListener(CHANGE_EVENT, sync)
    window.addEventListener('storage', storage)
    return () => { window.removeEventListener(CHANGE_EVENT, sync); window.removeEventListener('storage', storage) }
  }, [])
  const update = useCallback(updater => {
    const current = readLabAssistantDemo()
    const next = typeof updater === 'function' ? updater(current) : updater
    setData(writeLabAssistantDemo(next))
  }, [])
  return { data, update }
}
