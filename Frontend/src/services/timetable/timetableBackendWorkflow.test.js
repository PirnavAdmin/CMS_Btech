import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { matchesScope, same } from '../../utils/timetableUtils.js'
import { planningErrors, subjectRequirements, entryPlanningErrors, roomOptions, suitableRoom } from '../../utils/timetablePlanner.js'
import { academicLevel, scopeSections } from './timetableDomain.js'
import { scopeTimetableData } from './timetableCollegeScope.js'
import { periodSessions } from '../../utils/timetablePeriods.js'
import { expandSubjectMappings } from '../../utils/subjectApiData.js'
const code = readFileSync(new URL('./timetableBackendWorkflow.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '').replaceAll('export ', '')
const timetableServiceCode = readFileSync(new URL('../timetableService.js', import.meta.url), 'utf8')
const normalizer = timetableServiceCode.slice(timetableServiceCode.indexOf('export const normalizeTimetableMasterRows'), timetableServiceCode.indexOf('export const timetableCapabilities')).replace('export const ', 'const ')
const scope = { academicYearId: '1', departmentId: '2', courseId: '3', branchId: '4', level: '1', semesterId: '5', sectionId: '6' }
const sources = { years: [{ id: '1', collegeId: 1 }], departments: [{ id: '2', collegeId: 1 }], courses: [{ id: '3', departmentId: '2' }], branches: [{ id: '4', courseId: '3', departmentId: '2', name: 'CSE' }], semesters: [{ id: '5', academicYearId: '1', semesterNumber: 1 }], sections: [{ ...scope, id: '6', room: 'A', name: 'A' }], subjects: [], faculty: [], allocations: [] }
const config = { calendar: { startDate: '2026-10-06', endDate: '2027-02-01', workingDays: ['MONDAY'], reviewed: true, holidays: [] }, periods: [{ id: '1', startTime: '09:00', endTime: '10:00' }], rooms: ['text:a'], requirements: {} }
function fixture(fail = false, multi = false) {
  const fixtureSources = multi ? { ...sources, sections: [...sources.sections, { ...sources.sections[0], id: '7', sectionId: '7', name: 'B' }] } : sources
  const calls = [], tables = [{ ...scope, id: '10', publicationStatus: 'published', revision: 1, planning: config, entries: [] }]
  const service = { getSources: async () => fixtureSources, list: async () => tables, detail: async id => tables.find(row => same(row.id, id)), setup: async (scope, name, planning, { tableId } = {}) => { if (tableId) { calls.push('resume'); const draft = tables.find(row => same(row.id, tableId)); draft.planning = planning; return draft }; calls.push('create'); const table = { ...scope, id: String(10 + tables.length), name, planning, publicationStatus: 'draft', revision: 1, entries: [] }; tables.push(table); return table }, generateBatch: async (drafts) => { if (fail) throw new Error('Actual backend 500'); calls.push('generate'); return drafts }, validate: async () => ({ valid: true, warnings: [] }), publish: async id => { calls.push(`publish:${id}`); tables.find(row => same(row.id, id)).publicationStatus = 'published' } }
  const context = vm.createContext({ selectedCollegeId: () => 1, scopeTimetableData, service, departmentApi: { getAll: async () => sources.departments }, subjectApi: { list: async () => [] }, backendEntries: () => [], academicLevel, scopeSections, matchesScope, same, planningErrors, subjectRequirements, entryPlanningErrors, roomOptions, suitableRoom, periodSessions, expandSubjectMappings, getUserRole: () => 'admin' })
  vm.runInContext(`${normalizer}\n${code}\nthis.workflow = backendWorkflow`, context)
  return { ...context, calls, tables }
}
test('new timetable period preserves published records for the same semester', async () => {
  const { workflow, tables, calls } = fixture()
  const history = JSON.stringify(tables[0])
  await workflow.generate({ scope, selected: ['6'], config, expected: [] })
  assert.equal(tables.length, 2)
  assert.equal(JSON.stringify(tables[0]), history)
  assert.deepEqual(calls, ['create', 'generate'])
  await workflow.publish([tables[1]])
  assert.equal(JSON.stringify(tables[0]), history)
  assert.equal(tables[1].publicationStatus, 'published')
})
test('backend failure remains a failure with no mock fallback or history changes', async () => {
  const { workflow, tables } = fixture(true)
  const history = JSON.stringify(tables[0])
  await assert.rejects(workflow.generate({ scope, selected: ['6'], config, expected: [] }), /Actual backend 500/)
  assert.equal(JSON.stringify(tables[0]), history)
})
test('generation retry reuses an empty draft left by a failed setup', async () => {
  const { workflow, tables, calls } = fixture()
  tables.push({ ...scope, id: '11', name: 'Existing draft', publicationStatus: 'draft', revision: 1, planning: config, entries: [] })
  const result = await workflow.generate({ scope, selected: ['6'], config, expected: [] })
  assert.equal(tables.length, 2)
  assert.equal(result[0].id, '11')
  assert.deepEqual(calls, ['resume', 'generate'])
})
test('published mutation and destructive reopen are rejected', async () => {
  const { workflow, tables } = fixture()
  await assert.rejects(workflow.saveEntry(tables[0], {}), /history cannot be edited/)
  assert.throws(() => workflow.reopen(tables[0]), /changes the published record in place/)
})
test('context changed after selection blocks backend generation', async () => {
  const { workflow, calls } = fixture()
  await assert.rejects(workflow.generate({ scope: { ...scope, academicYearId: '99' }, selected: ['6'], config, expected: [] }), /valid active sections/)
  assert.deepEqual(calls, [])
})

test('publication resumes remaining drafts without modifying already published batch history', async () => {
  const { workflow, tables, calls } = fixture()
  const published = JSON.stringify(tables[0])
  tables.push({ ...tables[0], id:'12', publicationStatus:'draft', entries:[] })
  await workflow.publish(tables)
  assert.deepEqual(calls, ['publish:12'])
  assert.equal(JSON.stringify(tables[0]), published)
  assert.equal(tables[1].publicationStatus,'published')
  await assert.rejects(workflow.publish(tables), /No draft/)
})

test('publication can retry the same draft after the backend lock row is repaired', async () => {
  const { workflow, tables, service, calls } = fixture()
  const draft = { ...tables[0], id: '12', publicationStatus: 'draft', entries: [] }
  tables.push(draft)
  const publish = service.publish
  service.publish = async () => { throw new Error('Timetable generation lock is missing.') }

  await assert.rejects(workflow.publish([draft]), /Timetable generation lock is missing/)
  assert.equal(draft.publicationStatus, 'draft')
  assert.deepEqual(calls, [])

  service.publish = publish
  await workflow.publish([draft])
  assert.equal(draft.publicationStatus, 'published')
  assert.deepEqual(calls, ['publish:12'])
})

test('two selected sections are prepared before one batch generation call', async () => {
  const { workflow, calls, tables } = fixture(false, true)
  const result = await workflow.generate({ scope, selected: ['6', '7'], config, expected: [] })
  assert.deepEqual(calls, ['create', 'create', 'generate'])
  assert.equal(result.length, 2)
  assert.equal(tables.length, 3)
  assert.notEqual(result[0].id, result[1].id)
})
test('failed multi-section generation leaves reusable drafts rather than showing partial success', async () => {
  const { workflow, calls, tables } = fixture(true, true)
  await assert.rejects(workflow.generate({ scope, selected: ['6', '7'], config, expected: [] }), /Actual backend 500/)
  assert.deepEqual(calls, ['create', 'create'])
  assert.equal(tables.length, 3)
  assert(tables.slice(1).every(table => table.publicationStatus === 'draft' && !table.entries.length))
})
