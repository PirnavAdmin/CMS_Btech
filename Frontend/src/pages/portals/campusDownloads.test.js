import test from 'node:test'
import assert from 'node:assert/strict'
import { eventCalendar } from './campusDownloads.js'
import { facultyNavigation, facultySidebarKeys } from '../../components/portals/portalNavigation.js'
import { facultyRoutes } from '../../features/faculty/routeConfig.js'
import { canViewScreen } from '../../auth/screenPermissions.js'
test('meeting and campus event URLs remain inside the existing faculty workspace', () => {
  for (const screen of ['meetings', 'events']) {
    assert.ok(facultyRoutes.some(route => route.screen === screen))
    assert.equal(canViewScreen(`/faculty-portal/${screen}`, 'faculty', {}), true)
    assert.equal(canViewScreen(`/faculty-portal/${screen}`, 'student', {}), false)
  }
  for (const key of ['meetings']) {
    assert.ok(facultySidebarKeys.has(key), `${key} must be visible in the teaching sidebar`)
    assert.ok(facultyNavigation.some(([screen]) => screen === key))
  }
  assert.equal(facultyNavigation.filter(([key]) => ['meetings', 'events'].includes(key)).length, 1)
})
test('faculty sidebar keeps its established module set', () => {
  const establishedModules = ['dashboard', 'students', 'subjects', 'syllabus', 'attendance', 'my-attendance', 'assignments', 'marks', 'timetable', 'library', 'announcements', 'materials', 'leave', 'payslips', 'meetings', 'exams']
  assert.deepEqual([...facultySidebarKeys].sort(), [...establishedModules].sort())
  for (const key of establishedModules) assert.ok(facultyNavigation.some(([screen]) => screen === key))
  assert.ok(facultyRoutes.some(route => route.screen === 'events'), 'Events remains available through the existing Meetings & Events workflow')
})
test('faculty Exams is visible in the teaching sidebar and opens the existing live exams route', () => {
  assert.ok(facultySidebarKeys.has('exams'))
  assert.deepEqual(facultyNavigation.find(([screen]) => screen === 'exams'), ['exams', 'Exams'])
  const visibleFacultyScreens = facultyNavigation.filter(([screen]) => facultySidebarKeys.has(screen)).map(([screen]) => screen)
  const examPosition = visibleFacultyScreens.indexOf('exams')
  assert.ok(examPosition >= Math.floor(visibleFacultyScreens.length / 3) && examPosition <= Math.ceil(visibleFacultyScreens.length * 2 / 3), 'Exams should sit near the middle of the sidebar')
  assert.ok(facultyRoutes.some(route => route.path === '/faculty-portal/exams' && route.screen === 'exams'))
  assert.equal(canViewScreen('/faculty-portal/exams', 'faculty', { examinations: { view: true } }), true)
  assert.equal(canViewScreen('/faculty-portal/exams', 'student', { examinations: { view: true } }), false)
})
test('payslips has one faculty route and is available as a faculty self-service screen', () => {
  assert.equal(facultyNavigation.filter(([key]) => key === 'payslips').length, 1)
  assert.deepEqual(facultyNavigation.find(([key]) => key === 'payslips'), ['payslips', 'My Payslips'])
  assert.ok(facultyRoutes.some(route => route.path === '/faculty-portal/payslips' && route.screen === 'payslips'))
  assert.equal(canViewScreen('/faculty-portal/payslips', 'faculty', {}), true)
  assert.equal(canViewScreen('/faculty-portal/payslips', 'faculty', { faculty_payroll: { view: true } }), true)
  assert.equal(canViewScreen('/faculty-portal/payslips', 'student', { faculty_payroll: { view: true } }), false)
})
test('calendar download preserves local event time and escapes text', () => {
  const text = eventCalendar({id:'e1', date:'2026-11-02',time:'03:30 PM', title:'Meeting, review',venue:'Hall',description:'Task; one'})
  assert.match(text, /DTSTART;TZID=Asia\/Kolkata:20261102T153000/)
  assert.ok(text.includes('SUMMARY:Meeting\\, review'))
  assert.ok(text.endsWith('END:VCALENDAR'))
})
test('calendar export accepts the backend 24-hour meeting time format', () => {
  const calendar = eventCalendar({ id: 9, title: 'Review', date: '2026-12-04', time: '14:30', venue: 'Room 1' })
  assert.match(calendar, /DTSTART;TZID=Asia\/Kolkata:20261204T143000/)
})
