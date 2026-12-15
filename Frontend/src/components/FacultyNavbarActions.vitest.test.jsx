import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

const fixture = vi.hoisted(() => ({
  service: {
    getNotifications: vi.fn(),
    getMeetingsAndEvents: vi.fn(),
    getPlacements: vi.fn(),
    markNotificationRead: vi.fn(),
  },
  announcementsApi: {
    list: vi.fn(),
    get: vi.fn(),
    markRead: vi.fn(),
  },
}))

vi.mock('../features/faculty/services/liveFacultyService.js', () => ({
  useLiveFacultyService: () => fixture.service,
}))
vi.mock('../api/apiEndpoints.js', () => ({ announcementsApi: fixture.announcementsApi }))
vi.mock('../auth/auth.js', async importOriginal => ({
  ...await importOriginal(),
  getAuthStorage: () => ({ getItem: key => key === 'btech-user-id' ? '22' : '7' }),
}))
vi.mock('./portals/PortalUI.jsx', () => ({
  PortalDialog: ({ title, onClose, children }) => <div role="dialog" aria-label={title}><button onClick={onClose}>Close dialog</button>{children}</div>,
}))
vi.mock('./portals/FacultyChangePassword.jsx', () => ({ default: () => null }))

import FacultyNavbarActions from './portals/FacultyNavbarActions.jsx'

function renderActions() {
  return render(<MemoryRouter><FacultyNavbarActions name="Faculty member" onSignOut={vi.fn()} /></MemoryRouter>)
}

