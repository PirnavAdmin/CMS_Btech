export const localDay = value => {
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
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
    if (isHoliday && form.holidayDate && form.validTill && form.validTill.slice(0, 10) < form.holidayDate) {
      errors.validTill = 'Valid till cannot be earlier than the holiday date.'
    }
    return errors
  }
  if (!form.start || !Number.isFinite(new Date(form.start).getTime())) errors.start = 'Select a start date and time.'
  if (!form.end || !Number.isFinite(new Date(form.end).getTime())) errors.end = 'Select an end date and time.'
  if (!errors.start && !errors.end && new Date(form.end) <= new Date(form.start)) errors.end = 'End must be after start.'
  if (kind === 'meeting' && form.start?.slice(0, 10) !== form.end?.slice(0, 10)) errors.end = 'Meetings must end on the same date.'
  if (kind === 'event' && form.capacity && (!Number.isInteger(Number(form.capacity)) || Number(form.capacity) < 1)) errors.capacity = 'Enter a positive whole number.'
  if (kind === 'event' && form.deadline && (!Number.isFinite(new Date(form.deadline).getTime()) || new Date(form.deadline) > new Date(form.start))) errors.deadline = 'Choose a deadline at or before the event start time.'
  return errors
}
