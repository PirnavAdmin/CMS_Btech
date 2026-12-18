import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bell, CheckCheck, Clock, Megaphone } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { announcementsApi, studentModuleNotificationsApi } from '../api/apiEndpoints.js'
import { useAcademic } from '../context/AcademicContext.jsx'
import { accessTokenRole, decodeAccessClaims, getAccessToken } from '../auth/auth.js'

const HISTORY_LIMIT = 10

const idOf = (item) => String(item?.id ?? item?.announcementId ?? item?.title ?? '')

const isItemUnread = (item) =>
  item?.isRead === false || (item?.readAt == null && item?.isRead !== true)

const historyStorageKey = (collegeId) => {
  const claims = decodeAccessClaims(getAccessToken()) || {}
  const userKey = claims?.sub ?? claims?.userId ?? claims?.email ?? 'anon'
  return `pirnav_notif_history:${userKey}:${collegeId || 'default'}`
}

const readStoredHistory = (collegeId) => {
  try {
    const raw = localStorage.getItem(historyStorageKey(collegeId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.slice(0, HISTORY_LIMIT) : []
  } catch {
    return []
  }
}

const writeStoredHistory = (collegeId, list) => {
  try {
    localStorage.setItem(historyStorageKey(collegeId), JSON.stringify(list.slice(0, HISTORY_LIMIT)))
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

export default function HeaderNotifications() {
  const { selectedCollegeId } = useAcademic()
  const navigate = useNavigate()
  const rootRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('unread') // 'unread' | 'history'
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [unreadItems, setUnreadItems] = useState([])
  const [historyItems, setHistoryItems] = useState(() => readStoredHistory(selectedCollegeId))

  useEffect(() => {
    setHistoryItems(readStoredHistory(selectedCollegeId))
  }, [selectedCollegeId])

  const loadNotifications = useCallback(async () => {
    if (!getAccessToken() || !selectedCollegeId) {
      setUnreadItems([])
      setLoadError('')
      return
    }
    setLoading(true)
    setLoadError('')
    try {
      const rows = accessTokenRole(getAccessToken()) === 'student'
        ? await studentModuleNotificationsApi.list()
        : await announcementsApi.list({ collegeId: selectedCollegeId, pageSize: 25 })
      const list = Array.isArray(rows) ? rows : []
      const storedHistory = readStoredHistory(selectedCollegeId)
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
        writeStoredHistory(selectedCollegeId, merged)
      }
    } catch (error) {
      setLoadError(error?.message || 'Announcements could not be loaded. Please retry.')
    } finally {
      setLoading(false)
    }
  }, [selectedCollegeId])

  useEffect(() => {
    loadNotifications()
  }, [loadNotifications])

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

  const markSingleAsRead = (item) => {
    const key = idOf(item)
    const id = item?.id ?? item?.announcementId
    setUnreadItems(prev => prev.filter(row => idOf(row) !== key))
    setHistoryItems(prev => {
      const next = appendFifoHistory(prev, item)
      writeStoredHistory(selectedCollegeId, next)
      return next
    })
    if (id) {
      const task = accessTokenRole(getAccessToken()) === 'student'
        ? studentModuleNotificationsApi.setRead(id)
        : announcementsApi.markRead(id, { collegeId: selectedCollegeId })
      task.catch(() => {})
    }
  }

  const handleOpenItem = (item, fromHistory = false) => {
    setOpen(false)
    if (!fromHistory) markSingleAsRead(item)
    navigate(item?.targetRoute || '/meetings-events')
  }

  const handleMarkAllRead = async () => {
    if (unreadItems.length === 0) return
    const toMove = [...unreadItems]
    setUnreadItems([])
    setHistoryItems(prev => {
      const next = appendFifoHistory(prev, toMove.reverse())
      writeStoredHistory(selectedCollegeId, next)
      return next
    })
    try {
      if (accessTokenRole(getAccessToken()) === 'student') await studentModuleNotificationsApi.markAllRead()
      else await announcementsApi.markAllRead({ collegeId: selectedCollegeId })
    } catch {
      /* keep optimistic FIFO state */
    }
  }

  const visibleItems = useMemo(
    () => (activeTab === 'history' ? historyItems : unreadItems),
    [activeTab, historyItems, unreadItems],
  )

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
              <span>{unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}</span>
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
              History <span>{historyItems.length}/{HISTORY_LIMIT}</span>
            </button>
          </div>

          <div className="header-notifications__list">
            {loadError && <p className="header-notifications__empty" role="alert">{loadError} <button type="button" onClick={() => void loadNotifications()}>Retry</button></p>}
            {loading && visibleItems.length === 0 ? (
              <p className="header-notifications__empty">Loading notifications…</p>
            ) : loadError ? null : visibleItems.length === 0 ? (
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

          <footer className="header-notifications__footer">
            <button type="button" onClick={() => { setOpen(false); navigate('/meetings-events') }}>
              View all announcements
            </button>
          </footer>
        </div>
      )}
    </div>
  )
}
