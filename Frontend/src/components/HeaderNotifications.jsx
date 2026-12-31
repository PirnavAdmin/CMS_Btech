import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bell, CheckCheck, Clock, Megaphone } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { announcementsApi, studentModuleNotificationsApi } from '../api/apiEndpoints.js'
import { useOptionalAcademic } from '../context/AcademicContext.jsx'
import { accessTokenRole, decodeAccessClaims, getAccessToken, getAuthStorage, getUserCollegeId } from '../auth/auth.js'
import { loadPlatformNotifications } from '../pages/platform/platformNotifications.js'

const HISTORY_LIMIT = 10
const PLATFORM_POLL_MS = 60_000

const idOf = (item) => String(item?.id ?? item?.announcementId ?? item?.title ?? '')

const isItemUnread = (item) =>
  item?.isRead === false || (item?.readAt == null && item?.isRead !== true)

const historyStorageKey = (scope, platformUserId) => {
  const claims = decodeAccessClaims(getAccessToken()) || {}
  const userKey = platformUserId || claims?.sub || claims?.userId || claims?.email ||
    (scope === 'platform' ? getAuthStorage()?.getItem('btech-user-id') : '') || 'anon'
  return `pirnav_notif_history:${userKey}:${scope || 'default'}`
}

const readStoredList = (key) => {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const writeStoredList = (key, list) => {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch { /* ignore storage quota */ }
}

/**
 * FIFO eviction: keeps at most HISTORY_LIMIT (10) read notifications,
 * dropping the oldest read entry when the 11th arrives.
 */
const appendFifoHistory = (existing, newlyRead) => {
  const incoming = Array.isArray(newlyRead) ? newlyRead : [newlyRead]
  let queue = [...existing]
  for (const item of incoming) {
    const key = idOf(item)
    if (!key) continue
    const entry = {
      ...item,
      isRead: true,
      readAt: item.readAt || new Date().toISOString(),
    }
    queue = [entry, ...queue.filter(row => idOf(row) !== key)]
  }
  return queue.slice(0, HISTORY_LIMIT)
}

const formatTimeAgo = (raw) => {
  if (!raw) return ''
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return ''
  const mins = Math.floor((Date.now() - date.getTime()) / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export default function HeaderNotifications({ platformMode = false, platformUserId, showDemoAlerts = false, renewalPath = '' }) {
  const academic = useOptionalAcademic()
  const selectedCollegeId = academic?.selectedCollegeId || getUserCollegeId() || ''
  const navigate = useNavigate()
  const rootRef = useRef(null)
  const currentLoad = useRef(null)
  const platformReadIds = useRef(new Set())
  const collegeId = platformMode ? null : selectedCollegeId
  const historyKey = historyStorageKey(platformMode ? 'platform' : collegeId, platformUserId)
  const platformReadKey = `${historyKey}:read`
  const [open, setOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('unread') // 'unread' | 'history'
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [unreadItems, setUnreadItems] = useState([])
  const [historyItems, setHistoryItems] = useState(() => readStoredList(historyKey).slice(0, HISTORY_LIMIT))

  const loadNotifications = useCallback(async () => {
    if (currentLoad.current || !getAccessToken() || (!platformMode && !collegeId)) return
    const load = {}
    currentLoad.current = load
    setLoading(true)
    setLoadError('')
    try {
      if (platformMode) {
        const { items, failed } = await loadPlatformNotifications({ showDemoAlerts, showRenewalAlerts: Boolean(renewalPath) })
        if (currentLoad.current !== load) return
        const activeIds = new Set(items.map(idOf))
        const failedSource = key => typeof key === 'string' && failed.some(source => key.startsWith(source.prefix))
        // Keep read markers for active alerts even after they leave the ten-item history.
        const storedReadIds = readStoredList(platformReadKey)
        const readIds = new Set([...storedReadIds, ...platformReadIds.current].filter(key =>
          activeIds.has(key) || failedSource(key),
        ))
        platformReadIds.current = readIds
        if (readIds.size !== storedReadIds.length || storedReadIds.some(key => !readIds.has(key))) {
          writeStoredList(platformReadKey, [...readIds])
        }
        setUnreadItems(previous => [
          ...items.filter(item => !readIds.has(idOf(item))),
          ...previous.filter(item => failedSource(idOf(item)) && !readIds.has(idOf(item))),
        ])
        if (failed.length) setLoadError(`Could not load ${failed.map(source => source.label).join(' and ')}.`)
        return
      }

      const rows = accessTokenRole(getAccessToken()) === 'student'
        ? await studentModuleNotificationsApi.list()
        : await announcementsApi.list({ collegeId, pageSize: 25 })
      if (currentLoad.current !== load) return
      const list = Array.isArray(rows) ? rows : []
      const storedHistory = readStoredList(historyKey).slice(0, HISTORY_LIMIT)
      const historyIds = new Set(storedHistory.map(idOf))

      const nextUnread = []
      const backendRead = []
      for (const row of list) {
        const key = idOf(row)
        if (isItemUnread(row) && !historyIds.has(key)) {
          nextUnread.push(row)
        } else if (!isItemUnread(row) && !historyIds.has(key)) {
          backendRead.push(row)
        }
      }

      setUnreadItems(nextUnread)
      setLoadError('')
      if (backendRead.length > 0 && storedHistory.length < HISTORY_LIMIT) {
        const merged = appendFifoHistory(storedHistory, backendRead.reverse())
        setHistoryItems(merged)
        writeStoredList(historyKey, merged)
      }
    } catch (error) {
      if (currentLoad.current === load) setLoadError(error?.message || 'Notifications could not be loaded. Please retry.')
    } finally {
      if (currentLoad.current === load) {
        currentLoad.current = null
        setLoading(false)
      }
    }
  }, [collegeId, historyKey, platformMode, platformReadKey, renewalPath, showDemoAlerts])

  useEffect(() => {
    setHistoryItems(readStoredList(historyKey).slice(0, HISTORY_LIMIT))
    setUnreadItems([])
    setLoadError('')
    setLoading(false)
    platformReadIds.current = new Set()
    void loadNotifications()
    const shouldPoll = !platformMode || showDemoAlerts || renewalPath
    const timer = shouldPoll ? window.setInterval(() => {
      if (!document.hidden) void loadNotifications()
    }, PLATFORM_POLL_MS) : null
    const refreshOnReturn = () => {
      if (!document.hidden) void loadNotifications()
    }
    document.addEventListener('visibilitychange', refreshOnReturn)
    return () => {
      currentLoad.current = null
      if (timer !== null) window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshOnReturn)
    }
  }, [historyKey, loadNotifications, platformMode, renewalPath, showDemoAlerts])

  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false)
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const unreadCount = unreadItems.length

  const saveReadNotifications = (items) => {
    if (platformMode) {
      const ids = new Set([...readStoredList(platformReadKey), ...platformReadIds.current, ...items.map(idOf)])
      platformReadIds.current = ids
      writeStoredList(platformReadKey, [...ids])
    }
    setHistoryItems(prev => {
      const next = appendFifoHistory(prev, items)
      writeStoredList(historyKey, next)
      return next
    })
  }

  const markSingleAsRead = (item) => {
    const key = idOf(item)
    const id = item?.id ?? item?.announcementId
    setUnreadItems(prev => prev.filter(row => idOf(row) !== key))
    saveReadNotifications([item])
    if (!platformMode && id) {
      const task = accessTokenRole(getAccessToken()) === 'student'
        ? studentModuleNotificationsApi.setRead(id)
        : announcementsApi.markRead(id, { collegeId })
      task.catch(() => {})
    }
  }

  const handleOpenItem = (item, fromHistory = false) => {
    const destination = platformMode
      ? idOf(item).startsWith('demo:') ? '/demo-requests' : renewalPath
      : item?.targetRoute || '/meetings-events'
    setOpen(false)
    if (!fromHistory) markSingleAsRead(item)
    if (destination) navigate(destination)
  }

  const handleMarkAllRead = async () => {
    if (unreadItems.length === 0) return
    const toMove = [...unreadItems].reverse()
    setUnreadItems([])
    saveReadNotifications(toMove)
    if (platformMode) return
    try {
      if (accessTokenRole(getAccessToken()) === 'student') await studentModuleNotificationsApi.markAllRead()
      else await announcementsApi.markAllRead({ collegeId })
    } catch {
      /* keep optimistic FIFO state */
    }
  }

  const visibleHistory = useMemo(() => platformMode ? historyItems.filter(item =>
    (showDemoAlerts && idOf(item).startsWith('demo:')) || (renewalPath && idOf(item).startsWith('renewal:')),
  ) : historyItems, [historyItems, platformMode, renewalPath, showDemoAlerts])
  const visibleItems = activeTab === 'history' ? visibleHistory : unreadItems

  return (
    <div className="header-notifications" ref={rootRef}>
      <button
        type="button"
        className="header-notifications__trigger"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        title="Notifications & Announcements"
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) loadNotifications()
        }}
      >
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="header-notifications__badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="header-notifications__panel" role="dialog" aria-label="Notifications">
          <header className="header-notifications__header">
            <div>
              <strong>Notifications</strong>
              <span>{unreadCount > 0 ? `${unreadCount} unread` : loading ? 'Checking for updates' : loadError ? 'Updates unavailable' : 'All caught up'}</span>
            </div>
            {activeTab === 'unread' && unreadCount > 0 && (
              <button type="button" className="header-notifications__mark-all" onClick={handleMarkAllRead}>
                <CheckCheck size={14} aria-hidden="true" /> Mark all read
              </button>
            )}
          </header>

          <div className="header-notifications__tabs" role="tablist" aria-label="Notification filter">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'unread'}
              className={activeTab === 'unread' ? 'is-active' : ''}
              onClick={() => setActiveTab('unread')}
            >
              Unread <span>{unreadCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              className={activeTab === 'history' ? 'is-active' : ''}
              onClick={() => setActiveTab('history')}
            >
              History <span>{visibleHistory.length}/{HISTORY_LIMIT}</span>
            </button>
          </div>

          <div className="header-notifications__list">
            {loadError && <p className="header-notifications__empty" role="alert">{loadError} <button type="button" onClick={() => void loadNotifications()}>Retry</button></p>}
            {loading && visibleItems.length === 0 ? (
              <p className="header-notifications__empty">Loading notifications…</p>
            ) : visibleItems.length === 0 ? !loadError && (
              <p className="header-notifications__empty">
                {activeTab === 'history'
                  ? 'No read notifications yet. Last 10 read items will appear here.'
                  : "You're all caught up — no unread notifications."}
              </p>
            ) : (
              visibleItems.map(item => {
                const key = idOf(item)
                const isHistory = activeTab === 'history'
                const stamp = isHistory ? (item?.readAt || item?.publishedAt || item?.createdAt) : (item?.publishedAt || item?.createdAt)
                return (
                  <button
                    key={key}
                    type="button"
                    className={`header-notifications__item${isHistory ? ' is-history' : ' is-unread'}`}
                    onClick={() => handleOpenItem(item, isHistory)}
                  >
                    <span className="header-notifications__icon">
                      {isHistory ? <Clock size={15} aria-hidden="true" /> : <Megaphone size={15} aria-hidden="true" />}
                    </span>
                    <span className="header-notifications__body">
                      <strong>{item?.title || item?.subject || 'College Announcement'}</strong>
                      <small>
                        {item?.category || item?.audienceType || 'Announcement'}
                        {stamp ? ` · ${isHistory ? 'Read ' : ''}${formatTimeAgo(stamp)}` : ''}
                      </small>
                    </span>
                    {!isHistory && <span className="header-notifications__dot" aria-hidden="true" />}
                  </button>
                )
              })
            )}
          </div>

          {!platformMode && <footer className="header-notifications__footer">
            <button type="button" onClick={() => { setOpen(false); navigate('/meetings-events') }}>
              View all announcements
            </button>
          </footer>}
        </div>
      )}
    </div>
  )
}
