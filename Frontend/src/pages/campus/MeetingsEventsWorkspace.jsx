import { useEffect, useId, useRef, useState } from 'react'
import { FiAlertTriangle, FiArrowDown, FiArrowRight, FiArrowUp, FiBell, FiCalendar, FiCheckCircle, FiChevronDown, FiChevronLeft, FiChevronRight, FiFileText, FiFlag, FiMapPin, FiPlus, FiSearch, FiUpload, FiUsers, FiVideo, FiX } from 'react-icons/fi'
import DashboardLayout from '../../layouts/DashboardLayout'
import ViewDialog from '../../components/ViewDialog'
import FilterPanel from '../../components/FilterPanel'
import ExportMenu from '../../components/ExportMenu'
import AnnouncementPrintDocuments from '../../components/AnnouncementPrintDocuments'
import AnnouncementPdfDownload from '../../components/AnnouncementPdfDownload'
import TablePagination from '../../components/TablePagination'
import ScopedModuleNotice from '../../components/ScopedModuleNotice'
import { useAcademic } from '../../context/AcademicContext'
import { useScreenAccess } from '../../auth/ScreenAccess'
import useScopedModule from '../../services/useScopedModule'
import * as api from '../../services/scopedModulesService'
import academicService from '../../services/academicService'
import roomService from '../../services/roomService'
import { loadExaminationData } from '../../services/examinationWorkspaceService'
import { MAX_EVENT_CAPACITY, localDay, validateActivity } from '../../utils/meetingSchedule'
import { CampusServiceEmpty, CampusServiceViews } from './CampusServiceUI'
import './MeetingsEventsWorkspace.css'

const empty = { meetings: [], events: [], announcements: [], registrations: [], attendance: [], minutes: [] }
const path = '/meetings-events'
const label = value => api.statusLabel(value)
const views = [
  ['calendar', 'Calendar', FiCalendar], ['meetings', 'Meetings', FiVideo], ['events', 'Events', FiFlag],
  ['announcements', 'Announcements', FiBell], ['registrations', 'Registrations', FiUsers],
]
const createOptions = [
  ['meeting', 'Meeting', FiVideo],
  ['event', 'Campus event', FiFlag],
  ['announcement', 'Announcement', FiBell],
]
const defaultFilters = { query: '', kind: '', category: '', audience: '', department: '', status: '', from: '', to: '', eventId: '' }
const pageSize = 10
const statusTones = {
  ONGOING: 'green', IN_PROGRESS: 'green', ACTIVE: 'green', CONFIRMED: 'green',
  SCHEDULED: 'blue', UPCOMING: 'blue', PUBLISHED: 'blue', REGISTERED: 'blue',
  COMPLETED: 'violet', ATTENDED: 'violet', CANCELLED: 'rose',
}
const dateTime = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—'
const time = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'
const text = value => value == null || value === '' ? '—' : value
const isCancelled = row => ['CANCELLED', 'ARCHIVED'].includes(api.statusCode(row.status))
const localNowMinute = (minutesAhead = 0) => {
  const d = new Date(Date.now() + minutesAhead * 60000)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}
const formatDayLabel = value => value && Number.isFinite(new Date(`${value}T12:00`).getTime()) ? new Date(`${value}T12:00`).toLocaleDateString([], { dateStyle: 'medium' }) : '—'
const createStatuses = { meeting: ['SCHEDULED'], event: ['DRAFT', 'PUBLISHED'] }
const statusOptions = {
  meeting: [...createStatuses.meeting, 'ONGOING', 'COMPLETED', 'CANCELLED'],
  event: [...createStatuses.event, 'ONGOING', 'COMPLETED', 'CANCELLED'],
  announcement: ['ACTIVE', 'SCHEDULED', 'DRAFT', 'ARCHIVED'],
}
const announcementCategories = ['Holiday', 'Academic', 'Examination', 'Events', 'Important', 'General']
const audienceOptions = [
  ['ALL', 'All Campus (Students, Faculty & Staff)'],
  ['STUDENTS', 'Students Only'],
  ['FACULTY', 'Faculty & HODs Only'],
  ['STAFF', 'Non-Teaching Staff Only'],
]
const columns = {
  calendar: [['title', 'Activity'], ['activityType', 'Type'], ['start', 'Starts'], ['end', 'Ends'], ['venue', 'Venue'], ['status', 'Status']],
  meetings: [['title', 'Meeting Title'], ['start', 'Date & Time'], ['department', 'Department'], ['venue', 'Venue'], ['organizer', 'Organizer'], ['status', 'Status']],
  events: [['title', 'Event Name'], ['category', 'Category'], ['start', 'Date & Time'], ['venue', 'Venue'], ['places', 'Registrations / Capacity'], ['status', 'Status']],
  announcements: [['title', 'Notice / Circular'], ['category', 'Category'], ['audienceLabel', 'Audience'], ['scheduleSummary', 'Schedule / Holiday'], ['status', 'Status'], ['readSummary', 'Reads']],
  registrations: [['studentName', 'Participant Name'], ['participantCode', 'Student / Faculty ID'], ['eventTitle', 'Event'], ['department', 'Department'], ['registeredAt', 'Registration Date'], ['status', 'Status']],
}

export default function MeetingsEventsWorkspace() {
  const academic = useAcademic()
  return <Workspace key={`${academic.selectedCollegeId}:${academic.selectedAcademicYearId}`} academic={academic} />
}

