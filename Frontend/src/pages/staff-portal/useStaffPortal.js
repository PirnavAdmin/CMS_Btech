import { useCallback, useEffect, useRef, useState } from 'react'
import { facultyDocumentApi, profileApi } from '../../api/apiEndpoints.js'
import {
  addDaysIso,
  broadcastStaffSync,
  fetchStaffPortalSnapshot,
  monthKeyOf,
  performStaffCheckIn,
  performStaffCheckOut,
  registerStaffForEvent,
  submitStaffLeaveRequest,
  subscribeStaffSync,
  todayIso,
  updateStaffContactProfile,
  writeStaffOpsState,
} from './staffRealtimeService.js'

const DEFAULT_POLL_MS = 20000

export default function useStaffPortal({ monthKey: controlledMonthKey, pollIntervalMs = DEFAULT_POLL_MS } = {}) {
  const [monthKey, setMonthKey] = useState(() => controlledMonthKey || monthKeyOf())
  const [snapshot, setSnapshot] = useState(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [now, setNow] = useState(() => new Date())
  const inFlightRef = useRef(false)
  const activeMonth = controlledMonthKey || monthKey

  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    if (silent) setSyncing(true)
    else setLoading(prev => prev && !snapshot)
    try {
      const next = await fetchStaffPortalSnapshot({ monthKey: activeMonth })
      setSnapshot(next)
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sync staff portal data.')
    } finally {
      inFlightRef.current = false
      setLoading(false)
      setSyncing(false)
    }
  }, [activeMonth, snapshot])

  useEffect(() => {
    refresh({ silent: Boolean(snapshot) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMonth])

  // Real-time 1-second clock & active shift elapsed counter
  useEffect(() => {
    const ticker = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(ticker)
  }, [])

  // Real-time background polling + visibility/focus instant resync
  useEffect(() => {
    if (!autoRefresh) return undefined
    const timer = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        refresh({ silent: true })
      }
    }, pollIntervalMs)
    const onFocus = () => refresh({ silent: true })
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh({ silent: true })
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [autoRefresh, pollIntervalMs, refresh])

  // Cross-tab and cross-screen real-time event sync
  useEffect(() => {
    return subscribeStaffSync(() => {
      refresh({ silent: true })
    })
  }, [refresh])

  const mutateOps = useCallback((updater) => {
    if (!snapshot?.identity) return
    const { collegeId, userId } = snapshot.identity
    const nextOps = updater(snapshot.opsState)
    writeStaffOpsState(collegeId, userId, nextOps)
    refresh({ silent: true })
  }, [snapshot, refresh])

  const checkIn = useCallback(async (requestedDate) => {
    await performStaffCheckIn(snapshot, requestedDate)
    await refresh({ silent: true })
  }, [snapshot, refresh])

  const checkOut = useCallback(async () => {
    await performStaffCheckOut(snapshot)
    await refresh({ silent: true })
  }, [snapshot, refresh])

  const applyLeave = useCallback(async (payload) => {
    const res = await submitStaffLeaveRequest(snapshot, payload)
    await refresh({ silent: true })
    return res
  }, [snapshot, refresh])

  const saveProfile = useCallback(async (draft) => {
    const res = await updateStaffContactProfile(snapshot?.identity || {}, draft)
    await refresh({ silent: true })
    return res
  }, [snapshot, refresh])

  const uploadPhoto = useCallback(async (file) => {
    const path = await profileApi.uploadPhoto(file)
    broadcastStaffSync({ type: 'profile-updated' })
    await refresh({ silent: true })
    return path
  }, [refresh])

  const uploadDocument = useCallback(async (file, metadata) => {
    const facultyId = snapshot?.identity?.facultyId
    if (!facultyId) throw new Error('Your account is not linked to a faculty record yet.')
    const doc = await facultyDocumentApi.upload(facultyId, file, metadata)
    broadcastStaffSync({ type: 'documents-updated' })
    await refresh({ silent: true })
    return doc
  }, [snapshot, refresh])

  const deleteDocument = useCallback(async (documentId) => {
    await facultyDocumentApi.remove(documentId)
    broadcastStaffSync({ type: 'documents-updated' })
    await refresh({ silent: true })
  }, [refresh])

  const setDutyStatus = useCallback((dateIso, dutyId, status) => {
    mutateOps(ops => ({
      ...ops,
      dutiesByDate: {
        ...(ops.dutiesByDate || {}),
        [dateIso]: {
          ...(ops.dutiesByDate?.[dateIso] || {}),
          [dutyId]: { status, updatedAt: new Date().toISOString() },
        },
      },
    }))
  }, [mutateOps])

  const addCustomDuty = useCallback((duty) => {
    mutateOps(ops => ({
      ...ops,
      customDuties: [
        ...(ops.customDuties || []),
        { ...duty, id: `custom-${Date.now()}`, createdAt: new Date().toISOString() },
      ],
    }))
  }, [mutateOps])

  const requestDutySwap = useCallback((duty, colleagueName, reason) => {
    mutateOps(ops => ({
      ...ops,
      swapRequests: [
        ...(ops.swapRequests || []).filter(s => s.dutyId !== duty.id),
        {
          id: `swap-${Date.now()}`,
          dutyId: duty.id,
          dutyTitle: duty.title,
          date: duty.date,
          colleagueName: String(colleagueName || '').trim() || 'Available Shift Colleague',
          reason: String(reason || '').trim(),
          status: 'Requested',
          requestedAt: new Date().toISOString(),
        },
      ],
    }))
  }, [mutateOps])

  const addTask = useCallback((task) => {
    const today = todayIso()
    mutateOps(ops => ({
      ...ops,
      tasks: [
        {
          id: `task-${Date.now()}`,
          title: String(task.title || '').trim(),
          desc: String(task.desc || '').trim(),
          by: task.by || snapshot?.identity?.name || 'Self Logged',
          assigned: today,
          due: task.due || addDaysIso(today, 1),
          priority: task.priority || 'Normal',
          status: 'Pending',
        },
        ...(ops.tasks || []),
      ],
    }))
  }, [mutateOps, snapshot])

  const updateTask = useCallback((taskId, patch) => {
    mutateOps(ops => ({
      ...ops,
      tasks: (ops.tasks || []).map(t => (t.id === taskId ? { ...t, ...patch } : t)),
    }))
  }, [mutateOps])

  const markNoticeRead = useCallback((noticeId, read = true) => {
    mutateOps(ops => {
      const set = new Set(ops.readNoticeIds || [])
      if (read) set.add(noticeId)
      else set.delete(noticeId)
      return { ...ops, readNoticeIds: [...set] }
    })
  }, [mutateOps])

  const acknowledgeNotice = useCallback((noticeId) => {
    mutateOps(ops => ({
      ...ops,
      readNoticeIds: [...new Set([...(ops.readNoticeIds || []), noticeId])],
      acknowledgedNoticeIds: [...new Set([...(ops.acknowledgedNoticeIds || []), noticeId])],
    }))
  }, [mutateOps])

  const markAllNoticesRead = useCallback((noticeIds = []) => {
    mutateOps(ops => ({
      ...ops,
      readNoticeIds: [...new Set([...(ops.readNoticeIds || []), ...noticeIds])],
    }))
  }, [mutateOps])

  const addNotice = useCallback((notice) => {
    const id = `notice-${Date.now()}`
    mutateOps(ops => ({
      ...ops,
      notices: [
        {
          id,
          title: String(notice.title || '').trim(),
          dept: notice.dept || snapshot?.identity?.department || 'Operations',
          date: todayIso(),
          category: notice.category || 'Administrative',
          priority: notice.priority || 'Normal',
          pinned: Boolean(notice.pinned),
          summary: String(notice.summary || '').trim(),
          body: String(notice.body || notice.summary || '').trim(),
          file: '',
          source: 'circular',
        },
        ...(ops.notices || []),
      ],
      pinnedNoticeIds: notice.pinned ? [...new Set([...(ops.pinnedNoticeIds || []), id])] : (ops.pinnedNoticeIds || []),
    }))
  }, [mutateOps, snapshot])

  const registerEvent = useCallback(async (eventId) => {
    const res = await registerStaffForEvent(eventId, snapshot?.identity || {})
    await refresh({ silent: true })
    return res
  }, [snapshot, refresh])

  return {
    monthKey: activeMonth,
    setMonthKey,
    snapshot,
    loading,
    syncing,
    error,
    now,
    autoRefresh,
    setAutoRefresh,
    refresh,
    actions: {
      checkIn,
      checkOut,
      applyLeave,
      saveProfile,
      uploadPhoto,
      uploadDocument,
      deleteDocument,
      setDutyStatus,
      addCustomDuty,
      requestDutySwap,
      addTask,
      updateTask,
      markNoticeRead,
      acknowledgeNotice,
      markAllNoticesRead,
      addNotice,
      registerEvent,
    },
  }
}
