const readState = value => value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true'

function notificationId(row, source) {
  const value = row.notificationId ?? row.announcementId ?? row.id
  if (value == null || String(value).trim() === '') {
    throw new Error(`The ${source} feed returned a notification without an ID.`)
  }
  return String(value)
}

function mapLibraryNotification(row) {
  const sourceId = notificationId(row, 'library')
  return {
    ...row,
    id: `library:${sourceId}`,
    source: 'library',
    sourceId,
    detail: row.detail || row.description || '',
    isRead: readState(row.isRead) ? 1 : 0,
  }
}

function mapAnnouncement(row) {
  const sourceId = notificationId(row, 'announcement')
  return {
    ...row,
    id: `announcement:${sourceId}`,
    source: 'announcement',
    sourceId,
    detail: row.description || row.message || row.content || '',
    notificationType: row.categoryName || row.category || 'Announcement',
    createdAt: row.publishedOn || row.createdAt,
    isRead: readState(row.isRead ?? row.read) ? 1 : 0,
  }
}

export async function loadLibrarianNotificationFeed(loadLibrary, loadAnnouncements) {
  const results = await Promise.allSettled([
    Promise.resolve().then(loadLibrary),
    Promise.resolve().then(loadAnnouncements),
  ])
  const items = []
  const errors = []
  const accept = (result, label, mapper) => {
    if (result.status === 'fulfilled' && Array.isArray(result.value)) {
      try {
        items.push(...result.value.map(mapper))
        return
      } catch (error) {
        errors.push(`${label}: ${error?.message || 'The service returned invalid notifications.'}`)
        return
      }
    }
    const error = result.status === 'rejected' ? result.reason : null
    const status = error?.status ? ` (${error.status})` : ''
    errors.push(`${label}${status}: ${error?.message || 'The service returned an invalid response.'}`)
  }

  accept(results[0], 'Library notifications', mapLibraryNotification)
  accept(results[1], 'Admin announcements', mapAnnouncement)
  if (errors.length === 2) throw new Error(errors.join('; '))

  items.sort((left, right) => (Date.parse(right.createdAt) || 0) - (Date.parse(left.createdAt) || 0))
  return { items, notificationErrors: errors }
}