describe('FacultyNavbarActions notifications', () => {
  afterEach(() => cleanup())

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    fixture.service.getNotifications.mockResolvedValue([])
    fixture.service.getMeetingsAndEvents.mockResolvedValue({ meetings: [], events: [] })
    fixture.service.getPlacements.mockResolvedValue([])
    fixture.service.markNotificationRead.mockResolvedValue({})
    fixture.announcementsApi.list.mockResolvedValue([])
    fixture.announcementsApi.get.mockResolvedValue({})
    fixture.announcementsApi.markRead.mockResolvedValue({})
  })

  it('combines faculty notifications, announcements, meetings, events, and placements', async () => {
    fixture.service.getNotifications.mockResolvedValue([
      { id: 1, title: 'Faculty notice', message: 'Please review', type: 'Notice', read: 0, date: '2026-04-04' },
    ])
    fixture.service.getMeetingsAndEvents.mockResolvedValue({
      meetings: [{ id: 2, title: 'Faculty meeting', date: '2026-04-05' }],
      events: [{ id: 3, title: 'Campus event', startAt: '2026-04-06' }],
    })
    fixture.service.getPlacements.mockResolvedValue([{ id: 4, driveName: 'Placement drive', driveStartAt: '2026-04-07' }])
    fixture.announcementsApi.list.mockResolvedValue([{ id: 5, title: 'Faculty announcement', isRead: false }])

    renderActions()

    const bell = await screen.findByRole('button', { name: 'Notifications, 5 unread' })
    fireEvent.click(bell)

    expect(await screen.findByRole('button', { name: /Faculty notice/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Faculty announcement/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Faculty meeting/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Campus event/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Placement drive/ })).toBeTruthy()
    expect(fixture.service.getPlacements).toHaveBeenCalled()
  })

  it('keeps announcements visible when another notification source fails', async () => {
    fixture.announcementsApi.list.mockResolvedValue([
      { id: 21, title: 'Faculty announcement', description: 'Read this update', isRead: false },
    ])
    fixture.service.getMeetingsAndEvents.mockRejectedValue(
      Object.assign(new Error('Meeting feed unavailable.'), { status: 403 }),
    )

    renderActions()
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }))

    expect(await screen.findByRole('button', { name: /Faculty announcement/ })).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('Meetings and events (403)')
  })

  it('loads full announcement details and persists its read state through the API', async () => {
    fixture.announcementsApi.list.mockResolvedValue([
      { id: 12, title: 'Faculty circular', description: 'Short preview', isRead: false },
    ])
    fixture.announcementsApi.get.mockResolvedValue({
      id: 12,
      title: 'Faculty circular',
      description: 'The complete circular details are shown here.',
      referenceNo: 'CIRC-12',
    })

    renderActions()
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }))
    fireEvent.click(screen.getByRole('button', { name: /Faculty circular/ }))

    expect(await screen.findByRole('dialog', { name: 'Faculty circular' })).toBeTruthy()
    expect(await screen.findByText('The complete circular details are shown here.')).toBeTruthy()
    await waitFor(() => expect(fixture.announcementsApi.markRead).toHaveBeenCalledWith('12', { collegeId: '7' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy())
  })

  it('remembers when a meeting notification was read', async () => {
    fixture.service.getMeetingsAndEvents.mockResolvedValue({
      meetings: [{ id: 18, title: 'Department meeting', description: 'Discuss the timetable', date: '2026-04-08' }],
      events: [],
    })

    const firstRender = renderActions()
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }))
    fireEvent.click(screen.getByRole('button', { name: /Department meeting/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy())
    firstRender.unmount()

    renderActions()
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeTruthy()
  })

  it('keeps the preview available when details fail and retries the request', async () => {
    fixture.announcementsApi.list.mockResolvedValue([
      { id: 24, title: 'Campus update', description: 'Preview of the update', isRead: false },
    ])
    fixture.announcementsApi.get
      .mockRejectedValueOnce(new Error('Details temporarily unavailable'))
      .mockResolvedValueOnce({
        description: 'Full campus update',
        attachments: [{ id: 1, name: 'Circular.pdf', url: '/files/circular.pdf' }],
      })

    renderActions()
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }))
    fireEvent.click(screen.getByRole('button', { name: /Campus update/ }))

    expect((await screen.findByRole('alert')).textContent).toContain('Details temporarily unavailable')
    expect(screen.getAllByText('Preview of the update')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('Full campus update')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open Circular.pdf (opens in a new tab)' }).getAttribute('target')).toBe('_blank')
    await waitFor(() => expect(fixture.announcementsApi.markRead).toHaveBeenCalledTimes(1))
  })

  it('keeps a late detail response from replacing a newer notification', async () => {
    let resolveDetails
    fixture.announcementsApi.list.mockResolvedValue([{ id: 31, title: 'Pending circular', isRead: true }])
    fixture.announcementsApi.get.mockReturnValueOnce(new Promise(resolve => { resolveDetails = resolve }))
    fixture.service.getNotifications.mockResolvedValue([{ id: 32, title: 'New panel', read: true }])

    renderActions()
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications' }))
    fireEvent.click(await screen.findByRole('button', { name: /Pending circular/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }))
    fireEvent.click(screen.getByRole('button', { name: /New panel/ }))
    await act(async () => resolveDetails({ description: 'Late response' }))

    expect(screen.getByRole('dialog', { name: 'New panel' })).toBeTruthy()
    expect(screen.queryByText('Late response')).toBeNull()
  })

  it('plays a sound when a new unread item arrives after the feed is initialized', async () => {
    const oscillator = {
      type: '',
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }
    const gain = {
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
    }
    const context = {
      state: 'suspended',
      currentTime: 0,
      destination: {},
      resume: vi.fn(async () => { context.state = 'running' }),
      createOscillator: vi.fn(() => oscillator),
      createGain: vi.fn(() => gain),
    }
    const originalAudioContext = window.AudioContext
    window.AudioContext = vi.fn(function AudioContextMock() { return context })
    vi.useFakeTimers()

    try {
      renderActions()
      await act(async () => { await Promise.resolve(); await Promise.resolve() })
      fireEvent.click(screen.getByRole('button', { name: 'Notifications' }))
      await act(async () => { await Promise.resolve() })
      fixture.service.getNotifications.mockResolvedValue([
        { id: 99, title: 'New faculty notice', message: 'An update', read: 0, date: '2026-04-09' },
      ])
      await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })

      expect(context.createOscillator).toHaveBeenCalledOnce()
      expect(oscillator.start).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
      if (originalAudioContext) window.AudioContext = originalAudioContext
      else delete window.AudioContext
    }
  })
})
