import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { subscriptionsApi } from '../../api/apiEndpoints.js'
import Subscriptions from './Subscriptions.jsx'

vi.mock('../../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => children }))
vi.mock('../../auth/ScreenAccess.jsx', () => ({
  useScreenAccess: () => ({ access: { isSuperAdmin: true }, canView: () => true, canAction: () => true }),
}))
vi.mock('../../auth/collegeApi.js', () => ({
  getColleges: async () => [{ collegeId: 1, collegeName: 'City College' }],
  unwrapCollegeRecord: item => item,
}))
vi.mock('../../api/apiEndpoints.js', () => ({
  subscriptionsApi: { list: async () => [], create: vi.fn() },
}))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

test('Create subscription blocks past dates and accepts a term starting today', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-21T06:00:00Z'))
  subscriptionsApi.create.mockResolvedValue({ subscriptionId: 42 })
  render(<Subscriptions />)
  fireEvent.click(screen.getByRole('button', { name: 'New subscription' }))
  await screen.findByText('City College')
  const save = screen.getByRole('button', { name: 'Create subscription' })
  const change = (name, value) => fireEvent.change(save.form.elements.namedItem(name), { target: { value } })
  fireEvent.click(save)
  const summary = screen.getByText(/Please complete the following fields/)
  expect(summary.textContent).toContain('Organization, Plan name, Price, Maximum users, Start date, End date')
  for (const name of ['organizationId', 'planName', 'price', 'maximumUsers', 'startDate', 'endDate']) {
    const field = save.form.elements.namedItem(name)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(field.getAttribute('aria-describedby')).textContent).toContain('is required')
  }
  expect(subscriptionsApi.create).not.toHaveBeenCalled()
  change('organizationId', '1')
  expect(summary.textContent).not.toContain('Organization')
  expect(screen.queryByText('Organization is required.')).toBeNull()
  change('planName', 'Growth')
  change('price', '500')
  change('maximumUsers', '100')
  change('startDate', '2026-11-30')
  change('endDate', '2026-12-10')
  expect(screen.getAllByText(/Past dates are not allowed/)).toHaveLength(2)
  fireEvent.click(save)
  expect(subscriptionsApi.create).not.toHaveBeenCalled()
  change('startDate', '2026-12-21')
  change('endDate', '2026-12-25')
  expect(screen.queryByRole('alert')).toBeNull()
  vi.useFakeTimers({ now: Date.now() })
  await act(async () => { fireEvent.click(save) })
  expect(subscriptionsApi.create).toHaveBeenCalledWith(expect.objectContaining({
    startDate: '2026-12-21', endDate: '2026-12-25',
  }))
  const message = 'Subscription created successfully.'
  expect(screen.getByText(message)).toBeTruthy()
  act(() => vi.advanceTimersByTime(2999))
  expect(screen.getByText(message)).toBeTruthy()
  act(() => vi.advanceTimersByTime(1))
  expect(screen.queryByText(message)).toBeNull()
})
