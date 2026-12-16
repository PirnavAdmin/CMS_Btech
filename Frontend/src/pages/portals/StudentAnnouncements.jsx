import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiBell, FiBookOpen, FiCalendar, FiCheckCircle, FiDownload, FiEye, FiFileText, FiInfo, FiRefreshCw, FiSearch, FiStar, FiX } from 'react-icons/fi'
import { ANNOUNCEMENT_READ_CHANGED, API_BASE_URL, announcementsApi, authenticatedRequest, studentAnnouncementsApi, studentExaminationApi } from '../../api/apiEndpoints'
import AnnouncementPrintDocuments from '../../components/AnnouncementPrintDocuments'
import AnnouncementPdfDownload from '../../components/AnnouncementPdfDownload'
import './student-announcements.css'

const TABS = [['all', 'All Announcements'], ['holiday', 'Holidays'], ['important', 'Important'], ['academic', 'Academic'], ['examination', 'Examinations'], ['events', 'Events'], ['general', 'General']]
const EMPTY_FILTERS = { search: '', category: '', priority: '', status: '' }
const text = value => value == null || String(value).trim() === '' ? '—' : String(value)
const norm = value => String(value || '').trim().toLowerCase()
const title = row => row.title || row.announcementTitle || row.subject || 'Untitled announcement'
const description = row => row.description || row.message || row.content || ''
const category = row => String(row.categoryName || row.category || row.announcementCategory || 'General')
const priority = row => row.priorityName || row.priority || ''
const published = row => row.publishedOn || row.publishedAt || row.publishDate || row.createdAt
const validTill = row => row.validTill || row.validUntil || row.expiryDate || row.endDate
const dateTime = value => { const result = value ? new Date(value).getTime() : NaN; return Number.isFinite(result) ? result : null }
const dateLabel = value => { const time = dateTime(value); return time == null ? '—' : dateFormat.format(time) }
const categoryKey = row => norm(category(row)).replace(/[^a-z]/g, '')
const categoryIcon = key => key === 'academic' ? FiBookOpen : key === 'events' || key === 'holiday' ? FiCalendar : key === 'important' ? FiStar : FiFileText
const isImportant = row => Boolean(row.isImportant || row.important) || categoryKey(row) === 'important' || norm(priority(row)) === 'high'
const statusOf = row => {
  const actual = norm(row.status || row.announcementStatus)
  if (['active', 'expired', 'scheduled', 'archived'].includes(actual)) return actual
  const now = Date.now(), start = dateTime(published(row)), end = dateTime(endDate(row))
  if (start != null && start > now) return 'scheduled'
  if (end != null && end < now) return 'expired'
  return 'active'
}
const rowsOf = value => { if (!Array.isArray(value)) throw new Error('The announcements service returned an invalid response.'); return value }
const eventsUrl = API_BASE_URL + '/api/v1/student-portal/events'
const announcementsUrl = API_BASE_URL + '/api/v1/announcements'
const feedSize = 100
const eventRow = row => ({
  ...row,
  source: 'event',
  title: row.eventName,
  categoryName: 'Events',
})
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
const dateTimeFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const examTime = value => /^\d{1,2}:\d{2}/.exec(String(value ?? ''))?.[0].padStart(5, '0') || ''
const examTimeRange = (start, end) => [examTime(start), examTime(end)].filter(Boolean).join(' – ')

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
      status: 'active',
      startsAt,
      validTill: new Date(endsAt).toISOString(),
    })
  }
  return [...notices.values()].sort((a, b) => a.startsAt - b.startsAt)
}

const optionalNoticeFeedUnavailable = error =>
  error?.status === 404 || (error?.status === 403 &&
    /no permission mapping exists for this api endpoint/i.test(error.backendMessage || error.message || ''))

async function loadPagedFeed(url, signal) {
  const rows = []
  for (let page = 1; ; page += 1) {
    const response = await authenticatedRequest(`${url}?page=${page}&pageSize=${feedSize}`, { signal })
    const data = response?.data ?? response
    const items = rowsOf(Array.isArray(data) ? data : data?.items)
    rows.push(...items)
    const pagination = response?.pagination ?? data?.pagination
    const hasMore = pagination?.hasMore ?? (Number.isFinite(Number(data?.total)) && page * feedSize < Number(data.total))
    if (!hasMore || !items.length) return rows
  }
}

