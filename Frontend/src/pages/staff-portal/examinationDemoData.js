const today = new Date()
const futureDate = offset => {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export const DEMO_EXAMS = [
  { examId: 'demo-exam-1', examName: 'Winter Semester Examination 2026', examCode: 'WSE-2026', startDate: futureDate(18), endDate: futureDate(32), sessionName: 'Winter 2026', status: 'Scheduled', statusName: 'Scheduled', courseId: 'btech-cse', branchId: 'branch-cse', semesterId: '5', academicYearId: '2026', examTypeId: 'university' },
  { examId: 'demo-exam-2', examName: 'Backlog Examination 2026', examCode: 'BLE-2026', startDate: futureDate(40), endDate: futureDate(45), sessionName: 'Winter 2026', status: 'Draft', statusName: 'Draft', courseId: 'btech-cse', branchId: 'branch-cse', semesterId: '5', academicYearId: '2026', examTypeId: 'supplementary' },
]

export const DEMO_SCHEDULES = [
  { scheduleId: 'demo-schedule-1', sectionId: 'cse-a', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, subjectId: 'cse301', subjectName: 'Database Management Systems', subjectCode: 'CS301', courseId: 'btech-cse', courseName: 'B.Tech Computer Science', branchName: 'Computer Science & Engineering', semesterId: '5', semesterName: 'Semester V', sectionName: 'CSE-A', examDate: futureDate(18), scheduledDate: futureDate(18), startTime: '09:30', endTime: '12:30', classroomName: 'Main Block · Hall 01', roomName: 'Main Block · Hall 01', status: 'Scheduled', enrolledStudentCount: 64, invigilatorName: 'Dr. Asha Rao', facultyName: 'Dr. Asha Rao', facultyId: 'demo-faculty-1' },
  { scheduleId: 'demo-schedule-2', sectionId: 'cse-a', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, subjectId: 'cse302', subjectName: 'Computer Networks', subjectCode: 'CS302', courseId: 'btech-cse', courseName: 'B.Tech Computer Science', branchName: 'Computer Science & Engineering', semesterId: '5', semesterName: 'Semester V', sectionName: 'CSE-A', examDate: futureDate(19), scheduledDate: futureDate(19), startTime: '09:30', endTime: '12:30', classroomName: 'Main Block · Hall 02', roomName: 'Main Block · Hall 02', status: 'Scheduled', enrolledStudentCount: 62, invigilatorName: 'Prof. Vivek Nair', facultyName: 'Prof. Vivek Nair', facultyId: 'demo-faculty-2' },
  { scheduleId: 'demo-schedule-3', sectionId: 'cse-b', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, subjectId: 'cse303', subjectName: 'Operating Systems', subjectCode: 'CS303', courseId: 'btech-cse', courseName: 'B.Tech Computer Science', branchName: 'Computer Science & Engineering', semesterId: '5', semesterName: 'Semester V', sectionName: 'CSE-B', examDate: futureDate(21), scheduledDate: futureDate(21), startTime: '14:00', endTime: '17:00', classroomName: 'Technology Block · Hall 03', roomName: 'Technology Block · Hall 03', status: 'Scheduled', enrolledStudentCount: 58 },
  { scheduleId: 'demo-schedule-4', sectionId: 'ece-a', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, subjectId: 'ece305', subjectName: 'Digital Signal Processing', subjectCode: 'EC305', courseId: 'btech-ece', courseName: 'B.Tech Electronics & Communication', branchName: 'Electronics & Communication', semesterId: '5', semesterName: 'Semester V', sectionName: 'ECE-A', examDate: futureDate(22), scheduledDate: futureDate(22), startTime: '09:30', endTime: '12:30', classroomName: 'Main Block · Hall 04', roomName: 'Main Block · Hall 04', status: 'Scheduled', enrolledStudentCount: 54 },
]

export const DEMO_SUBJECTS = [
  { id: 'cse301', subjectId: 'cse301', name: 'Database Management Systems', subjectName: 'Database Management Systems', code: 'CS301', subjectCode: 'CS301', courseId: 'btech-cse', branchId: 'branch-cse', semesterId: '5' },
  { id: 'cse302', subjectId: 'cse302', name: 'Computer Networks', subjectName: 'Computer Networks', code: 'CS302', subjectCode: 'CS302', courseId: 'btech-cse', branchId: 'branch-cse', semesterId: '5' },
  { id: 'cse303', subjectId: 'cse303', name: 'Operating Systems', subjectName: 'Operating Systems', code: 'CS303', subjectCode: 'CS303', courseId: 'btech-cse', branchId: 'branch-cse', semesterId: '5' },
  { id: 'ece305', subjectId: 'ece305', name: 'Digital Signal Processing', subjectName: 'Digital Signal Processing', code: 'EC305', subjectCode: 'EC305', courseId: 'btech-ece', branchId: 'branch-ece', semesterId: '5-ece' },
]

export const DEMO_FACULTY = [
  { facultyId: 'demo-faculty-1', fullName: 'Dr. Asha Rao', name: 'Dr. Asha Rao', departmentName: 'Computer Science & Engineering', designation: 'Professor', employeeId: 'PEC-F-014', employmentStatus: 'Available', email: 'asha.rao@example.edu.in' },
  { facultyId: 'demo-faculty-2', fullName: 'Prof. Vivek Nair', name: 'Prof. Vivek Nair', departmentName: 'Computer Science & Engineering', designation: 'Associate Professor', employeeId: 'PEC-F-028', employmentStatus: 'Available', email: 'vivek.nair@example.edu.in' },
  { facultyId: 'demo-faculty-3', fullName: 'Dr. Meera Iyer', name: 'Dr. Meera Iyer', departmentName: 'Electronics & Communication', designation: 'Professor', employeeId: 'PEC-F-031', employmentStatus: 'Unavailable', email: 'meera.iyer@example.edu.in' },
  { facultyId: 'demo-faculty-4', fullName: 'Prof. Arjun Menon', name: 'Prof. Arjun Menon', departmentName: 'Mechanical Engineering', designation: 'Assistant Professor', employeeId: 'PEC-F-042', employmentStatus: 'Available', email: 'arjun.menon@example.edu.in' },
]

export const DEMO_STUDENTS = [
  { studentId: 'demo-student-1', sectionId: 'cse-a', fullName: 'Kiran Das', studentName: 'Kiran Das', rollNumber: 'PEC24CSE018', admissionNumber: 'PEC/2024/018', departmentName: 'Computer Science & Engineering', courseName: 'B.Tech Computer Science', semesterName: 'Semester V' },
  { studentId: 'demo-student-2', sectionId: 'cse-a', fullName: 'Ananya Sharma', studentName: 'Ananya Sharma', rollNumber: 'PEC24CSE027', admissionNumber: 'PEC/2024/027', departmentName: 'Computer Science & Engineering', courseName: 'B.Tech Computer Science', semesterName: 'Semester V' },
  { studentId: 'demo-student-3', sectionId: 'ece-a', fullName: 'Rohan Mathew', studentName: 'Rohan Mathew', rollNumber: 'PEC24ECE011', admissionNumber: 'PEC/2024/111', departmentName: 'Electronics & Communication', courseName: 'B.Tech Electronics & Communication', semesterName: 'Semester V' },
]

export const DEMO_MARKS = [
  { resultId: 'demo-result-1', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, subjectId: 'cse301', subjectName: 'Database Management Systems', courseName: 'B.Tech Computer Science', semesterName: 'Semester V', studentsRegistered: 64, studentsEvaluated: 52, status: 'In progress', marksObtained: 84, grade: 'A' },
  { resultId: 'demo-result-2', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, subjectId: 'cse302', subjectName: 'Computer Networks', courseName: 'B.Tech Computer Science', semesterName: 'Semester V', studentsRegistered: 62, studentsEvaluated: 62, status: 'Ready for review', marksObtained: 76, grade: 'A' },
  { resultId: 'demo-result-3', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, subjectId: 'cse303', subjectName: 'Operating Systems', courseName: 'B.Tech Computer Science', semesterName: 'Semester V', studentsRegistered: 58, studentsEvaluated: 34, status: 'In progress', marksObtained: 69, grade: 'B+' },
]

export const DEMO_STUDENT_RESULTS = [
  { resultId: 'demo-student-result-1', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, studentId: DEMO_STUDENTS[0].studentId, studentName: DEMO_STUDENTS[0].fullName, subjectName: 'Database Management Systems', marksObtained: 84, grade: 'A', resultStatus: 'Provisional' },
  { resultId: 'demo-student-result-2', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, studentId: DEMO_STUDENTS[0].studentId, studentName: DEMO_STUDENTS[0].fullName, subjectName: 'Computer Networks', marksObtained: 76, grade: 'A', resultStatus: 'Provisional' },
  { resultId: 'demo-student-result-3', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, studentId: DEMO_STUDENTS[1].studentId, studentName: DEMO_STUDENTS[1].fullName, subjectName: 'Database Management Systems', marksObtained: 91, grade: 'O', resultStatus: 'Provisional' },
  { resultId: 'demo-student-result-4', examId: DEMO_EXAMS[0].examId, examName: DEMO_EXAMS[0].examName, studentId: DEMO_STUDENTS[2].studentId, studentName: DEMO_STUDENTS[2].fullName, subjectName: 'Digital Signal Processing', marksObtained: 72, grade: 'B+', resultStatus: 'Provisional' },
]

export const DEMO_REGISTRATIONS = DEMO_STUDENTS.map((student, index) => ({
  registrationId: `demo-registration-${index + 1}`,
  studentId: student.studentId,
  studentName: student.fullName,
  rollNumber: student.rollNumber,
  examId: DEMO_EXAMS[0].examId,
  examName: DEMO_EXAMS[0].examName,
  eligibility: index === 2 ? 'Review required' : 'Eligible',
  registrationStatus: index === 1 ? 'Pending approval' : 'Registered',
  departmentName: student.departmentName,
}))

export const DEMO_ATTENDANCE = [
  { attendanceId: 'demo-attendance-1', studentName: 'Kiran Das', rollNumber: 'PEC24CSE018', examName: DEMO_EXAMS[0].examName, subjectName: 'Database Management Systems', session: '09:30–12:30', attendance: 'Present', remarks: 'ID verified' },
  { attendanceId: 'demo-attendance-2', studentName: 'Ananya Sharma', rollNumber: 'PEC24CSE027', examName: DEMO_EXAMS[0].examName, subjectName: 'Database Management Systems', session: '09:30–12:30', attendance: 'Absent', remarks: 'Reported to exam office' },
  { attendanceId: 'demo-attendance-3', studentName: 'Rohan Mathew', rollNumber: 'PEC24ECE011', examName: DEMO_EXAMS[0].examName, subjectName: 'Digital Signal Processing', session: '09:30–12:30', attendance: 'Present', remarks: 'ID verified' },
]

export const DEMO_INCIDENTS = [
  { incidentId: 'demo-incident-1', title: 'Late arrival recorded', examName: DEMO_EXAMS[0].examName, reportedOn: futureDate(18), status: 'Under review', severity: 'Low', location: 'Main Block · Hall 01', description: 'Student arrived after the scheduled start. Entry was recorded by the chief superintendent.' },
  { incidentId: 'demo-incident-2', title: 'Answer booklet count discrepancy', examName: DEMO_EXAMS[0].examName, reportedOn: futureDate(19), status: 'Resolved', severity: 'Medium', location: 'Main Block · Hall 02', description: 'Count was reconciled with the attendance register before dispatch.' },
]

export const DEMO_HALLS = [
  { hallId: 'demo-hall-1', roomName: 'Main Block · Hall 01', capacity: 80, allocatedStudents: 64, status: 'Ready' },
  { hallId: 'demo-hall-2', roomName: 'Main Block · Hall 02', capacity: 72, allocatedStudents: 62, status: 'Ready' },
  { hallId: 'demo-hall-3', roomName: 'Technology Block · Hall 03', capacity: 60, allocatedStudents: 58, status: 'Ready' },
  { hallId: 'demo-hall-4', roomName: 'Main Block · Hall 04', capacity: 60, allocatedStudents: 54, status: 'Inspection due' },
]

export const DEMO_DATA_NOTE = 'Demonstration records are shown locally for review and are not official student, staff, attendance or result data.'
