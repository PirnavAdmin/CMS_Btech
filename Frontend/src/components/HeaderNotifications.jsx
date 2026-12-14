import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, CheckCheck, Megaphone } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { announcementsApi } from '../api/apiEndpoints.js'
import { useAcademic } from '../context/AcademicContext.jsx'
import { getAccessToken } from '../auth/auth.js'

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
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState([])

  const loadNotifications = useCallback(async () => {
    if (!getAccessToken() || !selectedCollegeId) {
      setItems([])
      return
    }
    setLoading(true)
    try {
      const rows = await announcementsApi.list({ collegeId: selectedCollegeId, pageSize: 8 })
      const list = Array.isArray(rows) ? rows : []
      setItems(list.slice(0, 8))
    } catch {
      setItems([])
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

  const unreadCount = items.filter(item => item?.isRead === false || item?.readAt == null && item?.isRead !== true).length

  const handleOpenItem = async (item) => {
    const id = item?.id ?? item?.announcementId
    setOpen(false)
    if (id && item?.isRead !== true) {
      setItems(prev => prev.map(row => ((row?.id ?? row?.announcementId) === id ? { ...row, isRead: true } : row)))
      announcementsApi.markRead(id, { collegeId: selectedCollegeId }).catch(() => {})
    }
    navigate('/meetings-events')
  }

  const handleMarkAllRead = async () => {
    setItems(prev => prev.map(row => ({ ...row, isRead: true })))
    try {
      await announcementsApi.markAllRead({ collegeId: selectedCollegeId })
    } catch {
      /* keep optimistic UI */
    }
  }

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
            {unreadCount > 0 && (
              <button type="button" className="header-notifications__mark-all" onClick={handleMarkAllRead}>
                <CheckCheck size={14} aria-hidden="true" /> Mark all read
              </button>
            )}
          </header>

          <div className="header-notifications__list">
            {loading && items.length === 0 ? (
              <p className="header-notifications__empty">Loading notifications…</p>
            ) : items.length === 0 ? (
              <p className="header-notifications__empty">You&apos;re all caught up — no new announcements.</p>
            ) : (
              items.map(item => {
                const id = item?.id ?? item?.announcementId ?? item?.title
                const unread = item?.isRead === false || (item?.readAt == null && item?.isRead !== true)
                return (
                  <button
                    key={id}
                    type="button"
                    className={`header-notifications__item${unread ? ' is-unread' : ''}`}
                    onClick={() => handleOpenItem(item)}
                  >
                    <span className="header-notifications__icon">
                      <Megaphone size={15} aria-hidden="true" />
                    </span>
                    <span className="header-notifications__body">
                      <strong>{item?.title || item?.subject || 'College Announcement'}</strong>
                      <small>
                        {item?.category || item?.audienceType || 'Announcement'}
                        {(item?.publishedAt || item?.createdAt) ? ` · ${formatTimeAgo(item?.publishedAt || item?.createdAt)}` : ''}
                      </small>
                    </span>
                    {unread && <span className="header-notifications__dot" aria-hidden="true" />}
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
