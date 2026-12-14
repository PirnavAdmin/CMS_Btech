// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import SyllabusManagement from './SyllabusManagement.jsx'
import { serializeSubjectContent } from './subjectSyllabusContent.js'

const mocks = vi.hoisted(() => ({
  academic: {},
  permissions: new Set(),
  list: vi.fn(),
  get: vi.fn(),
  subjects: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
  upload: vi.fn(),
  publish: vi.fn(),
  versions: vi.fn(),
}))

vi.mock('../../layouts/DashboardLayout.jsx', () => ({ default: ({ children }) => children }))
vi.mock('../../context/AcademicContext.jsx', () => ({ useAcademic: () => mocks.academic }))
vi.mock('../../auth/ScreenAccess.jsx', () => ({ useScreenAccess: () => ({ canAction: (_, action) => mocks.permissions.has(action) }) }))
vi.mock('../../api/apiEndpoints.js', () => ({ subjectApi: { list: mocks.subjects } }))
vi.mock('../../services/syllabusApi.js', () => ({ syllabusApi: { list: mocks.list, get: mocks.get, create: mocks.create, update: mocks.update, uploadDocument: mocks.upload, publish: mocks.publish, versions: mocks.versions } }))
vi.mock('../../utils/toast.js', () => ({ showSuccess: vi.fn(), showError: vi.fn() }))

const combinations = [
  { program: 'B.Tech', courseId: 1, departmentId: 10, branchId: 101, count: 8 },
  { program: 'B.Tech', courseId: 1, departmentId: 10, branchId: 102, count: 8 },
  { program: 'B.Tech', courseId: 2, departmentId: 20, branchId: 201, count: 8 },
  { program: 'Degree', courseId: 3, departmentId: 30, branchId: 301, count: 6 },
]
const firstSemester = branchId => branchId * 10 + 1
const subject = { id: 91, subjectName: 'Algorithms', subjectCode: 'ALG', branchId: 101, semesterId: firstSemester(101), credits: 3 }
const nextSubject = { ...subject, id: 92, subjectName: 'Data Structures', subjectCode: 'DS', semesterId: firstSemester(101) + 1 }
const syllabus = { regulationId: 'R20', subjectId: 91, syllabusId: 800, academicYearId: 50, effectiveAcademicYearId: 50, courseId: 1, departmentId: 10, branchId: 101, semesterId: firstSemester(101), title: 'Existing syllabus', category: 'Subject-wise Syllabus', version: '1.0', status: 'Published', documents: [] }
const renderUnfilteredPage = () => render(<MemoryRouter><SyllabusManagement /></MemoryRouter>)
const select = (label, id) => fireEvent.change(within(screen.getByRole('form', { name: 'Filter and manage syllabus' })).getByRole('combobox', { name: label, exact: true }), { target: { value: String(id) } })
const apply = () => fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }))
const renderPage = () => {
  renderUnfilteredPage()
  select('Course', 'B.Tech')
  select('Academic Year', 50)
  select('Department', 10)
  select('Branch', 101)
  select('Semester', firstSemester(101))
  apply()
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.permissions = new Set(['create', 'edit', 'export'])
  mocks.academic = {
    selectedCollegeId: '7',
    selectedAcademicYearId: '50',
    academicYears: [{ id: 50, name: '2026–27' }, { id: 51, name: '2027–28' }],
    activeCourses: [
      { id: 1, name: 'B.Tech Computing' },
      { id: 2, name: 'B.Tech Electrical' },
      { id: 3, name: 'Bachelor of Science' },
    ],
    activeDepartments: [{ id: 10, name: 'Computing' }, { id: 20, name: 'Electrical' }, { id: 30, name: 'Science' }],
    activeBranches: combinations.map(({ branchId, courseId, departmentId }) => ({ id: branchId, name: 'Branch ' + branchId, courseId, departmentId })),
    activeSemesters: combinations.flatMap(({ branchId, courseId, departmentId, count }) =>
      Array.from({ length: branchId === 301 ? count - 1 : count }, (_, i) => ({ id: firstSemester(branchId) + i, semesterNumber: i + 1, academicYearId: 50, branchId, courseId, departmentId, regulationId: 'R20' })),
    ),
  }
  mocks.list.mockImplementation(async params => !params.branchId || String(params.branchId) === '101' ? [syllabus] : [])
  mocks.get.mockResolvedValue(syllabus)
  mocks.subjects.mockResolvedValue([subject, nextSubject])
  mocks.upload.mockReturnValue({ promise: Promise.resolve({ documentId: 900 }), cancel: vi.fn() })
})

afterEach(cleanup)

