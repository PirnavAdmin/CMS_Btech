import { useEffect, useMemo, useState } from 'react'
import { FiBarChart2, FiCalendar, FiCheckCircle, FiClock, FiDownload, FiEye, FiFileText, FiPrinter, FiSearch, FiX } from 'react-icons/fi'
import { profileApi, studentExaminationApi } from '../../api/apiEndpoints'
import './student-examinations.css'

const TABS = [['upcoming', 'Upcoming Exams'], ['timetable', 'Exam Timetable'], ['hall-ticket', 'Hall Ticket'], ['results', 'Results']]
const text = value => value == null || String(value).trim() === '' ? '—' : String(value)
const day = value => value ? new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(new Date(`${String(value).slice(0, 10)}T12:00:00`)) : '—'
const date = value => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(`${String(value).slice(0, 10)}T12:00:00`)) : '—'
const clock = value => value ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(`1970-01-01T${String(value).slice(0, 8)}`)) : '—'
const minutesBetween = (start, end) => {
  if (!start || !end) return null
  const parts = value => String(value).split(':').map(Number)
  const [sh, sm] = parts(start), [eh, em] = parts(end)
  const mins = (eh * 60 + em) - (sh * 60 + sm)
  return mins > 0 ? mins : null
}
const durationLabel = mins => mins ? `${Math.floor(mins / 60) ? `${Math.floor(mins / 60)} hr ` : ''}${mins % 60 ? `${mins % 60} min` : ''}`.trim() : '—'
const statusFor = row => {
  const status = Number(row.statusValue ?? row.status)
  if (status === 0 || String(row.status).toLowerCase() === 'inactive') return 'Cancelled'
  const d = String(row.examDate || '').slice(0, 10)
  const today = new Date().toISOString().slice(0, 10)
  return d < today ? 'Completed' : d === today ? 'Scheduled' : 'Upcoming'
}
const norm = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ')

function unwrapRows(value) {
  if (!Array.isArray(value)) throw new Error('The examination service returned an invalid response.')
  return value
}

function Status({ value }) { return <span className={`se-status se-status--${String(value).toLowerCase().replace(/\s+/g, '-')}`}>{value}</span> }

function SummaryCard({ icon: Icon, title, value, tone, caption }) {
  return <article className={`se-summary-card se-summary-card--${tone}`}><span className="se-summary-icon"><Icon aria-hidden="true" /></span><span className="se-summary-copy"><small>{title}</small><strong>{value}</strong><em>{caption}</em></span><span className="se-summary-arrow" aria-hidden="true">›</span></article>
}

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])