function Workspace({ academic }) {
  const { selectedCollegeId: collegeId, selectedAcademicYearId: academicYearId } = academic
  const scope = { collegeId, academicYearId, enabled: Boolean(collegeId) }
  const { data, state, reload, mutate } = useScopedModule(api.loadMeetingsEvents, scope, empty)
  const { canAction } = useScreenAccess()
  const [tab, setTab] = useState('calendar')
  const [filters, setFilters] = useState(defaultFilters)
  const [selectedDate, setSelectedDate] = useState(() => localDay(new Date()))
  const [view, setView] = useState('month')
  const [page, setPage] = useState(1)
  const [dateOrder, setDateOrder] = useState('descending')
  const [editor, setEditor] = useState(null)
  const [detail, setDetail] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [notice, setNotice] = useState('')
  const [departments, setDepartments] = useState([])
  const [rooms, setRooms] = useState([])
  const [academics, setAcademics] = useState({ courses: [], branches: [], semesters: [] })
  const [people, setPeople] = useState({ students: [], faculty: [] })
  const [lookupError, setLookupError] = useState('')
  const changeFilter = (key, value) => { setFilters(current => ({ ...current, [key]: value })); setPage(1) }
  const resetFilters = () => { setFilters(defaultFilters); setPage(1) }
  const toggleDateOrder = () => {
    setDateOrder(current => current === 'descending' ? 'ascending' : 'descending')
    setPage(1)
  }
  const changeTab = item => {
    if (item === tab) return
    setTab(item)
    resetFilters()
    setDateOrder('descending')
  }
  useEffect(() => {
    if (!collegeId) return
    let active = true
    Promise.allSettled([
      academicService.getDepartments(true),
      roomService.getRooms(),
      api.list('students', { collegeId }),
      api.list('faculty', { collegeId }),
      academicService.getCourses({}, true),
      academicService.getBranches(null, true),
      academicService.getSemesters(null, true),
    ]).then(results => {
      if (!active) return
      const values = results.map(result => result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : [])
      setDepartments(values[0]); setRooms(values[1]); setPeople({ students: values[2], faculty: values[3] })
      setAcademics({ courses: values[4], branches: values[5], semesters: values[6] })
      if (results.slice(0, 4).some(result => result.status === 'rejected')) setLookupError('Some department, room or participant choices could not be loaded. Try refreshing the page.')
    })
    return () => { active = false }
  }, [collegeId])
  const all = [
    ...data.meetings.map(row => ({ ...row, kind: 'meeting' })),
    ...data.events.map(row => ({ ...row, kind: 'event' })),
    ...(data.announcements || []).map(row => ({
      ...row,
      kind: 'announcement',
      calendarTone: row.isHoliday || String(row.category || '').toLowerCase() === 'holiday' ? 'holiday' : 'announcement',
      scheduleSummary: row.holidayDate
        ? `Holiday: ${formatDayLabel(row.holidayDate)}${row.holidayEndDate && row.holidayEndDate !== row.holidayDate ? ` – ${formatDayLabel(row.holidayEndDate)}` : ''}`
        : `Published: ${dateTime(row.publishedOn)}`,
      readSummary: `${row.readCount ?? 0} read`,
    })),
  ]
  const enriched = all.map(row => ({ ...row,
    department: row.department || row.departmentName || departments.find(item => String(item.departmentId || item.id) === String(row.departmentId))?.name || '',
    organizer: row.organizer || people.faculty.find(item => String(item.userId) === String(row.organizerId || row.organizerUserId))?.fullName || '',
    places: `${row.registeredCount ?? '—'} / ${row.capacity || '—'}`,
  }))
  const registrations = data.registrations.map(row => {
    const person = (row.studentId ? people.students : people.faculty).find(item => String(row.studentId || row.userId) === String(row.studentId ? item.studentId || item.id : item.userId))
    return { ...row, participantCode: row.rollNumber || person?.rollNumber || person?.employeeId || row.studentId || row.userId,
      department: row.department || person?.departmentName || person?.branchName }
  })
  const query = filters.query.trim().toLowerCase()
  const filterCount = Object.entries(filters).filter(([key, value]) => key !== 'query' && value).length
  const matches = row => {
    const activity = row.kind ? row : enriched.find(item => item.kind === 'event' && String(item.id) === String(row.eventId))
    const start = activity?.start?.slice(0, 10) || ''
    return (!query || [row.title, row.description, row.referenceNo, row.category, row.audienceLabel, row.studentName, row.participantCode, row.eventTitle, row.venue, row.organizer].some(value => String(value || '').toLowerCase().includes(query))) &&
      (!filters.kind || activity?.kind === filters.kind) &&
      (!filters.category || String(row.category || '').toLowerCase() === filters.category.toLowerCase()) &&
      (!filters.audience || String(row.targetAudience || '').toUpperCase() === filters.audience.toUpperCase()) &&
      (!filters.department || activity?.department === filters.department) &&
      (!filters.status || String(row.status || '').toLowerCase() === filters.status.toLowerCase()) &&
      (!filters.from || (activity?.end || activity?.start || '').slice(0, 10) >= filters.from) &&
      (!filters.to || start <= filters.to) && (!filters.eventId || String(row.eventId) === filters.eventId)
  }
  const activities = enriched.filter(matches).filter(row => row.kind !== 'announcement' || !['DRAFT', 'ARCHIVED'].includes(String(row.rawStatus || '').toUpperCase())).sort((a, b) => String(a.start).localeCompare(String(b.start)))
  const days = tab === 'calendar' && view !== 'agenda' ? calendarDays(selectedDate, view) : []
  const calendarExport = tab === 'calendar' ? activities.filter(item => overlapsDays(item, days[0] || selectedDate, days.at(-1)))
    .map(item => ({ ...item, activityType: label(item.calendarTone || item.kind) })) : []
  const recordKind = { meetings: 'meeting', events: 'event', announcements: 'announcement' }[tab]
  const dateColumn = { meetings: 'start', events: 'start', announcements: 'scheduleSummary', registrations: 'registeredAt' }[tab]
  const recordDate = row => String(row.registeredAt || row.start || row.publishedOn || '')
  const records = (tab === 'registrations' ? registrations : enriched.filter(row => row.kind === recordKind))
    .filter(matches)
    .sort((a, b) => recordDate(a).localeCompare(recordDate(b)) * (dateOrder === 'ascending' ? 1 : -1))
  const totalPages = Math.max(1, Math.ceil(records.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const firstRecord = (currentPage - 1) * pageSize
  const visibleRecords = records.slice(firstRecord, firstRecord + pageSize)
  const [, tabTitle, TabIcon] = views.find(([key]) => key === tab)
  const resource = tab === 'calendar' ? 'meetings' : tab
  const ready = key => !state.loading && !state.waitingForContext && !state.error && !data.resourceErrors?.[key]
  const upcoming = kind => ready(kind === 'meeting' ? 'meetings' : 'events') ? all.filter(row => row.kind === kind && !isCancelled(row) && new Date(row.start) >= new Date()).length : '—'
  const create = kind => {
    if (!canAction(path, 'create')) return
    if (kind === 'announcement' || kind === 'holiday') {
      const isHolidayPreset = kind === 'holiday'
      const holidayDefault = selectedDate || localNowMinute().slice(0, 10)
      setEditor({
        kind: 'announcement',
        form: {
          title: '',
          category: isHolidayPreset ? 'Holiday' : 'General',
          examScheduleId: '',
          priority: isHolidayPreset ? 'High' : 'Medium',
          isImportant: isHolidayPreset,
          isHoliday: isHolidayPreset,
          holidayDate: isHolidayPreset ? holidayDefault : '',
          holidayEndDate: '',
          targetAudience: 'ALL',
          departmentId: '',
          courseId: '',
          branchId: '',
          semesterId: '',
          publishedOn: localNowMinute(),
          validTill: isHolidayPreset ? `${holidayDefault}T23:59` : '',
          status: 'ACTIVE',
          description: '',
        },
      })
      return
    }
    let start = selectedDate + 'T09:00'
    let end = selectedDate + 'T10:00'
    if ((kind === 'meeting' || kind === 'event') && start < localNowMinute()) {
      start = localNowMinute(15)
      end = localNowMinute(75)
      if (kind === 'meeting' && start.slice(0, 10) !== end.slice(0, 10)) {
        const tomorrow = end.slice(0, 10)
        start = tomorrow + 'T09:00'
        end = tomorrow + 'T10:00'
      }
    }
    setEditor({ kind, form: { title: '', start, end, category: kind === 'event' ? 'OTHER' : '', status: kind === 'event' ? 'DRAFT' : 'SCHEDULED', eventId: filters.eventId || '', participantType: 'STUDENT' } })
  }
  const edit = row => {
    if (!canAction(path, 'edit')) return
    if (row.kind === 'announcement') {
      setEditor({
        kind: 'announcement',
        old: row,
        form: {
          ...row,
          description: row.description || '',
          category: row.categoryName || row.category || 'General',
          examScheduleId: row.examScheduleId || '',
          priority: row.priorityName || row.priority || 'Medium',
          targetAudience: row.targetAudience || 'ALL',
          holidayDate: row.holidayDate || '',
          holidayEndDate: row.holidayEndDate || '',
          publishedOn: row.publishedOn?.slice(0, 16) || localNowMinute(),
          validTill: row.validTill?.slice(0, 16) || '',
          status: row.rawStatus || (row.status === 'Archived' ? 'ARCHIVED' : row.status === 'Draft' ? 'DRAFT' : row.status === 'Scheduled' ? 'SCHEDULED' : 'ACTIVE'),
        },
      })
      return
    }
    setEditor({ kind: row.kind, old: row, form: { ...row, start: row.start?.slice(0, 16), end: row.end?.slice(0, 16), deadline: row.deadline?.slice(0, 16), status: api.statusCode(row.status) } })
  }
  const save = async (kind, form, old) => {
    const allowed = canAction(path, old ? 'edit' : 'create')
    if (!allowed) throw new Error('You do not have permission to save this record.')
    const ok = await mutate(() => api.saveMeetingEvent(kind, form, old, scope), { onError: error => { throw error } })
    if (ok) { setEditor(null); setNotice(kind === 'announcement' ? 'Announcement saved.' : 'Record saved.'); if (form.start || form.holidayDate) setSelectedDate((form.holidayDate || form.start).slice(0, 10)) }
  }
  const updateAnnouncementStatus = async (row, status) => {
    if (!canAction(path, 'edit')) return
    const ok = await mutate(() => api.call(`announcements/manage/${row.announcementId || row.id}/status`, { method: 'PATCH', query: { collegeId }, body: { collegeId: Number(collegeId), status } }))
    if (ok) setNotice(`Announcement marked ${api.statusLabel(status)}.`)
  }
  const cancel = async () => {
    const row = confirmation
    if (!row) return
    if (row._deleteAnnouncement) {
      if (!canAction(path, 'delete')) return
      const ok = await mutate(() => api.call(`announcements/manage/${row.announcementId || row.id}`, { method: 'DELETE', query: { collegeId } }))
      if (ok) { setConfirmation(null); setNotice('Announcement deleted.') }
      return
    }
    if (!canAction(path, 'edit')) return
    const ok = await mutate(() => row.eventId && !row.kind
      ? api.call(`events/${row.eventId}/registrations/${row.apiId}/status`, { method: 'PATCH', query: { collegeId }, body: { status: 'CANCELLED' } })
      : row.kind === 'announcement'
        ? api.call(`announcements/manage/${row.announcementId || row.id}/status`, { method: 'PATCH', query: { collegeId }, body: { collegeId: Number(collegeId), status: 'ARCHIVED' } })
        : api.saveMeetingEvent(row.kind, { ...row, status: 'CANCELLED' }, row, scope))
    if (ok) { setConfirmation(null); setNotice(row.kind === 'announcement' ? 'Announcement archived.' : 'Record cancelled.') }
  }
  const showRegistrations = row => {
    changeTab('registrations')
    setFilters({ ...defaultFilters, eventId: String(row.id) })
  }
  const createMenu = <CreateMenu disabled={state.loading || state.saving} onCreate={create} visible={canAction(path, 'create')} />
  const departmentOptions = [...new Set([
    ...departments.map(item => item.name || item.departmentName).filter(Boolean),
    ...enriched.map(row => row.department).filter(Boolean),
  ])]
  const statusFilterOptions = tab === 'announcements'
    ? ['Active', 'Scheduled', 'Draft', 'Expired', 'Archived']
    : tab === 'meetings'
      ? statusOptions.meeting.map(label)
      : tab === 'events'
        ? statusOptions.event.map(label)
        : tab === 'registrations'
          ? [...new Set(['Registered', 'Confirmed', 'Attended', 'Cancelled', ...registrations.map(row => row.status).filter(Boolean)])]
          : [...new Set(['Scheduled', 'Ongoing', 'Published', 'Active', 'Completed', 'Cancelled', 'Draft', 'Archived', ...enriched.map(row => row.status).filter(Boolean)])]
  const filterFields = <>
    {tab === 'calendar' && <Select label="Activity Type" value={filters.kind} onChange={value => changeFilter('kind', value)} options={['meeting', 'event', 'announcement']} />}
    {tab === 'announcements' && <>
      <Select label="Category" value={filters.category} onChange={value => changeFilter('category', value)} options={announcementCategories.map(item => ({ value: item, label: item }))} />
      <Select label="Audience" value={filters.audience} onChange={value => changeFilter('audience', value)} options={audienceOptions.map(([value, name]) => ({ value, label: name }))} />
    </>}
    <Select label="Department" value={filters.department} onChange={value => changeFilter('department', value)} options={departmentOptions.map(name => ({ value: name, label: name }))} />
    <Select label="Status" value={filters.status} onChange={value => changeFilter('status', value)} options={statusFilterOptions.map(name => ({ value: name, label: name }))} />
    {tab === 'registrations' && <Select label="Event" value={filters.eventId} onChange={value => changeFilter('eventId', value)} options={data.events.map(row => ({ value: String(row.id), label: row.title }))} />}
    <label>From<input type="date" value={filters.from} max={filters.to} onChange={event => changeFilter('from', event.target.value)} /></label>
    <label>To<input type="date" value={filters.to} min={filters.from} onChange={event => changeFilter('to', event.target.value)} /></label>
  </>
  const metrics = [
    ['meetings', 'Upcoming meetings', upcoming('meeting'), FiVideo, 'blue'],
    ['events', 'Upcoming events', upcoming('event'), FiFlag, 'violet'],
    ['announcements', 'Active notices & holidays', ready('announcements') ? all.filter(row => row.kind === 'announcement' && api.statusCode(row.status) === 'ACTIVE').length : '—', FiBell, 'amber'],
    ['registrations', 'Total registrations', ready('registrations') ? registrations.length : '—', FiUsers, 'green'],
  ]
  const hasFilters = Boolean(query || filterCount)
  const calendarDate = new Date(`${selectedDate}T12:00`)
  const periodTitle = tab !== 'calendar' ? '' : view === 'week'
    ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).formatRange(new Date(`${days[0]}T12:00`), new Date(`${days.at(-1)}T12:00`))
    : view === 'agenda'
      ? `From ${formatDayLabel(selectedDate)}`
      : calendarDate.toLocaleDateString([], { month: 'long', year: 'numeric' })
  return <DashboardLayout><div className="campus-service campus-service--meetings meetings-workspace">
    <header className="meetings-hero">
      <div className="meetings-hero__heading">
        <span className="meetings-hero__icon"><FiCalendar aria-hidden="true" /></span>
        <h1>Meetings, Events & Announcements</h1>
      </div>
      <time className="meetings-hero__date" dateTime={localDay(new Date())}>{new Date().toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</time>
    </header>
    <section className="meetings-metrics" aria-label="Activity overview">
      {metrics.map(([target, title, value, Icon, tone]) => <button key={target} type="button" className="meetings-metric" data-tone={tone} aria-current={tab === target ? 'true' : undefined} onClick={() => changeTab(target)}>
        <span className="meetings-metric__icon"><Icon aria-hidden="true" /></span>
        <span className="meetings-metric__text"><span>{title}</span><strong>{value}</strong></span>
        <FiArrowRight className="meetings-metric__arrow" aria-hidden="true" />
      </button>)}
    </section>
    <CampusServiceViews label="Workspace views" current={tab} views={views} onChange={changeTab} />
    <ScopedModuleNotice state={state} data={data} resource={resource} onRetry={reload} showRelated={false} />
    {notice && <p className="meetings-notice" role="status"><FiCheckCircle aria-hidden="true" />{notice}</p>}
    <section className="meetings-panel" aria-label={tabTitle}>
      <header className="meetings-panel__heading">
        <span className="meetings-panel__icon"><TabIcon aria-hidden="true" /></span>
        <h2>{tabTitle}</h2>
        {tab !== 'calendar' && ready(resource) && <span className="meetings-panel__count" aria-live="polite">{records.length} {records.length === 1 ? 'record' : 'records'}</span>}
        {records.length > 1 && <div className="meetings-mobile-sort"><DateSort dateOrder={dateOrder} onToggle={toggleDateOrder}>{dateOrder === 'descending' ? 'Newest first' : 'Oldest first'}</DateSort></div>}
      </header>
      <FilterPanel key={tab} className={`meetings-filters${tab === 'calendar' ? ' meetings-filters--calendar' : ''}`} active={filterCount > 0} activeCount={filterCount} onClear={resetFilters}
        search={tab === 'calendar' ? <div className="meetings-calendar-nav">
          <strong aria-live="polite">{periodTitle}</strong>
          <div className="meetings-period-actions">
            <button aria-label="Previous period" onClick={() => setSelectedDate(shiftDate(selectedDate, view, -1))}><FiChevronLeft /></button>
            <button aria-label="Next period" onClick={() => setSelectedDate(shiftDate(selectedDate, view, 1))}><FiChevronRight /></button>
            <button onClick={() => setSelectedDate(localDay(new Date()))}>Today</button>
          </div>
        </div> : <div className="meetings-search"><FiSearch aria-hidden="true" /><input aria-label={`Search ${tabTitle.toLowerCase()}`} placeholder={tab === 'registrations' ? 'Search participant or event' : tab === 'announcements' ? 'Search notices or circulars' : 'Search title, venue or organizer'} value={filters.query} onChange={event => changeFilter('query', event.target.value)} />{filters.query && <button type="button" aria-label="Clear search" onClick={event => { event.currentTarget.previousElementSibling.focus(); changeFilter('query', '') }}><FiX aria-hidden="true" /></button>}</div>}
        filters={filterFields}
        leadingActions={tab === 'calendar' && <div className="meetings-view" role="group" aria-label="Calendar view">{['month', 'week', 'agenda'].map(item => <button key={item} aria-pressed={view === item} onClick={() => setView(item)}>{label(item)}</button>)}</div>}
        renderActions={(filterToggle, clearButton) => <div className="meetings-toolbar-actions" role="group" aria-label="Workspace actions">
          {clearButton}
          {filterToggle}
          {canAction(path, 'export') && <ExportMenu
            rows={tab === 'calendar' ? calendarExport : records}
            columns={columns[tab].flatMap(([key, name]) => {
              if (tab !== 'announcements' || key !== 'scheduleSummary') return [{ value: key, label: name }]
              return [
                { label: 'Publish Date & Time', value: row => dateTime(row.publishedOn) },
                { label: 'Valid Till', value: row => dateTime(row.validTill) },
                { label: 'Holiday Dates', value: row => row.holidayDate
                  ? [row.holidayDate, row.holidayEndDate !== row.holidayDate && row.holidayEndDate]
                    .filter(Boolean).map(day => formatDayLabel(day.slice(0, 10))).join(' – ')
                  : '—' },
              ]
            })}
            title={label(tab)} filename={tab} printLandscape={tab === 'announcements'}
            scope={tab === 'calendar' ? 'Current calendar view' : undefined}
          />}
          {tab === 'registrations'
            ? canAction(path, 'create') && <button className="meetings-primary" disabled={!ready('events')} onClick={() => create('registration')}><FiPlus /> Register Participant</button>
            : createMenu}
        </div>} />
      {tab === 'calendar' ? <Calendar date={selectedDate} onDate={setSelectedDate} view={view} days={days} items={activities} onView={setDetail} /> : <>
        {visibleRecords.length ? <div className="meetings-table-scroll campus-service-scroll" role="region" aria-label={`${tabTitle} records`}><table data-tab={tab} className="meetings-table campus-service-table" role="table"><thead role="rowgroup"><tr role="row">{columns[tab].map(([key, name]) => <th key={key} className={`meetings-cell--${key}`} scope="col" role="columnheader" aria-label={name} aria-sort={key === dateColumn ? dateOrder : undefined}>{key === dateColumn ? <DateSort dateOrder={dateOrder} onToggle={toggleDateOrder}>{name}</DateSort> : name}</th>)}<th scope="col" role="columnheader">Actions</th></tr></thead>
          <tbody role="rowgroup">{visibleRecords.map(row => <tr role="row" key={`${row.kind || 'reg'}-${row.id}`}>
            {columns[tab].map(([key, name], index) => <td key={key} role="cell" className={`meetings-cell meetings-cell--${key}`}>
              {index > 0 && <span className="meetings-cell__label" aria-hidden="true">{name}</span>}
              <RecordCell field={key} row={row} icon={TabIcon} onView={setDetail} />
            </td>)}
            <td role="cell" className="meetings-cell--actions"><div className="meetings-row-actions"><button type="button" onClick={() => setDetail(row)}>View<FiChevronRight aria-hidden="true" /></button>
              {((canAction(path, 'edit') && (row.kind || !isCancelled(row))) || row.kind === 'event' || (row.kind === 'meeting' && canAction(path, 'create')) || (row.kind === 'announcement' && canAction(path, 'delete'))) && <select className="campus-action-select" aria-label={`More actions for ${row.title || row.studentName}`} value="" onChange={event => {
                const action = event.target.value
                if (action === 'edit') edit(row)
                if (action === 'cancel') setConfirmation(row)
                if (action === 'publish') updateAnnouncementStatus(row, 'ACTIVE')
                if (action === 'delete') setConfirmation({ ...row, _deleteAnnouncement: true })
                if (action === 'registrations') showRegistrations(row)
                if (action === 'minutes') setEditor({ kind: 'minute', form: { meetingId: row.id, title: '', minutes: '' } })
              }}>
                <option value="">More actions</option>{row.kind && canAction(path, 'edit') && <option value="edit">Edit</option>}
                {row.kind === 'announcement' && canAction(path, 'edit') && row.rawStatus !== 'ACTIVE' && <option value="publish">Publish now</option>}
                {canAction(path, 'edit') && !isCancelled(row) && <option value="cancel">{row.kind === 'announcement' ? 'Archive' : 'Cancel'}</option>}
                {row.kind === 'announcement' && canAction(path, 'delete') && <option value="delete">Delete</option>}
                {row.kind === 'event' && <option value="registrations">Manage registrations</option>}
                {row.kind === 'meeting' && canAction(path, 'create') && <option value="minutes">Add minutes</option>}
              </select>}</div></td>
          </tr>)}</tbody></table></div> : <CampusServiceEmpty icon={hasFilters ? FiSearch : TabIcon}
          title={state.loading ? 'Loading records…' : !ready(resource) ? 'Records unavailable' : hasFilters ? 'No matching records' : `No ${tabTitle.toLowerCase()} yet`}>
          {ready(resource) && hasFilters && <button type="button" onClick={resetFilters}>Reset search and filters</button>}
        </CampusServiceEmpty>}
        {records.length > 0 && <footer className="meetings-pagination"><span>Showing {firstRecord + 1}–{firstRecord + visibleRecords.length} of {records.length}</span>{totalPages > 1 && <TablePagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />}</footer>}
      </>}
    </section>
    {editor && <ActivityEditor editor={editor} departments={departments} rooms={rooms} academics={academics} people={people} events={data.events} registrations={registrations} lookupError={lookupError} busy={state.saving} onClose={() => setEditor(null)} onSave={save} scope={scope} />}
    {detail && <ViewDialog title={detail.title || detail.studentName || 'Registration'} icon={createOptions.find(([kind]) => kind === detail.kind)?.[2] || FiUsers} className="meetings-dialog" showExport={false} onClose={() => setDetail(null)} footerActions={detail.kind && canAction(path, 'edit') && <button className="meetings-primary" onClick={() => { edit(detail); setDetail(null) }}>Edit</button>}><dl className="meetings-details">
      {(detail.kind === 'announcement'
        ? [
            ['Category', detail.category],
            ...(detail.referenceNo ? [['Reference No.', detail.referenceNo]] : []),
            ['Target Audience', detail.audienceLabel || detail.targetAudience],
            ['Publish Date & Time', dateTime(detail.publishedOn)],
            ['Valid Till', dateTime(detail.validTill)],
            ...(detail.holidayDate ? [['Holiday Date', `${formatDayLabel(detail.holidayDate)}${detail.holidayEndDate && detail.holidayEndDate !== detail.holidayDate ? ` to ${formatDayLabel(detail.holidayEndDate)}` : ''}`]] : []),
            ...(detail.departmentName ? [['Department', detail.departmentName]] : []),
            ...(detail.courseName ? [['Course', detail.courseName]] : []),
            ...(detail.branchName ? [['Branch', detail.branchName]] : []),
            ...(detail.semesterName ? [['Semester', detail.semesterName]] : []),
            ['Published By', detail.publishedByName],
            ['Read Count', `${detail.readCount ?? 0} users`],
            ['Status', detail.status],
            ['Message / Circular', detail.description],
          ]
        : detail.kind ? [['Date & Time', dateTime(detail.start)], ['Ends', dateTime(detail.end)], ['Category', detail.category], ['Department', detail.department], ['Venue', detail.venue], ['Organizer', detail.organizer], ['Status', detail.status], ['Agenda / Description', detail.agenda || detail.description]] : [['Participant', detail.studentName], ['Event', detail.eventTitle], ['Registered', dateTime(detail.registeredAt)], ['Status', detail.status]]).map(([name, value]) => <div key={name} className={['Message / Circular', 'Agenda / Description'].includes(name) ? 'meetings-full' : undefined}><dt>{name}</dt><dd>{name === 'Status' ? <StatusBadge status={value} /> : text(value)}</dd></div>)}
      {detail.kind === 'meeting' && data.minutes.filter(row => String(row.meetingId) === String(detail.id)).map(row => <div className="meetings-full" key={row.id}><dt>{row.title || 'Minutes'}</dt><dd>{row.minutes}</dd>{canAction(path, 'edit') && <button onClick={() => { setDetail(null); setEditor({ kind: 'minute', old: row, form: row }) }}>Edit minutes</button>}</div>)}
    </dl>{detail.kind === 'announcement' && <>
      <AnnouncementPdfDownload id={detail.announcementId || detail.id} collegeId={collegeId} file={detail.pdfAttachment} />
      <AnnouncementPrintDocuments announcement={detail} />
    </>}</ViewDialog>}
    {confirmation && <ViewDialog title={confirmation._deleteAnnouncement ? 'Delete announcement' : confirmation.kind === 'announcement' ? 'Archive announcement' : 'Cancel record'} className="meetings-dialog" busy={state.saving} showExport={false} onClose={() => setConfirmation(null)} footerContent={<><button disabled={state.saving} onClick={() => setConfirmation(null)}>Keep record</button><button className="meetings-primary" disabled={state.saving} onClick={cancel}>{state.saving ? 'Saving…' : confirmation._deleteAnnouncement ? 'Delete' : confirmation.kind === 'announcement' ? 'Archive' : 'Confirm cancellation'}</button></>}><p>{confirmation._deleteAnnouncement ? `Permanently remove "${confirmation.title}" from all user portals?` : `${confirmation.kind === 'announcement' ? 'Archive' : 'Cancel'} ${confirmation.title || confirmation.studentName}?`}</p>{state.saveError && <p role="alert">{state.saveError}</p>}</ViewDialog>}
  </div></DashboardLayout>
}

function Select({ label: name, value, options, onChange }) {
  return <label>{name}<select value={value || ''} onChange={event => onChange(event.target.value)}><option value="">All</option>{options.map(item => <option key={item.value ?? item} value={item.value ?? item}>{item.label ?? label(item)}</option>)}</select></label>
}

function DateSort({ dateOrder, onToggle, children }) {
  const Icon = dateOrder === 'descending' ? FiArrowDown : FiArrowUp
  return <button type="button" className="meetings-date-sort" onClick={onToggle} aria-label={`Sort by date, ${dateOrder === 'descending' ? 'oldest' : 'newest'} first`}>{children}<Icon aria-hidden="true" /></button>
}

function StatusBadge({ status }) {
  if (!status) return '—'
  return <span className="meetings-status" data-tone={statusTones[api.statusCode(status)]}>{label(status)}</span>
}

function RecordCell({ field, row, icon: Icon, onView }) {
  if (field === 'status') return <StatusBadge status={row.status} />
  if (field === 'title' || field === 'studentName') return <button className="meetings-record" type="button" onClick={() => onView(row)}>
    <span className="meetings-record__icon"><Icon aria-hidden="true" /></span>
    <span>{text(row[field])}{row.category && row.kind === 'meeting' && <small>{row.category}</small>}{row.kind === 'announcement' && row.isImportant && <small>Important</small>}</span>
  </button>
  if (field === 'start' || field === 'registeredAt') return <>
    <span>{dateTime(row[field])}</span>
    {field === 'start' && row.end && <small>Ends {row.start?.slice(0, 10) === row.end.slice(0, 10) ? time(row.end) : dateTime(row.end)}</small>}
  </>
  if (field === 'venue' && row.venue) return <span className="meetings-location"><FiMapPin aria-hidden="true" />{row.venue}</span>
  return text(row[field])
}

function CreateMenu({ visible, disabled, onCreate }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  useEffect(() => {
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [])
  if (!visible) return null
  return <div ref={root} className="meetings-create" onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); root.current.querySelector('button')?.focus() } }}>
    <button type="button" className="meetings-primary" aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)}><FiPlus aria-hidden="true" />Create<FiChevronDown aria-hidden="true" /></button>
    {open && <div className="meetings-create-options">{createOptions.map(([kind, name, Icon]) => <button key={kind} type="button" onClick={() => { root.current.querySelector('button')?.focus(); setOpen(false); onCreate(kind) }}><Icon aria-hidden="true" />{name}</button>)}</div>}
  </div>
}

