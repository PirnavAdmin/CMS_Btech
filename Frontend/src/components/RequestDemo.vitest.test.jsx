import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import RequestDemo from './RequestDemo.jsx'

afterEach(cleanup)

test('Full Name distinguishes unsupported characters from a name that is too short', () => {
  render(<RequestDemo onClose={vi.fn()} />)
  const name = screen.getByRole('textbox', { name: /^Full Name/ })
  const formatError = 'Start your full name with a letter and remove unsupported characters.'
  const lengthError = 'Enter your full name (at least 2 characters).'

  fireEvent.change(name, { target: { value: 'varshitha%#%$#' } })
  fireEvent.blur(name)
  expect(screen.getByText(formatError).id).toBe(name.getAttribute('aria-describedby'))
  expect(screen.queryByText(lengthError)).toBeNull()

  fireEvent.change(name, { target: { value: 'V' } })
  expect(screen.getByText(lengthError)).toBeTruthy()
  expect(screen.queryByText(formatError)).toBeNull()

  fireEvent.change(name, { target: { value: "Éva O'Connor" } })
  expect(name.getAttribute('aria-invalid')).toBe('false')
  expect(name.hasAttribute('aria-describedby')).toBe(false)
})
