export const sectionPendingTitle = 'Section assignment pending'
export const sectionPendingDetail = 'Ask your college administrator to assign your section.'

export const isSectionAssignmentPending = error =>
  error?.code === 'ACADEMIC_ASSIGNMENT_REQUIRED' || error?.code === 'PROMOTED_SECTION_ASSIGNMENT_REQUIRED'

export function sectionAssignmentNotice(error) {
  if (!isSectionAssignmentPending(error)) return null
  if (error.code === 'PROMOTED_SECTION_ASSIGNMENT_REQUIRED') {
    return {
      title: error.backendMessage || 'Congratulations! You have been promoted.',
      detail: 'Your new section assignment is pending. Your subjects will appear once your college assigns a section.',
    }
  }
  return { title: sectionPendingTitle, detail: sectionPendingDetail }
}
