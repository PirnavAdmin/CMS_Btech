import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiBell } from 'react-icons/fi'
import { ANNOUNCEMENT_READ_CHANGED, announcementsApi, studentNotificationsApi } from '../../api/apiEndpoints.js'
import './StudentNotificationBell.css'

const PAGE_SIZE = 10
const views = { all: 'All', unread: 'Unread', read: 'Read' }
const emptyFeed = { items: [], total: 0, unreadCount: 0 }

export default function StudentNotificationBell({ collegeId }) {
  const panelId = useId()
  const root = useRef(null)
  const trigger = useRef(null)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState('all')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [feed, setFeed] = useState(emptyFeed)
  const [loadError, setLoadError] = useState('')
  const [loadedView, setLoadedView] = useState('')
  const [actionError, setActionError] = useState('')
  const [pending, setPending] = useState(false)
  const feedKey = open ? `${view}:${page}` : 'count'

  useEffect(() => {
    function refresh() { setRevision(current => current + 1) }
    setFeed(emptyFeed)
    setLoadedView('')
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener(ANNOUNCEMENT_READ_CHANGED, refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener(ANNOUNCEMENT_READ_CHANGED, refresh)
    }
  }, [collegeId])

  useEffect(() => {
    const controller = new AbortController()
    setLoadError('')
    studentNotificationsApi.list({
      page: open ? page : 1,
      pageSize: open ? PAGE_SIZE : 1,
      ...(open && view !== 'all' ? { isRead: view === 'read' } : {}),
    }, controller.signal).then(result => {
      if (controller.signal.aborted) return
      const lastPage = Math.max(1, Math.ceil(result.total / PAGE_SIZE))
      if (open && page > lastPage) setPage(lastPage)
      setFeed(result)
      setLoadedView(feedKey)
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError('Could not load notifications.')
    })
    return () => controller.abort()
  }, [collegeId, feedKey, open, page, revision, view])

  useEffect(() => {
    if (!open) return
    function closeOutside(event) {
      if (!root.current?.contains(event.target)) setOpen(false)
    }
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  async function mark(action) {
    setPending(true)
    setActionError('')
    try {
      await action()
      window.dispatchEvent(new Event(ANNOUNCEMENT_READ_CHANGED))
    } catch {
      setActionError('Could not update the read status. Try again.')
    } finally {
      setPending(false)
    }
  }

  const unread = feed.unreadCount || 0
  return <div className="student-notification-bell" ref={root}>
    <button ref={trigger} type="button" className="portal-notification-link" aria-expanded={open} aria-controls={open ? panelId : undefined}
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onClick={() => { setActionError(''); setOpen(value => !value) }}>
      <FiBell aria-hidden="true" />{unread > 0 && <span className="student-notification-bell__count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {open && <section id={panelId} className="student-notification-bell__panel" aria-label="Notifications">
      <header><strong>Notifications</strong>
        {unread > 0 && <button type="button" disabled={pending} onClick={() => mark(() => announcementsApi.markAllRead())}>Mark all as read</button>}
      </header>
      <div className="student-notification-bell__filters" aria-label="Filter notifications">
        {Object.entries(views).map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => { setView(key); setPage(1) }}>
          {label}{key === 'unread' && unread > 0 ? ` (${unread})` : ''}
        </button>)}
      </div>
      {loadError ? <p role="alert">{loadError} <button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></p> :
        loadedView !== feedKey ? <p role="status">Loading notifications…</p> : feed.items.length ? <ul className="student-notification-bell__items">{feed.items.map(item => <li key={item.announcementId} data-unread={!item.isRead}>
          <div><strong>{item.title}</strong><small>{item.publishedOn?.slice(0, 10)}</small></div>
          <button type="button" disabled={pending} onClick={() => mark(() => studentNotificationsApi.setRead(item.announcementId, !item.isRead))}>
            {item.isRead ? 'Mark as unread' : 'Mark as read'}
          </button>
        </li>)}</ul> : <p>No {view === 'all' ? '' : view + ' '}notifications.</p>}
      {actionError && <p role="alert">{actionError}</p>}
      <footer>
        <Link to="/student-portal/notifications" onClick={() => setOpen(false)}>View announcements</Link>
        {page > 1 && <button type="button" onClick={() => setPage(value => value - 1)}>Previous</button>}
        {loadedView === feedKey && page * PAGE_SIZE < feed.total && <button type="button" onClick={() => setPage(value => value + 1)}>Next</button>}
      </footer>
    </section>}
  </div>
}
