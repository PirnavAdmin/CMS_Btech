import { useEffect, useMemo, useState } from 'react'
import {
  FiAlertCircle,
  FiCalendar,
  FiCheckCircle,
  FiChevronLeft,
  FiChevronRight,
  FiFilter,
  FiMapPin,
  FiSearch,
  FiUsers,
  FiSave,
  FiRefreshCw,
} from 'react-icons/fi'
import { examAttendanceApi } from '../../api/apiEndpoints'

const PAGE_COPY = {
  'exam-subject-mapping': ['Subject & Course Mapping', 'Review course, branch, semester and subject mappings associated with examinations.'],
  'exam-registration': ['Exam Registration & Eligibility', 'Review student registration and eligibility information when the relevant service is available.'],
  'exam-student-records': ['Student Exam Records', 'Review examination history and student examination information.'],
  'exam-staff-directory': ['Faculty / Staff Directory', 'Find faculty and staff members who may be assigned examination duties.'],
  'exam-invigilation': ['Invigilator Assignment', 'Review invigilator assignments and identify scheduling conflicts.'],
  'exam-duty-schedule': ['Examination Duty Schedule', 'View examination duties for a selected day or week.'],
  'exam-attendance': ['Exam Attendance & Absentees', 'Review student presence and absentee information for examination sessions.'],
  'exam-monitoring': ['Exam Day Monitoring', 'Monitor current examination operations using records returned by the examination service.'],
  'exam-incidents': ['Incident & Malpractice Records', 'Organise examination incidents and malpractice records.'],
  'exam-evaluation': ['Evaluation & Marks Tracking', 'Review subject-wise evaluation progress and marks workflow status.'],
  'exam-results': ['Results Management', 'Review examination results only where actual result data is available.'],
  'exam-reports': ['Examination Reports', 'Open examination reporting categories supported by the existing system.'],
}

const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE']

const getScheduleId = schedule =>
  schedule?.scheduleId ?? schedule?.examScheduleId ?? schedule?.id

const getStudentId = student =>
  student?.studentId ?? student?.id

const getStudentName = student =>
  student?.fullName ?? student?.studentName ?? student?.name ?? 'Unnamed student'

const getScheduleLabel = schedule => {
  const exam = schedule?.examName ?? schedule?.name ?? `Exam ${schedule?.examId ?? ''}`
  const subject = schedule?.subjectName ?? schedule?.subjectCode
  const section = schedule?.sectionName ?? schedule?.sectionCode
  const date = schedule?.examDate ? String(schedule.examDate).slice(0, 10) : ''

  return [exam, subject, section, date].filter(Boolean).join(' · ')
}

const getRows = response => {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.attendance)) return response.attendance
  if (Array.isArray(response?.students)) return response.students
  if (Array.isArray(response?.data)) return response.data
  if (Array.isArray(response?.data?.attendance)) return response.data.attendance
  if (Array.isArray(response?.data?.students)) return response.data.students
  if (Array.isArray(response?.data?.data)) return response.data.data

  return []
}