async function loadFeeds(signal) {
  const [notices, events, exams] = await Promise.allSettled([
    loadPagedFeed(announcementsUrl, signal),
    loadPagedFeed(eventsUrl, signal).then(rows => rows.map(eventRow)),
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
  return time == null ? '—' : dateTimeFormat.format(time)
}
const primaryDate = row => {
  if (row.source === 'exam-schedule') return ['Exam date', dateLabel(row.examDate)]
  if (row.source === 'event') return ['Starts', dateLabel(row.startAt)]
  return ['Published', dateLabel(published(row))]
}
const endDate = row => row.source === 'event' ? row.endAt : validTill(row)
const statusLabel = status => status[0].toUpperCase() + status.slice(1)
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

function examDetails(schedule) {
  return [
    ['Examination', schedule.examName], ['Exam code', schedule.examCode],
    ['Subject', [schedule.subjectName, schedule.subjectCode].filter(Boolean).join(' · ')],
    ['Exam type', schedule.examTypeName], ['Academic year', schedule.academicYearName || schedule.academicYear],
    ['Semester', schedule.semesterName], ['Section', schedule.sectionName || schedule.sectionCode],
    ['Exam date', dateLabel(schedule.examDate)], ['Exam time', examTimeRange(schedule.startTime, schedule.endTime)],
    ['Reporting time', examTime(schedule.reportingTime)], ['Examination centre', schedule.classroomName || schedule.classroomCode],
    ['Room number', schedule.classroomCode],
  ]
}

function AnnouncementDetails({ record, onClose }) {
  const dialog = useRef(null)
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => { if (element.open) element.close() }
  }, [])

  const Icon = categoryIcon(categoryKey(record)), files = attachmentsOf(record)
  const isScheduledExam = record.source === 'exam-schedule'
  const details = record.source === 'event'
    ? [['Event type', record.eventType], ['Venue', record.venue],
      ['Starts', eventDate(record.startAt)], ['Ends', eventDate(record.endAt)]]
    : isScheduledExam
      ? examDetails(record)
      : [['Circular / Ref No.', record.referenceNo], ['Audience', record.audienceLabel || record.targetAudience],
      ['Published on', eventDate(published(record))], ['Valid till', validTill(record) ? eventDate(validTill(record)) : 'No expiry'],
      ...(record.holidayDate ? [['Holiday date', `${dateLabel(record.holidayDate)}${record.holidayEndDate && record.holidayEndDate !== record.holidayDate ? ` to ${dateLabel(record.holidayEndDate)}` : ''}`]] : []),
      ['Published by', record.publishedByName || record.publisherName || record.createdByName],
      ['College', record.collegeName], ['Target department', record.departmentName], ['Target course', record.courseName],
      ['Target branch', record.branchName], ['Target semester', record.semesterName]]
  const linkedExam = !isScheduledExam ? record.examSchedule : null
  const displayStatus = statusOf(record)

  return <dialog ref={dialog} className="sa-dialog" aria-labelledby="sa-dialog-title"
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="sa-dialog-frame">
      <header className="sa-dialog-header">
        <span className="sa-dialog-icon" aria-hidden="true"><Icon /></span>
        <div><small>{category(record)}</small><h2 id="sa-dialog-title">{title(record)}</h2></div>
        <button type="button" className="sa-close" onClick={onClose} aria-label="Close preview" autoFocus><FiX /></button>
      </header>
      <div className="sa-dialog-body">
        <div className="sa-badges">
          <Badge type="status" tone={displayStatus} value={statusLabel(displayStatus)} />
          {priority(record) && <Badge type="priority" value={priority(record)} />}
        </div>
        <DetailGrid details={details} />
        {description(record) && <section className="sa-description"><h3>{isScheduledExam ? 'Instructions' : 'Description'}</h3><div>{description(record)}</div></section>}
        {linkedExam && <section className="sa-description">
          <h3>Examination schedule</h3><DetailGrid details={examDetails(linkedExam)} />
          {linkedExam.instructions && <div>{linkedExam.instructions}</div>}
        </section>}
        {files.length > 0 && <section className="sa-attachments"><h3>Attachments</h3>{files.map((file, index) => { const href = fileUrl(file), name = file.fileName || file.originalName || file.name || 'Attachment', size = fileSize(file.fileSize ?? file.sizeBytes ?? file.size); return <article key={file.attachmentId ?? file.id ?? index}><FiFileText /><div><strong>{name}</strong><small>{text(file.fileType || file.contentType || file.extension)}{size ? ` · ${size}` : ''}{file.uploadedAt ? ` · Uploaded ${dateLabel(file.uploadedAt)}` : ''}</small></div>{href ? <div className="sa-file-actions"><a className="sa-button sa-button--small" href={href} target="_blank" rel="noreferrer">View</a><a className="sa-button sa-button--small" href={href} download={name}><FiDownload /> Download</a></div> : <small className="sa-file-unavailable">File unavailable</small>}</article> })}</section>}
        {record.pdfAttachment && <AnnouncementPdfDownload id={record.announcementId ?? record.id} collegeId={record.collegeId} file={record.pdfAttachment} />}
        {!isScheduledExam && norm(category(record)) === 'examination' && <AnnouncementPrintDocuments announcement={record} />}
      </div>
      <footer className="sa-dialog-footer">
        {(isScheduledExam || linkedExam) && <Link className="sa-button" to="/student-portal/exams">View Exam Schedule</Link>}
        <button type="button" className="sa-button sa-button--primary" onClick={onClose}>Close</button>
      </footer>
    </div>
  </dialog>
}

