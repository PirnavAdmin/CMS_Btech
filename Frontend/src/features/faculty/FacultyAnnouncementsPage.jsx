import { useEffect, useMemo, useState } from 'react'
import { FiBell, FiCheckCircle, FiClock, FiFileText, FiPaperclip, FiRefreshCw, FiSearch } from 'react-icons/fi'
import { announcementsApi } from '../../api/apiEndpoints.js'
import AnnouncementPdfDownload from '../../components/AnnouncementPdfDownload'
import { getAccessToken } from '../../auth/auth.js'
import { TableActionButton, TableActionsGroup } from '../../components/TableActionButton.jsx'
import { PortalDialog } from '../../components/portals/PortalUI.jsx'
import './faculty-announcements.css'

const PAGE_SIZE = 200
const REFRESH_MS = 60_000

async function getAllAnnouncements() {
  if (!getAccessToken()) throw new Error('Your session has expired. Sign in again to view announcements.')
  const rows = []
  for (let page = 1; page <= 10_000; page += 1) {
    const batch = await announcementsApi.list({ page, pageSize: PAGE_SIZE })
    if (!Array.isArray(batch)) throw new Error('The announcements service returned an invalid response.')
    rows.push(...batch)
    if (batch.length < PAGE_SIZE) break
  }
  return [...new Map(rows.map(row => [String(row.announcementId ?? row.id), row])).values()]
}

