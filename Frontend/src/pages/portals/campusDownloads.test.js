import test from 'node:test'
import assert from 'node:assert/strict'
import { eventCalendar, mentoringCsv } from './campusDownloads.js'
import { facultyNavigation, facultySidebarKeys } from '../../components/portals/portalNavigation.js'
import { facultyRoutes } from '../../features/faculty/routeConfig.js'
import { canViewScreen } from '../../auth/screenPermissions.js'
test('meeting and campus event URLs remain inside the existing faculty workspace', () => {
  for (const screen of ['meetings', 'events', 'placements']) {
    assert.ok(facultyRoutes.some(route => route.screen === screen))
    assert.equal(canViewScreen(`/faculty-portal/${screen}`, 'faculty', {}), true)
    assert.equal(canViewScreen(`/faculty-portal/${screen}`, 'student', {}), false)
  }
  for (const key of ['meetings', 'placements']) {
    assert.ok(facultySidebarKeys.has(key), `${key} must be visible in the teaching sidebar`)
    assert.ok(facultyNavigation.some(([screen]) => screen === key))
  }
  assert.equal(facultyNavigation.filter(([key]) => ['meetings', 'events'].includes(key)).length, 1)
})
test('faculty sidebar keeps its established module set', () => {
  const establishedModules = ['dashboard', 'students', 'subjects', 'syllabus', 'attendance', 'my-attendance', 'assignments', 'marks', 'timetable', 'library', 'announcements', 'materials', 'leave', 'meetings', 'placements']
  assert.deepEqual([...facultySidebarKeys].sort(), [...establishedModules].sort())
  for (const key of establishedModules) assert.ok(facultyNavigation.some(([screen]) => screen === key))
  assert.ok(facultyRoutes.some(route => route.screen === 'events'), 'Events remains available through the existing Meetings & Events workflow')
})
test('calendar download preserves local event time and escapes text', () => {
  const text = eventCalendar({id:'e1', date:'2026-11-02',time:'03:30 PM', title:'Meeting, review',venue:'Hall',description:'Task; one'})
  assert.match(text, /DTSTART;TZID=Asia\/Kolkata:20261102T153000/)
  assert.ok(text.includes('SUMMARY:Meeting\\, review'))
  assert.ok(text.endsWith('END:VCALENDAR'))
})
test('mentoring CSV exports saved status and escapes spreadsheet formulas', () => {
  const csv = mentoringCsv([{id:'1',roll:'R1',name:'=bad',branch:'CSE',cgpa:'8'}], {'1':{status:'Resume review',note:'Needs practice'}})
  assert.ok(csv.includes('"\'=bad"'))
  assert.ok(csv.includes('Resume review'))
  assert.ok(csv.includes('Needs practice'))
})

test('calendar export accepts the backend 24-hour meeting time format', () => {
  const calendar = eventCalendar({ id: 9, title: 'Review', date: '2026-12-04', time: '14:30', venue: 'Room 1' })
  assert.match(calendar, /DTSTART;TZID=Asia\/Kolkata:20261204T143000/)
})
