import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import AnnouncementPrintDocuments from './AnnouncementPrintDocuments'

describe('AnnouncementPrintDocuments', () => {
  let print
  let descriptors

  beforeEach(() => {
    descriptors = new Map(['print', 'requestAnimationFrame', 'cancelAnimationFrame']
      .map(key => [key, Object.getOwnPropertyDescriptor(window, key)]))
    print = vi.fn()
    Object.defineProperty(window, 'print', { configurable: true, value: print })
    Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, value: callback => { callback(); return 1 } })
    Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, value: vi.fn() })
  })

  afterEach(() => {
    cleanup()
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(window, key, descriptor)
      else delete window[key]
    }
    vi.restoreAllMocks()
  })

  it('offers circular and selected-session print actions for examination notices', async () => {
    render(<AnnouncementPrintDocuments announcement={{
      category: 'Examination',
      title: 'Midterm Examination',
      referenceNo: 'EXAM/2026-27/0001',
      description: 'Bring your hall ticket.',
      collegeName: 'B.Tech College',
      examSchedule: { examName: 'Midterm', subjectName: 'Mathematics', examDate: '2026-12-10' },
    }} />)

    fireEvent.click(screen.getByRole('button', { name: /Print circular/ }))
    await waitFor(() => expect(print).toHaveBeenCalledOnce())
    expect(document.body.textContent).toContain('EXAM/2026-27/0001')
    expect(document.body.textContent).toContain('Bring your hall ticket.')

    fireEvent.click(screen.getByRole('button', { name: /Print selected exam session/ }))
    await waitFor(() => expect(print).toHaveBeenCalledTimes(2))
    expect(document.body.textContent).toContain('Mathematics')
  })

  it('does not expose exam print actions for other categories or missing schedules', () => {
    const { rerender } = render(<AnnouncementPrintDocuments announcement={{ category: 'Academic', examSchedule: {} }} />)
    expect(screen.queryByRole('button', { name: /Print circular/ })).toBeNull()

    rerender(<AnnouncementPrintDocuments announcement={{ category: 'Examination' }} />)
    expect(screen.queryByRole('button', { name: /Print circular/ })).toBeNull()
  })
})
