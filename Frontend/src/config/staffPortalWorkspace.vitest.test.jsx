// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import SystemAdministration from '../pages/staff-portal/SystemAdministration.jsx'
import { getStaffPortalNavigation } from '../pages/staff-portal/staffPortalConfig.js'

describe('staff workspace administration', () => {
  it('keeps the system administrator workspace links and existing protected modules discoverable', () => {
    const navigation = getStaffPortalNavigation({ designation: 'System Administrator' })
    expect(navigation.map(item => item.key)).toEqual(expect.arrayContaining([
      'dashboard', 'my-profile', 'my-attendance', 'leave', 'duty-roster', 'tasks', 'notices', 'meetings-events', 'system-management',
    ]))
    render(<MemoryRouter><SystemAdministration identity={{ department: 'IT', designation: 'System Administrator' }} /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'System Management' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Open user directory/ }).getAttribute('href')).toBe('/user-access')
    expect(screen.getByRole('link', { name: /Open departments/ }).getAttribute('href')).toBe('/department-management')
    expect(screen.getByText(/Backup status and system health are not exposed/)).toBeTruthy()
  })
})
