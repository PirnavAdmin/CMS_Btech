import { API_BASE_URL, authenticatedRequest } from '../api/apiEndpoints.js'

export const attendanceSectionPending = 'Your new section assignment is pending. Attendance will appear once your college assigns a section and your faculty records it.'

export async function loadStudentAttendanceTerm(currentSemesterOnly = false) {
  const query = currentSemesterOnly ? 'currentSemester=true' : 'includeAcademicScope=true'
  const result = await authenticatedRequest(`${API_BASE_URL}/api/v1/student-attendance/me?${query}`)
  if (!Array.isArray(result?.data) || typeof result.sectionPending !== 'boolean') {
    throw new Error('The current attendance semester is unavailable. Check that the backend update is running.')
  }
  return { rows: result.data, academicScope: result.academicScope, sectionPending: result.sectionPending }
}

export function belongsToAttendanceTerm(row, scope) {
  return Boolean(scope?.academicYearId && scope?.semesterId &&
    String(row.academicYearId) === String(scope.academicYearId) &&
    String(row.semesterId) === String(scope.semesterId))
}