function shiftDate(value, view, amount) {
  const date = new Date(`${value}T12:00`)
  if (view === 'month') { date.setDate(1); date.setMonth(date.getMonth() + amount) }
  else date.setDate(date.getDate() + amount * 7)
  return localDay(date)
}

function calendarDays(date, view) {
  const selected = new Date(`${date}T12:00`)
  const firstDay = new Date(selected)
  if (view === 'month') firstDay.setDate(1)
  const offset = firstDay.getDay()
  const daysInMonth = new Date(selected.getFullYear(), selected.getMonth() + 1, 0).getDate()
  const cellCount = view === 'month' ? Math.ceil((offset + daysInMonth) / 7) * 7 : 7
  return Array.from({ length: cellCount }, (_, index) => {
    const cellDate = new Date(firstDay)
    cellDate.setDate(firstDay.getDate() - offset + index)
    return localDay(cellDate)
  })
}

function overlapsDays(item, from, to) {
  return (item.end || item.start || '').slice(0, 10) >= from && (!to || item.start?.slice(0, 10) <= to)
}

function Calendar({ date, onDate, view, days, items, onView }) {
  const selected = new Date(`${date}T12:00`)
  const today = localDay(new Date())
  const agenda = items.filter(item => overlapsDays(item, date, view === 'agenda' ? undefined : date))
  return <div className="meetings-calendar" data-view={view}>
    {view !== 'agenda' && <>
      <div className="meetings-legend"><span className="meeting">Meeting</span><span className="event">Event</span><span className="holiday">Holiday</span><span className="announcement">Notice</span></div>
      <div className="meetings-month">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <div className="meetings-weekday" key={day}>{day}</div>)}
        {days.map(day => {
          const activities = items.filter(item => overlapsDays(item, day, day))
          return <button key={day} aria-label={`${formatDayLabel(day)}, ${activities.length} ${activities.length === 1 ? 'activity' : 'activities'}`} aria-current={day === today ? 'date' : undefined} aria-pressed={day === date} className={`meetings-day${day.slice(0, 7) !== date.slice(0, 7) ? ' outside' : ''}`} onClick={() => onDate(day)}>
            <strong>{Number(day.slice(-2))}</strong>
            {activities.slice(0, 2).map(item => <span key={`${item.kind}-${item.id}`} title={item.title} className={`${item.calendarTone || item.kind}${isCancelled(item) ? ' cancelled' : ''}`}>{item.calendarTone === 'holiday' ? 'Holiday: ' : `${time(item.start)} `}{item.title}</span>)}
            {activities.length > 2 && <small>+{activities.length - 2} more</small>}
          </button>
        })}
      </div>
    </>}
    <section className="meetings-agenda" aria-label={view === 'agenda' ? 'Upcoming agenda' : 'Daily agenda'}>
      <h3><span>{view === 'agenda' ? 'Upcoming activities' : selected.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</span><span className="meetings-agenda__count">{agenda.length}</span></h3>
      <div className="meetings-agenda__body">
        {agenda.map(item => <button type="button" key={`${item.kind}-${item.id}`} className={`meetings-agenda-item ${item.calendarTone || item.kind}${isCancelled(item) ? ' cancelled' : ''}`} onClick={() => onView(item)}>
          <span className="meetings-agenda-item__copy">
            <small>{item.calendarTone === 'holiday' ? 'Holiday' : view === 'agenda' ? dateTime(item.start) : time(item.start)}</small>
            <strong>{item.title}</strong>
            {item.venue && <span><FiMapPin aria-hidden="true" />{item.venue}</span>}
          </span>
          <StatusBadge status={item.status} /><FiChevronRight className="meetings-agenda-item__arrow" aria-hidden="true" />
        </button>)}
        {!agenda.length && <CampusServiceEmpty icon={FiCalendar} title="No activities scheduled." />}
      </div>
    </section>
  </div>
}

