export const localDay = value => {
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export const ANNOUNCEMENT_MAX_PDF_BYTES = 10 * 1024 * 1024

export function validateAnnouncementPdf(file) {
  if (!file) return 'Examination Schedule PDF is required.'
  const name = String(file.name || '').toLowerCase()
  const type = String(file.type || '').toLowerCase()
  if (!name.endsWith('.pdf') && type !== 'application/pdf') {
    return 'Only PDF files (.pdf) are allowed for Examination Schedules.'
  }
  if (!file.size || file.size <= 0) {
    return 'The selected PDF file is empty.'
  }
  if (file.size > ANNOUNCEMENT_MAX_PDF_BYTES) {
    return 'Examination Schedule PDF must not exceed 10 MB.'
  }
  return ''
}

export function validateActivity(form, kind) {
  const errors = {}
  if (!form.title?.trim()) errors.title = 'Enter a title.'
  if (kind === 'announcement') {
    if (!form.description?.trim() || form.description.trim().length < 2) errors.description = 'Enter the circular or announcement message.'
    if (!form.publishedOn || !Number.isFinite(new Date(form.publishedOn).getTime())) errors.publishedOn = 'Select a publish date and time.'
    if (form.validTill && (!Number.isFinite(new Date(form.validTill).getTime()) || new Date(form.validTill) < new Date(form.publishedOn))) {
      errors.validTill = 'Valid till must be on or after publish date.'
    }
    const isHoliday = Boolean(form.isHoliday) || String(form.category || '').toLowerCase() === 'holiday'
    if (isHoliday && !form.holidayDate) errors.holidayDate = 'Select the holiday date.'
    if (form.holidayDate && form.holidayEndDate && form.holidayEndDate < form.holidayDate) {
      errors.holidayEndDate = 'Holiday end date must be on or after holiday date.'
    }
    const isExamination = String(form.category || '').toLowerCase() === 'examination'
    const isDraft = String(form.status || '').toUpperCase() === 'DRAFT'
    if (isExamination) {
      if (form.examScheduleFile) {
        const fileError = validateAnnouncementPdf(form.examScheduleFile)
        if (fileError) errors.attachment = fileError
      } else if (!isDraft) {
        const hasExisting = Array.isArray(form.attachments) && form.attachments.length > 0 && !form.removeAttachment
        if (!hasExisting) {
          errors.attachment = 'Examination Schedule PDF is required before publishing an Examination announcement.'
        }
      }
    }
    return errors
  }
  if (!form.start || !Number.isFinite(new Date(form.start).getTime())) errors.start = 'Select a start date and time.'
  if (!form.end || !Number.isFinite(new Date(form.end).getTime())) errors.end = 'Select an end date and time.'
  if (!errors.start && !errors.end && new Date(form.end) <= new Date(form.start)) errors.end = 'End must be after start.'
  if (kind === 'meeting' && form.start?.slice(0, 10) !== form.end?.slice(0, 10)) errors.end = 'Meetings must end on the same date.'
  if (kind === 'event' && form.capacity && (!Number.isInteger(Number(form.capacity)) || Number(form.capacity) < 1)) errors.capacity = 'Enter a positive whole number.'
  if (kind === 'event' && form.deadline && (!Number.isFinite(new Date(form.deadline).getTime()) || new Date(form.deadline) > new Date(form.start))) errors.deadline = 'Registration must close before the event starts.'
  return errors
}
