// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { getStaffPortalNavigation, HOSTEL_HEAD_NAVIGATION, isHostelHead } from '../staffPortalConfig.js'
import { canViewScreen } from '../../../auth/screenPermissions.js'
import HostelPortal from './HostelPortal.jsx'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('Hostel Management Head portal', () => {
  it('identifies hostel management designations without matching unrelated roles', () => {
    for (const designation of ['Hostel Management Head', 'Chief Warden', 'Hostel Warden', 'Warden', 'Hostel Superintendent', 'Hostel Manager', 'Hostel Officer']) {
      expect(isHostelHead({ designation }), designation).toBe(true)
    }
    for (const designation of ['Accountant', 'Lab Assistant', 'HOD', 'Librarian', 'Examination Head', 'Placement Coordinator', 'Non-Teaching Staff']) {
      expect(isHostelHead({ designation }), designation).toBe(false)
    }
  })

  it('returns the full hostel navigation and permits every hostel screen for staff', () => {
    const nav = getStaffPortalNavigation({ designation: 'Hostel Management Head' })
    expect(nav.map(item => item.key)).toEqual(HOSTEL_HEAD_NAVIGATION.map(item => item.key))
    for (const item of nav.filter(n => n.key.startsWith('hostel-'))) {
      expect(canViewScreen(item.path, 'staff', {}), item.path).toBe(true)
      expect(canViewScreen(item.path, 'faculty', {}), item.path).toBe(false)
    }
  })

  it.each([
    ['dashboard', /Chief Warden Dashboard/i],
    ['hostel-blocks', /Hostel Blocks/i],
    ['hostel-rooms', /Rooms & Bed Matrix/i],
    ['hostel-residents', /Residents Directory/i],
    ['hostel-allocations', /Room Allocations & Transfers/i],
    ['hostel-attendance', /Attendance & Night Roll Call/i],
    ['hostel-outpasses', /Outpass & Gate Log/i],
    ['hostel-visitors', /Visitors Log/i],
    ['hostel-mess', /Mess Management/i],
    ['hostel-complaints', /Maintenance & Complaints/i],
    ['hostel-fees', /Hostel & Mess Fees/i],
    ['hostel-notices', /Notices, Rules & Contacts/i],
    ['hostel-reports', /Hostel Reports & Exports/i],
  ])('renders %s screen cleanly with static demo data', (screenKey, headingMatcher) => {
    render(
      <MemoryRouter>
        <HostelPortal screen={screenKey} identity={{ name: 'Ramesh Babu' }} />
      </MemoryRouter>,
    )
    expect(screen.getAllByText(headingMatcher).length).toBeGreaterThan(0)
  })
})