function ExamAttendanceWorkspace() {
  const [schedules, setSchedules] = useState([])
  const [selectedScheduleId, setSelectedScheduleId] = useState('')
  const [students, setStudents] = useState([])
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')

  const [loadingSchedules, setLoadingSchedules] = useState(true)
  const [loadingStudents, setLoadingStudents] = useState(false)
  const [saving, setSaving] = useState(false)

  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadSchedules = async () => {
    setLoadingSchedules(true)
    setError('')

    try {
      const rows = getRows(await examAttendanceApi.getSchedules())

      setSchedules(rows)

      setSelectedScheduleId(current => {
        if (
          current &&
          rows.some(row => String(getScheduleId(row)) === String(current))
        ) {
          return current
        }

        const firstId = rows.length ? getScheduleId(rows[0]) : ''

        return firstId == null ? '' : String(firstId)
      })
    } catch (err) {
      setError(err?.message || 'Unable to load examination schedules.')
      setSchedules([])
      setSelectedScheduleId('')
    } finally {
      setLoadingSchedules(false)
    }
  }

  const loadAttendance = async scheduleId => {
    if (!scheduleId) {
      setStudents([])
      return
    }

    setLoadingStudents(true)
    setError('')
    setNotice('')

    try {
      const response = await examAttendanceApi.getBySchedule(scheduleId)
      const rows = getRows(response)

      setStudents(
        rows.map(row => ({
          ...row,
          studentId: getStudentId(row),
          attendanceStatus: String(
            row?.attendanceStatus ?? 'NOT_MARKED'
          ).toUpperCase(),
          remarks: row?.remarks ?? '',
        }))
      )
    } catch (err) {
      setStudents([])
      setError(
        err?.message ||
        'Unable to load students for this examination schedule.'
      )
    } finally {
      setLoadingStudents(false)
    }
  }

  useEffect(() => {
    loadSchedules()
  }, [])

  useEffect(() => {
    if (selectedScheduleId) {
      loadAttendance(selectedScheduleId)
    } else {
      setStudents([])
    }
  }, [selectedScheduleId])

  const updateStudent = (studentId, patch) => {
    setStudents(current =>
      current.map(student =>
        String(student.studentId) === String(studentId)
          ? { ...student, ...patch }
          : student
      )
    )
  }

  const filteredStudents = useMemo(() => {
    const term = search.trim().toLowerCase()

    return students.filter(student => {
      const matchesSearch =
        !term ||
        [
          student.fullName,
          student.studentCode,
          student.studentId,
        ].some(value =>
          String(value ?? '').toLowerCase().includes(term)
        )

      const matchesStatus =
        filterStatus === 'all' ||
        student.attendanceStatus === filterStatus

      return matchesSearch && matchesStatus
    })
  }, [students, search, filterStatus])

  const markedCount = students.filter(student =>
    ATTENDANCE_STATUSES.includes(student.attendanceStatus)
  ).length

  const presentCount = students.filter(
    student => student.attendanceStatus === 'PRESENT'
  ).length

  const absentCount = students.filter(
    student => student.attendanceStatus === 'ABSENT'
  ).length

  const lateCount = students.filter(
    student => student.attendanceStatus === 'LATE'
  ).length

  const saveAttendance = async () => {
    if (!selectedScheduleId) return

    const attendance = students
      .filter(student =>
        ATTENDANCE_STATUSES.includes(student.attendanceStatus)
      )
      .map(student => ({
        studentId: Number(student.studentId),
        attendanceStatus: student.attendanceStatus,
        remarks: String(student.remarks ?? '').trim(),
      }))

    if (!attendance.length) {
      setError(
        'Mark at least one student as Present, Absent or Late before saving.'
      )
      return
    }

    setSaving(true)
    setError('')
    setNotice('')

    try {
      const result = await examAttendanceApi.saveBySchedule(
        selectedScheduleId,
        { attendance }
      )

      const savedCount =
        result?.savedCount ??
        result?.data?.savedCount ??
        attendance.length

      setNotice(
        `Attendance saved successfully for ${savedCount} student(s).`
      )

      await loadAttendance(selectedScheduleId)
    } catch (err) {
      setError(
        err?.message || 'Unable to save examination attendance.'
      )
    } finally {
      setSaving(false)
    }
  }

  const selectedSchedule = schedules.find(
    row => String(getScheduleId(row)) === String(selectedScheduleId)
  )

  return (
    <section className="eov-content eov-attendance-workspace">
      <header className="eov-content-heading">
        <div>
          <h2>Examination Attendance</h2>
          <p>
            Select an examination schedule, mark student attendance and save
            the records.
          </p>
        </div>

        <button
          type="button"
          className="eov-secondary"
          onClick={() =>
            selectedScheduleId
              ? loadAttendance(selectedScheduleId)
              : loadSchedules()
          }
          disabled={loadingSchedules || loadingStudents || saving}
        >
          <FiRefreshCw aria-hidden="true" />
          Refresh
        </button>
      </header>

      <div className="eov-attendance-toolbar">
        <label className="eov-attendance-schedule">
          <span>Examination schedule</span>

          <select
            value={selectedScheduleId}
            onChange={event =>
              setSelectedScheduleId(event.target.value)
            }
            disabled={loadingSchedules || !schedules.length}
          >
            <option value="">
              {loadingSchedules
                ? 'Loading schedules…'
                : schedules.length
                  ? 'Select examination schedule'
                  : 'No schedules available'}
            </option>

            {schedules.map((schedule, index) => {
              const id = getScheduleId(schedule)

              return (
                <option key={id ?? index} value={String(id)}>
                  {getScheduleLabel(schedule)}
                </option>
              )
            })}
          </select>
        </label>

        <label className="eov-search">
          <FiSearch aria-hidden="true" />

          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search student name or ID"
            aria-label="Search students"
          />
        </label>

        <label>
          <span>Attendance</span>

          <select
            value={filterStatus}
            onChange={event => setFilterStatus(event.target.value)}
          >
            <option value="all">All students</option>
            <option value="NOT_MARKED">Not marked</option>
            <option value="PRESENT">Present</option>
            <option value="ABSENT">Absent</option>
            <option value="LATE">Late</option>
          </select>
        </label>
      </div>

      {selectedSchedule && (
        <p className="eov-attendance-selected">
          Selected: {getScheduleLabel(selectedSchedule)}
        </p>
      )}

      {error && (
        <div
          className="eov-attendance-message eov-attendance-error"
          role="alert"
        >
          <FiAlertCircle />
          {error}
        </div>
      )}

      {notice && (
        <div
          className="eov-attendance-message eov-attendance-success"
          role="status"
        >
          <FiCheckCircle />
          {notice}
        </div>
      )}

      <div className="eov-attendance-summary">
        <div>
          <span>Total students</span>
          <strong>{students.length}</strong>
        </div>

        <div>
          <span>Present</span>
          <strong>{presentCount}</strong>
        </div>

        <div>
          <span>Absent</span>
          <strong>{absentCount}</strong>
        </div>

        <div>
          <span>Late</span>
          <strong>{lateCount}</strong>
        </div>

        <div>
          <span>Not marked</span>
          <strong>{students.length - markedCount}</strong>
        </div>
      </div>

      {loadingSchedules || loadingStudents ? (
        <div className="eov-empty" role="status">
          <span className="eov-empty-icon">
            <FiCalendar />
          </span>

          <div>
            <strong>Loading examination attendance</strong>
            <p>Please wait while the records are retrieved.</p>
          </div>
        </div>
      ) : !selectedScheduleId ? (
        <div className="eov-empty" role="status">
          <span className="eov-empty-icon">
            <FiCalendar />
          </span>

          <div>
            <strong>No examination schedule selected</strong>
            <p>
              Select an available examination schedule to view its students.
            </p>
          </div>
        </div>
      ) : students.length === 0 ? (
        <div className="eov-empty" role="status">
          <span className="eov-empty-icon">
            <FiUsers />
          </span>

          <div>
            <strong>No students found</strong>
            <p>
              This schedule did not return any student attendance records.
            </p>
          </div>
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="eov-empty" role="status">
          <span className="eov-empty-icon">
            <FiSearch />
          </span>

          <div>
            <strong>No matching students</strong>
            <p>Change the search text or attendance filter.</p>
          </div>
        </div>
      ) : (
        <div className="eov-attendance-table-wrap">
          <table className="eov-attendance-table">
            <thead>
              <tr>
                <th>Student ID</th>
                <th>Student name</th>
                <th>Attendance status</th>
                <th>Remarks</th>
              </tr>
            </thead>

            <tbody>
              {filteredStudents.map((student, index) => (
                <tr key={student.studentId ?? index}>
                  <td>
                    {student.studentCode || student.studentId}
                  </td>

                  <td>{getStudentName(student)}</td>

                  <td>
                    <select
                      aria-label={`Attendance status for ${getStudentName(student)}`}
                      value={student.attendanceStatus}
                      onChange={event =>
                        updateStudent(student.studentId, {
                          attendanceStatus: event.target.value,
                        })
                      }
                    >
                      <option value="NOT_MARKED">Not marked</option>
                      <option value="PRESENT">Present</option>
                      <option value="ABSENT">Absent</option>
                      <option value="LATE">Late</option>
                    </select>
                  </td>

                  <td>
                    <input
                      aria-label={`Remarks for ${getStudentName(student)}`}
                      value={student.remarks}
                      onChange={event =>
                        updateStudent(student.studentId, {
                          remarks: event.target.value,
                        })
                      }
                      placeholder="Optional remarks"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <footer className="eov-attendance-footer">
        <span>
          {markedCount} of {students.length} students marked
        </span>

        <button
          type="button"
          className="eov-secondary"
          onClick={saveAttendance}
          disabled={
            !students.length ||
            !markedCount ||
            saving ||
            loadingStudents
          }
        >
          <FiSave aria-hidden="true" />
          {saving ? 'Saving…' : 'Save attendance'}
        </button>
      </footer>
    </section>
  )
}

export default function ExaminationOperationsView({ screen }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [date, setDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  )

  const [title, subtitle] = PAGE_COPY[screen] || [
    'Examination Operations',
    'Examination workspace',
  ]

  const isDuty = screen === 'exam-duty-schedule'
  const isIncident = screen === 'exam-incidents'
  const isResults = screen === 'exam-results'
  const isAttendance = screen === 'exam-attendance'

  const unavailableMessage = useMemo(() => {
    if (isDuty) {
      return 'A live invigilator duty schedule is not currently available from the staff portal.'
    }

    if (isIncident) {
      return 'No incident service is connected. Incident records cannot be displayed or submitted from this screen.'
    }

    if (isResults) {
      return 'Official result records are not available from this frontend. No grades or pass percentages are inferred.'
    }

    if (isAttendance) {
      return 'Student examination attendance records are not available. Regular staff attendance remains unchanged.'
    }

    if (screen === 'exam-evaluation') {
      return 'Evaluation progress and marks status require a connected examination evaluation service.'
    }

    if (screen === 'exam-reports') {
      return 'No report data source is connected. Report values and downloads are not fabricated.'
    }

    return 'No live records are currently available for this examination workspace.'
  }, [screen, isDuty, isIncident, isResults, isAttendance])

  const shiftDate = amount => {
    const current = new Date(`${date}T00:00:00`)
    current.setDate(current.getDate() + amount)

    setDate(
      `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`
    )
  }

  return (
    <main className="eov-page">
      <header className="eov-heading">
        <div>
          <p className="eov-eyebrow">EXAMINATION OPERATIONS</p>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
      </header>

      {isAttendance ? (
        <ExamAttendanceWorkspace />
      ) : (
        <>
          <section className="eov-filterbar" aria-label="Page filters">
            <label className="eov-search">
              <FiSearch aria-hidden="true" />

              <input
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="Search records"
                aria-label={`Search ${title}`}
              />
            </label>

            <label>
              <span>Status</span>

              <select
                value={status}
                onChange={event => setStatus(event.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="upcoming">Upcoming</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
              </select>
            </label>

            {isDuty && (
              <div className="eov-date-nav" aria-label="Duty date navigation">
                <button
                  type="button"
                  onClick={() => shiftDate(-1)}
                  aria-label="Previous day"
                >
                  <FiChevronLeft />
                </button>

                <label>
                  <span>Duty date</span>
                  <input
                    type="date"
                    value={date}
                    onChange={event => setDate(event.target.value)}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => shiftDate(1)}
                  aria-label="Next day"
                >
                  <FiChevronRight />
                </button>
              </div>
            )}

            <button
              type="button"
              className="eov-clear"
              onClick={() => {
                setQuery('')
                setStatus('all')
              }}
            >
              <FiFilter aria-hidden="true" />
              Clear filters
            </button>
          </section>

          <section className="eov-content">
            <header className="eov-content-heading">
              <div>
                <h2>{isDuty ? 'Duty Schedule' : title}</h2>

                <p>
                  {query || status !== 'all'
                    ? 'Filtered view — no local records have been simulated.'
                    : 'Live records and integration status'}
                </p>
              </div>

              {isDuty && (
                <span className="eov-status">
                  <FiCalendar />
                  {date}
                </span>
              )}
            </header>

            <div className="eov-empty" role="status">
              <span className="eov-empty-icon" aria-hidden="true">
                {isResults || isIncident ? (
                  <FiAlertCircle />
                ) : isDuty ? (
                  <FiCalendar />
                ) : screen === 'exam-halls' ? (
                  <FiMapPin />
                ) : (
                  <FiUsers />
                )}
              </span>

              <div>
                <strong>
                  {screen === 'exam-reports'
                    ? 'Reporting data unavailable'
                    : 'No records available'}
                </strong>

                <p>{unavailableMessage}</p>
              </div>

              {isIncident && (
                <button
                  type="button"
                  className="eov-secondary"
                  disabled
                >
                  Report Incident
                </button>
              )}
            </div>
          </section>
        </>
      )}
    </main>
  )
}

export const SubjectCourseMappingView = () => (
  <ExaminationOperationsView screen="exam-subject-mapping" />
)

export const ExamRegistrationView = () => (
  <ExaminationOperationsView screen="exam-registration" />
)

export const StudentExamRecordsView = () => (
  <ExaminationOperationsView screen="exam-student-records" />
)

export const ExamStaffDirectoryView = () => (
  <ExaminationOperationsView screen="exam-staff-directory" />
)

export const InvigilationAssignmentView = () => (
  <ExaminationOperationsView screen="exam-invigilation" />
)

export const ExamDutyScheduleView = () => (
  <ExaminationOperationsView screen="exam-duty-schedule" />
)

export const ExamAttendanceView = () => (
  <ExaminationOperationsView screen="exam-attendance" />
)

export const ExamMonitoringView = () => (
  <ExaminationOperationsView screen="exam-monitoring" />
)

export const ExamIncidentsView = () => (
  <ExaminationOperationsView screen="exam-incidents" />
)

export const ExamEvaluationView = () => (
  <ExaminationOperationsView screen="exam-evaluation" />
)

export const ExamResultsView = () => (
  <ExaminationOperationsView screen="exam-results" />
)

export const ExamReportsView = () => (
  <ExaminationOperationsView screen="exam-reports" />
)