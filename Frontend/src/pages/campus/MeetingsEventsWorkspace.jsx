import { useEffect, useRef, useState } from 'react'
import { FiChevronLeft, FiChevronRight, FiPlus, FiSearch } from 'react-icons/fi'
import DashboardLayout from '../../layouts/DashboardLayout'
import PageHeader from '../../components/PageHeader'
import ViewDialog from '../../components/ViewDialog'
import FilterPanel from '../../components/FilterPanel'
import ExportMenu from '../../components/ExportMenu'
import AnnouncementPrintDocuments from '../../components/AnnouncementPrintDocuments'
import TablePagination from '../../components/TablePagination'
import ScopedModuleNotice from '../../components/ScopedModuleNotice'
import { useAcademic } from '../../context/AcademicContext'
import { useScreenAccess } from '../../auth/ScreenAccess'
import useScopedModule from '../../services/useScopedModule'
import * as api from '../../services/scopedModulesService'
import academicService from '../../services/academicService'
import roomService from '../../services/roomService'
import { loadExaminationData } from '../../services/examinationWorkspaceService'
import { localDay, validateActivity } from '../../utils/meetingSchedule'
import './MeetingsEventsWorkspace.css'

const empty = { meetings: [], events: [], announcements: [], registrations: [], attendance: [], minutes: [] }
const path = '/meetings-events'
const label = value => api.statusLabel(value)
const dateTime = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—'
const time = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'
const text = value => value == null || value === '' ? '—' : value
const isCancelled = row => ['CANCELLED', 'ARCHIVED'].includes(api.statusCode(row.status))
const localNowMinute = () => {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}
const formatDayLabel = value => value && Number.isFinite(new Date(`${value}T12:00`).getTime()) ? new Date(`${value}T12:00`).toLocaleDateString([], { dateStyle: 'medium' }) : '—'
const statusOptions = {
  meeting: ['SCHEDULED', 'ONGOING', 'COMPLETED', 'CANCELLED'],
  event: ['DRAFT', 'PUBLISHED', 'ONGOING', 'COMPLETED', 'CANCELLED'],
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
  meetings: [['title', 'Meeting Title'], ['start', 'Date & Time'], ['department', 'Department'], ['venue', 'Venue'], ['organizer', 'Organizer'], ['status', 'Status']],
  events: [['title', 'Event Name'], ['category', 'Category'], ['start', 'Date & Time'], ['venue', 'Venue'], ['places', 'Registrations / Capacity'], ['status', 'Status']],
  announcements: [['title', 'Notice / Circular'], ['category', 'Category'], ['audienceLabel', 'Audience'], ['scheduleSummary', 'Schedule / Holiday'], ['priority', 'Priority'], ['status', 'Status'], ['readSummary', 'Reads']],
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
  const [filters, setFilters] = useState({ query: '', kind: '', category: '', audience: '', department: '', status: '', from: '', to: '', eventId: '' })
  const [selectedDate, setSelectedDate] = useState(() => localDay(new Date()))
  const [view, setView] = useState('month')
  const [page, setPage] = useState(1)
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
  const matches = row => {
    const activity = row.kind ? row : enriched.find(item => item.kind === 'event' && String(item.id) === String(row.eventId))
    const start = activity?.start?.slice(0, 10) || ''
    return (!filters.query || [row.title, row.description, row.referenceNo, row.category, row.audienceLabel, row.studentName, row.participantCode, row.eventTitle, row.venue, row.organizer].some(value => String(value || '').toLowerCase().includes(filters.query.toLowerCase()))) &&
      (!filters.kind || activity?.kind === filters.kind) &&
      (!filters.category || String(row.category || '').toLowerCase() === filters.category.toLowerCase()) &&
      (!filters.audience || String(row.targetAudience || '').toUpperCase() === filters.audience.toUpperCase()) &&
      (!filters.department || activity?.department === filters.department) &&
      (!filters.status || String(row.status || '').toLowerCase() === filters.status.toLowerCase()) &&
      (!filters.from || (activity?.end || activity?.start || '').slice(0, 10) >= filters.from) &&
      (!filters.to || start <= filters.to) && (!filters.eventId || String(row.eventId) === filters.eventId)
  }
  const activities = enriched.filter(matches).filter(row => row.kind !== 'announcement' || !['DRAFT', 'ARCHIVED'].includes(String(row.rawStatus || '').toUpperCase())).sort((a, b) => String(a.start).localeCompare(String(b.start)))
  const records = tab === 'registrations'
    ? registrations.filter(matches)
    : enriched.filter(matches).filter(row => row.kind === (tab === 'meetings' ? 'meeting' : tab === 'events' ? 'event' : 'announcement')).sort((a, b) => String(b.start || b.publishedOn || '').localeCompare(String(a.start || a.publishedOn || '')))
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
          referenceNo: '',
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
    setEditor({ kind, form: { title: '', start: `${selectedDate}T09:00`, end: `${selectedDate}T10:00`, category: kind === 'event' ? 'OTHER' : '', status: kind === 'event' ? 'DRAFT' : 'SCHEDULED', eventId: filters.eventId || '', participantType: 'STUDENT' } })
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
    if (ok) { setEditor(null); setNotice(kind === 'announcement' ? 'Announcement saved & delivered to matching portals.' : 'Record saved.'); if (form.start || form.holidayDate) setSelectedDate((form.holidayDate || form.start).slice(0, 10)) }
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
  const showRegistrations = row => { setTab('registrations'); setFilters({ query: '', kind: '', department: '', status: '', from: '', to: '', eventId: String(row.id) }); setPage(1) }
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
  return <DashboardLayout><div className="meetings-workspace">
    <PageHeader title="Meetings, Events & Announcements" subtitle="Schedule meetings, organize campus events, and publish college circulars & holidays to all portals." compactSummary={[
      { label: 'Upcoming Meetings', value: upcoming('meeting') }, { label: 'Upcoming Events', value: upcoming('event') },
      { label: 'Active Notices / Holidays', value: ready('announcements') ? (data.announcements || []).filter(row => row.status === 'Active' || row.isHoliday).length : '—' },
      { label: 'Total Registrations', value: ready('registrations') ? registrations.length : '—' },
    ]} />
    <ScopedModuleNotice state={state} data={data} resource={resource} onRetry={reload} showRelated={false} />
    {notice && <p className="meetings-notice" role="status">{notice}</p>}
    <nav className="meetings-tabs" aria-label="Workspace views">{['calendar', 'meetings', 'events', 'announcements', 'registrations'].map(item => <button key={item} aria-current={tab === item ? 'page' : undefined} onClick={() => { setTab(item); setPage(1); setFilters(current => ({ ...current, category: '', audience: '', status: '', eventId: '' })) }}>{label(item)}</button>)}</nav>
    <section className="meetings-panel">
      <FilterPanel className="meetings-filters" active={Object.entries(filters).some(([key, value]) => key !== 'query' && value)} onClear={() => { setFilters({ query: '', kind: '', category: '', audience: '', department: '', status: '', from: '', to: '', eventId: '' }); setPage(1) }}
        search={tab === 'calendar' ? <div className="meetings-calendar-nav">
          <button aria-label="Previous period" onClick={() => setSelectedDate(shiftDate(selectedDate, view, -1))}><FiChevronLeft /></button>
          <button aria-label="Next period" onClick={() => setSelectedDate(shiftDate(selectedDate, view, 1))}><FiChevronRight /></button>
          <button onClick={() => setSelectedDate(localDay(new Date()))}>Today</button>
          <strong>{new Date(`${selectedDate}T12:00`).toLocaleDateString([], { month: 'long', year: 'numeric' })}</strong>
        </div> : <label className="meetings-search"><FiSearch aria-hidden="true" /><input aria-label="Search records" placeholder={tab === 'registrations' ? 'Search participant or event' : tab === 'announcements' ? 'Search notice title, circular no. or audience' : 'Search title, venue or organizer'} value={filters.query} onChange={event => changeFilter('query', event.target.value)} /></label>}
        filters={filterFields} actions={<>
          {tab === 'calendar' && <div className="meetings-tabs meetings-view" aria-label="Calendar view">{['month', 'week', 'agenda'].map(item => <button key={item} aria-pressed={view === item} onClick={() => setView(item)}>{label(item)}</button>)}</div>}
          {canAction(path, 'export') && tab !== 'calendar' && <ExportMenu rows={records} columns={columns[tab].map(([key, name]) => ({ key, label: name }))} title={label(tab)} filename={tab} />}
          {tab === 'registrations'
            ? canAction(path, 'create') && <button className="meetings-primary" disabled={!ready('events')} onClick={() => create('registration')}><FiPlus /> Register Participant</button>
            : createMenu}
        </>} />
      {tab === 'calendar' ? <Calendar date={selectedDate} onDate={setSelectedDate} view={view} items={activities} onView={setDetail} /> : <>
        <div className="meetings-table-scroll"><table className="meetings-table"><thead><tr>{columns[tab].map(([key, name]) => <th key={key} scope="col">{name}</th>)}<th scope="col">Actions</th></tr></thead>
          <tbody>{records.slice((Math.min(page, Math.max(1, Math.ceil(records.length / 10))) - 1) * 10, Math.min(page, Math.max(1, Math.ceil(records.length / 10))) * 10).map(row => <tr key={`${row.kind || 'reg'}-${row.id}`}>
            {columns[tab].map(([key]) => <td key={key}>{['start', 'registeredAt'].includes(key) ? <>{dateTime(row[key])}{key === 'start' && <small>Ends {dateTime(row.end)}</small>}</> : text(row[key])}</td>)}
            <td><div className="meetings-row-actions"><button onClick={() => setDetail(row)}>View</button>
              <select aria-label={`More actions for ${row.title || row.studentName}`} value="" onChange={event => {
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
              </select></div></td>
          </tr>)}{!records.length && <tr><td colSpan={columns[tab].length + 1} className="meetings-empty">{state.loading ? 'Loading records…' : ready(resource) ? 'No matching records.' : 'Records unavailable. Retry loading.'}</td></tr>}</tbody></table></div>
        <footer className="meetings-pagination"><span>{ready(resource) ? `${records.length} records` : 'Records unavailable'}</span><TablePagination page={Math.min(page, Math.max(1, Math.ceil(records.length / 10)))} totalPages={Math.max(1, Math.ceil(records.length / 10))} onPageChange={setPage} /></footer>
      </>}
    </section>
    {editor && <ActivityEditor editor={editor} departments={departments} rooms={rooms} academics={academics} people={people} events={data.events} registrations={registrations} lookupError={lookupError} busy={state.saving} onClose={() => setEditor(null)} onSave={save} scope={scope} />}
    {detail && <ViewDialog title={detail.title || detail.studentName || 'Registration'} className="meetings-dialog" showExport={false} onClose={() => setDetail(null)} footerActions={detail.kind && canAction(path, 'edit') && <button onClick={() => { edit(detail); setDetail(null) }}>Edit</button>}><dl className="meetings-details">
      {(detail.kind === 'announcement'
        ? [
            ['Circular / Ref No.', detail.referenceNo],
            ['Category', detail.category],
            ['Target Audience', detail.audienceLabel || detail.targetAudience],
            ['Priority', detail.priority],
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
        : detail.kind ? [['Date & Time', dateTime(detail.start)], ['Ends', dateTime(detail.end)], ['Category', detail.category], ['Department', detail.department], ['Venue', detail.venue], ['Organizer', detail.organizer], ['Status', detail.status], ['Agenda / Description', detail.agenda || detail.description]] : [['Participant', detail.studentName], ['Event', detail.eventTitle], ['Registered', dateTime(detail.registeredAt)], ['Status', detail.status]]).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{text(value)}</dd></div>)}
      {detail.kind === 'meeting' && data.minutes.filter(row => String(row.meetingId) === String(detail.id)).map(row => <div key={row.id}><dt>{row.title || 'Minutes'}</dt><dd>{row.minutes}</dd>{canAction(path, 'edit') && <button onClick={() => { setDetail(null); setEditor({ kind: 'minute', old: row, form: row }) }}>Edit minutes</button>}</div>)}
    </dl>
    {detail.kind === 'announcement' && Array.isArray(detail.attachments) && detail.attachments.length > 0 && <div className="meetings-full" style={{ marginTop: '12px' }}>
      <strong>Attachments</strong>
      <div style={{ display: 'grid', gap: '8px', marginTop: '6px' }}>
        {detail.attachments.map((file, idx) => <div key={file.attachmentId ?? file.id ?? idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: '8px' }}>
          <span><strong>{file.fileName || 'Attachment'}</strong> <small>({file.fileType || file.extension || 'File'})</small></span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" onClick={() => api.openAnnouncementAttachment(file, { inline: true }).catch(err => setNotice(err.message))}>View</button>
            <button type="button" onClick={() => api.openAnnouncementAttachment(file, { inline: false }).catch(err => setNotice(err.message))}>Download</button>
          </div>
        </div>)}
      </div>
    </div>}
    {detail.kind === 'announcement' && <AnnouncementPrintDocuments announcement={detail} />}</ViewDialog>}
    {confirmation && <ViewDialog title={confirmation._deleteAnnouncement ? 'Delete announcement' : confirmation.kind === 'announcement' ? 'Archive announcement' : 'Cancel record'} className="meetings-dialog" busy={state.saving} showExport={false} onClose={() => setConfirmation(null)} footerContent={<><button disabled={state.saving} onClick={() => setConfirmation(null)}>Keep record</button><button className="meetings-primary" disabled={state.saving} onClick={cancel}>{state.saving ? 'Saving…' : confirmation._deleteAnnouncement ? 'Delete' : confirmation.kind === 'announcement' ? 'Archive' : 'Confirm cancellation'}</button></>}><p>{confirmation._deleteAnnouncement ? `Permanently remove "${confirmation.title}" from all user portals?` : `${confirmation.kind === 'announcement' ? 'Archive' : 'Cancel'} ${confirmation.title || confirmation.studentName}?`}</p>{state.saveError && <p role="alert">{state.saveError}</p>}</ViewDialog>}
  </div></DashboardLayout>
}

function Select({ label: name, value, options, onChange }) {
  return <label>{name}<select value={value || ''} onChange={event => onChange(event.target.value)}><option value="">All</option>{options.map(item => <option key={item.value ?? item} value={item.value ?? item}>{item.label ?? label(item)}</option>)}</select></label>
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
    <button className="meetings-primary" aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)}><FiPlus /> Create</button>
    {open && <div className="meetings-create-options">{[['meeting', 'Meeting'], ['event', 'Campus Event'], ['announcement', 'Announcement'], ['holiday', 'Holiday']].map(([kind, name]) => <button key={kind} onClick={() => { setOpen(false); onCreate(kind) }}>{name}</button>)}</div>}
  </div>
}

