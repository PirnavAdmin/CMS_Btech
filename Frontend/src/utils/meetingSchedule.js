// Matches EventRequests.MaxParticipants (nullable Int32).
export const MAX_EVENT_CAPACITY = 2_147_483_647

export const localDay = value => {
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function validateActivity(form, kind, minTime) {
  const errors = {}
  if (!form.title?.trim()) errors.title = 'Enter a title.'
  if (kind === 'meeting' && form.category) {
    const category = form.category.trim()
    if (!/^\p{L}[\p{L}\p{M}\u200C\u200D]*(?:(?: +| *[&/'\u2019-] *)\p{L}[\p{L}\p{M}\u200C\u200D]*)*$/u.test(category)) {
      errors.category = 'Use letters and spaces. Separate words with a single hyphen, apostrophe, & or /.'
    }
  }
  if (kind === 'announcement' || kind === 'event' || kind === 'meeting') {
    const title = form.title?.trim()
    if (title && !/\p{L}/u.test(title)) {
      errors.title = 'Include at least one letter in the title.'
    } else if (title && /[^\p{L}\p{M}\p{N}\p{P}\p{Zs}+\u200C\u200D]/u.test(title)) {
      errors.title = 'Use letters, numbers and common punctuation. Remove unsupported symbols.'
    } else if (title && /(?:[\p{P}+]\s*){3}/u.test(title)) {
      errors.title = 'Use at most two punctuation marks in a row.'
    }
  }
  if (kind === 'announcement') {
    if (!form.description?.trim() || form.description.trim().length < 2) errors.description = 'Enter the circular or announcement message.'
    if (!form.publishedOn || !Number.isFinite(new Date(form.publishedOn).getTime())) errors.publishedOn = 'Select a publish date and time.'
    else if (minTime && form.publishedOn < minTime) {
      errors.publishedOn = 'Publish time cannot be in the past. Choose Now or a future time.'
    }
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
  else if ((kind === 'meeting' || kind === 'event') && minTime && form.start < minTime) {
    errors.start = (kind === 'meeting' ? 'Meeting' : 'Event') + ' start cannot be in the past. Choose the current time or a future time.'
  }
  if (!form.end || !Number.isFinite(new Date(form.end).getTime())) errors.end = 'Select an end date and time.'
  if (!errors.start && !errors.end && new Date(form.end) <= new Date(form.start)) errors.end = 'End must be after start.'
  if (kind === 'meeting' && form.start?.slice(0, 10) !== form.end?.slice(0, 10)) errors.end = 'Meetings must end on the same date.'
  if (kind === 'event' && form.capacity != null && form.capacity !== '') {
    const capacity = String(form.capacity)
    if (!/^[1-9]\d*$/.test(capacity) || Number(capacity) > MAX_EVENT_CAPACITY) {
      errors.capacity = 'Enter a whole number from 1 to ' + MAX_EVENT_CAPACITY.toLocaleString('en-US') + ' without leading zeros.'
    }
  }
  if (kind === 'event' && form.deadline && (!Number.isFinite(new Date(form.deadline).getTime()) || new Date(form.deadline) > new Date(form.start))) errors.deadline = 'Choose a deadline at or before the event start time.'
  return errors
}
