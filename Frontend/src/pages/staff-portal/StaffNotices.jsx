import { useEffect, useMemo, useState } from 'react'
import { FiAlertTriangle, FiBell, FiCalendar, FiCheck, FiClock, FiMail, FiPaperclip, FiRefreshCw, FiSearch, FiShield, FiStar, FiTool, FiUser, FiX } from 'react-icons/fi'
import { announcementsApi } from '../../api/apiEndpoints'
import AnnouncementPdfDownload from '../../components/AnnouncementPdfDownload'
import { getAccessToken } from '../../auth/auth'
import './staff-notices.css'

const SAMPLE_NOTICES = [
  { id: 'NT-01', title: 'Laboratory Safety Inspection Reminder', category: 'Safety', priority: 'High', author: 'Sample notice', date: 'This week', deadline: 'Please check your assigned schedule', attachment: '', summary: 'Review the fire extinguisher, first-aid kit and emergency-exit checklist for your assigned area.', body: 'Sample reminder: review the safety checklist for your assigned area and record any items that need attention. Confirm the schedule with your supervisor before carrying out an inspection.', pinned: true, read: false },
  { id: 'NT-02', title: 'Practical Room Readiness', category: 'Laboratory', priority: 'Normal', author: 'Sample notice', date: 'This week', deadline: 'Before your next assigned session', attachment: '', summary: 'Check room access, equipment availability and required materials before the next practical session.', body: 'Sample reminder: check that the assigned room is accessible and report equipment or material shortages through the usual department process.', pinned: false, read: false },
  { id: 'NT-03', title: 'Attendance Record Review', category: 'Administrative', priority: 'Normal', author: 'Sample notice', date: 'This week', deadline: 'Review when convenient', attachment: '', summary: 'Please review your recent attendance entries and contact HR if you notice a discrepancy.', body: 'Sample reminder: verify your recent check-in and check-out entries in the portal. Contact HR through the established channel if anything needs correction.', pinned: false, read: false },
  { id: 'NT-04', title: 'Consumables and Stock Register', category: 'Stores', priority: 'Info', author: 'Sample notice', date: 'This week', deadline: 'During your next stock check', attachment: '', summary: 'Keep the consumables register up to date and report items that are running low.', body: 'Sample reminder: reconcile recently issued consumables with the department register and notify the store team about low-stock items.', pinned: false, read: true },
]

const formatShortDate = value => {
  if (!value) return '—'
  const dt = new Date(value)
  if (!Number.isFinite(dt.getTime())) return String(value)
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(dt)
}

const mapNotice = row => {
  const category = row.categoryName || row.category || 'General'
  const rawPriority = String(row.priorityName || row.priority || 'Medium')
  const priority = rawPriority === 'High' ? 'High' : rawPriority === 'Medium' ? 'Normal' : 'Info'
  const holidaySpan = row.holidayDate
    ? `Holiday: ${formatShortDate(row.holidayDate)}${row.holidayEndDate && row.holidayEndDate !== row.holidayDate ? ` – ${formatShortDate(row.holidayEndDate)}` : ''}`
    : null
  return {
    id: row.announcementId ?? row.id,
    title: row.title || 'Untitled circular',
    category,
    priority,
    rawPriority,
    audience: row.audienceLabel || row.targetAudience || 'All Campus',
    author: row.publishedByName || 'Administration',
    date: formatShortDate(row.holidayDate || row.publishedOn || row.createdAt),
    deadline: row.validTill ? formatShortDate(row.validTill) : holidaySpan || 'No expiry',
    holidaySpan,
    referenceNo: row.referenceNo || '',
    attachment: row.referenceNo ? `Circular ${row.referenceNo}` : '',
    pdfAttachment: row.pdfAttachment,
    collegeId: row.collegeId,
    summary: String(row.description || '').slice(0, 180),
    body: row.description || '',
    pinned: Boolean(row.isImportant),
    read: Boolean(row.isRead),
    isHoliday: Boolean(row.isHoliday) || category.toLowerCase() === 'holiday',
    fromApi: true,
  }
}