function printExaminations(rows, profile, tab) {
  const printWindow = window.open('', '_blank', 'width=1100,height=800')
  if (!printWindow) return
  const title = tab === 'upcoming' ? 'Upcoming Examinations' : 'Examination Timetable'
  const columns = ['Subject', 'Subject Code', 'Exam Name', 'Exam Date', 'Day', 'Time', 'Duration', 'Type', 'Centre', 'Status']
  const body = rows.length ? rows.map(row => `<tr>
    <td>${escapeHtml(text(row.subjectName))}</td><td>${escapeHtml(text(row.subjectCode))}</td>
    <td>${escapeHtml(text(row.examName))}</td><td>${escapeHtml(date(row.examDate))}</td>
    <td>${escapeHtml(day(row.examDate))}</td><td>${escapeHtml(`${clock(row.startTime)} – ${clock(row.endTime)}`)}</td>
    <td>${escapeHtml(durationLabel(row.durationMinutes))}</td><td>${escapeHtml(text(row.examTypeName))}</td>
    <td>${escapeHtml(text(row.classroomName || row.classroomCode))}</td><td>${escapeHtml(row.computedStatus)}</td>
  </tr>`).join('') : '<tr><td colspan="10" class="empty">No examination records match the current filters.</td></tr>'
  const academicYears = [...new Set(rows.map(row => row.academicYearName).filter(Boolean))].join(', ') || text(profile?.academicYearName)
  const semesters = [...new Set(rows.map(row => row.semesterName).filter(Boolean))].join(', ') || text(profile?.semester)
  printWindow.document.open()
  printWindow.onload = () => { printWindow.focus(); printWindow.print() }
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
    @page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{margin:0;color:#172b4d;font:11px/1.4 Arial,sans-serif}
    h1{margin:0 0 5px;font-size:20px}p{margin:3px 0;color:#4b5e78}.meta{display:flex;flex-wrap:wrap;gap:18px;margin:14px 0;padding:9px 0;border-block:1px solid #ccd5e1}
    table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:9px}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}
    th,td{padding:7px 5px;border:1px solid #aebaca;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#e8edf4;color:#172b4d;font-weight:700}
    th:nth-child(1){width:13%}th:nth-child(2){width:8%}th:nth-child(3){width:13%}th:nth-child(4){width:9%}th:nth-child(5){width:8%}th:nth-child(6){width:11%}th:nth-child(7){width:7%}th:nth-child(8){width:12%}th:nth-child(9){width:9%}th:nth-child(10){width:10%}.empty{text-align:center;padding:18px}
    @media screen{body{padding:24px}.meta{margin-top:18px}}
  </style></head><body><h1>Examinations</h1><p>${escapeHtml(title)} · ${rows.length} examination${rows.length === 1 ? '' : 's'}</p>
  <div class="meta"><span>Student: <strong>${escapeHtml(text(profile?.fullName))}</strong></span><span>Registration No: <strong>${escapeHtml(text(profile?.registrationNumber || profile?.identifier))}</strong></span><span>Academic Year: <strong>${escapeHtml(academicYears)}</strong></span><span>Semester: <strong>${escapeHtml(semesters)}</strong></span></div>
  <table><thead><tr>${columns.map(column => `<th>${column}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>
  </body></html>`)
  printWindow.document.close()
}

export default function StudentExaminations() {
  const [state, setState] = useState({ loading: true, profile: null, rows: [], results: [], loadingResults: true, error: '', scheduleError: '', resultError: '' })
  const [retry, setRetry] = useState(0)
  const [tab, setTab] = useState('upcoming')
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [semester, setSemester] = useState('')
  const [examType, setExamType] = useState('')
  const [status, setStatus] = useState('')
  const [academicYear, setAcademicYear] = useState('')
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    let active = true
    const update = changes => {
      if (active) setState(current => ({ ...current, ...changes }))
    }
    update({ loading: true, loadingResults: true, profile: null, rows: [], results: [], error: '', scheduleError: '', resultError: '' })

    async function loadResults(studentId) {
      try {
        if (!studentId || !/^\d+$/.test(String(studentId))) throw new Error('Your student record is not linked to this account.')
        const results = unwrapRows(await studentExaminationApi.getPublishedResults(studentId))
        update({ results, loadingResults: false })
      } catch (error) {
        update({ resultError: error.message || 'Published results could not be loaded.', loadingResults: false })
      }
    }

    profileApi.getProfile().then(async profile => {
      if (!active) return
      const section = norm(profile.section)
      update({ profile })
      void loadResults(profile.studentId)
      if (!section) {
        update({ loading: false })
        return
      }

      try {
        const [scheduleRows, exams] = await Promise.all([
          studentExaminationApi.getSchedule(),
          studentExaminationApi.getExams(),
        ])
        const scoped = unwrapRows(scheduleRows).filter(row =>
          Number(row.statusValue ?? row.status) === 1 &&
          (norm(row.sectionName) === section || norm(row.sectionCode) === section)
        )
        const byExam = new Map(unwrapRows(exams).map(exam => [String(exam.examId ?? exam.id), exam]))
        const rows = scoped.map(row => {
          const exam = byExam.get(String(row.examId)) || {}
          return { ...row, examTypeName: exam.examTypeName, examTypeCode: exam.examTypeCode, semesterName: exam.semesterName, academicYearName: exam.academicYearName, examDescription: exam.description }
        })
        update({ rows, loading: false })
      } catch (error) {
        update({ scheduleError: error.message || 'Unable to load your examination schedule.', loading: false })
      }
    }).catch(error => update({ loading: false, loadingResults: false, error: error.message || 'Unable to load your student profile.' }))
    return () => { active = false }
  }, [retry])

  const rows = useMemo(() => state.rows.map(row => ({ ...row, computedStatus: statusFor(row), durationMinutes: minutesBetween(row.startTime, row.endTime) })), [state.rows])
  const semesters = [...new Map(rows.map(row => [String(row.semesterId || ''), row.semesterName || `Semester ${row.semesterId}`])).entries()].filter(([id]) => id)
  const types = [...new Set(rows.map(row => row.examTypeName).filter(Boolean))]
  const years = [...new Set(rows.map(row => row.academicYearName).filter(Boolean))]
  const filtered = rows.filter(row => {
    const haystack = `${row.subjectName || ''} ${row.subjectCode || ''} ${row.examName || ''}`.toLowerCase()
    return (!submittedQuery.trim() || haystack.includes(submittedQuery.trim().toLowerCase())) && (!semester || String(row.semesterId) === semester) && (!examType || row.examTypeName === examType) && (!status || row.computedStatus === status) && (!academicYear || row.academicYearName === academicYear)
  }).sort((a, b) => String(a.examDate).localeCompare(String(b.examDate)) || String(a.startTime).localeCompare(String(b.startTime)))
  const today = new Date().toISOString().slice(0, 10)
  const future = rows.filter(row => row.examDate >= today && row.computedStatus !== 'Cancelled')
  const completed = rows.filter(row => row.computedStatus === 'Completed')
  const hasSection = Boolean(norm(state.profile?.section))
  const scheduleUnavailable = state.loading || Boolean(state.scheduleError)
  const retryLoad = () => setRetry(value => value + 1)
  const clearFilters = () => { setQuery(''); setSubmittedQuery(''); setSemester(''); setExamType(''); setStatus(''); setAcademicYear('') }
  const showRows = tab === 'upcoming' ? filtered.filter(row => ['Upcoming', 'Scheduled'].includes(row.computedStatus)) : filtered

  return <main className="portal-page student-dashboard student-examinations">
    <header className="sex-heading"><span className="sex-heading-icon"><FiFileText aria-hidden="true" /></span><div><h1>Examinations</h1><p>View your examination schedule, hall tickets and results.</p></div></header>
    <div className="se-toolbar">
      <label className="se-search"><FiSearch aria-hidden="true" /><span className="se-visually-hidden">Search examinations</span><input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') setSubmittedQuery(query) }} placeholder="Search by Subject Name, Subject Code or Exam Name" /></label>
      <label><span className="se-visually-hidden">Semester</span><select value={semester} onChange={event => setSemester(event.target.value)}><option value="">All Semesters</option>{semesters.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label><span className="se-visually-hidden">Examination type</span><select value={examType} onChange={event => setExamType(event.target.value)}><option value="">All Types</option>{types.map(value => <option key={value}>{value}</option>)}</select></label>
      <label><span className="se-visually-hidden">Examination status</span><select value={status} onChange={event => setStatus(event.target.value)}><option value="">All Statuses</option>{['Upcoming', 'Scheduled', 'Completed', 'Postponed', 'Cancelled'].map(value => <option key={value}>{value}</option>)}</select></label>
      <label><span className="se-visually-hidden">Academic year</span><select value={academicYear} onChange={event => setAcademicYear(event.target.value)}><option value="">All Academic Years</option>{years.map(value => <option key={value}>{value}</option>)}</select></label>
      <button className="se-clear-button" type="button" onClick={clearFilters}>Clear</button>
    </div>

    <nav className="se-tabs" role="tablist" aria-label="Examination sections">{TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{id === 'hall-ticket' ? <FiFileText /> : id === 'results' ? <FiBarChart2 /> : <FiCalendar />}{label}</button>)}</nav>

    {state.error ? <div className="se-error" role="alert"><span>{state.error}</span><button type="button" onClick={retryLoad}>Retry</button></div> : !state.profile ? <div className="se-state" role="status"><span className="se-spinner" /> Loading your student profile…</div> : <>
      <section className="se-summary" aria-label="Examination summary">
        <SummaryCard icon={FiCalendar} title="Total Exams" value={scheduleUnavailable ? '—' : rows.length} tone="blue" caption="Your current schedule" />
        <SummaryCard icon={FiClock} title="Upcoming Exams" value={scheduleUnavailable ? '—' : future.length} tone="purple" caption="Scheduled ahead" />
        <SummaryCard icon={FiCheckCircle} title="Completed Exams" value={scheduleUnavailable ? '—' : completed.length} tone="green" caption="This academic year" />
        <SummaryCard icon={FiBarChart2} title="Results Published" value={state.loadingResults || state.resultError ? '—' : state.results.length} tone="orange" caption={state.resultError ? 'Results unavailable' : 'Officially released'} />
      </section>


      {tab === 'hall-ticket' && <HallTicket profile={state.profile} />}
      {tab === 'results' && (state.loadingResults
        ? <div className="se-state" role="status"><span className="se-spinner" /> Loading your published results…</div>
        : <Results rows={state.results} error={state.resultError} />)}
      {(tab === 'upcoming' || tab === 'timetable') && (
        state.loading ? <div className="se-state" role="status"><span className="se-spinner" /> Loading your examination schedule…</div>
        : state.scheduleError ? <div className="se-error" role="alert"><span>{state.scheduleError}</span><button type="button" onClick={retryLoad}>Retry</button></div>
        : <section className="se-panel">
        <header className="se-panel-heading"><div><h2>{tab === 'upcoming' ? 'Upcoming Examinations' : 'Examination Timetable'}</h2><p>{showRows.length} examination{showRows.length === 1 ? '' : 's'}</p></div><div className="se-panel-actions"><button type="button" onClick={() => printExaminations(showRows, state.profile, tab)}><FiDownload aria-hidden="true" /> Save as PDF</button><button type="button" onClick={() => printExaminations(showRows, state.profile, tab)}><FiPrinter aria-hidden="true" /> Print</button></div></header>
        <div className="se-table-scroll"><table className="se-table"><thead><tr>{(tab === 'upcoming' ? ['Subject', 'Subject Code', 'Exam Name', 'Exam Date', 'Day', 'Time', 'Duration', 'Type', 'Centre', 'Status', 'Action'] : ['Subject', 'Subject Code', 'Exam Date', 'Day', 'Start Time', 'End Time', 'Duration', 'Type', 'Room', 'Status', 'Action']).map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{showRows.map(row => <tr key={row.examScheduleId}><td>{text(row.subjectName)}</td><td>{text(row.subjectCode)}</td>{tab === 'upcoming' && <td>{text(row.examName)}</td>}<td>{date(row.examDate)}</td><td>{day(row.examDate)}</td>{tab === 'upcoming' ? <td>{clock(row.startTime)} – {clock(row.endTime)}</td> : <><td>{clock(row.startTime)}</td><td>{clock(row.endTime)}</td></>}<td>{durationLabel(row.durationMinutes)}</td><td>{text(row.examTypeName)}</td><td>{text(row.classroomName || row.classroomCode)}</td><td><Status value={row.computedStatus} /></td><td><button type="button" className="se-view" onClick={() => setSelected(row)}><FiEye aria-hidden="true" /> View</button></td></tr>)}{showRows.length === 0 && <tr><td colSpan={11}><div className="se-empty"><FiCalendar aria-hidden="true" /><strong>{hasSection ? 'No examination records found' : 'Your section has not been assigned yet'}</strong><span>{!hasSection ? 'Your exam schedule will appear once your section is assigned and a schedule is published.' : rows.length ? 'Try changing or clearing your search and filters.' : 'No examination schedule has been published for your section.'}</span></div></td></tr>}</tbody></table></div>
        <footer className="se-table-footer"><span>Showing {showRows.length} examination{showRows.length === 1 ? '' : 's'}</span></footer>
        </section>
      )}
      <Instructions rows={rows} />
    </>}
    {selected && <Details row={selected} onClose={() => setSelected(null)} />}
  </main>
}

function HallTicket({ profile }) {
  return <section className="se-panel se-hall-ticket"><div className="se-empty"><FiFileText aria-hidden="true" /><strong>Hall tickets are not available yet</strong><span>The college has not published a student hall-ticket download service. This page will show your ticket only when the official service is connected.</span></div><dl className="se-profile-strip">{[['Student', profile.fullName], ['Registration Number', profile.registrationNumber || profile.identifier], ['Department', profile.department], ['Course', profile.course], ['Branch', profile.branch], ['Semester', profile.semester]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{text(value)}</dd></div>)}</dl><button className="se-disabled-download" type="button" disabled><FiDownload aria-hidden="true" /> Download Hall Ticket PDF</button></section>
}

function Results({ rows, error }) {
  if (error) return <section className="se-panel"><div className="se-error" role="alert">{error}</div></section>
  const subjects = rows.flatMap(result => (result.subjects || []).map(subject => ({ ...subject, examName: result.examName, sgpa: result.sgpa, cgpa: result.cgpa, overallStatus: result.resultStatus })))
  return <section className="se-panel"><header className="se-panel-heading"><div><h2>Published Results</h2><p>Officially published marks only</p></div></header>{subjects.length ? <><div className="se-result-summary">{[['Total Marks', rows.reduce((sum, row) => sum + Number(row.totalMarksObtained || 0), 0)], ['Maximum Marks', rows.reduce((sum, row) => sum + Number(row.totalMaximumMarks || 0), 0)], ['SGPA', text(rows.at(-1)?.sgpa)], ['CGPA', text(rows.at(-1)?.cgpa)], ['Result', text(rows.at(-1)?.resultStatus)]].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><div className="se-table-scroll"><table className="se-table"><thead><tr>{['Examination', 'Subject', 'Subject Code', 'Internal Marks', 'External Marks', 'Total Marks', 'Maximum Marks', 'Grade', 'Credits', 'Result Status'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{subjects.map((subject, index) => <tr key={`${subject.subjectId}-${index}`}><td>{text(subject.examName)}</td><td>{text(subject.subjectName)}</td><td>{text(subject.subjectCode)}</td><td>—</td><td>—</td><td>{text(subject.marksObtained)}</td><td>{text(subject.maximumMarks)}</td><td>{text(subject.grade)}</td><td>{text(subject.credits)}</td><td><Status value={subject.status || 'Published'} /></td></tr>)}</tbody></table></div></> : <div className="se-empty"><FiBarChart2 aria-hidden="true" /><strong>No published results</strong><span>Your official results will appear here after they are released by the examination office.</span></div>}</section>
}

function Instructions({ rows }) {
  const instructions = [...new Set(rows.map(row => row.instructions).filter(value => value && String(value).trim()))]
  return <aside className="se-instructions"><FiCheckCircle aria-hidden="true" /><div><strong>Important Examination Instructions</strong>{instructions.length ? <ul>{instructions.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : <p>No examination instructions have been published by your college.</p>}</div></aside>
}

function Details({ row, onClose }) {
  const fields = [['Examination Name', row.examName], ['Subject', row.subjectName], ['Subject Code', row.subjectCode], ['Examination Type', row.examTypeName], ['Semester', row.semesterName], ['Examination Date', date(row.examDate)], ['Day', day(row.examDate)], ['Reporting Time', clock(row.reportingTime)], ['Start Time', clock(row.startTime)], ['End Time', clock(row.endTime)], ['Duration', durationLabel(minutesBetween(row.startTime, row.endTime))], ['Examination Centre', row.classroomName || row.classroomCode], ['Room Number', row.classroomCode], ['Status', row.computedStatus]]
  return <div className="se-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="se-modal" role="dialog" aria-modal="true" aria-labelledby="se-modal-title"><header className="se-modal-header"><div><h2 id="se-modal-title">Examination Details</h2><p>Official schedule information for this subject.</p></div><button className="se-modal-close" type="button" aria-label="Close details" onClick={onClose}><FiX aria-hidden="true" /></button></header><div className="se-modal-body"><dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{text(value)}</dd></div>)}</dl><section className="se-detail-instructions"><strong>Important Instructions</strong><p>{text(row.instructions)}</p></section></div><footer><button type="button" onClick={onClose}>Close</button></footer></section></div>
}