function shiftDate(value, view, amount) {
  const date = new Date(`${value}T12:00`)
  if (view === 'month') { date.setDate(1); date.setMonth(date.getMonth() + amount) }
  else date.setDate(date.getDate() + amount * 7)
  return localDay(date)
}

function Calendar({ date, onDate, view, items, onView }) {
  const selected = new Date(`${date}T12:00`)
  const start = new Date(selected)
  if (view === 'month') start.setDate(1)
  start.setDate(start.getDate() - start.getDay())
  const days = Array.from({ length: view === 'week' ? 7 : 42 }, (_, index) => { const next = new Date(start); next.setDate(next.getDate() + index); return localDay(next) })
  const forDay = day => items.filter(item => item.start?.slice(0, 10) <= day && (item.end || item.start)?.slice(0, 10) >= day)
  const agenda = view === 'agenda' ? items.filter(item => (item.end || item.start)?.slice(0, 10) >= date) : forDay(date)
  return <div className="meetings-calendar">
    <div className="meetings-legend"><span className="meeting">● Meeting</span><span className="event">● Event</span><span className="holiday">● Holiday</span><span className="announcement">● Notice</span><span>Cancelled / archived items are muted</span></div>
    {view !== 'agenda' && <div className="meetings-month">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <div className="meetings-weekday" key={day}>{day}</div>)}{days.map(day => <button key={day} aria-label={day} aria-pressed={day === date} className={`meetings-day${day.slice(0, 7) !== date.slice(0, 7) ? ' outside' : ''}`} onClick={() => onDate(day)}><strong>{Number(day.slice(-2))}</strong>{forDay(day).slice(0, 2).map(item => <span key={`${item.kind}-${item.id}`} title={item.title} className={`${item.calendarTone || item.kind}${isCancelled(item) ? ' cancelled' : ''}`}>{item.calendarTone === 'holiday' ? 'Holiday: ' : `${time(item.start)} `}{item.title}</span>)}{forDay(day).length > 2 && <small>+{forDay(day).length - 2} more</small>}</button>)}</div>}
    <section className="meetings-agenda" aria-label="Daily agenda"><h2>{view === 'agenda' ? 'Upcoming activities' : selected.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
      {agenda.map(item => <button key={`${item.kind}-${item.id}`} className={`meetings-agenda-item ${item.calendarTone || item.kind}${isCancelled(item) ? ' cancelled' : ''}`} onClick={() => onView(item)}><span>{item.calendarTone === 'holiday' ? 'Holiday' : view === 'agenda' ? dateTime(item.start) : time(item.start)}</span><strong>{item.title}</strong><span>{text(item.venue)}</span><span>{item.status}</span></button>)}
      {!agenda.length && <p>No activities scheduled.</p>}
    </section>
  </div>
}

