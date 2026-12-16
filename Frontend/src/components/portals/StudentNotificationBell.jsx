import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiBell, FiClock } from 'react-icons/fi'
import { ANNOUNCEMENT_READ_CHANGED, announcementsApi, studentExaminationApi, studentNotificationsApi } from '../../api/apiEndpoints.js'
import { getAuthStorage } from '../../auth/auth.js'
import { upcomingExamNotices } from '../../utils/studentExamNotices.js'
import './StudentNotificationBell.css'

const PAGE_SIZE = 10
const HISTORY_LIMIT = 10
const views = { unread: 'Unread', history: 'History' }
const emptyFeed = { items: [], total: 0, unreadCount: 0, readCount: 0, announcementUnreadCount: 0 }
const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

async function loadBellFeed(exams, { open, page, view, signal }) {
  const readExams = exams.filter(item => item.isRead).length
  const unreadExams = exams.length - readExams
  const loadSummary = () => studentNotificationsApi.list({ page: 1, pageSize: 1 }, signal)
  if (!open) {
    const result = await loadSummary()
    const announcementUnreadCount = Number(result.unreadCount) || 0
    const readCount = readExams + Math.max(0, (Number(result.total) || 0) - announcementUnreadCount)
    return { ...emptyFeed, announcementUnreadCount, unreadCount: announcementUnreadCount + unreadExams, readCount }
  }

  const history = view === 'history'
  const selectedExams = exams.filter(item => item.isRead === history)
  const start = (page - 1) * PAGE_SIZE
  const examItems = selectedExams.slice(start, start + PAGE_SIZE)
  const announcementOffset = Math.max(0, start - selectedExams.length)
  const announcementPage = Math.floor(announcementOffset / PAGE_SIZE) + 1
  const withinPage = announcementOffset % PAGE_SIZE
  const needed = PAGE_SIZE - examItems.length
  const requestPage = page => studentNotificationsApi.list({ page, pageSize: PAGE_SIZE, isRead: history }, signal)
  const [result, summary] = await Promise.all([
    requestPage(announcementPage),
    history ? null : loadSummary(),
  ])
  const total = Number(result.total) || 0
  const announcementUnreadCount = Number((summary ?? result).unreadCount) || 0
  const readCount = readExams + (history ? total : Math.max(0, (Number(summary.total) || 0) - announcementUnreadCount))
  const announcements = result.items.slice(withinPage, withinPage + needed)
  if (announcements.length < needed && announcementPage * PAGE_SIZE < total) {
    const next = await requestPage(announcementPage + 1)
    announcements.push(...next.items.slice(0, needed - announcements.length))
  }
  return {
    items: [...examItems, ...announcements],
    total: total + selectedExams.length,
    unreadCount: announcementUnreadCount + unreadExams,
    readCount,
    announcementUnreadCount,
  }
}

export default function StudentNotificationBell({ collegeId }) {
  const userId = getAuthStorage()?.getItem('btech-user-id')
  const readKey = collegeId && userId ? `btech-student-exam-notices:${collegeId}:${userId}` : ''
  return <ScopedNotificationBell key={readKey || String(collegeId ?? '')} readKey={readKey} />
}

