import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { subscriptionsApi } from '../../api/apiEndpoints.js'
import Subscriptions from './Subscriptions.jsx'
import FormValidationGuard from '../../components/FormValidationGuard.jsx'

vi.mock('../../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => children }))
vi.mock('../../auth/ScreenAccess.jsx', () => ({
  useScreenAccess: () => ({ access: { isSuperAdmin: true }, canView: () => true, canAction: () => true }),
}))
vi.mock('../../auth/collegeApi.js', () => ({
  getColleges: async () => [{ collegeId: 1, collegeName: 'City College' }],
  unwrapCollegeRecord: item => item,
}))
vi.mock('../../api/apiEndpoints.js', () => ({
  subscriptionsApi: { list: vi.fn().mockResolvedValue([]), create: vi.fn() },
}))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

test('Create subscription shows all missing fields with the global guard mounted and validates dates', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-21T06:00:00Z'))
  subscriptionsApi.create.mockResolvedValue({ subscriptionId: 42 })
  render(<><FormValidationGuard /><Subscriptions /></>)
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

test('limits new subscriptions to Active and Trial while retaining all edit and filter options', async () => {
  subscriptionsApi.list.mockResolvedValueOnce([{
    subscriptionId: 8, organizationId: 1, organizationName: 'City College', planName: 'Growth',
    status: 'Suspended', price: 100, maximumUsers: 25, billingCycle: 'Monthly',
    startDate: '2026-10-01', endDate: '2026-12-31',
  }])
  render(<Subscriptions />)
  const edit = await screen.findByRole('button', { name: 'Edit Subscription' })
  const options = select => Array.from(select.options, option => option.value)
  const statuses = ['Active', 'Trial', 'Suspended', 'Cancelled']
  expect(options(screen.getByLabelText('Filter by status'))).toEqual(['All statuses', ...statuses])
  fireEvent.click(screen.getByRole('button', { name: 'New subscription' }))
  const status = screen.getByRole('button', { name: 'Create subscription' }).form.elements.namedItem('status')
  expect(options(status)).toEqual(['Active', 'Trial'])
  expect(status.value).toBe('Active')
  fireEvent.change(status, { target: { value: 'Trial' } })
  expect(status.value).toBe('Trial')
  fireEvent.click(screen.getByRole('button', { name: 'Hide form' }))
  fireEvent.click(edit)
  const editStatus = screen.getByLabelText(/^Status/)
  expect(options(editStatus)).toEqual(statuses)
  expect(editStatus.value).toBe('Suspended')
})

test('protects unsaved edits on dismissal and discards only after confirmation', async () => {
  subscriptionsApi.list.mockResolvedValueOnce([{
    subscriptionId: 8, organizationId: 1, organizationName: 'City College', planName: 'Growth',
    status: 'Active', price: 100, maximumUsers: 25, billingCycle: 'Monthly',
    startDate: '2026-10-01', endDate: '2026-12-31',
  }])
  render(<Subscriptions />)
  const edit = await screen.findByRole('button', { name: 'Edit Subscription' })
  fireEvent.click(edit)
  const modal = screen.getByRole('dialog', { name: 'Edit Subscription' })
  const plan = screen.getByDisplayValue('Growth')
  fireEvent.change(plan, { target: { value: 'Growth Plus' } })
  fireEvent.click(modal)
  expect(screen.getByRole('alertdialog').textContent).toContain('You have unsaved changes.')
  fireEvent.click(screen.getByRole('button', { name: 'Stay' }))
  expect(plan.value).toBe('Growth Plus')
  fireEvent(modal, new Event('cancel', { cancelable: true }))
  fireEvent.click(screen.getByRole('button', { name: 'Discard Changes' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('alertdialog')).toBeNull()
  expect(document.body.style.overflow).not.toBe('hidden')
  fireEvent.click(edit)
  expect(screen.getByDisplayValue('Growth')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

test('Clear Filters restores the directory from matching and empty results', async () => {
  subscriptionsApi.list.mockResolvedValueOnce([
    { subscriptionId: 1, organizationName: 'City College', planName: 'Growth', status: 'Cancelled', billingCycle: 'Monthly' },
    { subscriptionId: 2, organizationName: 'Hill College', planName: 'Basic', status: 'Active', billingCycle: 'Yearly' },
  ])
  render(<Subscriptions />)
  await screen.findByText('Hill College')
  const clear = screen.getByRole('button', { name: 'Clear Filters' })
  const search = screen.getByLabelText('Search subscriptions')
  const status = screen.getByLabelText('Filter by status')
  const cycle = screen.getByLabelText('Filter by billing cycle')
  expect(clear.disabled).toBe(true)
  fireEvent.change(search, { target: { value: 'Growth' } })
  fireEvent.change(status, { target: { value: 'Cancelled' } })
  fireEvent.change(cycle, { target: { value: 'Monthly' } })
  expect(screen.getByText('City College')).toBeTruthy()
  expect(screen.queryByText('Hill College')).toBeNull()
  fireEvent.click(clear)
  expect([search.value, status.value, cycle.value]).toEqual(['', 'All statuses', 'All billing cycles'])
  expect(screen.getByText('Hill College')).toBeTruthy()
  fireEvent.change(search, { target: { value: 'Missing' } })
  expect(screen.getByText('No subscriptions match these filters')).toBeTruthy()
  fireEvent.click(clear)
  expect(screen.getByText('City College')).toBeTruthy()
  expect(screen.getByText('Hill College')).toBeTruthy()
})
