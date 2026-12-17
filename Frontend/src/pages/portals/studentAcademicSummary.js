const finalExamTypes = new Set([
  'END_SEM', 'END_SEM_EXAMINATION', 'END_SEMESTER', 'END_SEMESTER_EXAM', 'END_SEMESTER_EXAMINATION',
  'SEMESTER_END', 'SEMESTER_END_EXAM', 'SEMESTER_END_EXAMINATION', 'SEMESTER_EXAMINATION', 'FINAL_SEMESTER_EXAMINATION',
])

const key = value => String(value ?? '').trim()
const sameId = (a, b) => Boolean(key(a) && key(a) === key(b))
const termKey = (year, semester) => `${key(year)}:${key(semester)}`
const examType = value => key(value).toUpperCase().replace(/[^A-Z0-9]+/g, '_')

export const academicNumber = value => {
  if (!key(value)) return null
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : null
}

export function currentSemesterAttendance(rows, scope) {
  if (!scope?.academicYearId || !scope?.semesterId) return null
  const records = rows.filter(row => sameId(row.academicYearId, scope.academicYearId) && sameId(row.semesterId, scope.semesterId))
  if (!records.length) return null
  const attended = records.filter(row => ['PRESENT', 'LATE'].includes(key(row.attendanceStatus).toUpperCase())).length
  return `${(attended * 100 / records.length).toFixed(1)}%`
}

export function academicHistory(results) {
  const terms = new Map()
  for (const result of results) {
    const exam = result.exam
    if (!exam?.academicYearId || !exam?.semesterId || !Array.isArray(result.subjects) || !result.subjects.length) continue
    if (!finalExamTypes.has(examType(exam.examTypeCode)) && !finalExamTypes.has(examType(exam.examTypeName))) continue

    const term = termKey(exam.academicYearId, exam.semesterId)
    const date = key(exam.endDate || exam.examEndDate || exam.startDate || exam.examStartDate).slice(0, 10)
    const previous = terms.get(term)
    if (previous && (previous.date > date || (previous.date === date && Number(previous.examId) >= Number(result.examId)))) continue
    const subjects = [...new Map(result.subjects.filter(subject => key(subject.subjectId)).map(subject => [key(subject.subjectId), subject])).values()]
    const credits = subjects.map(subject => academicNumber(subject.credits))
    terms.set(term, {
      id: term, examId: result.examId, date, semesterNumber: exam.semesterNumber,
      semesterName: exam.semesterName || (exam.semesterNumber ? `Semester ${exam.semesterNumber}` : ''),
      academicYearName: exam.academicYearName,
      totalSubjects: subjects.length,
      totalCredits: credits.length && credits.every(credit => credit !== null) ? credits.reduce((sum, credit) => sum + credit, 0) : null,
      sgpa: academicNumber(result.sgpa)?.toFixed(2),
      result: result.resultStatus,
      backlogs: academicNumber(result.backlogCount),
    })
  }
  return [...terms.values()].sort((a, b) => b.date.localeCompare(a.date) || Number(b.examId) - Number(a.examId))
}

export const currentSemesterResult = (history, scope) =>
  scope && history.find(row => row.id === termKey(scope.academicYearId, scope.semesterId))
