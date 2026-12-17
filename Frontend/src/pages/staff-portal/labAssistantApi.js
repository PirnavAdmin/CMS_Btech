import { API_BASE_URL, authenticatedRequest, blobRequest, timetableManagementApi } from '../../api/apiEndpoints.js'

const base = `${API_BASE_URL}/api/v1/lab-assistant`
const request = async (path, options) => {
  const response = await authenticatedRequest(base + path, { suppressApiFailureNotice: true, ...options })
  return response.data
}

const json = (path, method, payload) => request(path, {
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
})

const multipart = (path, fields, photo) => {
  const body = new FormData()
  for (const [key, value] of Object.entries(fields)) body.set(key, String(value))
  if (photo) body.set('photo', photo)
  return request(path, { method: 'POST', body })
}

const dateAfter = (value, offset) => {
  const date = new Date(`${value}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}
const dayName = value => new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
const timeLabel = value => String(value || '').slice(0, 5)
const adminLabSessions = async (date, days, laboratories) => {
  const rooms = Array.isArray(laboratories) ? laboratories : []
  if (!rooms.length) return []

  const dates = Array.from({ length: days }, (_, offset) => dateAfter(date, offset))
  const sessions = await Promise.all(dates.flatMap(sessionDate => rooms.map(async room => {
    let response
    try {
      response = await timetableManagementApi.get('/occurrences', { date: sessionDate, classroomId: room.id })
    } catch (error) {
      if (error?.status === 403) throw new Error('Your account needs view access to the Admin timetable to load laboratory sessions.')
      throw error
    }
    const classes = Array.isArray(response?.classes) ? response.classes : []
    return classes.map(row => ({
      id: row.timetableEntryId,
      date: sessionDate,
      classroomId: row.classroomId,
      day: dayName(sessionDate),
      time: `${timeLabel(row.startTime)} - ${timeLabel(row.endTime)}`,
      startTime: row.startTime,
      endTime: row.endTime,
      subject: row.subjectName || row.subjectCode || 'Scheduled session',
      batch: row.sectionName || row.sectionCode || '—',
      faculty: row.facultyName || 'Faculty not listed',
      lab: row.classroomName || room.name || room.room,
      students: Number(row.sectionCapacity) || 0,
      status: 'Scheduled',
    }))
  })))
  return sessions.flat().sort((left, right) => `${left.date} ${left.startTime}`.localeCompare(`${right.date} ${right.startTime}`))
}

export const labAssistantApi = {
  workspace: async (date, days, signal) => {
    const workspace = await request(`/workspace?${new URLSearchParams({ date, days })}`, { signal })
    const workspaceTimetable = Array.isArray(workspace?.timetable) ? workspace.timetable : []
    let timetable = []
    try {
      timetable = await adminLabSessions(date, days, workspace?.laboratories)
    } catch (error) {
      if (error?.name === 'AbortError' || signal?.aborted) throw error
      timetable = workspaceTimetable
    }
    if (!timetable.length && workspaceTimetable.length) timetable = workspaceTimetable
    return { ...workspace, timetable }
  },
  addEquipment: payload => json('/equipment', 'POST', payload),
  maintenance: ({ equipmentId, description, priority, photo }) =>
    multipart('/maintenance', { equipmentId, description, priority }, photo),
  stockUsage: id => json(`/stock/${id}/usage`, 'POST', { quantity: 1 }),
  stockRequest: (id, payload) => json(`/stock/${id}/requests`, 'POST', payload),
  checklist: (id, payload) => json(`/practicals/${id}/checklist`, 'PUT', payload),
  inspection: ({ classroomId, period, results, photo }) =>
    multipart('/safety/inspections', { classroomId, period, results: JSON.stringify(results) }, photo),
  inspectionDetails: id => request(`/safety/inspections/${id}`),
  photo: (group, id) => blobRequest(`${base}/${group}/${id}/photo`),
}
