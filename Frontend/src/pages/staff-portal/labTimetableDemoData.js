export const LAB_TIMETABLE_DEMO_LABS = [
  { id: 'demo-lab-programming-1', name: 'Programming Lab 1', room: 'Room 03', capacity: 30, availability: 'Demo' },
  { id: 'demo-lab-programming-2', name: 'Programming Lab 2', room: 'Room 04', capacity: 30, availability: 'Demo' },
  { id: 'demo-lab-database', name: 'Database Lab', room: 'Room 05', capacity: 30, availability: 'Demo' },
  { id: 'demo-lab-networking', name: 'Networking Lab', room: 'Room 06', capacity: 30, availability: 'Demo' },
  { id: 'demo-lab-systems', name: 'Systems Lab', room: 'Room 07', capacity: 30, availability: 'Demo' },
  { id: 'demo-lab-web', name: 'Web Technology Lab', room: 'Room 08', capacity: 30, availability: 'Demo' },
  { id: 'demo-lab-project', name: 'Project Lab', room: 'Room 09', capacity: 30, availability: 'Demo' },
]

const weeklySessions = [
  ['Monday', 0, 'C++ Programming', 'CS301', 'CSE-A', '09:00', '11:00', 'Ramesh Reddy', 'Programming Lab 1', 'Room 03'],
  ['Monday', 0, 'Python Programming', 'CS302', 'CSE-B', '11:00', '13:00', 'Python Faculty', 'Programming Lab 2', 'Room 04'],
  ['Tuesday', 1, 'DBMS Lab', 'CS303', 'CSE-A', '09:00', '11:00', 'Database Faculty', 'Database Lab', 'Room 05'],
  ['Tuesday', 1, 'Java Programming', 'CS304', 'CSE-B', '11:00', '13:00', 'Java Faculty', 'Programming Lab 1', 'Room 03'],
  ['Wednesday', 2, 'Data Structures', 'CS305', 'CSE-A', '09:00', '11:00', 'Data Structures Faculty', 'Programming Lab 2', 'Room 04'],
  ['Wednesday', 2, 'Computer Networks', 'CS306', 'CSE-B', '11:00', '13:00', 'Networks Faculty', 'Networking Lab', 'Room 06'],
  ['Thursday', 3, 'Operating Systems', 'CS307', 'CSE-A', '09:00', '11:00', 'Systems Faculty', 'Systems Lab', 'Room 07'],
  ['Thursday', 3, 'Python Programming', 'CS302', 'CSE-B', '14:00', '16:00', 'Python Faculty', 'Programming Lab 1', 'Room 03'],
  ['Friday', 4, 'Web Technologies', 'CS308', 'CSE-A', '09:00', '11:00', 'Web Faculty', 'Web Technology Lab', 'Room 08'],
  ['Friday', 4, 'DBMS Lab', 'CS303', 'CSE-B', '11:00', '13:00', 'Database Faculty', 'Database Lab', 'Room 05'],
  ['Saturday', 5, 'Mini Project', 'CS309', 'CSE-A', '09:00', '12:00', 'Project Faculty', 'Project Lab', 'Room 09'],
]

const labIds = new Map(LAB_TIMETABLE_DEMO_LABS.map(lab => [lab.name, lab.id]))
const addDays = (date, days) => {
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

export const createLabTimetableDemoWeek = monday => weeklySessions.map(([day, offset, subject, subjectCode, batch, startTime, endTime, faculty, lab, roomNumber], index) => ({
  id: `demo-${monday}-${index + 1}`,
  origin: 'demo',
  date: addDays(monday, offset),
  day,
  subject,
  subjectCode,
  batch,
  startTime,
  endTime,
  time: `${startTime} - ${endTime}`,
  faculty,
  lab,
  classroomId: labIds.get(lab),
  roomNumber,
  students: 25,
  sessionType: 'Practical',
  status: 'Scheduled',
  remarks: '',
}))
