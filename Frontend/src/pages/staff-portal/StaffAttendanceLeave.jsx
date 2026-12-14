import StaffAttendance from './StaffAttendance.jsx'
import StaffLeave from './StaffLeave.jsx'
import './staff-attendance-leave.css'

export default function StaffAttendanceLeave() {
  return <main className="sla-page">
    <header className="sla-heading">
      <div>
        <p className="sla-eyebrow">DIGITAL CAMPUS / NON-TEACHING STAFF</p>
        <h1>Attendance &amp; Leave</h1>
        <p>Track today's workday, review attendance history, and manage leave requests.</p>
      </div>
    </header>

    <StaffAttendance embedded />

    <StaffLeave embedded />
  </main>
}