describe('syllabus filters and subject workspace', () => {
  test('starts with all filters set to All and requires a complete context before applying', () => {
    renderUnfilteredPage()
    const form = screen.getByRole('form', { name: 'Filter and manage syllabus' })
    for (const [label, option] of [
      ['Course', 'All courses'],
      ['Academic Year', 'All academic years'],
      ['Department', 'All departments'],
      ['Branch', 'All branches'],
      ['Semester', 'All semesters'],
    ]) {
      const field = within(form).getByRole('combobox', { name: label, exact: true })
      expect(field.value).toBe('')
      expect(within(field).getByRole('option', { name: option }).selected).toBe(true)
    }
    expect(within(form).getByRole('button', { name: 'Apply Filters' }).disabled).toBe(true)
  })

  test('downloads the subject syllabus template with export access', async () => {
    const createUrl = vi.fn().mockReturnValue('blob:syllabus-template')
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createUrl
      static revokeObjectURL() {}
    })
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      expect(this.download).toBe('subject-syllabus-template.txt')
    })
    try {
      renderPage()
      await screen.findByRole('table')
      fireEvent.click(screen.getByRole('button', { name: 'Syllabus Templates' }))
      expect(createUrl).toHaveBeenCalledWith(expect.objectContaining({ type: 'text/plain;charset=utf-8' }))
      expect(download).toHaveBeenCalledOnce()
      await new Promise(resolve => setTimeout(resolve, 0))
    } finally {
      vi.unstubAllGlobals()
      download.mockRestore()
    }
  })

  test.each(combinations)('applies $program branch $branchId with $count semester options', async ({ program, courseId, departmentId, branchId, count }) => {
    renderPage()
    await screen.findByRole('table')
    const requestCount = mocks.list.mock.calls.length
    select('Course', program)
    select('Department', departmentId)
    select('Branch', branchId)
    const semester = screen.getByRole('combobox', { name: 'Semester' })
    expect(within(semester).getAllByRole('option')).toHaveLength(count + 1)
    if (branchId === 301) expect(within(semester).getByRole('option', { name: /Semester 6.*not configured/ }).disabled).toBe(true)
    select('Semester', firstSemester(branchId))
    expect(screen.queryByRole('combobox', { name: 'Regulation' })).toBeNull()
    expect(mocks.list).toHaveBeenCalledTimes(requestCount)
    apply()
    await waitFor(() => expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({
      collegeId: '7', courseId: String(courseId), departmentId: String(departmentId), branchId: String(branchId), semesterId: String(firstSemester(branchId)),
    })))
    await waitFor(() => expect(mocks.subjects).toHaveBeenLastCalledWith(expect.objectContaining({ branchId: String(branchId), semesterId: String(firstSemester(branchId)) })))
  })

  test('only replaces applied subjects after Apply and clears stale rows while loading', async () => {
    let finish
    mocks.subjects.mockImplementation(async params => params.branchId === '102' ? new Promise(resolve => { finish = resolve }) : [subject])
    renderPage()
    await screen.findByRole('table')
    select('Branch', 102)
    expect(screen.getByRole('combobox', { name: 'Semester' }).value).toBe('')
    expect(screen.getByRole('button', { name: 'Apply Filters' }).disabled).toBe(true)
    expect(screen.getByText('Algorithms')).toBeTruthy()
    select('Semester', firstSemester(102))
    apply()
    expect(screen.queryByText('Algorithms')).toBeNull()
    await waitFor(() => expect(finish).toBeTypeOf('function'))
    finish([])
    expect(await screen.findByText(/No subjects are mapped/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Course' }).value).toBe('')
    expect(screen.getByRole('combobox', { name: 'Academic Year' }).value).toBe('')
  })

  test('uses scoped real rows, exact column order, and permission-based actions', async () => {
    mocks.permissions.clear()
    renderPage()
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('columnheader').slice(1).map(th => th.textContent)).toEqual([
      'S.No', 'Subject Code', 'Subject Name', 'Credits', 'Syllabus Status', 'Syllabus Document', 'Actions',
    ])
    expect(within(table).getByText('Published')).toBeTruthy()
    expect(within(table).getByRole('button', { name: 'Create/Edit Syllabus' }).disabled).toBe(true)
    expect(within(table).getByRole('button', { name: 'Upload Syllabus' }).disabled).toBe(true)
    expect(screen.queryByLabelText('Semester cards')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Syllabus Documents (0)' }))
    expect(screen.getByText('No syllabus files yet')).toBeTruthy()
  })

  test('edits an existing subject syllabus and uploads separately without editing it', async () => {
    mocks.update.mockResolvedValue({})
    renderPage()
    const table = await screen.findByRole('table')
    fireEvent.click(within(table).getByRole('button', { name: 'Create/Edit Syllabus' }))
    const draft = await screen.findByRole('dialog', { name: 'Edit syllabus details' })
    expect(mocks.get).toHaveBeenCalledWith(800, { collegeId: '7' })
    await within(draft).findByRole('option', { name: /Algorithms/ })
    expect(within(draft).getByRole('textbox', { name: 'Subject Code' }).readOnly).toBe(true)
    fireEvent.click(within(draft).getByRole('button', { name: 'Add Unit' }))
    fireEvent.change(within(draft).getByRole('textbox', { name: 'Unit Title' }), { target: { value: 'Trees and graphs' } })
    fireEvent.click(within(draft).getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith('800', expect.objectContaining({ subjectId: 91, description: expect.stringContaining('Trees and graphs') })))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    mocks.update.mockClear()
    fireEvent.click(within(await screen.findByRole('table')).getByRole('button', { name: 'Upload Syllabus' }))
    const upload = await screen.findByRole('dialog', { name: 'Upload Syllabus' })
    fireEvent.change(within(upload).getByLabelText('Choose syllabus documents'), { target: { files: [new File(['test'], 'lecture.pdf', { type: 'application/pdf' })] } })
    fireEvent.click(within(upload).getByRole('button', { name: 'Upload Syllabus', exact: true }))
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledWith('800', expect.objectContaining({ name: 'lecture.pdf' }), expect.any(Function), undefined, '7'))
    expect(mocks.update).not.toHaveBeenCalled()
    await waitFor(() => expect(mocks.list.mock.calls.filter(([params]) => !params.semesterId).length).toBeGreaterThan(1))
  })

  test('allows publishing an uploaded PDF without structured syllabus content', async () => {
    mocks.list.mockResolvedValue([{
      ...syllabus, status: 'Draft', description: 'Syllabus document notes',
      documents: [{ documentId: 900, fileName: 'syllabus.pdf' }],
    }])
    renderPage()
    const table = await screen.findByRole('table')
    expect(within(table).getByText('Draft')).toBeTruthy()
    fireEvent.click(within(table).getByRole('checkbox', { name: 'Select Algorithms' }))
    expect(screen.getByRole('button', { name: 'Publish Selected' }).disabled).toBe(false)
    const trigger = within(table).getByRole('button', { name: 'More actions for Algorithms' })
    fireEvent.click(trigger)
    const menu = screen.getByRole('menu', { name: 'Syllabus actions for Algorithms' })
    expect(table.contains(menu)).toBe(false)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    fireEvent.click(trigger)
    fireEvent.pointerDown(table)
    expect(screen.queryByRole('menu')).toBeNull()

    const openPublish = () => {
      fireEvent.click(trigger)
      fireEvent.click(screen.getByRole('menuitem', { name: 'Publish Syllabus' }))
      return screen.getByRole('alertdialog', { name: 'Publish this syllabus?' })
    }
    const confirmation = openPublish()
    expect(within(confirmation).getByText('Existing syllabus')).toBeTruthy()
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Cancel' }))
    expect(mocks.publish).not.toHaveBeenCalled()
    fireEvent.click(within(openPublish()).getByRole('button', { name: 'Publish syllabus' }))
    await waitFor(() => expect(mocks.publish).toHaveBeenCalledWith(800, { collegeId: '7' }))
  })

  test('lists the included files in the batch download dialog', async () => {
    mocks.list.mockResolvedValue([{ ...syllabus, documents: [{ documentId: 900, fileName: 'syllabus.pdf', fileSize: 2048 }] }])
    renderPage()
    const table = await screen.findByRole('table')
    fireEvent.click(within(table).getByRole('checkbox', { name: 'Select Algorithms' }))
    fireEvent.click(screen.getByRole('button', { name: 'Download All' }))
    const dialog = screen.getByRole('dialog', { name: 'Download All' })
    expect(within(dialog).getByText('1 subject · 1 document')).toBeTruthy()
    expect(within(dialog).getByText('syllabus.pdf')).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Download All' }).disabled).toBe(true)
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Download All' })).toBeNull()
  })

  test('shows recorded revision actions, snapshot status, and revision notes in order', async () => {
    const createdAt = '2026-12-11T10:00:00Z'
    mocks.versions.mockResolvedValue([
      { id: 9, version: '1.0', action: 'Created', createdAt, revision: { title: 'Algorithms syllabus', status: 'Draft' } },
      { id: 10, version: '1.0', action: 'Published', createdAt, revisionNotes: 'Updated the sorting unit.', revision: { title: 'Algorithms syllabus', status: 'Published' } },
    ])
    renderPage()
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: 'History & Versions' }))
    const history = screen.getByRole('region', { name: 'Version history' })
    await within(history).findByText('Updated the sorting unit.')
    const [first, second] = within(history).getAllByRole('listitem')
    expect(within(first).getByText('Published')).toBeTruthy()
    expect(within(second).getByText('Draft')).toBeTruthy()
    expect(within(second).getByText('Created')).toBeTruthy()
    expect(within(history).queryByText('Pending')).toBeNull()
    expect(mocks.versions).toHaveBeenCalledWith(800, { collegeId: '7' })
  })

  test('renders the selected syllabus as structured content with its downloadable files', async () => {
    mocks.get.mockResolvedValue({
      ...syllabus,
      description: serializeSubjectContent({
        description: 'Study fundamental algorithms.',
        units: [{ title: 'Sorting', topics: 'Stable sorts' }],
        outcomes: [{ code: 'CO1', description: 'Compare sorting methods' }],
      }),
      documents: [{ documentId: 900, fileName: 'algorithms.pdf', fileSize: 2048 }],
    })
    renderPage()
    const table = await screen.findByRole('table')
    fireEvent.click(within(table).getByRole('button', { name: 'View syllabus for Algorithms' }))
    const preview = screen.getByRole('dialog', { name: 'View Syllabus' })
    expect(await within(preview).findByText('Study fundamental algorithms.')).toBeTruthy()
    expect(within(preview).getByText('Sorting')).toBeTruthy()
    expect(within(preview).getByText('Compare sorting methods')).toBeTruthy()
    expect(within(preview).getByRole('button', { name: 'Download algorithms.pdf' })).toBeTruthy()
    expect(within(preview).queryByText('Subject syllabus content')).toBeNull()
  })

  test('keeps the editor open when publish confirmation is cancelled', async () => {
    const draft = { ...syllabus, status: 'Draft', documents: [{ documentId: 900, fileName: 'syllabus.pdf' }] }
    mocks.list.mockResolvedValue([draft])
    mocks.get.mockResolvedValue(draft)
    renderPage()
    const table = await screen.findByRole('table')
    fireEvent.click(within(table).getByRole('button', { name: 'Create/Edit Syllabus' }))
    const editor = await screen.findByRole('dialog', { name: 'Edit syllabus details' })
    const publish = within(editor).getByRole('button', { name: 'Publish Syllabus' })
    fireEvent.click(publish)
    const confirmation = screen.getByRole('alertdialog', { name: 'Publish this syllabus?' })
    fireEvent.keyDown(confirmation, { key: 'Escape' })
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Edit syllabus details' })).toBe(editor)
    expect(mocks.update).not.toHaveBeenCalled()
    expect(mocks.publish).not.toHaveBeenCalled()

    fireEvent.click(publish)
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Publish syllabus' }))
    await waitFor(() => expect(mocks.publish).toHaveBeenCalledWith('800', { collegeId: '7' }))
  })

  test('requires explicit mapping confirmation for multiple files in a batch', async () => {
    mocks.create.mockResolvedValue({ syllabusId: 901 })
    mocks.list.mockResolvedValue([])
    renderPage()
    const table = await screen.findByRole('table')
    fireEvent.click(within(table).getByRole('checkbox', { name: 'Select all subjects' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bulk Upload', exact: true }))
    const batch = screen.getByRole('dialog', { name: 'Upload Syllabus (Batch)' })
    fireEvent.change(within(batch).getByLabelText('Document for ALG'), { target: { files: ['notes.pdf', 'examples.pdf'].map(name => new File(['test'], name, { type: 'application/pdf' })) } })
    expect(within(batch).getByText('1 subject · 2 documents')).toBeTruthy()
    expect(within(batch).getByText('notes.pdf')).toBeTruthy()
    const submit = within(batch).getByRole('button', { name: 'Upload Syllabus (Batch)' })
    expect(submit.disabled).toBe(true)
    fireEvent.click(within(batch).getByRole('checkbox', { name: /confirm each file/i }))
    fireEvent.click(submit)
    await within(batch).findByText('Completed')
    expect(mocks.create).toHaveBeenCalledTimes(1)
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ subjectId: 91, semesterId: firstSemester(101), description: 'Syllabus document notes' }))
    expect(mocks.upload).toHaveBeenCalledTimes(2)
  })


  test('counts academic-year mappings and documents without counting duplicate versions', async () => {
    const firstMapping = { courseId: 1, branchId: 101, academicYearId: 50, semesterId: firstSemester(101), status: 1 }
    const otherMapping = { ...firstMapping, branchId: 102, semesterId: firstSemester(102) }
    mocks.subjects.mockResolvedValue([{ ...subject, mappings: [firstMapping, firstMapping, otherMapping, { ...otherMapping, academicYearId: 51 }, { ...otherMapping, semesterId: 1022, status: 0 }] }, nextSubject])
    mocks.list.mockImplementation(async params => params.semesterId ? [syllabus] : [
      { ...syllabus, documents: [{ documentId: 810, fileName: 'first.pdf' }] },
      { ...syllabus, syllabusId: 811, documents: [{ documentId: 810, fileName: 'first.pdf' }] },
      { ...syllabus, syllabusId: 812, branchId: 102, semesterId: firstSemester(102), description: 'Syllabus document notes', documents: [{ documentId: 813 }] },
      { ...syllabus, syllabusId: 814, academicYearId: 51, documents: [{ documentId: 815 }] },
    ])
    renderPage()
    const summary = await screen.findByRole('region', { name: 'Academic year syllabus summary' })
    const count = label => within(summary).getByText(label, { exact: true }).nextElementSibling.textContent
    await waitFor(() => expect(count('Syllabus Created')).toBe('1'))
    expect(count('Programs')).toBe('3')
    expect(count('Departments')).toBe('3')
    expect(count('Branches / Groups')).toBe('4')
    expect(count('Semesters')).toBe('29')
    expect(count('Subjects')).toBe('3')
    expect(count('Uploaded Documents')).toBe('2')
    expect(count('Pending')).toBe('2')
    expect(mocks.subjects).toHaveBeenCalledWith({ collegeId: '7', academicYearId: '50' })
    expect(mocks.list).toHaveBeenCalledWith({ collegeId: '7', academicYearId: '50' })
    fireEvent.click(screen.getByRole('button', { name: 'Common Syllabus' }))
    const common = screen.getByRole('dialog', { name: 'Common Syllabus' })
    expect(within(common).getByText('1 subject · 2 mappings')).toBeTruthy()
    expect(within(common).getByText(/Branch 102/)).toBeTruthy()
    expect(within(common).getAllByRole('button', { name: 'Open mapping' })).toHaveLength(2)
    fireEvent.change(within(common).getByRole('searchbox'), { target: { value: 'unmatched' } })
    expect(within(common).getByText('No matching subjects')).toBeTruthy()
    fireEvent.change(within(common).getByRole('searchbox'), { target: { value: 'ALG' } })
    expect(within(common).getAllByRole('button', { name: 'Open mapping' })).toHaveLength(2)
  })

  test('explains the common syllabus empty state for the selected academic year', async () => {
    renderUnfilteredPage()
    const button = await screen.findByRole('button', { name: 'Common Syllabus' })
    await waitFor(() => expect(button.disabled).toBe(false))
    fireEvent.click(button)
    const common = screen.getByRole('dialog', { name: 'Common Syllabus' })
    expect(await within(common).findByText('No common subject mappings')).toBeTruthy()
    expect(within(common).getByText('Academic year 2026–27')).toBeTruthy()
  })

  test('marks failed overview counts unavailable while scoped syllabus rows remain usable', async () => {
    mocks.list.mockImplementation(async params => {
      if (!params.semesterId) throw new Error('Year summary unavailable.')
      return [syllabus]
    })
    renderPage()
    expect(await screen.findByText('Year summary unavailable.')).toBeTruthy()
    const summary = screen.getByRole('region', { name: 'Academic year syllabus summary' })
    const count = label => within(summary).getByText(label, { exact: true }).nextElementSibling
    expect(count('Syllabus Created').getAttribute('aria-label')).toBe('Unavailable')
    expect(count('Uploaded Documents').getAttribute('aria-label')).toBe('Unavailable')
    expect(within(await screen.findByRole('table')).getByText('Published')).toBeTruthy()
  })

  test('shows permission errors and disables writes when syllabus records cannot be loaded', async () => {
    mocks.list.mockRejectedValue(Object.assign(new Error('Access denied for this college.'), { status: 403 }))
    renderPage()
    await within(screen.getByRole('region', { name: 'Semester subject workspace' })).findByText('Access denied for this college.', { exact: false })
    const table = await screen.findByRole('table')
    expect(within(table).getByRole('button', { name: 'Create/Edit Syllabus' }).disabled).toBe(true)
    expect(within(table).getByRole('button', { name: 'Upload Syllabus' }).disabled).toBe(true)
  })
})
