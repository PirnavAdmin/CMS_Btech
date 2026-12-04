import React, { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { AcademicProvider } from '../../context/AcademicContext.jsx'
import LibrarianDailyAttendance from './LibrarianDailyAttendance.jsx'

const makeJwt = payload => {
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url')
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.sig`
}

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json' },
})

const LIBRARIAN_ACCESS = {
  success: true,
  data: {
    userId: 78,
    profileCompleted: true,
    academicYearRestricted: false,
    assignedAcademicYearIds: [],
    roleCodes: ['LIBRARIAN'],
    collegeId: 121,
    primaryCollegeId: 121,
    mappedCollegeIds: [121],
    isSuperAdmin: false,
    isCollegeAdmin: false,
    permissions: {
      colleges: { view: false, create: false, edit: false, delete: false, export: false },
      academic_years: { view: false, create: false, edit: false, delete: false, export: false },
      departments: { view: false, create: false, edit: false, delete: false, export: false },
      courses: { view: false, create: false, edit: false, delete: false, export: false },
      branches: { view: false, create: false, edit: false, delete: false, export: false },
      semesters: { view: false, create: false, edit: false, delete: false, export: false },
      sections: { view: false, create: false, edit: false, delete: false, export: false },
      library: { view: true, create: true, edit: true, delete: false, export: true },
    },
  },
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  const token = makeJwt({ sub: '78', role: 'LIBRARIAN', collegeId: '121' })
  localStorage.setItem('btech-authenticated', 'true')
  localStorage.setItem('btech-access-token', token)
  localStorage.setItem('btech-user-role', 'staff')
  localStorage.setItem('btech-user-display-role', 'LIBRARIAN')
  localStorage.setItem('btech-user-college-id', '121')
  localStorage.setItem('pirnav_academic_context', JSON.stringify({ collegeId: '121', academicYearId: '' }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('StrictMode mount aborts first fetch without cancelling second fetch and enables Record check-in', async () => {
  const calls = []
  const fetchMock = vi.fn((url, options = {}) => {
    const u = String(url)
    calls.push({ url: u, abortedOnStart: Boolean(options.signal?.aborted) })
    if (u.includes('/api/auth/me/access')) return Promise.resolve(jsonResponse(LIBRARIAN_ACCESS))
    if (u.includes('/api/v1/colleges/121')) return Promise.resolve(jsonResponse({ success: false, message: 'Forbidden' }, 403))

    return new Promise((resolve, reject) => {
      const finish = () => {
        if (u.includes('/api/v1/library/me/attendance')) {
          resolve(jsonResponse({
            success: true,
            data: {
              today: '2026-12-03',
              profile: { facultyId: 37, collegeId: 121, employeeId: 'LIB037', fullName: 'bhavana', designation: 'Librarian' },
              records: [],
            },
          }))
        } else if (u.includes('/api/v1/library/me/leaves')) {
          resolve(jsonResponse({ success: true, data: [] }))
        } else if (u.includes('/api/v1/library/me/leave-options')) {
          resolve(jsonResponse({ success: true, data: [] }))
        } else if (u.includes('/api/v1/library/me/notifications')) {
          resolve(jsonResponse({ success: true, data: [] }))
        } else {
          resolve(jsonResponse({ success: true, data: [] }))
        }
      }

      if (options.signal) {
        if (options.signal.aborted) {
          reject(new DOMException('The operation was aborted.', 'AbortError'))
          return
        }
        options.signal.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'))
        }, { once: true })
      }
      setTimeout(finish, 10)
    })
  })
  vi.stubGlobal('fetch', fetchMock)

  render(
    <StrictMode>
      <AcademicProvider>
        <LibrarianDailyAttendance />
      </AcademicProvider>
    </StrictMode>,
  )

  const checkInBtn = await screen.findByRole('button', { name: /record check-in/i })
  await waitFor(() => expect(checkInBtn.disabled).toBe(false))

  expect(calls.some(c => c.url.includes('/api/v1/colleges/121'))).toBe(false)
  expect(calls.filter(c => c.url.includes('/api/v1/library/me/attendance?collegeId=121')).length).toBe(2)
  expect(screen.queryByText('Something went wrong. Please try again.')).toBeNull()
})

test('leave and notification failures do not block attendance or disable Record check-in', async () => {
  const fetchMock = vi.fn((url) => {
    const u = String(url)
    if (u.includes('/api/auth/me/access')) return Promise.resolve(jsonResponse(LIBRARIAN_ACCESS))
    if (u.includes('/api/v1/library/me/attendance')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: {
          today: '2026-12-03',
          profile: { facultyId: 37, collegeId: 121, employeeId: 'LIB037', fullName: 'bhavana', designation: 'Librarian' },
          records: [],
        },
      }))
    }
    if (u.includes('/api/v1/library/me/leaves')) return Promise.resolve(jsonResponse({ success: false, message: 'Leave service error' }, 500))
    if (u.includes('/api/v1/library/me/leave-options')) return Promise.resolve(jsonResponse({ success: false, message: 'Policy error' }, 500))
    if (u.includes('/api/v1/library/me/notifications')) return Promise.resolve(jsonResponse({ success: false, message: 'Notif error' }, 500))
    return Promise.resolve(jsonResponse({ success: true, data: [] }))
  })
  vi.stubGlobal('fetch', fetchMock)

  render(
    <AcademicProvider>
      <LibrarianDailyAttendance />
    </AcademicProvider>,
  )

  const checkInBtn = await screen.findByRole('button', { name: /record check-in/i })
  await waitFor(() => expect(checkInBtn.disabled).toBe(false))
  expect(screen.getByText(/unable to load leave requests right now/i)).toBeTruthy()
})

test('approved full-day leave disables check-in, displays On Leave status, and avoids On duty for previous-day incomplete attendance', async () => {
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
  const yesterdayDt = new Date(`${todayStr}T12:00:00Z`)
  yesterdayDt.setUTCDate(yesterdayDt.getUTCDate() - 1)
  const yesterdayStr = yesterdayDt.toISOString().slice(0, 10)

  const fetchMock = vi.fn((url) => {
    const u = String(url)
    if (u.includes('/api/auth/me/access')) return Promise.resolve(jsonResponse(LIBRARIAN_ACCESS))
    if (u.includes('/api/v1/library/me/attendance/check-in')) {
      throw new Error('check-in endpoint should not be called while on approved leave')
    }
    if (u.includes('/api/v1/library/me/attendance')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: {
          today: todayStr,
          profile: { facultyId: 37, collegeId: 121, employeeId: 'EMP000037', fullName: 'bhavana', designation: 'Librarian' },
          records: [
            { id: 106, facultyId: 37, date: yesterdayStr, checkInAt: `${yesterdayStr}T18:29:58`, checkOutAt: null, workedMinutes: null, status: 'PRESENT' },
          ],
          approvedLeaves: [
            { id: 3, requestId: 'FL-2026-1204032318421', fromDate: todayStr, toDate: todayStr, days: 1, leaveTypeName: 'Casual Leave', leaveTypeCode: 'CL', isFullDay: true },
          ],
          todayApprovedLeave: { id: 3, requestId: 'FL-2026-1204032318421', fromDate: todayStr, toDate: todayStr, days: 1, leaveTypeName: 'Casual Leave', leaveTypeCode: 'CL', isFullDay: true },
          conflicts: [],
        },
      }))
    }
    if (u.includes('/api/v1/library/me/leaves')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: [
          { id: 3, requestId: 'FL-2026-1204032318421', from: todayStr, to: todayStr, days: 1, status: 'Approved', leaveTypeName: 'Casual Leave' },
        ],
      }))
    }
    return Promise.resolve(jsonResponse({ success: true, data: [] }))
  })
  vi.stubGlobal('fetch', fetchMock)

  render(
    <AcademicProvider>
      <LibrarianDailyAttendance />
    </AcademicProvider>,
  )

  const checkInBtn = await screen.findByRole('button', { name: /record check-in/i })
  await waitFor(() => expect(screen.getAllByText('On Leave').length).toBeGreaterThan(0))
  expect(checkInBtn.disabled).toBe(true)
  expect(screen.getByText(/check-in is disabled/i)).toBeTruthy()
  expect(screen.getByText('Incomplete')).toBeTruthy()
  expect(screen.queryByText('On duty')).toBeNull()
})

test('pending, rejected, and cancelled leaves do not block check-in', async () => {
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

  const fetchMock = vi.fn((url) => {
    const u = String(url)
    if (u.includes('/api/auth/me/access')) return Promise.resolve(jsonResponse(LIBRARIAN_ACCESS))
    if (u.includes('/api/v1/library/me/attendance')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: {
          today: todayStr,
          profile: { facultyId: 37, collegeId: 121, employeeId: 'EMP000037', fullName: 'bhavana', designation: 'Librarian' },
          records: [],
          approvedLeaves: [],
          todayApprovedLeave: null,
          conflicts: [],
        },
      }))
    }
    if (u.includes('/api/v1/library/me/leaves')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: [
          { id: 10, from: todayStr, to: todayStr, days: 1, status: 'Pending', leaveTypeName: 'Casual Leave' },
          { id: 11, from: todayStr, to: todayStr, days: 1, status: 'Rejected', leaveTypeName: 'Sick Leave' },
          { id: 12, from: todayStr, to: todayStr, days: 1, status: 'Cancelled', leaveTypeName: 'Earned Leave' },
        ],
      }))
    }
    return Promise.resolve(jsonResponse({ success: true, data: [] }))
  })
  vi.stubGlobal('fetch', fetchMock)

  render(
    <AcademicProvider>
      <LibrarianDailyAttendance />
    </AcademicProvider>,
  )

  const checkInBtn = await screen.findByRole('button', { name: /record check-in/i })
  await waitFor(() => expect(checkInBtn.disabled).toBe(false))
  expect(screen.getByText('Not checked in')).toBeTruthy()
})

test('existing check-in overlapping approved leave surfaces conflict without hiding check-out', async () => {
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

  const fetchMock = vi.fn((url) => {
    const u = String(url)
    if (u.includes('/api/auth/me/access')) return Promise.resolve(jsonResponse(LIBRARIAN_ACCESS))
    if (u.includes('/api/v1/library/me/attendance')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: {
          today: todayStr,
          profile: { facultyId: 37, collegeId: 121, employeeId: 'EMP000037', fullName: 'bhavana', designation: 'Librarian' },
          records: [
            { id: 107, facultyId: 37, date: todayStr, checkInAt: `${todayStr}T09:07:27`, checkOutAt: null, workedMinutes: null, status: 'PRESENT' },
          ],
          approvedLeaves: [
            { id: 3, requestId: 'FL-2026-1204032318421', fromDate: todayStr, toDate: todayStr, days: 1, leaveTypeName: 'Casual Leave', leaveTypeCode: 'CL', isFullDay: true },
          ],
          todayApprovedLeave: { id: 3, requestId: 'FL-2026-1204032318421', fromDate: todayStr, toDate: todayStr, days: 1, leaveTypeName: 'Casual Leave', leaveTypeCode: 'CL', isFullDay: true },
          conflicts: [
            { date: todayStr, attendanceId: 107, checkInAt: `${todayStr}T09:07:27`, checkOutAt: null, leaveRequestId: 3, requestId: 'FL-2026-1204032318421', leaveTypeName: 'Casual Leave', fromDate: todayStr, toDate: todayStr },
          ],
        },
      }))
    }
    return Promise.resolve(jsonResponse({ success: true, data: [] }))
  })
  vi.stubGlobal('fetch', fetchMock)

  render(
    <AcademicProvider>
      <LibrarianDailyAttendance />
    </AcademicProvider>,
  )

  await screen.findByText(/attendance and approved leave conflict/i)
  const checkOutBtn = screen.getByRole('button', { name: /record check-out/i })
  expect(checkOutBtn.disabled).toBe(false)
})

test('multi-college librarian (college 118) with empty attendance history and no leave policy can still check in', async () => {
  const token = makeJwt({ sub: '91', role: 'LIBRARIAN', collegeId: '118' })
  localStorage.setItem('btech-access-token', token)
  localStorage.setItem('btech-user-college-id', '118')
  localStorage.setItem('pirnav_academic_context', JSON.stringify({ collegeId: '118', academicYearId: '' }))

  const college118Access = {
    success: true,
    data: {
      ...LIBRARIAN_ACCESS.data,
      userId: 91,
      collegeId: 118,
      primaryCollegeId: 118,
      mappedCollegeIds: [118],
    },
  }

  const fetchMock = vi.fn((url) => {
    const u = String(url)
    if (u.includes('/api/auth/me/access')) return Promise.resolve(jsonResponse(college118Access))
    if (u.includes('/api/v1/library/me/attendance?collegeId=118')) {
      return Promise.resolve(jsonResponse({
        success: true,
        data: {
          today: '2026-12-04',
          profile: { facultyId: 35, collegeId: 118, employeeId: 'EMP000035', fullName: 'Krishna', designation: 'Librarian' },
          records: [],
          approvedLeaves: [],
          todayApprovedLeave: null,
          conflicts: [],
        },
      }))
    }
    return Promise.resolve(jsonResponse({ success: true, data: [] }))
  })
  vi.stubGlobal('fetch', fetchMock)

  render(
    <AcademicProvider>
      <LibrarianDailyAttendance />
    </AcademicProvider>,
  )

  const checkInBtn = await screen.findByRole('button', { name: /record check-in/i })
  await waitFor(() => expect(checkInBtn.disabled).toBe(false))
  expect(screen.getByText(/no active leave policy configured/i)).toBeTruthy()
  expect(screen.queryByText('Record not found.')).toBeNull()
})

test('404 route-not-found on library/me endpoints surfaces endpoint diagnostic instead of Record not found', async () => {
  const token = makeJwt({ sub: '91', role: 'LIBRARIAN', collegeId: '118' })
  localStorage.setItem('btech-access-token', token)
  localStorage.setItem('btech-user-college-id', '118')
  localStorage.setItem('pirnav_academic_context', JSON.stringify({ collegeId: '118', academicYearId: '' }))

  const college118Access = {
    success: true,
    data: {
      ...LIBRARIAN_ACCESS.data,
      userId: 91,
      collegeId: 118,
      primaryCollegeId: 118,
      mappedCollegeIds: [118],
    },
  }

  const empty404 = () => new Response('', { status: 404 })
  const fetchMock = vi.fn((url) => {
    const u = String(url)
    if (u.includes('/api/auth/me/access')) return Promise.resolve(jsonResponse(college118Access))
    if (u.includes('/api/v1/library/me/')) return Promise.resolve(empty404())
    return Promise.resolve(jsonResponse({ success: true, data: [] }))
  })
  vi.stubGlobal('fetch', fetchMock)

  render(
    <AcademicProvider>
      <LibrarianDailyAttendance />
    </AcademicProvider>,
  )

  expect(await screen.findByText(/attendance endpoint was not found \(404\)/i)).toBeTruthy()
  expect(await screen.findByText(/leave endpoint was not found \(404\)/i)).toBeTruthy()
  expect(screen.queryByText('Record not found.')).toBeNull()
})

test('403 unmapped employee profile displays explicit mapping error and disables check-in', async () => {
  const token = makeJwt({ sub: '91', role: 'LIBRARIAN', collegeId: '118' })
  localStorage.setItem('btech-access-token', token)
  localStorage.setItem('btech-user-college-id', '118')
  localStorage.setItem('pirnav_academic_context', JSON.stringify({ collegeId: '118', academicYearId: '' }))

  const college118Access = {
    success: true,
    data: {
      ...LIBRARIAN_ACCESS.data,
      userId: 91,
      collegeId: 118,
      primaryCollegeId: 118,
      mappedCollegeIds: [118],
    },
  }

  const fetchMock = vi.fn((url) => {
    const u = String(url)
    if (u.includes('/api/auth/me/access')) return Promise.resolve(jsonResponse(college118Access))
    if (u.includes('/api/v1/library/me/attendance')) {
      return Promise.resolve(jsonResponse({
        success: false,
        message: 'No active staff profile is mapped to your user account in this college. Contact your college administrator.',
      }, 403))
    }
    return Promise.resolve(jsonResponse({ success: false, message: 'No active staff profile is mapped to your user account in this college.' }, 403))
  })
  vi.stubGlobal('fetch', fetchMock)

  render(
    <AcademicProvider>
      <LibrarianDailyAttendance />
    </AcademicProvider>,
  )

  expect(await screen.findByText(/no active staff profile is mapped to your user account in this college/i)).toBeTruthy()
  const checkInBtn = screen.getByRole('button', { name: /record check-in/i })
  expect(checkInBtn.disabled).toBe(true)
})
