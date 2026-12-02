import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import StaffAttendance from './StaffAttendance.jsx'

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.localStorage.setItem('btech-authenticated', 'true')
  window.localStorage.setItem('btech-user-id', 'render-test-user')
  window.localStorage.setItem('btech-user-name', 'Sandhya Amirepelli')
  window.localStorage.setItem('btech-user-email', 'sandhya.staff@pirnav.edu')
  window.localStorage.setItem('btech-employee-user-id', 'NTS-2024-031')
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  window.sessionStorage.clear()
})

it('renders shift name and times without passing the shift object to React', () => {
  render(<StaffAttendance />)
  expect(screen.getByText((_, element) => element?.textContent?.includes('General Staff Shift (09:00 AM – 05:00 PM)'), { selector: 'p' })).toBeTruthy()
  expect(screen.getByRole('button', { name: /check in/i })).toBeTruthy()
  expect(screen.getByRole('button', { name: /check out/i })).toBeTruthy()
})
