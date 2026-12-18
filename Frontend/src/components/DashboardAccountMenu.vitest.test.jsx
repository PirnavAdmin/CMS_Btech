import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import DashboardLayout from '../layouts/DashboardLayout.jsx'

vi.mock('../auth/ScreenAccess.jsx', () => ({
  useScreenAccess: () => ({ canView: () => true, access: { isSuperAdmin: true }, status: 'ready' }),
}))
vi.mock('../api/apiEndpoints', async original => ({
  ...await original(),
  profileApi: { getProfile: vi.fn(async () => ({ fullName: 'Platform Admin' })) },
}))
vi.mock('./Sidebar', () => ({ default: () => null }))
vi.mock('./ThemeColorPicker', () => ({ default: () => null }))
vi.mock('./HeaderNotifications', () => ({ default: () => null }))

afterEach(cleanup)

test('the profile dropdown closes on outside click and focus, and stays open for interaction within it', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/demo-requests']}>
      <DashboardLayout><p>Demo requests area</p><button type="button">Outside control</button></DashboardLayout>
    </MemoryRouter>,
  )
  const trigger = await screen.findByLabelText('Open account menu')
  const menu = trigger.closest('details')

  await user.click(trigger)
  await user.tab()
  expect(document.activeElement).toBe(within(menu).getByRole('button', { name: 'My Profile' }))
  expect(menu.open).toBe(true)
  await user.click(screen.getByText('Demo requests area'))
  expect(menu.open).toBe(false)

  await user.click(trigger)
  expect(menu.open).toBe(true)
  await user.tab({ shift: true })
  expect(menu.contains(document.activeElement)).toBe(false)
  expect(menu.open).toBe(false)
})
