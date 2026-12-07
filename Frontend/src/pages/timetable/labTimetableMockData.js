// Demo-only data for the frontend Lab Timetable page. Changes live in component
// state and are discarded when the page reloads; nothing is sent to the API.
export const demoLabTimetables = [
  { id: 'demo-1', academicYear: '2026–27', program: 'B.Tech', department: 'Computer Science', branch: 'CSE', semester: 'Semester 5', subjectCode: 'CS501', subjectName: 'Database Systems Lab', labName: 'Database Lab', labNumber: 'LAB-01', roomNumber: 'Block A · 101', facultyName: 'Dr. Kavya Sharma', instructorName: 'N. Ramesh', batch: 'Batch A', section: 'Section A', studentCount: 30, capacity: 36, dayOfWeek: 'Monday', sessionNumber: 1, startTime: '09:00', endTime: '11:00', sessionType: 'Regular', requirements: 'SQL workstations, MySQL', remarks: '', status: 'Active' },
  { id: 'demo-2', academicYear: '2026–27', program: 'B.Tech', department: 'Computer Science', branch: 'CSE', semester: 'Semester 5', subjectCode: 'CS502', subjectName: 'Computer Networks Lab', labName: 'Networks Lab', labNumber: 'LAB-02', roomNumber: 'Block A · 102', facultyName: 'Rahul Verma', instructorName: 'P. Anand', batch: 'Batch B', section: 'Section B', studentCount: 28, capacity: 32, dayOfWeek: 'Monday', sessionNumber: 2, startTime: '11:00', endTime: '13:00', sessionType: 'Regular', requirements: 'Network switches, patch cables', remarks: '', status: 'Active' },
  { id: 'demo-3', academicYear: '2026–27', program: 'B.Tech', department: 'Electronics', branch: 'ECE', semester: 'Semester 3', subjectCode: 'EC301', subjectName: 'Electronic Devices Lab', labName: 'Electronics Lab', labNumber: 'LAB-03', roomNumber: 'Block B · 204', facultyName: 'Dr. Neha Reddy', instructorName: 'S. Kumar', batch: 'Batch A', section: 'Section A', studentCount: 26, capacity: 30, dayOfWeek: 'Tuesday', sessionNumber: 1, startTime: '09:00', endTime: '12:00', sessionType: 'Regular', requirements: 'Oscilloscopes, breadboards', remarks: '', status: 'Active' },
  { id: 'demo-4', academicYear: '2026–27', program: 'Degree', department: 'Computer Science', branch: 'BCA', semester: 'Semester 2', subjectCode: 'BCA204', subjectName: 'Programming Lab', labName: 'Programming Lab', labNumber: 'LAB-04', roomNumber: 'Block C · 301', facultyName: 'Sneha Iyer', instructorName: 'A. Joseph', batch: 'Batch C', section: 'Section A', studentCount: 32, capacity: 40, dayOfWeek: 'Wednesday', sessionNumber: 1, startTime: '14:00', endTime: '16:00', sessionType: 'Extra', requirements: 'C++ IDE, computer systems', remarks: 'Additional practice session', status: 'Active' },
]

export const labWeekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const demoLabTimeSlots = Array.from({ length: 10 }, (_, index) => `${String(index + 8).padStart(2, '0')}:00`)
export const labMinutes = value => { const [hours, minutes] = String(value || '').split(':').map(Number); return hours * 60 + minutes }

export function labSessionConflict(candidate, rows, ignoreId = '') {
  const start = labMinutes(candidate.startTime), end = labMinutes(candidate.endTime)
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > 1440 || start >= end) return 'Enter a valid start time earlier than the end time.'
  if (!Number.isInteger(Number(candidate.studentCount)) || !Number.isInteger(Number(candidate.capacity)) || Number(candidate.studentCount) < 1 || Number(candidate.capacity) < 1) return 'Student count and lab capacity must be positive whole numbers.'
  if (!Number.isInteger(Number(candidate.sessionNumber)) || Number(candidate.sessionNumber) < 1) return 'Session number must be a positive whole number.'
  if (Number(candidate.studentCount) > Number(candidate.capacity)) return 'Number of students cannot exceed lab capacity.'
  const overlaps = row => labMinutes(candidate.startTime) < labMinutes(row.endTime) && labMinutes(candidate.endTime) > labMinutes(row.startTime)
  const peer = rows.filter(row => row.id !== ignoreId && row.status !== 'Inactive' && row.dayOfWeek === candidate.dayOfWeek && overlaps(row))
  const sameLab = row => ['labName','labNumber','roomNumber'].some(key => row[key] && candidate[key] && row[key].trim().toLowerCase() === candidate[key].trim().toLowerCase())
  const labConflict = peer.find(sameLab)
  if (labConflict) return `This laboratory or room is already booked from ${labConflict.startTime} to ${labConflict.endTime}.`
  if (peer.some(row => row.facultyName.trim().toLowerCase() === candidate.facultyName.trim().toLowerCase())) return 'This faculty member already has a lab session at that time.'
  const sameBatch = row => row.batch.trim().toLowerCase() === candidate.batch.trim().toLowerCase() && row.section.trim().toLowerCase() === candidate.section.trim().toLowerCase()
  if (peer.some(sameBatch)) return 'This batch and section already have a lab session at that time.'
  return ''
}