function DetailGrid({ details }) {
  return <dl className="sa-detail-grid">{details.filter(([, value]) => value && value !== '—')
    .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

export default function StudentAnnouncements() {
  const [state, setState] = useState({ loading: true, rows: [], error: '' })
  const [retry, setRetry] = useState(0), [tab, setTab] = useState('all')
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [page, setPage] = useState(1), [selected, setSelected] = useState(null)
  const detailRequest = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    setState(value => ({ ...value, loading: true, error: '' }))
    loadFeeds(controller.signal).then(result => {
      if (!controller.signal.aborted) setState({ loading: false, ...result })
    })
    return () => controller.abort()
  }, [retry])

  const viewDetails = async row => {
    const requestId = ++detailRequest.current
    setSelected(row)
    if (row.source === 'exam-schedule') return
    if (row.source === 'event') {
      try {
        const response = await authenticatedRequest(eventsUrl + '/' + encodeURIComponent(row.eventId))
        if (String(response?.data?.eventId) !== String(row.eventId)) throw new Error('Event details are unavailable.')
        if (requestId === detailRequest.current) setSelected(eventRow({ ...row, ...response.data }))
      } catch (error) {
        // The event feed already contains the venue and date range.
      }
      return
    }

    const id = row.announcementId ?? row.id
    let data = row
    try {
      if (id != null) {
        data = { ...row, ...await studentAnnouncementsApi.get(id) }
        if (!row.isRead) {
          announcementsApi.markRead(id).then(() => {
            setState(value => ({ ...value, rows: value.rows.map(item => (item.announcementId ?? item.id) === id ? { ...item, isRead: true } : item) }))
            window.dispatchEvent(new Event(ANNOUNCEMENT_READ_CHANGED))
          }).catch(() => {})
        }
      }
    }
    catch { /* Keep the original list details when the notice details request fails. */ }
    if (requestId === detailRequest.current) setSelected(data)
  }
  const closeDetails = () => {
    detailRequest.current += 1
    setSelected(null)
  }

  const computed = useMemo(() => state.rows.map(row => ({ ...row, _status: statusOf(row), _category: categoryKey(row) })), [state.rows])
  const categories = [...new Set(state.rows.map(category).filter(Boolean))], priorities = [...new Set(state.rows.map(priority).filter(Boolean))]
  const filtered = useMemo(() => computed.filter(row => {
    const terms = `${title(row)} ${description(row)}`.toLowerCase()
    const tabMatch = tab === 'all' || (tab === 'important' ? isImportant(row) : row._category === tab)
    return tabMatch && terms.includes(norm(filters.search)) && (!filters.category || category(row) === filters.category) && (!filters.priority || priority(row) === filters.priority) && (!filters.status || row._status === filters.status)
  }), [computed, filters, tab])
  const pageSize = 5, pageCount = Math.max(1, Math.ceil(filtered.length / pageSize)), currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const now = Date.now(), recent = state.rows.filter(row => { const date = dateTime(published(row)); return date != null && date <= now && date >= now - 7 * 86400000 }).length
  const counts = [state.rows.length, recent, state.rows.filter(isImportant).length, state.rows.filter(row => categoryKey(row) === 'general').length]
  const changeFilter = (key, value) => { setFilters(current => ({ ...current, [key]: value })); setPage(1) }
  const clear = () => { setFilters(EMPTY_FILTERS); setTab('all'); setPage(1) }

  return <main className="portal-page student-announcements">
    <header className="sa-heading"><span className="sa-heading-icon"><FiBell /></span><div><h1>Announcements</h1><p>Stay updated with the latest college announcements and notifications.</p></div></header>
    <section className="sa-summary" aria-label="Announcement summary">{[['blue', FiBell, 'Total Announcements'], ['purple', FiCalendar, 'Recent (Last 7 Days)'], ['green', FiCheckCircle, 'Important Notices'], ['orange', FiStar, 'General Updates']].map(([tone, Icon, label], index) => <article className={`sa-summary-card sa-summary-card--${tone}`} key={tone}><span><Icon /></span><div><strong>{state.loading ? '—' : counts[index]}</strong><small>{label}</small></div></article>)}</section>
    <div className="sa-filters">
      <label className="sa-search"><FiSearch aria-hidden="true" /><input name="search" type="search" value={filters.search} onChange={event => changeFilter('search', event.target.value)} placeholder="Search announcements…" aria-label="Search announcements" /></label>
      <select name="category" value={filters.category} onChange={event => changeFilter('category', event.target.value)} aria-label="Category"><option value="">All Categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select>
      <select name="priority" value={filters.priority} onChange={event => changeFilter('priority', event.target.value)} aria-label="Priority"><option value="">All Priorities</option>{priorities.map(value => <option key={value}>{value}</option>)}</select>
      <select name="status" value={filters.status} onChange={event => changeFilter('status', event.target.value)} aria-label="Status"><option value="">All Statuses</option>{['active', 'expired', 'scheduled', 'archived'].map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}</select>
      <button className="sa-button" type="button" onClick={clear}><FiRefreshCw /> Clear</button>
    </div>
    <nav className="sa-tabs" aria-label="Announcement categories">{TABS.map(([key, label]) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => { setTab(key); setPage(1) }}>{key === 'important' ? <FiStar /> : key === 'academic' ? <FiBookOpen /> : key === 'events' ? <FiCalendar /> : key === 'general' ? <FiFileText /> : <FiBell />}{label}</button>)}</nav>
    {state.loading ? <div className="sa-state" role="status">Loading announcements…</div> : state.error && !state.rows.length ? <div className="sa-state sa-state--error" role="alert"><span>{state.error}</span><button className="sa-button" onClick={() => setRetry(value => value + 1)}>Retry</button></div> : <>
      {state.error && <div className="sa-state sa-state--error" role="alert"><span>{state.error}</span><button className="sa-button" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}
      <section className="sa-table-card"><div className="sa-table-scroll"><table>
        <thead><tr>{['#', 'Title', 'Category', 'Priority', 'Date', 'Valid Till', 'Status', 'Action'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{visible.map((row, index) => {
          const Icon = categoryIcon(row._category)
          const [dateType, date] = primaryDate(row)
          const expires = endDate(row)
          const rowKey = row.source === 'exam-schedule' ? `exam-${row.examScheduleId}` : row.source === 'event' ? `event-${row.eventId}` : row.announcementId ?? row.id ?? index
          return <tr key={rowKey}>
            <td>{(currentPage - 1) * pageSize + index + 1}</td>
            <td className="sa-title">{title(row)}</td>
            <td><Badge type="category" tone={row._category} value={<><Icon />{category(row)}</>} /></td>
            <td>{priority(row) ? <Badge type="priority" value={priority(row)} /> : <span className="sa-muted">Not set</span>}</td>
            <td className="sa-date-cell"><small>{dateType}</small>{date}</td>
            <td>{expires ? dateLabel(expires) : <span className="sa-muted">No expiry</span>}</td>
            <td><Badge type="status" tone={row._status} value={statusLabel(row._status)} /></td>
            <td><button type="button" className="sa-button sa-button--small" aria-label={`View ${title(row)}`} onClick={() => viewDetails(row)}><FiEye aria-hidden="true" /> View</button></td>
          </tr>
        })}</tbody>
      </table></div>
      {!visible.length && <div className="sa-empty"><FiBell /><strong>{state.rows.length ? 'No announcements match these filters.' : 'No announcements are available yet.'}</strong><p>{state.rows.length ? 'Change or clear your filters to see more records.' : 'Published college announcements will appear here.'}</p></div>}
      <footer className="sa-pagination">
        <span>Showing {filtered.length ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} announcements</span>
        <nav className="sa-page-controls" aria-label="Announcement pages">
          <button type="button" className="sa-button sa-page-button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <span className="sa-page-number" aria-live="polite">Page {currentPage} of {pageCount}</span>
          <button type="button" className="sa-button sa-page-button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
        </nav>
      </footer>
      </section>
      <aside className="sa-info"><FiInfo /><div><strong>Important Information</strong><ul><li>Check this section regularly for important updates.</li><li>Contact your academic coordinator for any queries.</li><li>Stay informed about examinations, events and college policies.</li></ul></div></aside>
    </>}
    {selected && <AnnouncementDetails record={selected} onClose={closeDetails} />}
  </main>
}
