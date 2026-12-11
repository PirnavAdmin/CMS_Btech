export function normalizedCourseDurationYears(course = {}) {
  const configuredYears = course.durationYears ?? course.DurationYears ?? course.duration_years
  if (configuredYears != null && String(configuredYears).trim() !== '') {
    const years = Number(configuredYears)
    return Number.isFinite(years) && years > 0 ? years : 0
  }

  const durationText = String(course.durationValue ?? course.duration ?? course.courseDuration ?? '').trim()
  const duration = Number(durationText.match(/^\d+(?:\.\d+)?/)?.[0])
  const unit = String(course.durationUnit || course.DurationUnit || durationText).toLowerCase()
  if (!Number.isFinite(duration) || duration <= 0) return 0
  if (/month/.test(unit)) return duration / 12
  if (/semester/.test(unit)) return duration / 2
  return duration
}

export function calculateCourseBatch(startYear, course = {}) {
  const start = Number(String(startYear ?? '').match(/\b[1-9]\d{3}\b/)?.[0])
  const duration = normalizedCourseDurationYears(course)
  const end = start + Math.ceil(duration)
  if (!start || !duration || end > 9999) return ''
  return `${start}-${end}`
}