const announcementTitle = row => row?.title || row?.announcementTitle || 'Untitled announcement'
const announcementMessage = row => row?.description || row?.message || row?.content || ''
const announcementSender = row => row?.publishedByName || row?.publisherName || row?.createdByName || 'Administration'
const dateValue = row => row?.publishedOn || row?.publishedAt || row?.createdAt || row?.holidayDate
const formatDate = value => {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date) : String(value)
}
const fileList = row => Array.isArray(row?.attachments) ? row.attachments : Array.isArray(row?.files) ? row.files : []
const attachmentHref = file => {
  const raw = file?.downloadUrl || file?.viewUrl || file?.fileUrl || file?.url
  if (!raw || typeof window === 'undefined') return ''
  try {
    const url = new URL(raw, window.location.origin)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch { return '' }
}

export default function FacultyAnnouncementsPage() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [query, setQuery] = useState('')
  const [readFilter, setReadFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [selected, setSelected] = useState(null)
  const [detailBusy, setDetailBusy] = useState(false)
  const [detailError, setDetailError] = useState('')

  useEffect(() => {
    let active = true
    let requestInFlight = false
    let hasLoaded = false

    const load = async () => {
      if (requestInFlight || document.visibilityState === 'hidden') return
      requestInFlight = true
      setError('')
      setLoading(!hasLoaded)
      setRefreshing(hasLoaded)
      try {
        const next = await getAllAnnouncements()
        if (active) {
          setRows(next)
          hasLoaded = true
        }
      } catch (reason) {
        if (active) setError(reason?.message || 'Unable to load announcements. Please retry.')
      } finally {
        if (active) {
          setLoading(false)
          setRefreshing(false)
        }
        requestInFlight = false
      }
    }

    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') void load() }
    void load()
    const timer = window.setInterval(refreshWhenVisible, REFRESH_MS)
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [refreshKey])

  const categories = useMemo(() => [...new Set(rows.map(row => row.categoryName || row.category).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b))), [rows])
  const unreadCount = rows.filter(row => !row.isRead).length
  const visibleRows = useMemo(() => rows.filter(row => {
    const message = announcementMessage(row)
    const searchText = `${announcementTitle(row)} ${message} ${announcementSender(row)} ${row.referenceNo || ''} ${row.categoryName || row.category || ''}`.toLowerCase()
    return (!query.trim() || searchText.includes(query.trim().toLowerCase()))
      && (readFilter === 'all' || (readFilter === 'unread' ? !row.isRead : Boolean(row.isRead)))
      && (!categoryFilter || (row.categoryName || row.category) === categoryFilter)
  }), [rows, query, readFilter, categoryFilter])

  const openAnnouncement = async row => {
    setSelected(row)
    setDetailBusy(true)
    setDetailError('')
    const id = row.announcementId ?? row.id
    try {
      const detail = id == null ? row : await announcementsApi.get(id)
      setSelected(detail || row)
      if (!row.isRead && id != null) {
        await announcementsApi.markRead(id)
        setRows(current => current.map(item => String(item.announcementId ?? item.id) === String(id) ? { ...item, isRead: true } : item))
        setSelected(current => current && String(current.announcementId ?? current.id) === String(id) ? { ...current, isRead: true } : current)
      }
    } catch (reason) {
      setDetailError(reason?.message || 'Could not load the complete announcement details.')
    } finally {
      setDetailBusy(false)
    }
  }

  const markAllRead = async () => {
    if (!unreadCount || refreshing) return
    setError('')
    setRefreshing(true)
    try {
      await announcementsApi.markAllRead()
      setRows(current => current.map(row => ({ ...row, isRead: true })))
    } catch (reason) {
      setError(reason?.message || 'Unable to mark announcements as read.')
    } finally {
      setRefreshing(false)
    }
  }

  const refresh = () => {
    if (refreshing || loading) return
    setRefreshKey(value => value + 1)
  }

  return <div className="fw-announcements">
    <header className="fw-heading">
      <div><p className="portal-eyebrow">CAMPUS UPDATES</p><h1>Announcements</h1><p>Official updates and notices published for Teaching Faculty.</p></div>
      <div className="fw-heading-actions">
        <button className="fw-button" type="button" onClick={refresh} disabled={loading || refreshing}><FiRefreshCw aria-hidden="true" />{refreshing ? 'Refreshing…' : 'Refresh'}</button>
        <button className="fw-button fw-button-primary" type="button" onClick={markAllRead} disabled={!unreadCount || refreshing}><FiCheckCircle aria-hidden="true" />Mark all read</button>
      </div>
    </header>

    <section className="fw-card" aria-label="Faculty announcements">
      <div className="fw-announcements-summary"><span><FiBell aria-hidden="true" />{rows.length} announcement{rows.length === 1 ? '' : 's'}</span><span><i className="fw-announcements-unread-dot" />{unreadCount} unread</span><span><FiClock aria-hidden="true" />Refreshes automatically</span></div>
      <div className="fw-announcements-filters">
        <label className="fw-search"><FiSearch aria-hidden="true" /><input type="search" aria-label="Search announcements" placeholder="Search title, message, sender or reference" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label className="fw-field"><span>Read status</span><select value={readFilter} onChange={event => setReadFilter(event.target.value)}><option value="all">All announcements</option><option value="unread">Unread</option><option value="read">Read</option></select></label>
        <label className="fw-field"><span>Category</span><select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}><option value="">All categories</option>{categories.map(category => <option key={category} value={category}>{category}</option>)}</select></label>
      </div>

      {error && <div className="fw-announcements-error" role="alert"><span>{error}</span><button type="button" className="fw-button fw-button-small" onClick={refresh} disabled={refreshing}>Retry</button></div>}
      {loading ? <div className="fw-announcements-state" role="status">Loading announcements…</div> : error && !rows.length ? null : visibleRows.length ? <div className="fw-announcement-list">
        {visibleRows.map(row => {
          const id = row.announcementId ?? row.id
          const message = announcementMessage(row)
          const attachments = fileList(row)
          return <article key={id} className={`fw-announcement${row.isRead ? '' : ' is-unread'}`}>
            <span className="fw-announcement-icon" aria-hidden="true"><FiBell /></span>
            <div className="fw-announcement-content">
              <header><div className="fw-announcement-title-row"><h2>{announcementTitle(row)}</h2><span className={`fw-announcement-read-state${row.isRead ? ' is-read' : ''}`}><i />{row.isRead ? 'Read' : 'Unread'}</span></div><span className="fw-announcement-category">{row.categoryName || row.category || 'Announcement'}</span></header>
              <p className="fw-announcement-preview">{message || 'No message was provided.'}</p>
              <footer><span>{announcementSender(row)}</span><time dateTime={dateValue(row) || undefined}>{formatDate(dateValue(row))}</time>{attachments.length > 0 && <span><FiPaperclip aria-hidden="true" />{attachments.length} attachment{attachments.length === 1 ? '' : 's'}</span>}</footer>
            </div>
            <TableActionsGroup><TableActionButton type="view" ariaLabel={`View ${announcementTitle(row)}`} onClick={() => openAnnouncement(row)} /></TableActionsGroup>
          </article>
        })}
      </div> : <div className="fw-announcements-state"><FiBell aria-hidden="true" /><strong>{rows.length ? 'No announcements match these filters.' : 'No announcements available.'}</strong><span>{rows.length ? 'Adjust your search or filters to see more results.' : 'Announcements published for Teaching Faculty will appear here.'}</span></div>}
    </section>

    {selected && <PortalDialog title={announcementTitle(selected)} onClose={() => { setSelected(null); setDetailError('') }}>
      <div className="fw-announcement-detail">
        <dl><div><dt>From</dt><dd>{announcementSender(selected)}</dd></div><div><dt>Published</dt><dd>{formatDate(dateValue(selected))}</dd></div><div><dt>Category</dt><dd>{selected.categoryName || selected.category || 'Announcement'}</dd></div><div><dt>Status</dt><dd>{selected.isRead ? 'Read' : 'Unread'}</dd></div>{selected.referenceNo && <div><dt>Reference</dt><dd>{selected.referenceNo}</dd></div>}</dl>
        {detailError && <p className="fw-announcements-error" role="alert">{detailError}</p>}
        {detailBusy ? <p role="status">Loading announcement details…</p> : <section><h3>Message</h3><p>{announcementMessage(selected) || 'No message was provided.'}</p></section>}
        {!detailBusy && fileList(selected).length > 0 && <section className="fw-announcement-attachments"><h3>Attachments</h3>{fileList(selected).map((file, index) => {
          const href = attachmentHref(file), name = file.fileName || file.originalName || file.name || 'Attachment'
          return <article key={file.attachmentId ?? file.id ?? index}><FiFileText aria-hidden="true" /><span>{name}</span>{href ? <a href={href} target="_blank" rel="noreferrer">Open attachment</a> : <small>Attachment link unavailable</small>}</article>
        })}</section>}
        {!detailBusy && <AnnouncementPdfDownload id={selected.announcementId ?? selected.id} collegeId={selected.collegeId} file={selected.pdfAttachment} />}
        {!detailBusy && !selected.pdfAttachment && fileList(selected).length === 0 && <p className="fw-announcement-no-files">No attachments for this announcement.</p>}
      </div>
    </PortalDialog>}
  </div>
}
