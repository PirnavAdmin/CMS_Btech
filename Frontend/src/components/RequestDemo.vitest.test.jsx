import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import RequestDemo from './RequestDemo.jsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('Full Name distinguishes unsupported characters from a name that is too short', () => {
  render(<RequestDemo onClose={vi.fn()} />)
  const name = screen.getByRole('textbox', { name: /^Full Name/ })
  const formatError = 'Full Name cannot contain special characters or numbers. Use only letters and spaces.'
  const lengthError = 'Enter your full name (at least 2 characters).'

  fireEvent.change(name, { target: { value: 'varshitha%#%$#' } })
  fireEvent.blur(name)
  expect(screen.getByText(formatError).id).toBe(name.getAttribute('aria-describedby'))
  expect(screen.queryByText(lengthError)).toBeNull()

  fireEvent.change(name, { target: { value: '#' } })
  expect(screen.getByText(formatError)).toBeTruthy()
  expect(screen.queryByText(lengthError)).toBeNull()

  fireEvent.change(name, { target: { value: 'V' } })
  expect(screen.getByText(lengthError)).toBeTruthy()
  expect(screen.queryByText(formatError)).toBeNull()

  fireEvent.change(name, { target: { value: 'Éva Rao' } })
  expect(name.getAttribute('aria-invalid')).toBe('false')
  expect(name.hasAttribute('aria-describedby')).toBe(false)
})

test('Email Address flags unsupported characters and clears the error after correction', () => {
  render(<RequestDemo onClose={vi.fn()} />)
  const email = screen.getByRole('textbox', { name: /^Email Address/ })
  const message = 'Please enter a valid email address.'

  fireEvent.change(email, { target: { value: 'varshithatm$%^46123$#$_&652@gmail.com' } })
  fireEvent.blur(email)
  expect(email.getAttribute('aria-invalid')).toBe('true')
  expect(email.getAttribute('aria-describedby')).toBe(screen.getByText(message).id)

  fireEvent.change(email, { target: { value: 'first..last@example.edu' } })
  expect(screen.getByText(message)).toBeTruthy()

  fireEvent.change(email, { target: { value: 'first.last+demo@example.edu' } })
  expect(email.getAttribute('aria-invalid')).toBe('false')
  expect(screen.queryByText(message)).toBeNull()
})

test('the submission confirmation has one Close control', async () => {
  const onClose = vi.fn()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
    JSON.stringify({ success: true, data: { requestId: 42 } }),
    { headers: { 'Content-Type': 'application/json' } },
  )))
  render(<RequestDemo onClose={onClose} />)
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).getByRole('button', { name: 'Close demo request' })).toBeTruthy()

  const fields = [
    [/^Full Name/, 'Alex Rao'],
    [/^Email Address/, 'alex@example.edu'],
    [/^Mobile Number/, '9876543210'],
    [/^Organization \/ College/, 'Sample College'],
  ]
  for (const [label, value] of fields) {
    fireEvent.change(within(dialog).getByRole('textbox', { name: label }), { target: { value } })
  }
  fireEvent.click(within(dialog).getByRole('button', { name: 'role' }))
  fireEvent.click(await screen.findByRole('option', { name: 'Principal' }))
  fireEvent.click(within(dialog).getByRole('checkbox', { name: /I agree/ }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Submit Request' }))

  await within(dialog).findByRole('heading', { name: 'Request submitted' })
  expect(within(dialog).getAllByRole('button', { name: /close/i })).toHaveLength(1)
  expect(within(dialog).getByRole('button', { name: 'Return to Homepage' })).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close', exact: true }))
  expect(onClose).toHaveBeenCalledOnce()
})

test('Organization / College flags unsupported symbols and digits and accepts a corrected name', () => {
  render(<RequestDemo onClose={vi.fn()} />)
  const institution = screen.getByRole('textbox', { name: /^Organization \/ College/ })
  const message = 'Please enter a valid organization or college name.'

  fireEvent.change(institution, { target: { value: 'Sridevi $@%$^%$^5675 Institute of Engineering' } })
  fireEvent.blur(institution)
  expect(institution.getAttribute('aria-invalid')).toBe('true')
  expect(institution.getAttribute('aria-describedby')).toBe(screen.getByText(message).id)

  for (const value of ['Sridevi @ Institute', 'Sridevi 5675 Institute', '---']) {
    fireEvent.change(institution, { target: { value } })
    expect(screen.getByText(message)).toBeTruthy()
  }

  fireEvent.change(institution, { target: { value: 'École of Engineering & Design (North Campus)' } })
  expect(institution.getAttribute('aria-invalid')).toBe('false')
  expect(screen.queryByText(message)).toBeNull()
})