function ScopedNotificationBell({ readKey }) {
  const panelId = useId()
  const root = useRef(null)
  const trigger = useRef(null)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState('unread')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [feed, setFeed] = useState(emptyFeed)
  const [loadError, setLoadError] = useState('')
  const [loadedView, setLoadedView] = useState('')
  const [actionError, setActionError] = useState('')
  const [pending, setPending] = useState(false)
  const [examNotices, setExamNotices] = useState([])
  const [examLoadError, setExamLoadError] = useState('')
  const [readExams, setReadExams] = useState(() => {
    try {
      const value = readKey ? JSON.parse(window.localStorage.getItem(readKey) ?? '[]') : []
      return new Set(Array.isArray(value) ? value.filter(key => typeof key === 'string') : [])
    } catch {
      return new Set()
    }
  })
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
  }, [])

  useEffect(() => {
    let active = true
    setExamLoadError('')
    studentExaminationApi.getSchedule().then(rows => {
      if (!Array.isArray(rows)) throw new Error('Invalid exam schedule')
      if (active) setExamNotices(upcomingExamNotices(rows))
    }).catch(() => {
      if (active) {
        setExamNotices([])
        setExamLoadError('Exam notifications could not load.')
      }
    })
    return () => { active = false }
  }, [revision])

  useEffect(() => {
    const controller = new AbortController()
    setLoadError('')
    const exams = examNotices.map(item => ({ ...item, isRead: readExams.has(item.notificationKey) }))
    loadBellFeed(exams, { open, page, view, signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return
      const lastPage = Math.max(1, Math.ceil(result.total / PAGE_SIZE))
      if (open && page > lastPage) setPage(lastPage)
      setFeed(result)
      setLoadedView(feedKey)
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError('Could not load notifications.')
    })
    return () => controller.abort()
  }, [examNotices, readExams, feedKey, open, page, revision, view])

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

  function setExamRead(notices, isRead) {
    const next = new Set(readExams)
    for (const item of notices) {
      if (isRead) next.add(item.notificationKey)
      else next.delete(item.notificationKey)
    }
    setReadExams(next)
    try {
      if (readKey) window.localStorage.setItem(readKey, JSON.stringify([...next]))
    } catch { /* Keep the read status for this session if browser storage is unavailable. */ }
  }

  const unread = feed.unreadCount || 0
  const formatDate = value => {
    if (!value) return ''
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? String(value).slice(0, 10) : dateFormat.format(date)
  }
  return <div className="student-notification-bell" ref={root}>
    <button ref={trigger} type="button" className="portal-notification-link" aria-expanded={open} aria-controls={open ? panelId : undefined}
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onClick={() => {
        setActionError('')
        if (!open) setRevision(value => value + 1)
        setOpen(!open)
      }}>
      <FiBell aria-hidden="true" />{unread > 0 && <span className="student-notification-bell__count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {open && <section id={panelId} className="student-notification-bell__panel" aria-label="Notifications">
      <header className="student-notification-bell__header"><div><strong>Notifications</strong><span>{unread > 0 ? `${unread} unread` : 'All caught up'}</span></div>
        {view === 'unread' && unread > 0 && <button className="student-notification-bell__mark-all" type="button" disabled={pending} onClick={() => mark(async () => {
          if (feed.announcementUnreadCount > 0) await announcementsApi.markAllRead()
          if (examNotices.length) setExamRead(examNotices, true)
        })}>Mark all read</button>}
      </header>
      <div className="student-notification-bell__filters" role="tablist" aria-label="Filter notifications">
        {Object.entries(views).map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? 'is-active' : ''} onClick={() => { setView(key); setPage(1) }}>
          {label}<span>{key === 'unread' ? unread : `${Math.min(feed.readCount, HISTORY_LIMIT)}/${HISTORY_LIMIT}`}</span>
        </button>)}
      </div>
      {loadError ? <p className="student-notification-bell__empty" role="alert">{loadError} <button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></p> :
        loadedView !== feedKey ? <p className="student-notification-bell__empty" role="status">Loading notifications…</p> : feed.items.length ? <ul className="student-notification-bell__items">{feed.items.map(item => <li key={item.notificationKey ?? `announcement:${item.announcementId}`} data-unread={!item.isRead}>
          <span className="student-notification-bell__icon">{item.isRead ? <FiClock aria-hidden="true" /> : <FiBell aria-hidden="true" />}</span>
          <div>{item.source === 'exam-schedule'
            ? <><Link to="/student-portal/exams" onClick={() => { setExamRead([item], true); setOpen(false) }}><strong>{item.title}</strong></Link><small>Examination · {formatDate(item.startsAt)}</small></>
            : <><strong>{item.title || 'College Announcement'}</strong><small>{item.category || 'Announcement'}{item.publishedOn ? ` · ${item.isRead ? 'Read ' : ''}${formatDate(item.publishedOn)}` : ''}</small></>}
          </div>
          <button type="button" className="student-notification-bell__item-action" disabled={pending} aria-label={item.isRead ? 'Mark as unread' : 'Mark as read'} onClick={() => {
            if (item.source === 'exam-schedule') setExamRead([item], !item.isRead)
            else mark(() => studentNotificationsApi.setRead(item.announcementId, !item.isRead))
          }}>{item.isRead ? 'Mark as unread' : 'Mark as read'}</button>
        </li>)}</ul> : <p className="student-notification-bell__empty">{view === 'history' ? 'No read announcements yet.' : "You're all caught up — no unread notifications."}</p>}
      {actionError && <p className="student-notification-bell__empty" role="alert">{actionError}</p>}
      {examLoadError && <p className="student-notification-bell__empty" role="status">{examLoadError} <button type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></p>}
      <footer className="student-notification-bell__footer">
        <Link to="/student-portal/notifications" onClick={() => setOpen(false)}>View all announcements</Link>
        {page > 1 && <button type="button" onClick={() => setPage(value => value - 1)}>Previous</button>}
        {loadedView === feedKey && page * PAGE_SIZE < feed.total && <button type="button" onClick={() => setPage(value => value + 1)}>Next</button>}
      </footer>
    </section>}
  </div>
}