function ActivityEditor({ editor, onClose: closeEditor, onSave, busy: saving, departments, rooms, academics, people, events, registrations, lookupError, scope }) {
  const { kind, old } = editor
  const [form, setForm] = useState(editor.form)
  const [discardOpen, setDiscardOpen] = useState(false)
  const keepEditing = useRef(null)
  const descriptionId = useId()
  const resumeEditing = () => setDiscardOpen(false)

  function onClose() {
    const hasChanges = kind === 'meeting' && !old &&
      Object.keys(form).some(key => (form[key] ?? '') !== (editor.form[key] ?? ''))
    if (hasChanges) return setDiscardOpen(true)
    closeEditor()
  }
  const [submittedErrors, setErrors] = useState({})
  const availableStatuses = old ? statusOptions[kind] : createStatuses[kind]
  const creatingAnnouncement = kind === 'announcement' && !old
  const creatingSchedule = !old && (kind === 'meeting' || kind === 'event')
  const minStartTime = creatingSchedule ? localNowMinute() : undefined
  const minPublishTime = creatingAnnouncement ? localNowMinute() : undefined
  const errors = { ...submittedErrors }
  if (kind === 'meeting') {
    const validation = validateActivity(form, kind, minStartTime)
    errors.start = validation.start
    if (form.title || submittedErrors.title) errors.title = validation.title
    errors.category = validation.category
  }
  if (kind === 'event') {
    const validation = validateActivity(form, kind, minStartTime)
    if (form.title || submittedErrors.title) errors.title = validation.title
    errors.start = validation.start
    errors.capacity = validation.capacity
    errors.deadline = validation.deadline
  }
  if (kind === 'announcement') {
    const validation = validateActivity(form, kind, minPublishTime)
    if (form.title || submittedErrors.title) errors.title = validation.title
    if (creatingAnnouncement) errors.publishedOn = validation.publishedOn
  }
  const [error, setError] = useState('')
  const [validationIssues, setValidationIssues] = useState([])
  const [examSchedules, setExamSchedules] = useState({ loading: false, error: '', rows: [] })
  const [submitting, setSubmitting] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const busy = saving || submitting
  const lock = useRef(false)
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))
  const choosePdf = event => {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    if (!/\.pdf$/i.test(file.name) || file.size < 12 || file.size > 5 * 1024 * 1024) {
      setPdfError('Choose a PDF up to 5 MB.')
      return
    }
    setPdfError('')
    setForm(current => ({ ...current, pdfFile: file, removePdf: false }))
  }
  const attachedPdf = form.pdfFile || (!form.removePdf && old?.pdfAttachment)
  const isExamAnnouncement = kind === 'announcement' && form.category === 'Examination'
  useEffect(() => {
    if (!isExamAnnouncement) return undefined
    if (!scope.collegeId || !scope.academicYearId) {
      setExamSchedules({ loading: false, error: 'Select an active academic year before linking an exam schedule.', rows: [] })
      return undefined
    }

    let active = true
    setExamSchedules({ loading: true, error: '', rows: [] })
    loadExaminationData({ ...scope, area: 'schedules' })
      .then(data => {
        if (!active) return
        const failure = data.resourceErrors?.examinations || data.resourceErrors?.schedules
        if (failure) throw new Error(failure.message || String(failure))
        const activeExamIds = new Set((data.examinations || [])
          .filter(row => Number(row.statusValue) === 1)
          .map(row => String(row.examId)))
        const rows = (data.schedules || [])
          .filter(row => Number(row.statusValue) === 1 && activeExamIds.has(String(row.examId)))
          .map(row => ({
            ...row,
            examScheduleId: row.scheduleId ?? row.examScheduleId,
            label: `${row.examName} · ${row.subjectCode || row.subjectName} · ${row.examDate} ${String(row.startTime || '').slice(0, 5)}`,
          }))
        setExamSchedules({ loading: false, error: '', rows })
      })
      .catch(failure => {
        if (active) setExamSchedules({ loading: false, error: failure?.message || 'Unable to load examination schedules.', rows: [] })
      })
    return () => { active = false }
  }, [isExamAnnouncement, scope.collegeId, scope.academicYearId])
  const field = (key, name, attributes = {}) => <label>{name}<input {...attributes} value={form[key] ?? ''} onChange={event => set(key, event.target.value)} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `activity-${key}-error` : undefined} />{errors[key] && <small id={`activity-${key}-error`} role="alert">{errors[key]}</small>}</label>
  const submit = async event => {
    event.preventDefault()
    if (lock.current || pdfError) return
    const found = ['meeting', 'event', 'announcement'].includes(kind) ? validateActivity(form, kind, creatingAnnouncement || creatingSchedule ? localNowMinute() : undefined) : {}
    if (isExamAnnouncement && !form.examScheduleId) found.examScheduleId = 'Select one active exam schedule session.'
    if (kind === 'registration' && registrations.some(row => String(row.eventId) === String(form.eventId) && !isCancelled(row) && (form.participantType === 'STUDENT' ? String(row.studentId) === String(form.studentId) : String(row.userId) === String(form.userId)))) found.participant = 'This participant is already registered.'
    setErrors(found)
    if (Object.keys(found).length) return
    lock.current = true; setSubmitting(true); setError(''); setValidationIssues([])
    try {
      if (kind === 'meeting' || kind === 'event') {
        const result = api.unwrap(await api.call('meeting-event-validation/schedules/validate', { method: 'POST', body: { collegeId: Number(scope.collegeId), title: form.title, startAt: form.start, endAt: form.end, classroomId: form.roomId ? Number(form.roomId) : null, excludeMeetingId: kind === 'meeting' && old ? Number(old.id) : null, excludeEventId: kind === 'event' && old ? Number(old.id) : null } }))
        if (result?.isValid === false) {
          const failed = (result.issues || []).filter(item => String(item.severity || '').toUpperCase() === 'ERROR')
          const scheduleIssue = failed.find(item => item.code === 'SCHEDULE_INPUT')
          if (scheduleIssue) setErrors(current => ({ ...current, end: scheduleIssue.message }))
          setValidationIssues(failed.filter(item => item.code !== 'SCHEDULE_INPUT'))
          if (!failed.length) setError('Schedule validation failed. Review the meeting details and try again.')
          return
        }
      }
      await onSave(kind, form, old)
    } catch (failure) {
      const message = failure.message || 'Unable to save. Please retry.'
      setError(failure.status === 403 ? 'You do not have permission to manage this item in this college.' : message)
    }
    finally { lock.current = false; setSubmitting(false) }
  }
  const courseBranches = (academics?.branches || []).filter(b => !form.courseId || String(b.courseId) === String(form.courseId))
  const branchSemesters = (academics?.semesters || []).filter(s => (!form.courseId || String(s.courseId) === String(form.courseId)) && (!form.branchId || String(s.branchId) === String(form.branchId)))
  const showHolidayDates = kind === 'announcement' && (Boolean(form.isHoliday) || form.category === 'Holiday')
  const title = kind === 'registration'
    ? 'Register Participant'
    : kind === 'minute'
      ? `${old ? 'Edit' : 'Add'} Minutes`
      : kind === 'announcement'
        ? `${old ? 'Edit' : 'Publish'} Announcement / Holiday`
        : `${old ? 'Edit' : 'Create'} ${kind === 'event' ? 'Campus Event' : 'Meeting'}`
  return <>
  <ViewDialog title={title} icon={kind === 'announcement' ? FiBell : FiCalendar} maxWidth="820px" className={`meetings-dialog${kind === 'announcement' ? ' meetings-dialog--announcement' : ''}`} busy={busy} showExport={false} onClose={onClose} footerContent={<><button disabled={busy} onClick={onClose}>Cancel</button><button className="meetings-primary" disabled={busy || Boolean(pdfError)} type="submit" form="meeting-event-form">{busy ? 'Saving…' : old ? 'Save Changes' : kind === 'meeting' ? 'Save Meeting' : kind === 'event' ? 'Create Event' : kind === 'announcement' ? 'Publish Announcement' : 'Save'}</button></>}>
    <form id="meeting-event-form" onSubmit={submit} className="meetings-form"><fieldset disabled={busy}>
      {['meeting', 'event'].includes(kind) && <>
        <div className="meetings-full">{field('title', `${kind === 'event' ? 'Event' : 'Meeting'} Title *`, { required: true, maxLength: kind === 'event' ? 200 : 250 })}</div>
        {field('start', 'Start Date & Time *', { type: 'datetime-local', required: true, min: minStartTime })}{field('end', 'End Date & Time *', { type: 'datetime-local', required: true, min: form.start })}
        {kind === 'event' ? <label>Category<select value={form.category || 'OTHER'} onChange={event => set('category', event.target.value)}>{['TECHNICAL', 'CULTURAL', 'SPORTS', 'WORKSHOP', 'SEMINAR', 'OTHER'].map(item => <option key={item}>{item}</option>)}</select></label> : field('category', 'Meeting Category', { maxLength: 50 })}
        {kind === 'event' && <label>Responsible Department<select value={form.departmentId || ''} onChange={event => set('departmentId', event.target.value)}><option value="">Select department</option>{departments.map(item => <option key={item.departmentId || item.id} value={item.departmentId || item.id}>{item.name || item.departmentName}</option>)}</select></label>}
        <label>Venue / Room<input list="meeting-rooms" value={form.venue || ''} maxLength={250} onChange={event => { const room = rooms.find(item => (item.roomName || item.roomNumber) === event.target.value); setForm(current => ({ ...current, venue: event.target.value, roomId: room?.roomId || room?.id || '' })) }} /><datalist id="meeting-rooms">{rooms.map(item => <option key={item.roomId || item.id} value={item.roomName || item.roomNumber} />)}</datalist></label>
        <label>Organizer / Chair<select value={form.organizerId || form.organizerUserId || ''} onChange={event => set(kind === 'meeting' ? 'organizerId' : 'organizerUserId', event.target.value)}><option value="">Select faculty / staff</option>{people.faculty.filter(item => item.userId).map(item => <option key={item.userId} value={item.userId}>{item.fullName || item.facultyName || item.name}</option>)}</select></label>
        {kind === 'event' && <>
          {/* Keep one overflow digit so oversized pastes cannot be truncated to a valid capacity. */}
          {field('capacity', 'Maximum Capacity', { inputMode: 'numeric', maxLength: String(MAX_EVENT_CAPACITY).length + 1 })}
          {field('deadline', 'Registration Deadline', { type: 'datetime-local' })}
        </>}
        <label>Status<select disabled={availableStatuses.length === 1} value={form.status} onChange={event => set('status', event.target.value)}>{availableStatuses.map(item => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label className="meetings-full">{kind === 'meeting' ? 'Agenda / Discussion Topics' : 'Event Description'}<textarea rows={3} maxLength={kind === 'meeting' ? 1000 : 16000} value={form[kind === 'meeting' ? 'agenda' : 'description'] || ''} onChange={event => set(kind === 'meeting' ? 'agenda' : 'description', event.target.value)} /></label>
      </>}
      {kind === 'announcement' && <>
        <div className="meetings-full">{field('title', 'Announcement / Holiday Title *', { required: true, maxLength: 220, placeholder: 'e.g. Sankranti Holidays / End-Sem Lab Schedule' })}</div>
        <label>Category *<select value={form.category || 'General'} onChange={event => {
          const next = event.target.value
          setForm(current => {
            const defaultDay = (current.publishedOn || localNowMinute()).slice(0, 10)
            const prevAutoValidTill = (current.holidayEndDate || current.holidayDate) ? `${current.holidayEndDate || current.holidayDate}T23:59` : ''
            if (next === 'Holiday') {
              const nextHolidayDate = current.holidayDate || defaultDay
              const shouldAutoSync = !current.validTill || current.validTill === prevAutoValidTill
              return {
                ...current,
                category: next,
                examScheduleId: '',
                referenceNo: current.category === 'Examination' ? '' : current.referenceNo,
                isHoliday: true,
                holidayDate: nextHolidayDate,
                validTill: shouldAutoSync ? `${current.holidayEndDate || nextHolidayDate}T23:59` : current.validTill,
              }
            }
            const leavingHoliday = current.category === 'Holiday'
            return {
              ...current,
              category: next,
              examScheduleId: next === 'Examination' ? current.examScheduleId : '',
              referenceNo: current.category === 'Examination' && next !== 'Examination' ? '' : current.referenceNo,
              isHoliday: leavingHoliday ? false : current.isHoliday,
              holidayDate: leavingHoliday ? '' : current.holidayDate,
              holidayEndDate: leavingHoliday ? '' : current.holidayEndDate,
              validTill: leavingHoliday && current.validTill === prevAutoValidTill ? '' : current.validTill,
              isImportant: next === 'Important' ? true : current.isImportant,
            }
          })
        }}>{announcementCategories.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        <label>Target Audience *<select value={form.targetAudience || 'ALL'} onChange={event => {
          const aud = event.target.value
          setForm(current => ({
            ...current,
            targetAudience: aud,
            ...(aud !== 'STUDENTS' ? { courseId: '', branchId: '', semesterId: '' } : {}),
            ...(aud === 'STUDENTS' ? { departmentId: '' } : {}),
          }))
        }}>{audienceOptions.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}</select></label>
        {isExamAnnouncement && <label className="meetings-full">Examination Schedule Session *
          <select value={form.examScheduleId || ''} onChange={event => set('examScheduleId', event.target.value)} required aria-invalid={Boolean(errors.examScheduleId)} aria-describedby={errors.examScheduleId ? 'activity-examScheduleId-error' : undefined}>
            <option value="">{examSchedules.loading ? 'Loading exam schedules…' : 'Select one scheduled exam session'}</option>
            {examSchedules.rows.map(row => <option key={row.examScheduleId} value={row.examScheduleId}>{row.label}</option>)}
          </select>
          {errors.examScheduleId && <small id="activity-examScheduleId-error" role="alert">{errors.examScheduleId}</small>}
          {examSchedules.error && <small className="meetings-error" role="alert">{examSchedules.error}</small>}
          {!examSchedules.loading && !examSchedules.error && examSchedules.rows.length === 0 && <small>No active exam schedule sessions are available for this academic year.</small>}
        </label>}
        <div className="meetings-full meetings-pdf">
          <div className="meetings-pdf__details"><FiFileText aria-hidden="true" /><div>
            <strong>{attachedPdf ? attachedPdf.name || attachedPdf.fileName : 'PDF attachment'}</strong>
            <span id="announcement-pdf-hint">{form.pdfFile ? 'Ready to upload' : attachedPdf ? 'Attached PDF' : form.removePdf ? 'PDF will be removed when you save' : 'Optional · One PDF up to 5 MB'}</span>
          </div></div>
          <div className="meetings-pdf__actions">
            <label className="meetings-pdf__picker">
              <input type="file" aria-label={attachedPdf ? 'Replace PDF' : 'Choose PDF'} aria-describedby={`announcement-pdf-hint${pdfError ? ' announcement-pdf-error' : ''}`} aria-invalid={Boolean(pdfError)} accept=".pdf,application/pdf" disabled={busy} onChange={choosePdf} />
              <span aria-hidden="true"><FiUpload /> {attachedPdf ? 'Replace PDF' : 'Choose PDF'}</span>
            </label>
            {attachedPdf && <button type="button" disabled={busy} onClick={() => {
              setPdfError('')
              setForm(current => ({ ...current, pdfFile: null, removePdf: !current.pdfFile && Boolean(old?.pdfAttachment) }))
            }}>{form.pdfFile ? 'Clear selection' : 'Remove PDF'}</button>}
            {form.removePdf && <button type="button" disabled={busy} onClick={() => { setPdfError(''); set('removePdf', false) }}>Undo removal</button>}
            {pdfError && <button type="button" disabled={busy} onClick={() => setPdfError('')}>Dismiss file error</button>}
          </div>
          {pdfError && <small id="announcement-pdf-error" role="alert">{pdfError}</small>}
        </div>
        <div>
          {field('publishedOn', 'Publish Date & Time *', { type: 'datetime-local', required: true, min: minPublishTime })}
          <div className="meetings-preset-row">
            <button type="button" onClick={() => set('publishedOn', localNowMinute())}>Now</button>
            <button type="button" onClick={() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); set('publishedOn', d.toISOString().slice(0, 16)) }}>Tomorrow 9 AM</button>
          </div>
        </div>
        <div>
          {field('validTill', 'Valid Till / Expiry (Optional)', { type: 'datetime-local', min: form.publishedOn })}
          <div className="meetings-preset-row">
            <button type="button" onClick={() => set('validTill', `${(form.holidayEndDate || form.holidayDate || form.publishedOn || localNowMinute()).slice(0, 10)}T23:59`)}>End of Day</button>
            <button type="button" onClick={() => set('validTill', '')}>No Expiry</button>
          </div>
        </div>
        <div className="meetings-full meetings-toggle-row">
          <label className="meetings-checkbox"><input type="checkbox" checked={Boolean(form.isHoliday) || form.category === 'Holiday'} onChange={event => {
            const checked = event.target.checked
            setForm(current => {
              const prevAutoValidTill = (current.holidayEndDate || current.holidayDate) ? `${current.holidayEndDate || current.holidayDate}T23:59` : ''
              if (checked) {
                const nextHolidayDate = current.holidayDate || (current.publishedOn || localNowMinute()).slice(0, 10)
                const shouldAutoSync = !current.validTill || current.validTill === prevAutoValidTill
                return {
                  ...current,
                  isHoliday: true,
                  holidayDate: nextHolidayDate,
                  validTill: shouldAutoSync ? `${current.holidayEndDate || nextHolidayDate}T23:59` : current.validTill,
                }
              }
              return {
                ...current,
                isHoliday: false,
                category: current.category === 'Holiday' ? 'General' : current.category,
                holidayDate: '',
                holidayEndDate: '',
                validTill: current.validTill === prevAutoValidTill ? '' : current.validTill,
              }
            })
          }} /><span>Mark as Campus Holiday (highlights on Calendar)</span></label>
          <label className="meetings-checkbox"><input type="checkbox" checked={Boolean(form.isImportant)} onChange={event => {
            const checked = event.target.checked
            setForm(current => ({ ...current, isImportant: checked, priority: checked ? 'High' : (current.priority === 'High' ? 'Medium' : current.priority) }))
          }} /><span>Pin as Important Notice</span></label>
        </div>
        {showHolidayDates && <>
          <label>Holiday Date *<input type="date" required value={form.holidayDate ?? ''} onChange={event => {
            const nextDate = event.target.value
            setForm(current => {
              const prevAutoValidTill = (current.holidayEndDate || current.holidayDate) ? `${current.holidayEndDate || current.holidayDate}T23:59` : ''
              const nextEnd = current.holidayEndDate && nextDate && current.holidayEndDate < nextDate ? '' : current.holidayEndDate
              const shouldAutoSync = !current.validTill || current.validTill === prevAutoValidTill
              return {
                ...current,
                holidayDate: nextDate,
                holidayEndDate: nextEnd,
                validTill: shouldAutoSync && nextDate ? `${nextEnd || nextDate}T23:59` : current.validTill,
              }
            })
          }} aria-invalid={Boolean(errors.holidayDate)} aria-describedby={errors.holidayDate ? 'activity-holidayDate-error' : undefined} />{errors.holidayDate && <small id="activity-holidayDate-error" role="alert">{errors.holidayDate}</small>}</label>
          <label>Holiday End Date (If Multi-Day)<input type="date" min={form.holidayDate} value={form.holidayEndDate ?? ''} onChange={event => {
            const nextEnd = event.target.value
            setForm(current => {
              const prevAutoValidTill = (current.holidayEndDate || current.holidayDate) ? `${current.holidayEndDate || current.holidayDate}T23:59` : ''
              const shouldAutoSync = !current.validTill || current.validTill === prevAutoValidTill
              const targetDay = nextEnd || current.holidayDate
              return {
                ...current,
                holidayEndDate: nextEnd,
                validTill: shouldAutoSync && targetDay ? `${targetDay}T23:59` : current.validTill,
              }
            })
          }} aria-invalid={Boolean(errors.holidayEndDate)} aria-describedby={errors.holidayEndDate ? 'activity-holidayEndDate-error' : undefined} />{errors.holidayEndDate && <small id="activity-holidayEndDate-error" role="alert">{errors.holidayEndDate}</small>}</label>
        </>}
        {form.targetAudience === 'STUDENTS' ? <>
          <label>Course (Optional)<select value={form.courseId || ''} onChange={event => setForm(current => ({ ...current, courseId: event.target.value, branchId: '', semesterId: '' }))}><option value="">All Courses</option>{(academics?.courses || []).map(item => <option key={item.courseId || item.id} value={item.courseId || item.id}>{item.name || item.courseName}</option>)}</select></label>
          <label>Branch (Optional)<select value={form.branchId || ''} onChange={event => setForm(current => ({ ...current, branchId: event.target.value, semesterId: '' }))}><option value="">All Branches</option>{courseBranches.map(item => <option key={item.branchId || item.id} value={item.branchId || item.id}>{item.name || item.branchName}</option>)}</select></label>
          <label>Semester (Optional)<select value={form.semesterId || ''} onChange={event => set('semesterId', event.target.value)}><option value="">All Semesters</option>{branchSemesters.map(item => <option key={item.semesterId || item.id} value={item.semesterId || item.id}>{item.semesterName || `Semester ${item.semesterNumber}`}</option>)}</select></label>
        </> : <label>Department Scope (Optional)<select value={form.departmentId || ''} onChange={event => set('departmentId', event.target.value)}><option value="">All Departments</option>{departments.map(item => <option key={item.departmentId || item.id} value={item.departmentId || item.id}>{item.name || item.departmentName}</option>)}</select></label>}
        <label>Publish Status *<select value={form.status || 'ACTIVE'} onChange={event => set('status', event.target.value)}>{statusOptions.announcement.map(item => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label className="meetings-full">Circular / Announcement Message *<textarea required rows={4} maxLength={16000} placeholder="Write the full circular notice, holiday details, or reporting instructions for users..." value={form.description || ''} onChange={event => set('description', event.target.value)} />{errors.description && <small role="alert">{errors.description}</small>}</label>
      </>}
      {kind === 'registration' && <>
        <label>Event *<select required value={form.eventId || ''} onChange={event => set('eventId', event.target.value)}><option value="">Select event</option>{events.filter(row => ['PUBLISHED', 'ONGOING'].includes(api.statusCode(row.status))).map(row => <option key={row.id} value={row.id}>{row.title} · {row.registeredCount} / {row.capacity || '—'}</option>)}</select></label>
        <label>Participant Type<select value={form.participantType} onChange={event => setForm(current => ({ ...current, participantType: event.target.value, studentId: '', userId: '' }))}><option value="STUDENT">Student</option><option value="STAFF">Faculty / Staff</option></select></label>
        <label className="meetings-full">Participant *<select required value={form.participantType === 'STUDENT' ? form.studentId || '' : form.userId || ''} onChange={event => set(form.participantType === 'STUDENT' ? 'studentId' : 'userId', event.target.value)}><option value="">Select saved participant</option>{(form.participantType === 'STUDENT' ? people.students : people.faculty.filter(item => item.userId)).map(item => <option key={item.studentId || item.userId || item.id} value={form.participantType === 'STUDENT' ? item.studentId || item.id : item.userId}>{item.fullName || item.studentName || item.facultyName || item.name} · {item.rollNumber || item.employeeId || item.studentId || item.userId}</option>)}</select>{errors.participant && <small role="alert">{errors.participant}</small>}</label>
      </>}
      {kind === 'minute' && <>{field('title', 'Minutes Title', { maxLength: 250 })}<label className="meetings-full">Minutes *<textarea required rows={5} value={form.minutes || ''} onChange={event => set('minutes', event.target.value)} /></label></>}
    </fieldset>{lookupError && <p className="meetings-hint">{lookupError}</p>}{error && <p className="meetings-error" role="alert">{error}</p>}{validationIssues.length > 0 && <ul className="meetings-error" role="alert">{validationIssues.map((issue, index) => <li key={`${issue.code}-${index}`}>{issue.code === 'SCHEDULE_PERMISSION_CHECK' ? 'You do not have permission to create or edit meetings in this college.' : issue.message}</li>)}</ul>}</form>
  </ViewDialog>
  {discardOpen && <ViewDialog
    title="Discard meeting draft?"
    role="alertdialog"
    className="meeting-discard-dialog"
    icon={FiAlertTriangle}
    maxWidth="460px"
    descriptionId={descriptionId}
    initialFocusRef={keepEditing}
    showExport={false}
    onClose={resumeEditing}
    footerContent={<>
      <button ref={keepEditing} type="button" className="erp-btn erp-btn--secondary" onClick={resumeEditing}>Keep editing</button>
      <button type="button" className="erp-btn erp-btn--danger" onClick={closeEditor}>Discard draft</button>
    </>}
  >
    <p id={descriptionId}>The meeting details you entered will be lost. This cannot be undone.</p>
  </ViewDialog>}
  </>
}
