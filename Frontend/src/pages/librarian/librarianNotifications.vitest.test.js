import { describe, expect, it } from 'vitest'
import { loadLibrarianNotificationFeed } from './librarianNotifications.js'

describe('librarian notification feed', () => {
  it('combines scoped library notifications and admin announcements with distinct IDs', async () => {
    const result = await loadLibrarianNotificationFeed(
      async () => [{ notificationId: 7, title: 'Book returned', detail: 'A book was returned.', isRead: 0, createdAt: '2026-04-04T09:00:00' }],
      async () => [{ id: 7, title: 'Campus notice', description: 'Library hours changed.', isRead: false, publishedOn: '2026-04-05T09:00:00' }],
    )

    expect(result.items.map(item => item.id)).toEqual(['announcement:7', 'library:7'])
    expect(result.items.map(item => item.source)).toEqual(['announcement', 'library'])
    expect(result.items.map(item => item.isRead)).toEqual([0, 0])
    expect(result.notificationErrors).toEqual([])
  })

  it('keeps the successful source and reports a failed source', async () => {
    const result = await loadLibrarianNotificationFeed(
      () => { throw Object.assign(new Error('Library service unavailable.'), { status: 503 }) },
      async () => [{ id: 12, title: 'Faculty notice', description: 'Please read.', isRead: false }],
    )

    expect(result.items).toHaveLength(1)
    expect(result.items[0].title).toBe('Faculty notice')
    expect(result.notificationErrors[0]).toContain('Library notifications (503)')
  })

  it('surfaces an error when neither notification source is available', async () => {
    await expect(loadLibrarianNotificationFeed(
      async () => { throw new Error('Library API failed.') },
      async () => { throw new Error('Announcement API failed.') },
    )).rejects.toThrow('Library notifications: Library API failed.; Admin announcements: Announcement API failed.')
  })
})