const noticeIcon = notice => notice.isHoliday ? FiCalendar
  : /safety|urgent|high/i.test(`${notice.category} ${notice.priority}`) ? FiShield
    : /laboratory|equipment|practical|stock/i.test(`${notice.category} ${notice.title}`) ? FiTool : FiBell
const noticeTone = notice => notice.isHoliday ? 'holiday'
  : notice.priority === 'High' ? 'urgent'
    : /laboratory|equipment|practical|stock/i.test(`${notice.category} ${notice.title}`) ? 'lab' : 'general'

export default function StaffNotices() {
  const [notices, setNotices] = useState([])
  const [showingSampleNotices, setShowingSampleNotices] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('All')
  const [category, setCategory] = useState('All')
  const [priority, setPriority] = useState('All')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [toast, setToast] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const showToast = (m) => { setToast(m); setTimeout(() => setToast(''), 2600) }

  useEffect(() => {
    let active = true
    async function load() {
      if (!getAccessToken()) {
        if (active) { setNotices(SAMPLE_NOTICES); setShowingSampleNotices(true); setLoading(false) }
        return
      }
      setLoading(true)
      setError('')
      setShowingSampleNotices(false)
      try {
        const rows = await announcementsApi.list({ page: 1, pageSize: 100 })
        if (!active) return
        const liveNotices = (Array.isArray(rows) ? rows : []).map(mapNotice)
        if (liveNotices.length) {
          setNotices(liveNotices)
        } else {
          setNotices(SAMPLE_NOTICES)
          setShowingSampleNotices(true)
        }
      } catch (err) {
        if (active) {
          setError(err?.message || 'Unable to load notices.')
          setNotices(SAMPLE_NOTICES)
          setShowingSampleNotices(true)
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      active = false
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [refreshKey])

  const categories = useMemo(() => ['All', ...new Set(notices.map(n => n.category).filter(Boolean))], [notices])

  const stats = useMemo(() => ({
    total: notices.length,
    unread: notices.filter((n) => !n.read).length,
    high: notices.filter((n) => n.priority === 'High' || n.isHoliday).length,
  }), [notices])

  const visible = useMemo(() => notices
    .filter((n) => (tab === 'Unread' ? !n.read : tab === 'Important' ? (n.pinned || n.priority === 'High') : tab === 'Holidays' ? n.isHoliday : true))
    .filter((n) => category === 'All' || n.category === category)
    .filter((n) => priority === 'All' || n.priority === priority)
    .filter((n) => !q || `${n.title} ${n.summary} ${n.body} ${n.author} ${n.referenceNo}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
  [notices, tab, category, priority, q])

  const openNotice = async (n) => {
    setOpen(n)
    if (!n.read) {
      setNotices((ns) => ns.map((x) => (x.id === n.id ? { ...x, read: true } : x)))
      if (n.fromApi && getAccessToken()) {
        announcementsApi.markRead(n.id).catch(() => {})
      }
    }
  }

  const markAll = async () => {
    setNotices((ns) => ns.map((x) => ({ ...x, read: true })))
    if (getAccessToken()) {
      await announcementsApi.markAllRead().catch(() => {})
    }
    showToast('All notices marked as read')
  }

  return (
    <div className="nt-root">
      <header className="nt-head">
        <div>
          <p className="nt-eyebrow">CAMPUS UPDATES / NOTICES</p>
          <h1>Notices</h1>
          <p className="nt-sub">Official circulars, holidays, duty briefings and announcements from Administration.</p>
        </div>
        <div className="nt-header-stats">
          <article><strong>{loading ? '—' : stats.total}</strong><span>Total notices</span></article>
          <article><strong>{loading ? '—' : stats.unread}</strong><span>Unread</span></article>
          <article><strong>{loading ? '—' : stats.high}</strong><span>Priority / Holidays</span></article>
        </div>
      </header>

      <div className="nt-toolbar">
        <div className="nt-tabs">
          {['All', 'Unread', 'Holidays', 'Important'].map((t) => <button key={t} type="button" className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}
          <button type="button" className="nt-link" onClick={markAll} disabled={stats.unread === 0}><FiCheck /> Mark all read</button>
        </div>
        <div className="nt-filters">
          <button type="button" className="nt-refresh" onClick={() => setRefreshKey(value => value + 1)} disabled={loading} aria-label="Refresh notices" title="Refresh notices"><FiRefreshCw className={loading ? 'nt-refreshing' : ''} /> Refresh</button>
          <label className="nt-search"><FiSearch aria-hidden="true" /><input placeholder="Search notices or circular no." aria-label="Search notices" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <select aria-label="Category filter" value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((c) => <option key={c} value={c}>{c === 'All' ? 'All categories' : c}</option>)}</select>
          <select aria-label="Priority filter" value={priority} onChange={(e) => setPriority(e.target.value)}><option value="All">All priorities</option><option>High</option><option>Normal</option><option>Info</option></select>
        </div>
      </div>

      {showingSampleNotices && <p className="nt-sample-note" role="status"><strong>Sample notices · Demo only</strong> These temporary reminders are for preview and are not official college circulars.</p>}
      {error && <p className="nt-empty" role="alert">{error}</p>}
      {loading ? <p className="nt-empty" role="status">Loading announcements…</p> : (
        <ul className="nt-list">
          {visible.length === 0 ? <li className="nt-empty">No notices or holidays match your filters.</li> : visible.map((n) => {
            const Icon = noticeIcon(n)
            return <li key={n.id}>
              <button type="button" className={`nt-item nt-item--${noticeTone(n)} ${!n.read ? 'unread' : ''}`} onClick={() => openNotice(n)}>
                <span className="nt-card-icon"><Icon aria-hidden="true" /></span>
                <span className="nt-card-content">
                  <span className="nt-top"><b>{n.title}</b>{n.pinned && <FiStar className="nt-pin" title="Important circular" />}</span>
                  <span className="nt-card-tags"><span className={`nt-chip pr-${n.priority.toLowerCase()}`}>{n.isHoliday ? 'Holiday' : n.category}</span>{!n.read && <em>Unread</em>}</span>
                  <span className="nt-summary">{n.summary || 'Open this notice to view the full announcement.'}</span>
                  <span className="nt-meta">
                    <span><FiUser /> {n.author}</span><span><FiCalendar /> {n.date}</span>
                    <span><FiClock /> {n.holidaySpan || `Valid till: ${n.deadline}`}</span><span>{n.audience}</span>
                  </span>
                </span>
              </button>
            </li>
          })}
        </ul>
      )}

      {open && (
        <div className="nt-overlay" role="dialog" aria-modal="true" aria-label={open.title}>
          <div className="nt-dialog">
            <div className="nt-dlg-head">
              <div><span className={`nt-chip pr-${open.priority.toLowerCase()}`}>{open.isHoliday ? 'Holiday' : open.category} · {open.priority}</span><h2>{open.title}</h2></div>
              <button type="button" onClick={() => setOpen(null)} aria-label="Close"><FiX /></button>
            </div>
            <div className="nt-meta"><span><FiUser /> {open.author}</span><span><FiCalendar /> Published {open.date}</span><span>{open.audience}</span>{open.holidaySpan && <span>{open.holidaySpan}</span>}</div>
            <p className="nt-body">{open.body}</p>
            {open.attachment && <p className="nt-file-info"><FiPaperclip /> {open.attachment}</p>}
            <AnnouncementPdfDownload id={open.id} collegeId={open.collegeId} file={open.pdfAttachment} />
            <div className="nt-actions"><button type="button" onClick={() => setOpen(null)}>Close</button></div>
          </div>
        </div>
      )}

      {toast && <div className="nt-toast" role="status">{toast}</div>}
    </div>
  )
}
