const dateTime = value => {
  const time = Date.parse(value)
  return Number.isFinite(time) ? time : null
}
export const examTime = value => /^\d{1,2}:\d{2}/.exec(String(value ?? ''))?.[0].padStart(5, '0') || ''

export function upcomingExamNotices(rows, now = Date.now()) {
  const notices = new Map()
  for (const row of rows) {
    const id = row.examScheduleId
    const day = String(row.examDate ?? '').slice(0, 10)
    if (id == null || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue
    const status = String(row.statusValue ?? row.status ?? '').trim().toLowerCase()
    if (status && !['1', 'true', 'active', 'scheduled', 'published', 'upcoming'].includes(status)) continue
    const startTime = examTime(row.startTime)
    const endTime = examTime(row.endTime)
    const startsAt = dateTime(`${day}T${startTime || '00:00'}:00+05:30`)
    const endsAt = dateTime(`${day}T${endTime || '23:59'}:00+05:30`)
    if (startsAt == null || endsAt == null || endsAt <= now) continue

    notices.set(String(id), {
      ...row,
      source: 'exam-schedule',
      notificationKey: `exam:${id}:${day}:${startTime}:${endTime}`,
      title: [row.examName || 'Exam scheduled', row.subjectName || row.subjectCode].filter(Boolean).join(' · '),
      description: row.instructions || row.examDescription || '',
      categoryName: 'Examination',
      status: 'active',
      startsAt,
      validTill: new Date(endsAt).toISOString(),
    })
  }
  return [...notices.values()].sort((a, b) => a.startsAt - b.startsAt)
}
