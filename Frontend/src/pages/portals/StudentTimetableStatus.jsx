import { FiCalendar, FiRefreshCw } from 'react-icons/fi'
import './student-timetable-status.css'

const sectionPendingCodes = new Set([
  'ACADEMIC_ASSIGNMENT_REQUIRED',
  'PROMOTED_SECTION_ASSIGNMENT_REQUIRED',
  'SECTION_ASSIGNMENT_REQUIRED',
])

export function isTimetableSectionPending(error) {
  if (sectionPendingCodes.has(error?.code)) return true
  // Older timetable responses return a message without an application error code.
  if (error?.status != null && ![400, 404, 409, 422].includes(error.status)) return false
  return [error?.backendMessage, error?.message].some(message =>
    /^no active section is assigned to your student record(?:[.!]|$)/i.test(String(message || '').trim()))
}

export default function StudentTimetableStatus({ pending = false, onRetry }) {
  return (
    <div className="student-timetable-status" role={pending ? 'status' : 'alert'}>
      <span className="student-timetable-status__icon"><FiCalendar aria-hidden="true" /></span>
      <div className="student-timetable-status__body">
        <strong>{pending ? 'Section assignment pending' : 'Timetable temporarily unavailable'}</strong>
        <p>{pending
          ? 'Your classes will appear here after your college assigns your section.'
          : 'We couldn’t load your timetable. Please try again.'}</p>
      </div>
      {onRetry && <button type="button" onClick={onRetry}>
        <FiRefreshCw aria-hidden="true" /> {pending ? 'Check again' : 'Retry'}
      </button>}
    </div>
  )
}
