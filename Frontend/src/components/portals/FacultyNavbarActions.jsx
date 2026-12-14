import Link from './PermissionLink.jsx'
import { useEffect, useId, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  FiBell, FiChevronDown, FiLogOut, FiLock, FiRefreshCw, FiUser, FiVolume2, FiVolumeX, FiX,
} from 'react-icons/fi'
import { announcementsApi } from '../../api/apiEndpoints.js'
import { getAuthStorage, getUserCollegeId } from '../../auth/auth.js'
import { useLiveFacultyService } from '../../features/faculty/services/liveFacultyService.js'
import './FacultyNavbarActions.css'
import FacultyChangePassword from './FacultyChangePassword.jsx'
import { PortalDialog } from './PortalUI.jsx'

const REFRESH_INTERVAL = 60_000
const LOCAL_READ_KEY = 'btech-faculty-local-notification-read'

function isRead(value) {
  return value === true || Number(value) === 1 || String(value).toLowerCase() === 'true' || String(value).toUpperCase() === 'READ'
}

function readLocalState(key) {
  try {
    const saved = window.localStorage.getItem(key)
    if (!saved) return { ids: new Set(), error: '' }
    const parsed = JSON.parse(saved)
    if (!Array.isArray(parsed)) return { ids: new Set(), error: 'Saved notification read states are invalid.' }
    return { ids: new Set(parsed.map(String)), error: '' }
  } catch (error) {
    const message = error instanceof SyntaxError
      ? 'Saved notification read states could not be parsed.'
      : 'Browser storage is unavailable; read status for meetings, events, and placements may not persist.'
    return { ids: new Set(), error: message }
  }
}

function makeItem(kind, id, title, preview, category, date, data, read = false, readSource = 'local') {
  if (id == null || String(id).trim() === '') throw new Error(`The ${category.toLowerCase()} feed returned an item without an ID.`)
  return {
    key: `${kind}:${id}`,
    id: String(id),
    kind,
    title: String(title || category),
    preview: String(preview || ''),
    category,
    date,
    data,
    read,
    readSource,
  }
}

function buildFeed({ system, announcements, meetingsAndEvents, placements, localReadIds }) {
  const items = []
  for (const row of system) {
    const date = row.date && row.timestamp ? `${row.date}T${row.timestamp}:00` : row.date || row.createdAt
    items.push(makeItem('system', row.id, row.title, row.message || row.description, row.type || 'Notification', date, row, isRead(row.read), 'system'))
  }
  for (const row of announcements) {
    const id = row.announcementId ?? row.id
    const title = row.title || row.announcementTitle || 'Announcement'
    const date = row.publishedOn || row.publishedAt || row.createdAt
    items.push(makeItem('announcement', id, title, row.description || row.message || row.content, row.categoryName || row.category || 'Announcement', date, row, isRead(row.isRead ?? row.read), 'announcement'))
  }
  for (const row of meetingsAndEvents.meetings) {
    const id = row.id ?? row.meetingId
    const date = row.date || row.startAt || row.createdAt
    items.push(makeItem('meeting', id, row.title || row.meetingTitle, row.description || row.meetingType, 'Meeting', date, row, localReadIds.has(`meeting:${id}`)))
  }
  for (const row of meetingsAndEvents.events) {
    const id = row.id ?? row.eventId
    const date = row.startAt || row.date || row.createdAt
    items.push(makeItem('event', id, row.title || row.eventName, row.description || row.type, 'Event', date, row, localReadIds.has(`event:${id}`)))
  }
  for (const row of placements) {
    const id = row.id ?? row.driveId
    const date = row.driveStartAt || row.createdAt
    items.push(makeItem('placement', id, row.title || row.driveName, row.jobTitle || row.description, 'Placement coordination', date, row, localReadIds.has(`placement:${id}`)))
  }
  return items.sort((left, right) => (Date.parse(right.date) || 0) - (Date.parse(left.date) || 0))
}

function formatDate(value) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
    : String(value)
}

function detailEntries(item) {
  const row = item.data || {}
  const time = row.time || [row.startTime, row.endTime].filter(Boolean).join(' – ')
  const entries = [
    ['Category', item.category],
    ['Date', formatDate(item.date)],
    ['Read state', item.read ? 'Read' : 'Unread'],
    ['Time', time],
    ['Location', row.location || row.venue],
    ['Status', row.status || row.invitationStatus || row.registrationStatus],
    ['From', row.publishedByName || row.publisherName || row.createdByName || row.senderName],
    ['Job title', row.jobTitle],
    ['Company', row.companyName || row.companyId],
    ['Registration fee', row.registrationFee == null ? '' : `₹${row.registrationFee}`],
  ]
  return entries.filter(([, value]) => value && value !== 'Date unavailable')
}

