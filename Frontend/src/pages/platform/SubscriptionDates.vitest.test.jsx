import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import SubscriptionDates from './SubscriptionDates.jsx'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-20T19:00:00Z'))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function Form({ creating = true }) {
  const [form, setForm] = useState({ startDate: '', endDate: '' })
  return <form><SubscriptionDates creating={creating} form={form}
    onChange={({ target }) => setForm({ ...form, [target.name]: target.value })} /></form>
}

test('rejects both past dates immediately and accepts today in India', () => {
  render(<Form />)
  const start = screen.getByLabelText(/^Start date/)
  const end = screen.getByLabelText(/^End date/)
  for (const input of [start, end]) expect(input.min).toBe('2026-12-21')
  fireEvent.change(start, { target: { value: '2026-11-30' } })
  fireEvent.change(end, { target: { value: '2026-12-10' } })
  expect(screen.getAllByRole('alert')).toHaveLength(2)
  for (const input of [start, end]) {
    expect(input.validity.rangeUnderflow).toBe(true)
    fireEvent.change(input, { target: { value: '2026-12-21' } })
  }
  expect(screen.queryByRole('alert')).toBeNull()
  expect(start.form.checkValidity()).toBe(true)
  fireEvent.change(start, { target: { value: '2026-12-25' } })
  expect(end.min).toBe('2026-12-25')
  expect(end.validity.rangeUnderflow).toBe(true)
})

test('keeps historical terms editable', () => {
  render(<Form creating={false} />)
  const start = screen.getByLabelText(/^Start date/)
  fireEvent.change(start, { target: { value: '2026-11-30' } })
  fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: '2026-12-10' } })
  expect(start.form.checkValidity()).toBe(true)
  expect(screen.queryByRole('alert')).toBeNull()
})
