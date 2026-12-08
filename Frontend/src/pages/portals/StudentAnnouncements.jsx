import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiBell, FiBookOpen, FiCalendar, FiCheckCircle, FiDownload, FiEye, FiFileText, FiInfo, FiRefreshCw, FiSearch, FiStar, FiX } from 'react-icons/fi'
import { API_BASE_URL, announcementsApi, authenticatedRequest, studentAnnouncementsApi, studentExaminationApi } from '../../api/apiEndpoints'
import { openAnnouncementAttachment } from '../../services/scopedModulesService'
import AnnouncementPrintDocuments from '../../components/AnnouncementPrintDocuments'
import './student-announcements.css'

const TABS = [['all', 'All Announcements'], ['holiday', 'Holidays'], ['important', 'Important'], ['academic', 'Academic'], ['examination', 'Examinations'], ['events', 'Events'], ['general', 'General']]
const text = value => value == null || String(value).trim() === '' ? '—' : String(value)
const norm = value => String(value || '').trim().toLowerCase()
const title = row => row.title || row.announcementTitle || row.subject || 'Untitled announcement'
const description = row => row.description || row.message || row.content || ''
const category = row => String(row.categoryName || row.category || row.announcementCategory || 'General')
const priority = row => String(row.priorityName || row.priority || 'Low')
const published = row => row.publishedOn || row.publishedAt || row.publishDate || row.createdAt
const validTill = row => row.validTill || row.validUntil || row.expiryDate || row.endDate
const dateTime = value => { const result = value ? new Date(value).getTime() : NaN; return Number.isFinite(result) ? result : null }
const dateLabel = value => { const time = dateTime(value); return time == null ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(time) }
const categoryKey = row => norm(category(row)).replace(/[^a-z]/g, '')
const categoryIcon = key => key === 'academic' ? FiBookOpen : key === 'events' || key === 'holiday' ? FiCalendar : key === 'important' ? FiStar : FiFileText
const isImportant = row => Boolean(row.isImportant || row.important) || categoryKey(row) === 'important' || norm(priority(row)) === 'high'
const statusOf = row => {
  const actual = norm(row.status || row.announcementStatus)
  if (['active', 'expired', 'scheduled', 'archived'].includes(actual)) return actual
  const now = Date.now(), start = dateTime(published(row)), end = dateTime(validTill(row))
  if (start != null && start > now) return 'scheduled'
  if (end != null && end < now) return 'expired'
  return 'active'
}
const rowsOf = value => { if (!Array.isArray(value)) throw new Error('The announcements service returned an invalid response.'); return value }
const eventsUrl = API_BASE_URL + '/api/v1/student-portal/events'
const feedParams = '?page=1&pageSize=100'
const eventRow = row => ({
  ...row,
  source: 'event',
  title: row.eventName,
  categoryName: 'Events',
  priorityName: '—',
  status: 'active',
})
const examDateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
const examTime = value => /^\d{2}:\d{2}/.test(String(value ?? '')) ? String(value).slice(0, 5) : ''

