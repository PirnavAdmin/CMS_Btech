import { useEffect, useState } from 'react'
import { FiDownload, FiPrinter, FiSearch } from 'react-icons/fi'
import { profileApi, studentExaminationApi, timetableManagementApi } from '../../api/apiEndpoints'
import './student-timetable.css'

const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
const value = v => v == null || String(v).trim() === '' ? '—' : String(v)
const isLab = row => /LAB|PRACTICAL|WORKSHOP/i.test(`${row.entryType || ''} ${row.slotName || ''}`)
const text = v => String(v ?? '').trim().toLowerCase()
const time = v => String(v || '').slice(0, 5)
const activeExam = row => {
  const status = row.statusValue ?? row.status
  if (status == null || status === '') return true
  if (Number.isFinite(Number(status))) return Number(status) === 1
  return /active|scheduled|published|upcoming/i.test(String(status))
}

export default function StudentTimetable() {
  const [state, setState] = useState({ loading: true, examLoading: false, rows: [], exams: [] })
  const [query, setQuery] = useState('')
  const [dayFilter, setDayFilter] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [tab, setTab] = useState('class')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    setState(current => ({ ...current, loading: true, error: '' }))
    Promise.all([profileApi.getProfile(), timetableManagementApi.get('/views/me')]).then(([profile, rows]) => {
      if (!Array.isArray(rows)) throw new Error('The timetable response was incomplete.')
      if (!active) return
      setState(current => ({ ...current, profile, rows, loading: false, examLoading: true }))
      studentExaminationApi.getSchedule().then(exams => {
        if (!Array.isArray(exams)) throw new Error('The examination schedule response was incomplete.')
        if (active) setState(current => ({ ...current, exams, examLoading: false, examError: '' }))
      }).catch(error => { if (active) setState(current => ({ ...current, examLoading: false, examError: error.message || 'Unable to load your examination schedule.' })) })
    }).catch(error => { if (active) setState(current => ({ ...current, loading: false, error: error.message || 'Unable to load your timetable.' })) })
    return () => { active = false }
  }, [retry])

  const rows = state.rows || []
  const profile = state.profile || {}
  const mapping = rows[0] || {}
  const studentSection = text(profile.sectionName || profile.sectionCode || profile.section)
  const examRows = (state.exams || []).filter(row => activeExam(row) && (!studentSection || [row.sectionName, row.sectionCode].some(section => text(section) === studentSection)))
  const subjects = [...new Map(rows.map(row => [String(row.subjectId ?? row.subjectCode ?? row.subjectName), row.subjectName || row.subjectCode]).filter(([id, label]) => id && label)).entries()]
  const search = text(query)
  const source = tab === 'exam' ? examRows : rows.filter(row => days.includes(String(row.dayOfWeek).toUpperCase()) && (tab === 'lab' ? isLab(row) : !isLab(row)))
  const filtered = source.filter(row => {
    const haystack = [row.subjectName, row.subjectCode, row.facultyName, row.examName, row.classroomName, row.classroomCode].map(text).join(' ')
    const rowDay = String(row.dayOfWeek || (row.examDate ? new Date(`${String(row.examDate).slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' }) : '')).toUpperCase()
    return (!search || haystack.includes(search)) && (!dayFilter || rowDay === dayFilter) && (!subjectFilter || String(row.subjectId ?? row.subjectCode ?? row.subjectName) === subjectFilter)
  }).sort((a, b) => {
    if (tab === 'exam') return String(a.examDate || '').localeCompare(String(b.examDate || '')) || time(a.startTime).localeCompare(time(b.startTime))
    return days.indexOf(String(a.dayOfWeek).toUpperCase()) - days.indexOf(String(b.dayOfWeek).toUpperCase()) || Number(a.slotNumber) - Number(b.slotNumber)
  })
  const groupedDayCounts = tab === 'exam' ? {} : filtered.reduce((counts, row) => {
    const day = String(row.dayOfWeek || '').toUpperCase()
    counts[day] = (counts[day] || 0) + 1
    return counts
  }, {})
  const renderedDays = new Set()

  const now = new Date()
  const today = now.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase()
  const todays = rows.filter(row => String(row.dayOfWeek).toUpperCase() === today)
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const next = todays.filter(row => time(row.startTime) > clock).sort((a, b) => time(a.startTime).localeCompare(time(b.startTime)))[0]
  const subjectCount = new Set(rows.map(row => row.subjectId ?? row.subjectCode ?? row.subjectName).filter(Boolean).map(String)).size
  const freePeriods = Object.values(rows.reduce((result, row) => {
    const day = String(row.dayOfWeek || '').toUpperCase(), slot = Number(row.slotNumber)
    if (days.includes(day) && Number.isFinite(slot) && slot > 0) (result[day] ||= []).push(slot)
    return result
  }, {})).reduce((count, slots) => {
    const unique = [...new Set(slots)].sort((a, b) => a - b)
    return count + unique.slice(1).reduce((gaps, slot, index) => gaps + Math.max(0, slot - unique[index] - 1), 0)
  }, 0)
  const clearFilters = () => { setQuery(''); setDayFilter(''); setSubjectFilter('') }
  const print = () => window.print()
  const dayOf = row => String(row.dayOfWeek || (row.examDate ? new Date(`${String(row.examDate).slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' }) : ''))

  return <main className="portal-page student-dashboard student-timetable">
    <header className="st-heading"><span aria-hidden="true">▦</span><div><h1>My Timetable</h1><p>View your class, lab and examination schedule.</p></div></header>
    {state.loading ? <p className="st-state" role="status">Loading timetable…</p> : state.error ? <div className="st-state st-state--error" role="alert">{state.error} <button type="button" onClick={() => setRetry(n => n + 1)}>Retry</button></div> : <>
      <dl className="st-details">{[['Student', profile.fullName], ['Registration ID', profile.registrationNumber || profile.identifier], ['Department', profile.departmentName || profile.department], ['Course', mapping.courseName || profile.courseName || profile.course], ['Branch', mapping.branchName || profile.branchName || profile.branch], ['Academic year', mapping.academicYearName || profile.academicYearName || profile.academicYear], ['Semester', mapping.semesterName || profile.semesterName || profile.semester], ['Section', mapping.sectionName || profile.sectionName || profile.section]].map(([label, item]) => <div key={label}><dt>{label}</dt><dd title={value(item)}>{value(item)}</dd></div>)}</dl>
      <section className="st-metrics" aria-label="Timetable summary"><article><span>Today's Classes</span><strong>{todays.length}</strong></article><article><span>Total Subjects</span><strong>{subjectCount}</strong></article><article><span>Next Class Today</span><strong>{next ? `${value(next.subjectName)} · ${time(next.startTime)}` : 'None scheduled'}</strong></article><article><span>Free Periods</span><strong>{freePeriods}</strong></article></section>
      <section className="st-schedule" aria-label="Timetable">
        <div className="st-toolbar"><div className="st-tabs" role="tablist" aria-label="Timetable type">{[['class', 'Class Timetable'], ['lab', 'Lab Timetable'], ['exam', 'Exam Schedule']].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div><div className="st-export"><button type="button" onClick={print}><FiPrinter aria-hidden="true" />Print</button><button type="button" onClick={print}><FiDownload aria-hidden="true" />Download PDF</button></div></div>
        <div className="st-filters"><label className="st-search"><FiSearch aria-hidden="true" /><span className="st-sr-only">Search by subject, code or faculty</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search subject, code or faculty" /></label><label><span className="st-sr-only">Filter by day</span><select value={dayFilter} onChange={event => setDayFilter(event.target.value)}><option value="">All days</option>{days.map(day => <option key={day} value={day}>{day[0] + day.slice(1).toLowerCase()}</option>)}</select></label><label><span className="st-sr-only">Filter by subject</span><select value={subjectFilter} onChange={event => setSubjectFilter(event.target.value)}><option value="">All subjects</option>{subjects.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label><button className="st-clear" type="button" onClick={clearFilters} disabled={!query && !dayFilter && !subjectFilter}>Clear filters</button></div>
        {tab === 'exam' && state.examLoading ? <p className="st-state" role="status">Loading examination schedule…</p> : tab === 'exam' && state.examError ? <div className="st-state st-state--error" role="alert">{state.examError}</div> : filtered.length ? <div className="st-scroll"><table><thead><tr>{(tab === 'exam' ? ['Day', 'Exam Date', 'Examination', 'Subject', 'Subject Code', 'Start Time', 'End Time', 'Room', 'Status'] : tab === 'lab' ? ['Day', 'Lab Name', 'Subject Code', 'Lab Session', 'Start Time', 'End Time', 'Faculty Name', 'Laboratory Number'] : ['Day', 'Period', 'Start Time', 'End Time', 'Subject Name', 'Subject Code', 'Faculty Name', 'Classroom']).map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{filtered.map((row, index) => {
          const day = String(row.dayOfWeek || '').toUpperCase()
          const firstDayRow = tab !== 'exam' && !renderedDays.has(day)
          if (firstDayRow) renderedDays.add(day)
          return <tr key={row.timetableEntryId ?? row.examScheduleId ?? index}>{tab === 'exam' ? <><td>{value(dayOf(row))}</td><td>{row.examDate ? new Date(`${String(row.examDate).slice(0, 10)}T12:00:00`).toLocaleDateString() : '—'}</td><td>{value(row.examName || row.examinationName)}</td><td>{value(row.subjectName)}</td><td>{value(row.subjectCode)}</td><td>{value(row.startTime)}</td><td>{value(row.endTime)}</td><td>{value(row.classroomName || row.roomName || row.classroomCode)}</td><td>{value(row.status || 'Scheduled')}</td></> : <>{firstDayRow && <td className="st-day-cell" rowSpan={groupedDayCounts[day]}>{value(row.dayOfWeek)}</td>}<td>{value(tab === 'lab' ? (row.classroomName || row.labName || row.subjectName) : row.slotNumber)}</td><td>{value(tab === 'lab' ? row.subjectCode : row.startTime)}</td>{tab === 'lab' && <td>{value(row.slotName || row.slotNumber)}</td>}{tab === 'lab' && <><td>{value(row.startTime)}</td><td>{value(row.endTime)}</td><td>{value(row.facultyName)}</td><td>{value(row.classroomCode || row.classroomName)}</td></>}{tab !== 'lab' && <><td>{value(row.endTime)}</td><td>{value(row.subjectName)}</td><td>{value(row.subjectCode)}</td><td>{value(row.facultyName)}</td><td>{value(row.classroomCode || row.classroomName)}</td></>}</>}</tr>
        })}</tbody></table></div> : <p className="st-state" role="status">{source.length ? 'No matching entries for these filters.' : tab === 'exam' ? 'No examination schedule has been published for your section.' : rows.length ? 'No matching entries for this timetable view.' : 'No timetable has been published for your assigned section.'}</p>}
      </section>
    </>}
  </main>
}