function attachmentsFor(row) {
  return Array.isArray(row?.attachments) ? row.attachments : Array.isArray(row?.files) ? row.files : []
}

function attachmentLink(file) {
  const raw = file?.downloadUrl || file?.viewUrl || file?.fileUrl || file?.url
  if (!raw) return ''
  try {
    const url = new URL(raw, window.location.origin)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

function playNotificationSound(context, enabled) {
  if (!enabled || !context || context.state !== 'running') return ''
  try {
    const now = context.currentTime
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(740, now)
    oscillator.frequency.setValueAtTime(980, now + 0.12)
    gain.gain.setValueAtTime(0.001, now)
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(now)
    oscillator.stop(now + 0.29)
    return ''
  } catch {
    return 'Could not play the notification sound. Check your browser audio settings.'
  }
}

export default function FacultyNavbarActions({ name, roleLabel = 'Teaching Faculty', onSignOut }) {
  const menu = useRef(null), trigger = useRef(null)
  const notifications = useRef(null), notificationTrigger = useRef(null)
  const notificationId = useId()
  const liveService = useLiveFacultyService()
  const authStorage = getAuthStorage()
  const notificationCollegeId = getUserCollegeId() || authStorage?.getItem('btech-user-college-id') || ''
  const localReadKey = `${LOCAL_READ_KEY}:${notificationCollegeId || 'college'}:${authStorage?.getItem('btech-user-id') || 'user'}`
  const [notificationPanel, setNotificationPanel] = useState({ locationKey: '', open: false })
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [updatedName, setUpdatedName] = useState(null)
  const [feed, setFeed] = useState([])
  const [loadingNotifications, setLoadingNotifications] = useState(true)
  const [notificationError, setNotificationError] = useState('')
  const [storageError, setStorageError] = useState('')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [soundError, setSoundError] = useState('')
  const [selectedNotification, setSelectedNotification] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const displayName = updatedName ?? name
  const unreadCount = feed.filter(item => !item.read).length
  const audioContext = useRef(null)
  const soundEnabledRef = useRef(soundEnabled)
  const knownIds = useRef(new Set())
  const hasLoadedFeed = useRef(false)
  const localReadIds = useRef(new Set())
  const sourceData = useRef({
    system: [],
    announcements: [],
    meetingsAndEvents: { meetings: [], events: [] },
    placements: [],
  })
  const reloadNotifications = useRef(null)

  useEffect(() => {
    const update = event => { if (event.detail?.fullName) setUpdatedName(event.detail.fullName) }
    window.addEventListener('btech-profile-updated', update)
    return () => window.removeEventListener('btech-profile-updated', update)
  }, [])
  const { key: locationKey } = useLocation()
  const notificationsOpen = notificationPanel.locationKey === locationKey && notificationPanel.open
  useEffect(() => { menu.current?.removeAttribute('open') }, [locationKey])
  useEffect(() => {
    const outside = event => {
      if (!menu.current?.contains(event.target)) menu.current?.removeAttribute('open')
      if (!notifications.current?.contains(event.target)) setNotificationPanel({ locationKey, open: false })
    }
    const escape = event => {
      if (event.key === 'Escape' && notifications.current?.querySelector('[role=region]')) {
        setNotificationPanel({ locationKey, open: false })
        notificationTrigger.current?.focus()
      }
      if (event.key === 'Escape' && menu.current?.open) {
        menu.current.removeAttribute('open')
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [locationKey])
  useEffect(() => {
    let active = true
    let requestInFlight = false
    knownIds.current = new Set()
    hasLoadedFeed.current = false
    sourceData.current = {
      system: [],
      announcements: [],
      meetingsAndEvents: { meetings: [], events: [] },
      placements: [],
    }

    const load = async () => {
      if (requestInFlight || document.visibilityState === 'hidden') return
      requestInFlight = true
      try {
        const results = await Promise.allSettled([
          liveService.getNotifications(),
          announcementsApi.list({ collegeId: notificationCollegeId, page: 1, pageSize: 50 }),
          liveService.getMeetingsAndEvents(),
          liveService.getPlacements(),
        ])
        const failures = []
        let nextSourceData = sourceData.current
        const accept = (index, label, isValid, apply) => {
          const result = results[index]
          if (result.status === 'fulfilled' && isValid(result.value)) {
            nextSourceData = apply(nextSourceData, result.value)
            return
          }
          const error = result.status === 'rejected' ? result.reason : null
          const status = error?.status ? ` (${error.status})` : ''
          failures.push(`${label}${status}: ${error?.message || 'The service returned an invalid response.'}`)
        }
        accept(0, 'Faculty notifications', Array.isArray, (current, value) => ({ ...current, system: value }))
        accept(1, 'Announcements', Array.isArray, (current, value) => ({ ...current, announcements: value }))
        accept(2, 'Meetings and events', value => Array.isArray(value?.meetings) && Array.isArray(value?.events),
          (current, value) => ({ ...current, meetingsAndEvents: value }))
        accept(3, 'Placement coordination', Array.isArray, (current, value) => ({ ...current, placements: value }))
        sourceData.current = nextSourceData
        const localState = readLocalState(localReadKey)
        const nextFeed = buildFeed({ ...sourceData.current, localReadIds: localState.ids })
        if (active) {
          setNotificationError(failures.length ? `Some notification feeds could not be loaded: ${failures.join('; ')}` : '')
          const nextIds = new Set(nextFeed.map(item => item.key))
          const newUnread = nextFeed.some(item => !knownIds.current.has(item.key) && !item.read)
          if (hasLoadedFeed.current && newUnread) {
            const playbackError = playNotificationSound(audioContext.current, soundEnabledRef.current)
            if (playbackError) setSoundError(playbackError)
          }
          knownIds.current = nextIds
          localReadIds.current = localState.ids
          setStorageError(localState.error)
          setFeed(nextFeed)
          hasLoadedFeed.current = true
        }
      } catch (error) {
        if (active) setNotificationError(error?.message || 'Unable to load faculty notifications. Please retry.')
      } finally {
        if (active) {
          setLoadingNotifications(false)
        }
        requestInFlight = false
      }
    }
    reloadNotifications.current = load

    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') void load() }
    void load()
    const timer = window.setInterval(refreshWhenVisible, REFRESH_INTERVAL)
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      reloadNotifications.current = null
    }
  }, [liveService, localReadKey, notificationCollegeId])

  function enableNotificationSound() {
    setSoundError('')
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext
    if (!AudioContextConstructor) {
      setSoundError('Sound notifications are not supported by this browser.')
      return
    }
    try {
      const context = audioContext.current || new AudioContextConstructor()
      audioContext.current = context
      const resume = context.state === 'suspended' ? context.resume() : Promise.resolve()
      void resume.then(() => {
        if (context.state !== 'running') setSoundError('Allow audio in your browser to hear notification sounds.')
      }).catch(() => setSoundError('Could not enable notification sound. Check your browser audio settings.'))
    } catch {
      setSoundError('Could not enable notification sound. Check your browser audio settings.')
    }
  }

  async function openNotification(item) {
    setSelectedNotification(item)
    setDetailLoading(item.kind === 'announcement')
    setDetailError('')
    try {
      let selected = item
      if (item.kind === 'announcement') {
        const detail = await announcementsApi.get(item.id, { collegeId: notificationCollegeId })
        selected = { ...item, data: { ...item.data, ...detail } }
        setSelectedNotification(selected)
      }
      if (!item.read) {
        if (item.readSource === 'announcement') await announcementsApi.markRead(item.id, { collegeId: notificationCollegeId })
        else if (item.readSource === 'system') await liveService.markNotificationRead(item.id)
        else {
          const nextIds = new Set(localReadIds.current)
          nextIds.add(item.key)
          try {
            window.localStorage.setItem(localReadKey, JSON.stringify([...nextIds]))
          } catch {
            const message = 'Could not save this notification as read. Browser storage is unavailable.'
            setStorageError(message)
            throw new Error(message)
          }
          localReadIds.current = nextIds
        }
        setFeed(current => current.map(row => row.key === item.key ? { ...row, read: true } : row))
        setSelectedNotification(current => current?.key === item.key ? { ...current, read: true } : current)
      }
    } catch (error) {
      setDetailError(error?.message || 'Could not load or mark this notification as read.')
    } finally {
      setDetailLoading(false)
    }
  }

  const close = () => menu.current?.removeAttribute('open')
  const toggleNotifications = () => {
    menu.current?.removeAttribute('open')
    const willOpen = !notificationsOpen
    setNotificationPanel({ locationKey, open: willOpen })
    if (willOpen && soundEnabled) enableNotificationSound()
  }

  return <><div className="faculty-navbar-actions">
    <div className="faculty-notifications" ref={notifications}>
      <button
        type="button"
        ref={notificationTrigger}
        className={`faculty-navbar-icon${notificationsOpen ? ' is-active' : ''}`}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={notificationsOpen}
        aria-controls={notificationId}
        title="Notifications"
        onClick={toggleNotifications}
      >
        <FiBell aria-hidden="true" />
        {unreadCount > 0 && <span className="faculty-notifications-badge" aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {notificationsOpen && <section id={notificationId} className="faculty-notifications-panel" role="region" aria-label="Faculty notifications">
        <header>
          <div><h2>Notifications</h2><p>{unreadCount ? `${unreadCount} unread` : 'You’re all caught up'}</p></div>
          <div className="faculty-notifications-tools">
            <button type="button" aria-label={soundEnabled ? 'Mute notification sounds' : 'Enable notification sounds'} title={soundEnabled ? 'Mute sound' : 'Enable sound'} onClick={() => {
              const next = !soundEnabled
              soundEnabledRef.current = next
              setSoundEnabled(next)
              if (next) enableNotificationSound()
            }}>{soundEnabled ? <FiVolume2 aria-hidden="true" /> : <FiVolumeX aria-hidden="true" />}</button>
            <button type="button" aria-label="Close notifications" onClick={() => { setNotificationPanel({ locationKey, open: false }); notificationTrigger.current?.focus() }}><FiX aria-hidden="true" /></button>
          </div>
        </header>
        {notificationError && <div className="faculty-notifications-error" role="alert"><span>{notificationError}</span><button type="button" onClick={() => void reloadNotifications.current?.()}>Retry</button></div>}
        {storageError && <p className="faculty-notifications-storage-warning" role="status">{storageError}</p>}
        {soundError && <p className="faculty-notifications-storage-warning" role="status">{soundError}</p>}
        {loadingNotifications ? <div className="faculty-notifications-state" role="status"><FiRefreshCw aria-hidden="true" />Loading updates…</div>
          : feed.length ? <div className="faculty-notification-list">
            {feed.map(item => <button key={item.key} type="button" className={`faculty-notification-item${item.read ? '' : ' is-unread'}`} onClick={() => void openNotification(item)}>
              <span className="faculty-notification-item-icon"><FiBell aria-hidden="true" /></span>
              <span className="faculty-notification-item-content"><strong>{item.title}</strong><small>{item.category} · {formatDate(item.date)}</small><span>{item.preview || 'Open to view complete details.'}</span></span>
              {!item.read && <i className="faculty-notification-unread-dot" aria-label="Unread" />}
            </button>)}
          </div> : notificationError ? null : <div className="faculty-notifications-empty"><span><FiBell aria-hidden="true" /></span><strong>No updates to display</strong><p>Announcements, meetings, events, and placement updates for you will appear here.</p></div>}
      </section>}
    </div>
    <details className="account-menu faculty-account-menu" ref={menu} onToggle={event => { if (event.currentTarget.open) setNotificationPanel({ locationKey, open: false }) }}>
      <summary ref={trigger} aria-label="Open faculty account menu"><span className="account-avatar faculty-account-avatar"><FiUser aria-hidden="true" /></span><span className="faculty-account-identity"><strong title={displayName}>{displayName || 'Faculty'}</strong><small>{roleLabel}</small></span><FiChevronDown className="faculty-account-chevron" aria-hidden="true" /></summary>
      <div className="account-menu__panel faculty-account-panel"><Link to="/faculty-portal/profile" onClick={close}><FiUser aria-hidden="true" />My Profile</Link><button type="button" onClick={() => { close(); trigger.current?.focus(); setPasswordOpen(true) }}><FiLock aria-hidden="true" />Change Password</button><button type="button" className="faculty-account-signout" onClick={() => { close(); trigger.current?.focus(); onSignOut() }}><FiLogOut aria-hidden="true" />Sign Out</button></div>
    </details>
  </div>{passwordOpen && <FacultyChangePassword onClose={() => setPasswordOpen(false)} />}
    {selectedNotification && <PortalDialog title={selectedNotification.title} onClose={() => { setSelectedNotification(null); setDetailError('') }}>
      <div className="faculty-notification-detail">
        {detailError && <p className="faculty-notifications-error" role="alert">{detailError}</p>}
        {detailLoading ? <p role="status">Loading complete details…</p> : <>
          <dl>{detailEntries(selectedNotification).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <section><h3>Details</h3><p>{selectedNotification.data?.description || selectedNotification.data?.message || selectedNotification.data?.content || selectedNotification.data?.jobTitle || selectedNotification.preview || 'No additional details were provided.'}</p></section>
          {attachmentsFor(selectedNotification.data).length > 0 && <section className="faculty-notification-attachments"><h3>Attachments</h3>{attachmentsFor(selectedNotification.data).map((file, index) => {
            const href = attachmentLink(file)
            const fileName = file.fileName || file.originalName || file.name || 'Attachment'
            return <article key={file.attachmentId ?? file.id ?? index}><span>{fileName}</span>{href ? <a href={href} target="_blank" rel="noreferrer">Open attachment</a> : <small>Attachment link unavailable</small>}</article>
          })}</section>}
        </>}
      </div>
    </PortalDialog>}
  </>
}