function upcomingExamNotices(rows, now = Date.now()) {
  const notices = new Map()
  for (const row of rows) {
    const id = row.examScheduleId
    const day = String(row.examDate ?? '').slice(0, 10)
    if (id == null || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue
    const status = norm(String(row.statusValue ?? row.status ?? ''))
    if (status && !['1', 'true', 'active', 'scheduled', 'published', 'upcoming'].includes(status)) continue
    const startTime = examTime(row.startTime)
    const endTime = examTime(row.endTime)
    const startsAt = dateTime(`${day}T${startTime || '00:00'}:00+05:30`)
    const endsAt = dateTime(`${day}T${endTime || '23:59'}:00+05:30`)
    if (startsAt == null || endsAt == null || endsAt <= now) continue

    notices.set(String(id), {
      ...row,
      source: 'exam-schedule',
      title: [row.examName || 'Exam scheduled', row.subjectName || row.subjectCode].filter(Boolean).join(' · '),
      description: row.instructions || row.examDescription || '',
      categoryName: 'Examination',
      priorityName: '—',
      status: 'active',
      examDateLabel: examDateFormat.format(startsAt),
      examTimeLabel: [startTime, endTime].filter(Boolean).join('–'),
      startsAt,
      validTill: new Date(endsAt).toISOString(),
    })
  }
  return [...notices.values()].sort((a, b) => a.startsAt - b.startsAt)
}

const optionalNoticeFeedUnavailable = error =>
  error?.status === 404 || (error?.status === 403 &&
    /no permission mapping exists for this api endpoint/i.test(error.backendMessage || error.message || ''))

async function loadFeeds() {
  const [notices, events, exams] = await Promise.allSettled([
    studentAnnouncementsApi.list({ page: 1, pageSize: 100 }).then(rowsOf),
    authenticatedRequest(eventsUrl + feedParams).then(response => rowsOf(response?.data).map(eventRow)),
    studentExaminationApi.getSchedule().then(rowsOf).then(upcomingExamNotices),
  ])
  const warnings = []
  if (notices.status === 'rejected' && !optionalNoticeFeedUnavailable(notices.reason))
    warnings.push(notices.reason?.message || 'Announcements could not be loaded.')
  if (events.status === 'rejected')
    warnings.push(events.reason?.message || 'Events could not be loaded.')

  if (exams.status === 'rejected')
    warnings.push('Exam schedule announcements could not be loaded.')

  const rows = [...(notices.status === 'fulfilled' ? notices.value : []),
    ...(events.status === 'fulfilled' ? events.value : [])]
  const sortDate = row => dateTime(published(row) || row.startAt) || 0
  rows.sort((a, b) => sortDate(b) - sortDate(a))
  if (exams.status === 'fulfilled') rows.unshift(...exams.value)
  return { rows, error: warnings.join(' ') }
}

const eventDate = value => {
  const time = dateTime(value)
  return time == null ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(time)
}
const attachmentsOf = row => Array.isArray(row.attachments) ? row.attachments : Array.isArray(row.files) ? row.files : []
const fileUrl = file => {
  const raw = file.downloadUrl || file.viewUrl || file.fileUrl || file.url
  if (!raw) return ''
  try { const url = new URL(raw, window.location.origin); return ['http:', 'https:'].includes(url.protocol) ? url.href : '' } catch { return '' }
}
const fileSize = value => { const n = Number(value); if (!Number.isFinite(n) || n < 0) return ''; return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB` }

function Badge({ type, value, tone }) {
  const key = tone || norm(value).replace(/[^a-z0-9]+/g, '-')
  return <span className={`sa-badge sa-badge--${type}-${key}`}>{value}</span>
}

function AnnouncementDetails({ record, onClose }) {
  const [attachmentError, setAttachmentError] = useState('')
  if (!record) return null
  const openAttachment = (file, inline) => {
    setAttachmentError('')
    openAnnouncementAttachment(file, { inline })
      .catch(error => setAttachmentError(error.message || 'Unable to open the attachment.'))
  }
  const Icon = categoryIcon(categoryKey(record)), files = attachmentsOf(record)
  const details = record.source === 'event'
    ? [['Event ID', record.eventId], ['Event type', record.eventType], ['Venue', record.venue],
      ['Starts', eventDate(record.startAt)], ['Ends', eventDate(record.endAt)]]
    : record.source === 'exam-schedule'
      ? [['Examination', record.examName], ['Subject', [record.subjectName, record.subjectCode].filter(Boolean).join(' · ')],
        ['Exam date', record.examDateLabel], ['Time', record.examTimeLabel], ['Reporting time', examTime(record.reportingTime)],
        ['Room', record.classroomName || record.classroomCode], ['Section', record.sectionName || record.sectionCode]]
      : [['Announcement ID', record.announcementId ?? record.id], ['Circular / Ref No.', record.referenceNo], ['Audience', record.audienceLabel || record.targetAudience],
      ['Published on', dateLabel(published(record))], ['Valid till', dateLabel(validTill(record))],
      ...(record.holidayDate ? [['Holiday date', `${dateLabel(record.holidayDate)}${record.holidayEndDate && record.holidayEndDate !== record.holidayDate ? ` to ${dateLabel(record.holidayEndDate)}` : ''}`]] : []),
      ['Published by', record.publishedByName || record.publisherName || record.createdByName || record.publishedBy],
      ['Target course', record.courseName], ['Target branch', record.branchName], ['Target semester', record.semesterName]]
  return <div className="sa-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="sa-dialog" role="dialog" aria-modal="true" aria-labelledby="sa-dialog-title">
    <header><span className="sa-dialog-icon"><Icon /></span><div><small>Announcement details</small><h2 id="sa-dialog-title">{title(record)}</h2></div><button className="sa-close" onClick={onClose} aria-label="Close"><FiX /></button></header>
    <div className="sa-badges"><Badge type="category" value={category(record)} /><Badge type="priority" value={priority(record)} /><Badge type="status" value={statusOf(record)} /></div>
    <dl className="sa-detail-grid">{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{text(value)}</dd></div>)}</dl>
    <section className="sa-description"><h3>Description</h3><div>{description(record) || <span className="sa-muted">No description provided.</span>}</div></section>
    {files.length > 0 && <section className="sa-attachments"><h3>Attachments</h3>{files.map((file, index) => { const href = fileUrl(file), name = file.fileName || file.originalName || file.name || 'Attachment', size = fileSize(file.fileSize ?? file.sizeBytes ?? file.size); return <article key={file.attachmentId ?? file.id ?? index}><FiFileText /><div><strong>{name}</strong><small>{text(file.fileType || file.contentType || file.extension)}{size ? ` · ${size}` : ''}{file.uploadedAt ? ` · Uploaded ${dateLabel(file.uploadedAt)}` : ''}</small></div>{href && (file.downloadUrl || file.viewUrl) ? <div className="sa-file-actions"><button type="button" className="sa-button sa-button--small" onClick={() => openAttachment(file, true)}>View</button><button type="button" className="sa-button sa-button--small" onClick={() => openAttachment(file, false)}><FiDownload /> Download</button></div> : href ? <div className="sa-file-actions"><a className="sa-button sa-button--small" href={href} target="_blank" rel="noreferrer">View</a><a className="sa-button sa-button--small" href={href} download={name}><FiDownload /> Download</a></div> : <small className="sa-file-unavailable">File unavailable</small>}</article> })}</section>}
    {attachmentError && <p role="alert">{attachmentError}</p>}
    {record.source !== 'exam-schedule' && norm(category(record)) === 'examination' && <AnnouncementPrintDocuments announcement={record} />}
    <footer>{record.source === 'exam-schedule' && <Link className="sa-button" to="/student-portal/exams">View Exam Schedule</Link>}
      <button className="sa-button sa-button--primary" onClick={onClose}>Close</button></footer>
  </section></div>
}

export default function StudentAnnouncements() {
  const [state, setState] = useState({ loading: true, rows: [], error: '' })
  const [retry, setRetry] = useState(0), [tab, setTab] = useState('all')
  const [searchText, setSearchText] = useState(''), [categoryFilter, setCategoryFilter] = useState(''), [priorityFilter, setPriorityFilter] = useState(''), [statusFilter, setStatusFilter] = useState('')
  const [filters, setFilters] = useState({ search: '', category: '', priority: '', status: '' })
  const [page, setPage] = useState(1), [selected, setSelected] = useState(null)
  const detailRequest = useRef(0)

  useEffect(() => {
    let active = true
    setState(value => ({ ...value, loading: true, error: '' }))
    loadFeeds().then(result => {
      if (active) setState({ loading: false, ...result })
    })
    return () => { active = false }
  }, [retry])

  const viewDetails = async row => {
    const requestId = ++detailRequest.current
    if (row.source === 'exam-schedule') {
      setSelected(row)
      return
    }
    if (row.source === 'event') {
      try {
        const response = await authenticatedRequest(eventsUrl + '/' + encodeURIComponent(row.eventId))
        if (String(response?.data?.eventId) !== String(row.eventId)) throw new Error('Event details are unavailable.')
        if (requestId === detailRequest.current) setSelected(eventRow(response.data))
      } catch (error) {
        if (requestId === detailRequest.current)
          setState(value => ({ ...value, error: error.message || 'Could not load event details.' }))
      }
      return
    }

    const id = row.announcementId ?? row.id
    let data = row
    try {
      if (id != null) {
        data = await studentAnnouncementsApi.get(id)
        if (!row.isRead) announcementsApi.markRead(id).catch(() => {})
        setState(value => ({ ...value, rows: value.rows.map(item => (item.announcementId ?? item.id) === id ? { ...item, isRead: true } : item) }))
      }
    }
    catch { /* Keep the original list details when the notice details request fails. */ }
    if (requestId === detailRequest.current) setSelected(data)
  }

  const computed = useMemo(() => state.rows.map(row => ({ ...row, _status: statusOf(row), _category: categoryKey(row) })), [state.rows])
  const categories = [...new Set(state.rows.map(category).filter(Boolean))], priorities = [...new Set(state.rows.map(priority).filter(Boolean))]
  const filtered = useMemo(() => computed.filter(row => {
    const terms = `${title(row)} ${description(row)}`.toLowerCase()
    const tabMatch = tab === 'all' || (tab === 'important' ? isImportant(row) : row._category === tab)
    return tabMatch && (!filters.search || terms.includes(filters.search)) && (!filters.category || category(row) === filters.category) && (!filters.priority || priority(row) === filters.priority) && (!filters.status || row._status === filters.status)
  }), [computed, filters, tab])
  const pageSize = 5, pageCount = Math.max(1, Math.ceil(filtered.length / pageSize)), currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const now = Date.now(), recent = state.rows.filter(row => { const date = dateTime(published(row)); return date != null && date <= now && date >= now - 7 * 86400000 }).length
  const counts = [state.rows.length, recent, state.rows.filter(isImportant).length, state.rows.filter(row => categoryKey(row) === 'general').length]
  const apply = event => { event.preventDefault(); setFilters({ search: searchText.trim().toLowerCase(), category: categoryFilter, priority: priorityFilter, status: statusFilter }); setPage(1) }
  const clear = () => { setSearchText(''); setCategoryFilter(''); setPriorityFilter(''); setStatusFilter(''); setFilters({ search: '', category: '', priority: '', status: '' }); setTab('all'); setPage(1) }

  return <main className="portal-page student-announcements">
    <header className="sa-heading"><span className="sa-heading-icon"><FiBell /></span><div><h1>Announcements</h1><p>Stay updated with the latest college announcements and notifications.</p></div></header>
    <section className="sa-summary" aria-label="Announcement summary">{[['blue', FiBell, 'Total Announcements'], ['purple', FiCalendar, 'Recent (Last 7 Days)'], ['green', FiCheckCircle, 'Important Notices'], ['orange', FiStar, 'General Updates']].map(([tone, Icon, label], index) => <article className={`sa-summary-card sa-summary-card--${tone}`} key={tone}><span><Icon /></span><div><strong>{state.loading ? '—' : counts[index]}</strong><small>{label}</small></div></article>)}</section>
    <form className="sa-filters" onSubmit={apply}><label className="sa-search"><FiSearch /><input value={searchText} onChange={event => setSearchText(event.target.value)} placeholder="Search announcements..." aria-label="Search announcements" /></label><select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)} aria-label="Category"><option value="">All Categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select><select value={priorityFilter} onChange={event => setPriorityFilter(event.target.value)} aria-label="Priority"><option value="">All Priority</option>{priorities.map(value => <option key={value}>{value}</option>)}</select><select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} aria-label="Status"><option value="">All Status</option>{['active', 'expired', 'scheduled', 'archived'].map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select><button className="sa-button sa-button--primary" type="submit"><FiSearch /> Search</button><button className="sa-button" type="button" onClick={clear}><FiRefreshCw /> Clear</button></form>
    <nav className="sa-tabs" aria-label="Announcement categories">{TABS.map(([key, label]) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => { setTab(key); setPage(1) }}>{key === 'important' ? <FiStar /> : key === 'academic' ? <FiBookOpen /> : key === 'events' ? <FiCalendar /> : key === 'general' ? <FiFileText /> : <FiBell />}{label}</button>)}</nav>
    {state.loading ? <div className="sa-state" role="status">Loading announcements…</div> : state.error && !state.rows.length ? <div className="sa-state sa-state--error" role="alert"><span>{state.error}</span><button className="sa-button" onClick={() => setRetry(value => value + 1)}>Retry</button></div> : <>
      {state.error && <div className="sa-state sa-state--error" role="alert"><span>{state.error}</span><button className="sa-button" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}
      <section className="sa-table-card"><div className="sa-table-scroll"><table><thead><tr><th>#</th><th>Title</th><th>Category</th><th>Priority</th><th>Published On</th><th>Valid Till</th><th>Status</th><th>Action</th></tr></thead><tbody>{visible.map((row, index) => { const Icon = categoryIcon(row._category); return <tr key={row.source === 'exam-schedule' ? 'exam-' + row.examScheduleId : row.source === 'event' ? 'event-' + row.eventId : row.announcementId ?? row.id ?? index}><td>{(currentPage - 1) * pageSize + index + 1}</td><td className="sa-title">{title(row)}</td><td><Badge type="category" tone={row._category} value={<><Icon />{category(row)}</>} /></td><td><Badge type="priority" tone={norm(priority(row))} value={priority(row)} /></td><td>{dateLabel(published(row))}</td><td>{dateLabel(validTill(row))}</td><td><Badge type="status" tone={row._status} value={row._status[0].toUpperCase() + row._status.slice(1)} /></td><td><button className="sa-button sa-button--small" onClick={() => viewDetails(row)}><FiEye /> View</button></td></tr> })}</tbody></table></div>
      {!visible.length && <div className="sa-empty"><FiBell /><strong>{state.rows.length ? 'No announcements match these filters.' : 'No announcements are available yet.'}</strong><p>{state.rows.length ? 'Change or clear your filters to see more records.' : 'Published college announcements will appear here.'}</p></div>}
      <footer className="sa-pagination"><span>Showing {filtered.length ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} announcements</span><div><button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>{Array.from({ length: pageCount }, (_, index) => index + 1).map(value => <button className={currentPage === value ? 'current' : ''} key={value} onClick={() => setPage(value)}>{value}</button>)}<button disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></div></footer>
      </section>
      <aside className="sa-info"><FiInfo /><div><strong>Important Information</strong><ul><li>Check this section regularly for important updates.</li><li>Contact your academic coordinator for any queries.</li><li>Stay informed about examinations, events and college policies.</li></ul></div></aside>
    </>}
    <AnnouncementDetails record={selected} onClose={() => setSelected(null)} />
  </main>
}