function ActivityEditor({ editor, onClose, onSave, busy: saving, departments, rooms, academics, people, events, registrations, lookupError, scope }) {
  const { kind, old } = editor
  const [form, setForm] = useState(editor.form)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [validationIssues, setValidationIssues] = useState([])
  const [examSchedules, setExamSchedules] = useState({ loading: false, error: '', rows: [] })
  const [submitting, setSubmitting] = useState(false)
  const busy = saving || submitting
  const lock = useRef(false)
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))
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
    if (lock.current) return
    const found = ['meeting', 'event', 'announcement'].includes(kind) ? validateActivity(form, kind) : {}
    if (isExamAnnouncement && !form.examScheduleId) found.examScheduleId = 'Select one active exam schedule session.'
    if (kind === 'registration' && registrations.some(row => String(row.eventId) === String(form.eventId) && !isCancelled(row) && (form.participantType === 'STUDENT' ? String(row.studentId) === String(form.studentId) : String(row.userId) === String(form.userId)))) found.participant = 'This participant is already registered.'
    setErrors(found)
    if (Object.keys(found).length) return
    lock.current = true; setSubmitting(true); setError(''); setValidationIssues([])
    try {
      if (kind === 'meeting' || kind === 'event') {
        const result = api.unwrap(await api.call('meeting-event-validation/schedules/validate', { method: 'POST', body: { collegeId: Number(scope.collegeId), title: form.title, startAt: form.start, endAt: form.end, classroomId: form.roomId ? Number(form.roomId) : null, excludeMeetingId: kind === 'meeting' && old ? Number(old.id) : null, excludeEventId: kind === 'event' && old ? Number(old.id) : null } }))
        if (result?.isValid === false) {
          const failed = (result.issues || []).filter(item => item.severity?.toUpperCase() === 'ERROR')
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
  return <ViewDialog title={title} maxWidth="820px" className="meetings-dialog" busy={busy} showExport={false} onClose={onClose} footerContent={<><button disabled={busy} onClick={onClose}>Cancel</button><button className="meetings-primary" disabled={busy} type="submit" form="meeting-event-form">{busy ? 'Saving…' : old ? 'Save Changes' : kind === 'meeting' ? 'Save Meeting' : kind === 'event' ? 'Create Event' : kind === 'announcement' ? 'Publish Announcement' : 'Save'}</button></>}>
    <form id="meeting-event-form" onSubmit={submit} className="meetings-form"><fieldset disabled={busy}>
      {['meeting', 'event'].includes(kind) && <>
        <div className="meetings-full">{field('title', `${kind === 'event' ? 'Event' : 'Meeting'} Title *`, { required: true, maxLength: kind === 'event' ? 200 : 250 })}</div>
        {field('start', 'Start Date & Time *', { type: 'datetime-local', required: true })}{field('end', 'End Date & Time *', { type: 'datetime-local', required: true, min: form.start })}
        {kind === 'event' ? <label>Category<select value={form.category || 'OTHER'} onChange={event => set('category', event.target.value)}>{['TECHNICAL', 'CULTURAL', 'SPORTS', 'WORKSHOP', 'SEMINAR', 'OTHER'].map(item => <option key={item}>{item}</option>)}</select></label> : field('category', 'Meeting Category', { maxLength: 50 })}
        {kind === 'event' && <label>Responsible Department<select value={form.departmentId || ''} onChange={event => set('departmentId', event.target.value)}><option value="">Select department</option>{departments.map(item => <option key={item.departmentId || item.id} value={item.departmentId || item.id}>{item.name || item.departmentName}</option>)}</select></label>}
        <label>Venue / Room<input list="meeting-rooms" value={form.venue || ''} maxLength={250} onChange={event => { const room = rooms.find(item => (item.roomName || item.roomNumber) === event.target.value); setForm(current => ({ ...current, venue: event.target.value, roomId: room?.roomId || room?.id || '' })) }} /><datalist id="meeting-rooms">{rooms.map(item => <option key={item.roomId || item.id} value={item.roomName || item.roomNumber} />)}</datalist></label>
        <label>Organizer / Chair<select value={form.organizerId || form.organizerUserId || ''} onChange={event => set(kind === 'meeting' ? 'organizerId' : 'organizerUserId', event.target.value)}><option value="">Select faculty / staff</option>{people.faculty.filter(item => item.userId).map(item => <option key={item.userId} value={item.userId}>{item.fullName || item.facultyName || item.name}</option>)}</select></label>
        {kind === 'event' && <>{field('capacity', 'Maximum Capacity', { type: 'number', min: 1, step: 1 })}{field('deadline', 'Registration Deadline', { type: 'datetime-local', max: form.start })}</>}
        <label>Status<select value={form.status} onChange={event => set('status', event.target.value)}>{statusOptions[kind].map(item => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label className="meetings-full">{kind === 'meeting' ? 'Agenda / Discussion Topics' : 'Event Description'}<textarea rows={3} maxLength={kind === 'meeting' ? 1000 : 16000} value={form[kind === 'meeting' ? 'agenda' : 'description'] || ''} onChange={event => set(kind === 'meeting' ? 'agenda' : 'description', event.target.value)} /></label>
      </>}
      {kind === 'announcement' && <>
        <div className="meetings-full">{field('title', 'Announcement / Holiday Title *', { required: true, maxLength: 220, placeholder: 'e.g. Sankranti Holidays / End-Sem Lab Schedule' })}</div>
        <label>Category *<select value={form.category || 'General'} onChange={event => {
          const next = event.target.value
          setForm(current => ({
            ...current,
            category: next,
            examScheduleId: next === 'Examination' ? current.examScheduleId : '',
            referenceNo: current.category === 'Examination' && next !== 'Examination' ? '' : current.referenceNo,
            isHoliday: next === 'Holiday' ? true : current.isHoliday,
            isImportant: next === 'Important' ? true : current.isImportant,
            holidayDate: next === 'Holiday' && !current.holidayDate ? (current.publishedOn || localNowMinute()).slice(0, 10) : current.holidayDate,
          }))
        }}>{announcementCategories.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        {isExamAnnouncement && <>
          <label className="meetings-full">Examination Schedule Session *
            <select value={form.examScheduleId || ''} onChange={event => set('examScheduleId', event.target.value)} required aria-invalid={Boolean(errors.examScheduleId)} aria-describedby={errors.examScheduleId ? 'activity-examScheduleId-error' : undefined}>
              <option value="">{examSchedules.loading ? 'Loading exam schedules…' : 'Select one scheduled exam session'}</option>
              {examSchedules.rows.map(row => <option key={row.examScheduleId} value={row.examScheduleId}>{row.label}</option>)}
            </select>
            {errors.examScheduleId && <small id="activity-examScheduleId-error" role="alert">{errors.examScheduleId}</small>}
            {examSchedules.error && <small className="meetings-error" role="alert">{examSchedules.error}</small>}
            {!examSchedules.loading && !examSchedules.error && examSchedules.rows.length === 0 && <small>No active exam schedule sessions are available for this academic year.</small>}
          </label>
          <label>Circular / Reference No.
            <input value={form.referenceNo || (old ? 'Assigned when first saved as Examination' : 'Assigned when published')} readOnly />
            <small>Generated per college and academic year when saved; the reference stays fixed when edited.</small>
          </label>
        </>}
        <label>Target Audience *<select value={form.targetAudience || 'ALL'} onChange={event => {
          const aud = event.target.value
          setForm(current => ({
            ...current,
            targetAudience: aud,
            ...(aud !== 'STUDENTS' ? { courseId: '', branchId: '', semesterId: '' } : {}),
            ...(aud === 'STUDENTS' ? { departmentId: '' } : {}),
          }))
        }}>{audienceOptions.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}</select></label>
        <label>Priority<select value={form.priority || 'Medium'} onChange={event => set('priority', event.target.value)}>{['High', 'Medium', 'Low'].map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        {!isExamAnnouncement && field('referenceNo', 'Circular / Reference No.', { maxLength: 80, placeholder: 'e.g. CIR/2026-27/014' })}
        <div>
          {field('publishedOn', 'Publish Date & Time *', { type: 'datetime-local', required: true })}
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
          <label className="meetings-checkbox"><input type="checkbox" checked={Boolean(form.isHoliday) || form.category === 'Holiday'} onChange={event => setForm(current => ({ ...current, isHoliday: event.target.checked, holidayDate: event.target.checked && !current.holidayDate ? (current.publishedOn || localNowMinute()).slice(0, 10) : current.holidayDate }))} /><span>Mark as Campus Holiday (highlights on Calendar)</span></label>
          <label className="meetings-checkbox"><input type="checkbox" checked={Boolean(form.isImportant)} onChange={event => set('isImportant', event.target.checked)} /><span>Pin as Important Notice</span></label>
        </div>
        {showHolidayDates && <>
          {field('holidayDate', 'Holiday Date *', { type: 'date', required: true })}
          {field('holidayEndDate', 'Holiday End Date (If Multi-Day)', { type: 'date', min: form.holidayDate })}
        </>}
        {form.targetAudience === 'STUDENTS' ? <>
          <label>Course (Optional)<select value={form.courseId || ''} onChange={event => setForm(current => ({ ...current, courseId: event.target.value, branchId: '', semesterId: '' }))}><option value="">All Courses</option>{(academics?.courses || []).map(item => <option key={item.courseId || item.id} value={item.courseId || item.id}>{item.name || item.courseName}</option>)}</select></label>
          <label>Branch (Optional)<select value={form.branchId || ''} onChange={event => setForm(current => ({ ...current, branchId: event.target.value, semesterId: '' }))}><option value="">All Branches</option>{courseBranches.map(item => <option key={item.branchId || item.id} value={item.branchId || item.id}>{item.name || item.branchName}</option>)}</select></label>
          <label>Semester (Optional)<select value={form.semesterId || ''} onChange={event => set('semesterId', event.target.value)}><option value="">All Semesters</option>{branchSemesters.map(item => <option key={item.semesterId || item.id} value={item.semesterId || item.id}>{item.semesterName || `Semester ${item.semesterNumber}`}</option>)}</select></label>
        </> : <label>Department Scope (Optional)<select value={form.departmentId || ''} onChange={event => set('departmentId', event.target.value)}><option value="">All Departments</option>{departments.map(item => <option key={item.departmentId || item.id} value={item.departmentId || item.id}>{item.name || item.departmentName}</option>)}</select></label>}
        <label>Publish Status *<select value={form.status || 'ACTIVE'} onChange={event => set('status', event.target.value)}>{statusOptions.announcement.map(item => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label className="meetings-full">Circular / Announcement Message *<textarea required rows={4} maxLength={16000} placeholder="Write the full circular notice, holiday details, or reporting instructions for users..." value={form.description || ''} onChange={event => set('description', event.target.value)} />{errors.description && <small role="alert">{errors.description}</small>}</label>
        <div className="meetings-full">
          <label>
            {isExamAnnouncement
              ? 'Examination Schedule / Circular Attachment (Excel .xlsx/.xls or PDF .pdf)'
              : 'Attachments (PDF .pdf or Excel .xlsx/.xls)'}
            <input
              type="file"
              multiple
              accept=".xlsx,.xls,.pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/pdf"
              onChange={event => {
                const chosen = Array.from(event.target.files || [])
                event.target.value = ''
                if (!chosen.length) return
                const invalid = chosen.find(file => !/\.(xlsx|xls|pdf)$/i.test(file.name) || file.size > 10 * 1024 * 1024 || file.size <= 0)
                if (invalid) {
                  setErrors(current => ({ ...current, attachments: 'Select non-empty .xlsx, .xls, or .pdf files up to 10 MB each.' }))
                  return
                }
                setErrors(current => { const next = { ...current }; delete next.attachments; return next })
                setForm(current => ({ ...current, _pendingFiles: [...(current._pendingFiles || []), ...chosen] }))
              }}
            />
            {errors.attachments && <small role="alert">{errors.attachments}</small>}
            <small>Supports Excel (.xlsx, .xls) and PDF (.pdf) up to 10 MB per file.</small>
          </label>
          {((form.attachments || []).filter(att => !(form._removedAttachmentIds || []).includes(att.attachmentId ?? att.id)).length > 0 || (form._pendingFiles || []).length > 0) && (
            <div style={{ display: 'grid', gap: '6px', marginTop: '8px' }}>
              {(form.attachments || []).filter(att => !(form._removedAttachmentIds || []).includes(att.attachmentId ?? att.id)).map(att => {
                const attId = att.attachmentId ?? att.id
                return <div key={attId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '6px 10px', border: '1px solid var(--border)', borderRadius: '6px' }}>
                  <span>{att.fileName} <small>({att.fileType || att.extension})</small></span>
                  <button type="button" onClick={() => setForm(current => ({ ...current, _removedAttachmentIds: [...(current._removedAttachmentIds || []), attId] }))}>Remove</button>
                </div>
              })}
              {(form._pendingFiles || []).map((file, idx) => (
                <div key={`${file.name}-${idx}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '6px 10px', border: '1px solid var(--border)', borderRadius: '6px' }}>
                  <span>{file.name} <small>(Pending upload)</small></span>
                  <button type="button" onClick={() => setForm(current => ({ ...current, _pendingFiles: (current._pendingFiles || []).filter((_, i) => i !== idx) }))}>Remove</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </>}
      {kind === 'registration' && <>
        <label>Event *<select required value={form.eventId || ''} onChange={event => set('eventId', event.target.value)}><option value="">Select event</option>{events.filter(row => ['PUBLISHED', 'ONGOING'].includes(api.statusCode(row.status))).map(row => <option key={row.id} value={row.id}>{row.title} · {row.registeredCount} / {row.capacity || '—'}</option>)}</select></label>
        <label>Participant Type<select value={form.participantType} onChange={event => setForm(current => ({ ...current, participantType: event.target.value, studentId: '', userId: '' }))}><option value="STUDENT">Student</option><option value="STAFF">Faculty / Staff</option></select></label>
        <label className="meetings-full">Participant *<select required value={form.participantType === 'STUDENT' ? form.studentId || '' : form.userId || ''} onChange={event => set(form.participantType === 'STUDENT' ? 'studentId' : 'userId', event.target.value)}><option value="">Select saved participant</option>{(form.participantType === 'STUDENT' ? people.students : people.faculty.filter(item => item.userId)).map(item => <option key={item.studentId || item.userId || item.id} value={form.participantType === 'STUDENT' ? item.studentId || item.id : item.userId}>{item.fullName || item.studentName || item.facultyName || item.name} · {item.rollNumber || item.employeeId || item.studentId || item.userId}</option>)}</select>{errors.participant && <small role="alert">{errors.participant}</small>}</label>
      </>}
      {kind === 'minute' && <>{field('title', 'Minutes Title', { maxLength: 250 })}<label className="meetings-full">Minutes *<textarea required rows={5} value={form.minutes || ''} onChange={event => set('minutes', event.target.value)} /></label></>}
    </fieldset>{lookupError && <p className="meetings-hint">{lookupError}</p>}{error && <p className="meetings-error" role="alert">{error}</p>}{validationIssues.length > 0 && <ul className="meetings-error" role="alert">{validationIssues.map((issue, index) => <li key={`${issue.code}-${index}`}>{issue.code === 'SCHEDULE_PERMISSION_CHECK' ? 'You do not have permission to create or edit meetings in this college.' : issue.message}</li>)}</ul>}</form>
  </ViewDialog>
}
