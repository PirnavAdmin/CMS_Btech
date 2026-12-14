import { FiUsers } from 'react-icons/fi'

export const attendanceStatuses = ['Present', 'Absent', 'Late', 'Excused']

export function summarizeMarks(students) {
  const counts = { Present: 0, Absent: 0, Late: 0, Excused: 0 }
  let marked = 0
  for (const student of students) {
    if (!attendanceStatuses.includes(student.status)) continue
    counts[student.status] += 1
    marked += 1
  }
  return { counts, marked, unmarked: students.length - marked }
}

export default function AttendanceRoster({
  students, summary, selected, sessionStatus, completingMissingMarks, missingSessionDetails, busy, dirty, onSelect, onMark, onBulkMark, onReset,
}) {
  const locked = Boolean(sessionStatus)
  const canMark = !busy && !locked
  const hasEditableStudents = students.some(student => !student.attendanceDetailId)

  return <section className="attendance-record-roster" aria-labelledby="attendance-roster-title">
    <div className="attendance-record-section-heading">
      <div className="attendance-record-section-title">
        <FiUsers aria-hidden="true" /><h3 id="attendance-roster-title">Student roster</h3>
        <span>{students.length}</span>
      </div>
      <p role="status">{summary.marked} of {students.length} marked</p>
    </div>
    <div className="attendance-record-totals" aria-label="Attendance counts">
      {[...attendanceStatuses, 'Unmarked'].map(status => <div key={status} data-status={status.toLowerCase()}>
        <span>{status}</span><strong>{status === 'Unmarked' ? summary.unmarked : summary.counts[status]}</strong>
      </div>)}
    </div>
    {locked ? <p className="attendance-record-hint" role="status">This session is {sessionStatus.toLowerCase()}. Saved marks are read-only.</p>
      : completingMissingMarks ? <p className="attendance-record-hint" role="status">Mark the remaining students. Previously saved marks are read-only.</p>
      : missingSessionDetails ? <p className="attendance-record-hint" role="status">Choose {missingSessionDetails} before saving. You can mark students now.</p> : null}
    {!locked && <div className="attendance-record-tools" role="group" aria-label="Bulk attendance actions">
      <div className="attendance-record-tool-group">
        <button type="button" className="erp-btn erp-btn--secondary" disabled={!canMark || !hasEditableStudents} onClick={() => onBulkMark('Present')}>Mark All Present</button>
        <button type="button" className="erp-btn erp-btn--secondary" disabled={!canMark || !hasEditableStudents} onClick={() => onBulkMark('Absent')}>Mark All Absent</button>
      </div>
      <div className="attendance-record-tool-group">
        <button type="button" className="erp-btn erp-btn--secondary" disabled={!canMark || !selected.length} onClick={() => onBulkMark('Present', true)}>Selected Present</button>
        <button type="button" className="erp-btn erp-btn--secondary" disabled={!canMark || !selected.length} onClick={() => onBulkMark('Absent', true)}>Selected Absent</button>
        <button type="button" className="erp-btn erp-btn--secondary" disabled={busy || !dirty} onClick={onReset}>Reset Changes</button>
      </div>
    </div>}
    <ul className="attendance-record-students">
      {students.map((student, index) => {
        const { studentId, name, rollNumber, admissionNumber, status, attendanceDetailId } = student
        const studentLocked = locked || Boolean(attendanceDetailId)
        const labelId = 'attendance-student-' + index
        return <li className="attendance-record-student" key={studentId ?? index} data-selected={selected.includes(studentId)}>
          <div className="attendance-record-student-main">
            {!studentLocked && <input type="checkbox" aria-label={'Select ' + name} checked={selected.includes(studentId)}
              disabled={!canMark} onChange={event => onSelect(studentId, event.target.checked)} />}
            <div>
              <strong id={labelId}>{name}</strong>
              <div className="attendance-record-student-meta">
                {rollNumber && rollNumber !== admissionNumber && <span>Roll {rollNumber}</span>}
                {admissionNumber && <span>Admission {admissionNumber}</span>}
                {!rollNumber && !admissionNumber && (student.id || studentId) && <span>ID {student.id || studentId}</span>}
              </div>
            </div>
          </div>
          {studentLocked ? <span className="attendance-record-saved-mark" data-status={status?.toLowerCase()}>{status || 'Unmarked'}</span>
            : <div className="attendance-record-marks" role="radiogroup" aria-labelledby={labelId}>
              {attendanceStatuses.map(option => <label key={option} data-status={option.toLowerCase()} data-checked={status === option}>
                <input type="radio" name={'attendance-mark-' + (studentId ?? index)} value={option} checked={status === option}
                  disabled={!canMark} onChange={() => onMark(studentId, option)} />
                <span>{option}</span>
              </label>)}
            </div>}
        </li>
      })}
    </ul>
  </section>
}
