import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { FiArchive, FiChevronDown, FiDownload, FiEdit2, FiFileText, FiFilter, FiPlus, FiRefreshCw, FiSearch, FiSend, FiTrash2, FiX } from 'react-icons/fi'
import { PortalDialog, Status } from '../../components/portals/PortalUI.jsx'
import { TableActionButton, TableActionsGroup } from '../../components/TableActionButton.jsx'
import { useLiveFacultyService } from './services/liveFacultyService.js'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import './assignments.css'

const TYPES = ['Individual', 'Group', 'Theory', 'Practical', 'Programming', 'Lab Work', 'Mini Project', 'Case Study']
const SUBMISSION_STATES = ['Submitted', 'Pending', 'Late', 'Not Submitted']
const GRADES = ['A+', 'A', 'B+', 'B', 'C', 'F']
const DEFAULT_GRADING = { 'A+': 90, A: 80, 'B+': 70, B: 60, C: 50 }
const defaultStatus = () => ({ status: 'Pending', submittedAt: '', files: [], marks: '', grade: '', gradeOverride: false, feedback: '', evaluatedAt: '', attempts: [] })
function gradeFor(marks, maxMarks, criteria = DEFAULT_GRADING) {
  const percent = maxMarks ? Number(marks) / Number(maxMarks) * 100 : 0
  return Object.keys(DEFAULT_GRADING).find(grade => percent >= criteria[grade]) || 'F'
}

function normalizeAssignment(row) {
  const id = String(row.id)
  const studentIds = (row.studentIds || []).map(String)
  const files = items => (items || []).map(file => ({ ...file, id: String(file.id), assignmentId: id }))
  return {
    ...row, id, allocationId: String(row.allocationId), studentIds,
    description: row.description || '', instructions: row.instructions || '',
    referenceFiles: files(row.referenceFiles),
    submissions: Object.fromEntries(studentIds.map(studentId => {
      const saved = row.submissions?.[studentId]
      return [studentId, { ...defaultStatus(), ...saved, marks: saved?.marks ?? '',
        grade: saved?.grade || '', feedback: saved?.feedback || '',
        submittedAt: saved?.submittedAt?.slice(0, 16) || '', files: files(saved?.files) }]
    })),
  }
}
const isoToday = () => new Date().toISOString().slice(0, 10)
const isValidAssignmentDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false
  const [year, month, day] = value.split('-').map(Number)
  if (year < 1900 || year > 9999) return false
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
}
const localDateTime = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` }
const countState = (assignment, state) => assignment.studentIds.filter(id => {
  const submission = assignment.submissions[id] || defaultStatus()
  if (state === 'Evaluated') return Boolean(submission.evaluatedAt)
  if (state === 'Late') return submission.status === 'Late'
  if (submission.evaluatedAt) return state === 'Submitted' && submission.status === 'Submitted'
  return submission.status === state
}).length
const visibleState = submission => submission.evaluatedAt ? 'Evaluated' : submission.status
const draftFile = file => ({ name: file.name, size: file.size, file })
function exportReport(rows, name, excel = false) {
  const columns = ['Student name', 'Roll number', 'Subject', 'Semester', 'Section', 'Assignment', 'Type', 'Assignment status', 'Submission status', 'Submitted at', 'Marks', 'Maximum marks', 'Percentage', 'Grade', 'Feedback']
  const values = rows.map(row => [row.student.name, row.student.rollNumber, row.allocation.subjectName, row.allocation.semesterName, row.allocation.sectionName, row.assignment.title, row.assignment.type, row.assignment.status, visibleState(row.submission), row.submission.submittedAt, row.submission.marks, row.assignment.maxMarks, row.percentage, row.submission.grade, row.submission.feedback])
  const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  let content, mime, extension
  if (excel) {
    const table = [columns, ...values].map(row => `<tr>${row.map(value => `<td>${escape(value)}</td>`).join('')}</tr>`).join('')
    content = `<html><head><meta charset="utf-8"></head><body><table>${table}</table></body></html>`
    mime = 'application/vnd.ms-excel;charset=utf-8'; extension = 'xls'
  } else {
    content = '\ufeff' + [columns, ...values].map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n')
    mime = 'text/csv;charset=utf-8'; extension = 'csv'
  }
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = `${name}.${extension}`; anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function AssignmentForm({ initial, onClose, onSave, subjectAllocations, students, onDownload, saving, saveError }) {
  const initialAllocation = subjectAllocations.find(row => row.id === initial?.allocationId) || subjectAllocations[0]
  const normalizedInitial = initial ? normalizeAssignment(initial) : null
  const [subjectId, setSubjectId] = useState(initialAllocation.subjectId)
  const semesters = [...new Map(subjectAllocations.filter(row => row.subjectId === subjectId).map(row => [row.semesterId, row])).values()]
  const [semesterId, setSemesterId] = useState(String(initialAllocation.semesterId))
  const sections = subjectAllocations.filter(row => row.subjectId === subjectId && String(row.semesterId) === semesterId)
  const initialSection = sections.find(row => row.id === initial?.allocationId) || sections[0] || subjectAllocations[0]
  const [sectionId, setSectionId] = useState(initialSection.sectionId)
  const allocation = subjectAllocations.find(row => row.subjectId === subjectId && String(row.semesterId) === semesterId && row.sectionId === sectionId) || initialSection
  const [form, setForm] = useState(() => initial ? {
    ...normalizedInitial,
    submissionDeadline: normalizedInitial.submissionDeadline || normalizedInitial.dueDate || '',
    studentIds: [...normalizedInitial.studentIds],
  } : {
    title: '', description: '', instructions: '', type: 'Individual', startDate: isoToday(), submissionDeadline: '', maxMarks: 20,
    priority: 'Medium', difficulty: 'Intermediate', status: 'Draft', academicYear: allocation.academicYear,
    allowResubmission: true, referenceFiles: [], studentIds: [], submissions: {},
  })
  const [studentQuery, setStudentQuery] = useState('')
  const [error, setError] = useState('')
  const roster = students.filter(student => student.sectionId === allocation.sectionId)
  const set = key => event => setForm(current => ({ ...current, [key]: event.target.value }))
  const toggleStudent = id => setForm(current => ({ ...current, studentIds: current.studentIds.includes(id) ? current.studentIds.filter(value => value !== id) : [...current.studentIds, id] }))
  const addReferenceFiles = event => {
    const files = [...(event.target.files || [])]
    if (files.some(file => file.size > 5 * 1024 * 1024)) { setError('Each reference file must be 5 MB or smaller.'); event.target.value = ''; return }
    setError('')
    setForm(current => ({ ...current, referenceFiles: [...current.referenceFiles, ...files.map(draftFile)] }))
    event.target.value = ''
  }
  const submit = event => {
    event.preventDefault()
    const { startDate, submissionDeadline } = form
    if (!allocation || !form.title.trim() || !startDate || !submissionDeadline || !form.studentIds.length) { setError('Complete the assignment details and select at least one student.'); return }
    if (!isValidAssignmentDate(startDate) || !isValidAssignmentDate(submissionDeadline)) { setError('Enter valid start and submission dates with a year between 1900 and 9999.'); return }
    if (submissionDeadline < startDate) { setError('The submission deadline must be on or after the start date.'); return }
    if (!Number.isFinite(Number(form.maxMarks)) || Number(form.maxMarks) < 1 || Number(form.maxMarks) > 1000) { setError('Maximum marks must be between 1 and 1000.'); return }
    const savedDueDate = initial?.dueDate
    const keepSavedDueDate = initial?.submissionDeadline && savedDueDate !== initial.submissionDeadline
      && savedDueDate >= startDate && savedDueDate <= submissionDeadline
    const dueDate = keepSavedDueDate ? savedDueDate : submissionDeadline
    onSave({ ...form, allocationId: allocation.id, academicYear: allocation.academicYear, title: form.title.trim(), description: form.description.trim(), instructions: form.instructions.trim(), maxMarks: Number(form.maxMarks), dueDate })
  }
  return <PortalDialog title={initial ? 'Edit assignment' : 'Create assignment'} onClose={onClose}>
    <form className="fw-form fw-assignment-form" onSubmit={submit}>
      <div className="fw-assignment-form-grid">
        <label className="fw-field"><span>Subject</span><select disabled={Boolean(initial) || saving} value={subjectId} onChange={event => { const value = event.target.value; const next = subjectAllocations.find(row => row.subjectId === value); setSubjectId(value); setSemesterId(String(next.semesterId)); setSectionId(next.sectionId); setForm(current => ({ ...current, studentIds: [] })) }}>{[...new Map(subjectAllocations.map(row => [row.subjectId, row])).values()].map(row => <option key={row.subjectId} value={row.subjectId}>{row.subjectCode} · {row.subjectName}</option>)}</select></label>
        <label className="fw-field"><span>Semester</span><select disabled={Boolean(initial) || saving} value={semesterId} onChange={event => { setSemesterId(event.target.value); const next = subjectAllocations.find(row => row.subjectId === subjectId && String(row.semesterId) === event.target.value); setSectionId(next?.sectionId || ''); setForm(current => ({ ...current, studentIds: [] })) }}>{semesters.map(row => <option key={row.semesterId} value={row.semesterId}>{row.semesterName}</option>)}</select></label>
        <label className="fw-field"><span>Section</span><select disabled={Boolean(initial) || saving} value={sectionId} onChange={event => { setSectionId(event.target.value); setForm(current => ({ ...current, studentIds: [] })) }}>{sections.map(row => <option key={row.sectionId} value={row.sectionId}>{row.sectionName}</option>)}</select></label>
        <label className="fw-field"><span>Academic year</span><input value={allocation.academicYear} readOnly /></label>
        <label className="fw-field"><span>Assignment title</span><input required maxLength={120} value={form.title} onChange={set('title')} /></label>
        <label className="fw-field"><span>Assignment type</span><select value={form.type} onChange={set('type')}>{TYPES.map(type => <option key={type}>{type}</option>)}</select></label>
        <label className="fw-field"><span>Start date</span><input required type="date" min="1900-01-01" max="9999-12-31" value={form.startDate} onChange={set('startDate')} /></label>
        <label className="fw-field"><span>Submission deadline</span><input required type="date" min={form.startDate || '1900-01-01'} max="9999-12-31" value={form.submissionDeadline} onChange={set('submissionDeadline')} /></label>
        <label className="fw-field"><span>Maximum marks</span><input required type="number" min="1" max="1000" value={form.maxMarks} onChange={set('maxMarks')} /></label>
        <label className="fw-field"><span>Priority</span><select value={form.priority} onChange={set('priority')}><option>Low</option><option>Medium</option><option>High</option></select></label>
        <label className="fw-field"><span>Difficulty</span><select value={form.difficulty} onChange={set('difficulty')}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
        <label className="fw-field"><span>Status</span><select value={form.status} onChange={set('status')}><option>Draft</option><option>Published</option><option>Closed</option><option>Archived</option></select></label>
        <label className="fw-field fw-assignment-wide"><span>Description</span><textarea rows="2" maxLength={1000} value={form.description} onChange={set('description')} /></label>
        <label className="fw-field fw-assignment-wide"><span>Instructions</span><textarea rows="2" maxLength={1000} value={form.instructions} onChange={set('instructions')} /></label>
        <div className="fw-assignment-options">
          <label className="fw-field fw-assignment-reference"><span>Reference files <small>PDF, DOC, PPT, ZIP and other files up to 5 MB</small></span><input type="file" multiple onChange={addReferenceFiles} disabled={saving} /></label>
          <label className="fw-field fw-assignment-toggle"><span>Allow resubmission</span><input type="checkbox" checked={form.allowResubmission} onChange={event => setForm(current => ({ ...current, allowResubmission: event.target.checked }))} /></label>
        </div>
      </div>
      {!!form.referenceFiles.length && <div className="fw-assignment-files">{form.referenceFiles.map((file, index) => <span key={`${file.name}-${index}`}><button type="button" disabled={!file.id} onClick={() => onDownload(file)}>{file.name}</button><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setForm(current => ({ ...current, referenceFiles: current.referenceFiles.filter((_, itemIndex) => itemIndex !== index) }))}><FiX /></button></span>)}</div>}
      <fieldset className="fw-assignment-roster"><legend>Assign students <small>{form.studentIds.length} selected of {roster.length}</small></legend>
        <label className="fw-search fw-assignment-student-search"><FiSearch /><input aria-label="Find students to assign" placeholder="Filter name or roll number" value={studentQuery} onChange={event => setStudentQuery(event.target.value)} /></label>
        <div className="fw-assignment-roster-list">{roster.filter(student => `${student.name} ${student.rollNumber}`.toLowerCase().includes(studentQuery.toLowerCase())).map(student => <label key={student.id}><input type="checkbox" checked={form.studentIds.includes(student.id)} onChange={() => toggleStudent(student.id)} /><span><strong>{student.name}</strong><small>{student.rollNumber}</small></span></label>)}</div>
      </fieldset>
      {(error || saveError) && <p className="fw-inline-error" role="alert">{error || saveError}</p>}
      <div className="fw-dialog-actions"><button type="button" className="fw-button" disabled={saving} onClick={onClose}>Cancel</button><button className="fw-button fw-button-primary" disabled={saving}>{initial ? 'Save changes' : form.status === 'Published' ? 'Create & publish' : 'Save assignment'}</button></div>
    </form>
  </PortalDialog>
}

function SubmissionDialog({ assignment, student, criteria, onClose, onSave, onDownload, saving, saveError }) {
  const saved = assignment.submissions[student.id] || defaultStatus()
  const [form, setForm] = useState(() => ({ ...defaultStatus(), ...saved, files: [...(saved.files || [])], marks: saved.marks ?? '', grade: saved.grade || '', feedback: saved.feedback || '' }))
  const [gradeOverride, setGradeOverride] = useState(Boolean(saved.gradeOverride))
  const [error, setError] = useState('')
  const set = key => event => setForm(current => ({ ...current, [key]: event.target.value }))
  const upload = event => {
    const files = [...(event.target.files || [])]
    if (files.some(file => file.size > 5 * 1024 * 1024)) { setError('Each submission file must be 5 MB or smaller.'); event.target.value = ''; return }
    setError('')
    setForm(current => ({ ...current, status: 'Submitted', submittedAt: current.submittedAt || localDateTime(), files: [...current.files, ...files.map(draftFile)] }))
    event.target.value = ''
  }
  const save = evaluate => {
    const marks = form.marks === '' ? '' : Number(form.marks)
    if (evaluate && (!Number.isFinite(marks) || marks < 0 || marks > assignment.maxMarks)) { setError(`Enter marks from 0 to ${assignment.maxMarks}.`); return }
    const grade = evaluate ? (gradeOverride && form.grade ? form.grade : gradeFor(marks, assignment.maxMarks, criteria)) : form.grade
    onSave({ ...form, marks: evaluate ? marks : form.marks, grade, gradeOverride, evaluatedAt: evaluate ? isoToday() : form.evaluatedAt || '', feedback: form.feedback.trim() })
  }
  const title = `${assignment.title} · ${student.name}`
  return <PortalDialog title={title} onClose={onClose}>
    <form className="fw-form fw-assignment-form" onSubmit={event => { event.preventDefault(); save(false) }}>
      <div className="fw-assignment-form-grid">
        <label className="fw-field"><span>Submission status</span><select value={form.status} onChange={set('status')}>{SUBMISSION_STATES.map(status => <option key={status}>{status}</option>)}</select></label>
        <label className="fw-field"><span>Submission date</span><input type="datetime-local" value={form.submittedAt} onChange={set('submittedAt')} /></label>
        <label className="fw-field fw-assignment-wide"><span>Submission file(s)</span><input type="file" multiple onChange={upload} disabled={saving || (!assignment.allowResubmission && form.files.length > 0)} /></label>
        <label className="fw-field"><span>Marks / {assignment.maxMarks}</span><input type="number" min="0" max={assignment.maxMarks} step="0.5" value={form.marks} onChange={set('marks')} /></label>
        <label className="fw-field"><span>Grade</span><select value={gradeOverride ? form.grade : ''} onChange={event => { setGradeOverride(Boolean(event.target.value)); setForm(current => ({ ...current, grade: event.target.value })) }}><option value="">Auto from marks ({gradeFor(form.marks, assignment.maxMarks, criteria) || '—'})</option>{GRADES.map(grade => <option key={grade}>{grade}</option>)}</select></label>
        <label className="fw-field fw-assignment-wide"><span>Faculty feedback</span><textarea rows="2" maxLength={1000} value={form.feedback} onChange={set('feedback')} /></label>
      </div>
      {!!form.files.length && <div className="fw-assignment-files">{form.files.map((file, index) => <span key={`${file.name}-${index}`}><button type="button" disabled={!file.id} onClick={() => onDownload(file)}><FiDownload /> {file.name}</button><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setForm(current => ({ ...current, files: current.files.filter((_, itemIndex) => itemIndex !== index) }))}><FiX /></button></span>)}</div>}
      {form.evaluatedAt && <p className="fw-assignment-evaluated-note">Last evaluated {form.evaluatedAt}. Saving evaluation again records a re-evaluation.</p>}
      {(error || saveError) && <p className="fw-inline-error" role="alert">{error || saveError}</p>}
      <div className="fw-dialog-actions"><button type="button" className="fw-button" disabled={saving} onClick={onClose}>Close</button><button type="submit" className="fw-button" disabled={saving}>Save submission</button><button type="button" className="fw-button fw-button-primary" onClick={() => save(true)} disabled={saving}>Save evaluation</button></div>
    </form>
  </PortalDialog>
}

function AssignmentDetails({ assignment, onClose, onManage, onDownload, allocationFor, studentFor }) {
  const allocation = allocationFor(assignment.allocationId)
  const rows = assignment.studentIds.map(id => ({ student: studentFor(id), submission: assignment.submissions[id] || defaultStatus() })).filter(row => row.student)
  return <PortalDialog title={assignment.title} onClose={onClose}>
    <div className="fw-assignment-details">
      <dl className="fw-detail-pairs">{[
        ['Subject', allocation?.subjectName], ['Semester / section', `${allocation?.semesterName} · ${allocation?.sectionName}`], ['Academic year', assignment.academicYear],
        ['Type', assignment.type], ['Start / due', `${assignment.startDate} · ${assignment.dueDate}`], ['Deadline / marks', `${assignment.submissionDeadline} · ${assignment.maxMarks}`],
        ['Status', assignment.status], ['Priority / difficulty', `${assignment.priority} · ${assignment.difficulty}`],
      ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
      {assignment.description && <p className="fw-assignment-detail-description">{assignment.description}</p>}
      {assignment.instructions && <p className="fw-assignment-detail-description"><strong>Instructions:</strong> {assignment.instructions}</p>}
      {!!assignment.referenceFiles.length && <div className="fw-assignment-files">{assignment.referenceFiles.map((file, index) => <span key={`${file.name}-${index}`}><button type="button" onClick={() => onDownload(file)}><FiDownload /> {file.name}</button></span>)}</div>}
      <h3>Student submissions ({rows.length})</h3>
      <div className="fw-assignment-table-scroll"><table className="fw-assignment-table fw-assignment-submission-table"><thead><tr><th>Student</th><th>Roll number</th><th>Status</th><th>Submitted</th><th>Marks</th><th>Grade</th><th>Files / evaluation</th></tr></thead><tbody>
        {rows.map(({ student, submission }) => <tr key={student.id}><td data-label="Student">{student.name}</td><td data-label="Roll number">{student.rollNumber}</td><td data-label="Status"><Status>{visibleState(submission)}</Status></td><td data-label="Submitted">{submission.submittedAt || '—'}</td><td data-label="Marks">{submission.marks === '' ? '—' : `${submission.marks} / ${assignment.maxMarks}`}</td><td data-label="Grade">{submission.grade || '—'}</td><td data-label="Files / evaluation"><div className="fw-assignment-row-actions">{submission.files.map((file, index) => <button key={`${file.name}-${index}`} className="fw-assignment-icon-button" title={`Download ${file.name}`} aria-label={`Download ${file.name}`} onClick={() => onDownload(file)}><FiDownload /></button>)}<button className="fw-assignment-icon-button" title="Review submission" aria-label={`Review ${student.name}`} onClick={() => onManage(student)}><FiEdit2 /></button></div></td></tr>)}
      </tbody></table></div>
    </div>
  </PortalDialog>
}

function SummaryCard({ label, value, tone = '' }) { return <article className={`fw-assignment-stat ${tone}`}><span>{label}</span><strong>{value}</strong></article> }
function performanceForStudent(studentId, rows, criteria) {
  const history = rows.filter(row => row.student.id === studentId)
  const evaluated = history.filter(row => row.submission.evaluatedAt && row.submission.marks !== '')
  const marks = evaluated.reduce((total, row) => total + Number(row.submission.marks), 0)
  const maximum = evaluated.reduce((total, row) => total + Number(row.assignment.maxMarks), 0)
  return {
    assigned: history.length,
    submitted: history.filter(row => ['Submitted', 'Late', 'Evaluated'].includes(visibleState(row.submission))).length,
    pending: history.filter(row => ['Pending', 'Not Submitted'].includes(visibleState(row.submission))).length,
    late: history.filter(row => row.submission.status === 'Late').length,
    marks, maximum, grade: maximum ? gradeFor(marks, maximum, criteria) : '—', percentage: maximum ? `${Math.round(marks / maximum * 100)}%` : '—',
  }
}

export default function FacultyAssignmentsScreen({ permissionPath = '/faculty-portal/assignments' } = {}) {
  const service = useLiveFacultyService()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)
  useEffect(() => {
    let active = true
    Promise.all([service.getAssignments(), service.getSubjects(), service.getStudents(), service.getAssignmentGrading()])
      .then(([assignments, subjects, roster, criteria]) => {
        if (active) setResult({ service, attempt, assignments, allocations: subjects.allocations, students: roster.students, criteria })
      })
      .catch(error => { if (active) setResult({ service, attempt, error: error.message }) })
    return () => { active = false }
  }, [service, attempt])
  if (!result || result.service !== service || result.attempt !== attempt)
    return <section className="fw-card" role="status">Loading assignments…</section>
  if (result.error) return <section className="fw-card" role="alert">
    <p>{result.error}</p><button type="button" className="fw-button" onClick={() => setAttempt(value => value + 1)}>Retry</button>
  </section>
  return <AssignmentWorkspace service={service} initial={result} permissionPath={permissionPath} />
}

function AssignmentWorkspace({ service, initial, permissionPath }) {
  const { allocations: subjectAllocations, students } = initial
  const allocationFor = id => subjectAllocations.find(allocation => allocation.id === id)
  const studentFor = id => students.find(student => student.id === id)
  const { canAction } = useScreenAccess()
  const canCreate = canAction(permissionPath, 'create')
  const canEdit = canAction(permissionPath, 'edit')
  const canDelete = canAction(permissionPath, 'delete')
  const canExport = canAction(permissionPath, 'export')
  const [assignments, setAssignments] = useState(() => initial.assignments.map(normalizeAssignment))
  const [criteria, setCriteria] = useState(initial.criteria)
  const [criteriaDraft, setCriteriaDraft] = useState(initial.criteria)
  const [tab, setTab] = useState('assignments')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtersId = useId()
  const [query, setQuery] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [semesterFilter, setSemesterFilter] = useState('')
  const [sectionFilter, setSectionFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [submissionFilter, setSubmissionFilter] = useState('')
  const filterCount = [query, subjectFilter, branchFilter, semesterFilter, sectionFilter, typeFilter, statusFilter, submissionFilter].filter(Boolean).length
  const [submissionAssignment, setSubmissionAssignment] = useState('')
  const [studentQuery, setStudentQuery] = useState('')
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [formTarget, setFormTarget] = useState(undefined)
  const [viewTarget, setViewTarget] = useState(null)
  const [submissionTarget, setSubmissionTarget] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const sending = useRef(false)
  const pendingAssignmentId = useRef(null)
  const uploaded = useRef(new WeakMap())
  const today = isoToday()
  const refresh = async () => setAssignments((await service.getAssignments()).map(normalizeAssignment))
  const refreshSubmissions = async () => {
    if (sending.current) return
    sending.current = true
    setSaving(true)
    setError('')
    try {
      await refresh()
    } catch (reason) {
      setError(reason.message || 'Unable to refresh submissions.')
    } finally {
      sending.current = false
      setSaving(false)
    }
  }
  const selectTab = key => {
    setTab(key)
    if (key === 'submissions') refreshSubmissions()
  }
  const run = async (operation, success) => {
    if (sending.current) return
    sending.current = true
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await operation()
      setNotice(success)
    } catch (reason) {
      setError(reason.message || 'Unable to save the assignment.')
    } finally {
      try { await refresh() }
      catch (reason) { setError(current => current || ('Could not refresh assignments. ' + reason.message)) }
      sending.current = false
      setSaving(false)
    }
  }
  const downloadFile = async attachment => {
    if (!attachment.id || !canExport) return
    setError('')
    try {
      const { blob } = await service.downloadAssignmentFile(attachment.assignmentId, attachment.id)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = attachment.name
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (reason) { setError(reason.message || 'Unable to download the attachment.') }
  }
  const allReportRows = useMemo(() => assignments.flatMap(assignment => assignment.studentIds.map(id => {
    const student = studentFor(id), allocation = allocationFor(assignment.allocationId), submission = assignment.submissions[id] || defaultStatus()
    if (!student || !allocation) return null
    return { assignment, student, allocation, submission, percentage: submission.marks === '' ? '' : Math.round(Number(submission.marks) / assignment.maxMarks * 100) }
  }).filter(Boolean)), [assignments])
  const filteredAssignments = useMemo(() => assignments.filter(row => {
    const allocation = allocationFor(row.allocationId)
    const studentText = row.studentIds.map(id => { const student = studentFor(id); return `${student?.name || ''} ${student?.rollNumber || ''}` }).join(' ')
    const text = `${row.title} ${row.description} ${row.instructions} ${allocation?.subjectName || ''} ${allocation?.subjectCode || ''} ${studentText}`.toLowerCase()
    const submissionMatch = !submissionFilter || row.studentIds.some(id => visibleState(row.submissions[id] || defaultStatus()) === submissionFilter)
    return (!query || text.includes(query.trim().toLowerCase()))
      && (!subjectFilter || allocation?.subjectId === subjectFilter)
      && (!branchFilter || String(allocation?.branchId ?? '') === branchFilter)
      && (!semesterFilter || String(allocation?.semesterId ?? '') === semesterFilter)
      && (!sectionFilter || String(allocation?.sectionId ?? '') === sectionFilter)
      && (!typeFilter || row.type === typeFilter)
      && (!statusFilter || row.status === statusFilter)
      && submissionMatch
  }), [assignments, query, subjectFilter, branchFilter, semesterFilter, sectionFilter, typeFilter, statusFilter, submissionFilter])
  const reportRows = useMemo(() => allReportRows.filter(row => filteredAssignments.some(assignment => assignment.id === row.assignment.id)), [allReportRows, filteredAssignments])
  const submissions = useMemo(() => allReportRows.filter(row => (!submissionAssignment || row.assignment.id === submissionAssignment) && (!submissionFilter || visibleState(row.submission) === submissionFilter) && (!query || `${row.student.name} ${row.student.rollNumber} ${row.assignment.title}`.toLowerCase().includes(query.toLowerCase()))), [allReportRows, submissionAssignment, submissionFilter, query])
  const metrics = useMemo(() => ({
    assignments: assignments.length,
    published: assignments.filter(row => row.status === 'Published').length,
    students: new Set(assignments.flatMap(row => row.studentIds)).size,
    received: allReportRows.filter(row => ['Submitted', 'Late', 'Evaluated'].includes(visibleState(row.submission))).length,
    pending: allReportRows.filter(row => ['Pending', 'Not Submitted'].includes(visibleState(row.submission))).length,
    late: allReportRows.filter(row => row.submission.status === 'Late').length,
    evaluated: allReportRows.filter(row => Boolean(row.submission.evaluatedAt)).length,
  }), [assignments, allReportRows])
  const studentMatches = useMemo(() => {
    if (!studentQuery.trim()) return []
    return students.filter(student => `${student.name} ${student.rollNumber}`.toLowerCase().includes(studentQuery.trim().toLowerCase())).slice(0, 8)
  }, [studentQuery])
  const studentRows = selectedStudentId ? allReportRows.filter(row => row.student.id === selectedStudentId) : []
  const studentTotals = studentRows.reduce((total, row) => {
    total.received++
    const state = visibleState(row.submission)
    if (['Submitted', 'Late', 'Evaluated'].includes(state)) total.submitted++
    if (['Pending', 'Not Submitted'].includes(state)) total.pending++
    if (row.submission.status === 'Late') total.late++
    if (row.submission.evaluatedAt && row.submission.marks !== '') { total.evaluated++; total.marks += Number(row.submission.marks); total.max += Number(row.assignment.maxMarks) }
    return total
  }, { received: 0, submitted: 0, pending: 0, late: 0, evaluated: 0, marks: 0, max: 0 })
  const clearFilters = () => { setQuery(''); setSubjectFilter(''); setBranchFilter(''); setSemesterFilter(''); setSectionFilter(''); setTypeFilter(''); setStatusFilter(''); setSubmissionFilter('') }
  const saveCriteria = () => {
    if (!canEdit) return
    const thresholds = Object.keys(DEFAULT_GRADING).map(key => criteriaDraft[key] === '' ? NaN : Number(criteriaDraft[key]))
    if (thresholds.some(value => !Number.isFinite(value) || value < 0 || value > 100) || thresholds.some((value, index) => index > 0 && thresholds[index - 1] <= value)) {
      setError('Grade thresholds must be between 0 and 100 and descend from A+ through C.')
      return
    }
    const nextCriteria = Object.fromEntries(Object.keys(DEFAULT_GRADING).map((key, index) => [key, thresholds[index]]))
    return run(async () => {
      const saved = await service.saveAssignmentGrading(nextCriteria)
      setCriteria(saved)
      setCriteriaDraft(saved)
    }, 'Grade thresholds saved.')
  }
  const syncFiles = async (id, desired, current, studentId) => {
    const retained = new Set()
    for (const item of desired) {
      if (item.id) retained.add(String(item.id))
      else if (item.file) {
        let savedId = uploaded.current.get(item.file)
        if (!savedId) {
          const saved = await service.uploadAssignmentFile(id, item.file, studentId)
          savedId = String(saved.id)
          uploaded.current.set(item.file, savedId)
        }
        retained.add(savedId)
      }
    }
    for (const item of current) {
      if (!retained.has(String(item.id))) await service.deleteAssignmentFile(id, item.id)
    }
  }
  const closeAssignment = () => {
    if (sending.current) return
    pendingAssignmentId.current = null
    setFormTarget(undefined)
  }
  const saveAssignment = values => {
    const existingId = formTarget?.id || pendingAssignmentId.current
    if (formTarget?.id ? !canEdit : !canCreate) return
    return run(async () => {
      const references = values.referenceFiles
      const firstSave = !existingId
      const needsDraft = !formTarget?.id && (pendingAssignmentId.current || references.some(item => item.file)) && values.status !== 'Draft'
      if (needsDraft && !canEdit) throw new Error('Publishing with attachments requires Edit permission.')
      const saved = await service.saveAssignment(existingId, {
        ...values, status: needsDraft ? 'Draft' : values.status,
      })
      const id = existingId || saved.id
      if (firstSave) pendingAssignmentId.current = id
      const current = await service.getAssignment(id)
      await syncFiles(id, references, current.referenceFiles || [])
      if (needsDraft) await service.changeAssignmentStatus(id, values.status)
      pendingAssignmentId.current = null
      setFormTarget(undefined)
    }, values.status === 'Published' ? 'Assignment published to the selected students.' : 'Assignment saved.')
  }
  const changeAssignmentStatus = (assignment, status) => {
    if (canEdit) return run(() => service.changeAssignmentStatus(assignment.id, status), `Assignment ${status.toLowerCase()}.`)
  }
  const deleteAssignment = () => {
    if (!deleteTarget || !canDelete) return
    return run(async () => {
      await service.deleteAssignment(deleteTarget.id)
      setDeleteTarget(null)
    }, 'Assignment deleted.')
  }
  const saveSubmission = (assignment, student, value) => {
    if (!canEdit) return
    return run(async () => {
      const submitted = value.status === 'Submitted' || value.status === 'Late'
      if (value.evaluatedAt && !submitted) throw new Error('Mark the work as submitted before saving an evaluation.')
      const current = await service.getAssignment(assignment.id)
      await syncFiles(assignment.id, submitted ? value.files : [], current.submissions?.[student.id]?.files || [], student.id)
      await service.saveAssignmentSubmission(assignment.id, student.id, {
        ...value, marks: submitted ? value.marks : '', submittedAt: submitted ? value.submittedAt : '',
      })
      setSubmissionTarget(null)
    }, value.evaluatedAt ? 'Evaluation saved.' : 'Submission details updated.')
  }
  const openSubmission = (assignment, student) => {
    if (!canEdit || saving) return
    setError('')
    setViewTarget(null)
    setSubmissionTarget({ assignmentId: assignment.id, studentId: student.id })
  }
  const activeAssignment = assignments.find(row => row.id === submissionTarget?.assignmentId)
  const activeStudent = studentFor(submissionTarget?.studentId)
  const uniqueAllocations = rows => [...new Map(rows.map(row => [String(row.id), row])).values()]
  const assignedSubjects = uniqueAllocations(subjectAllocations.map(row => ({ ...row, id: String(row.subjectId) })))
  const assignedBranches = uniqueAllocations(subjectAllocations
    .filter(row => !subjectFilter || String(row.subjectId) === subjectFilter)
    .filter(row => row.branchId != null)
    .map(row => ({ ...row, id: String(row.branchId) })))
  const assignedSemesters = uniqueAllocations(subjectAllocations
    .filter(row => !subjectFilter || String(row.subjectId) === subjectFilter)
    .filter(row => !branchFilter || String(row.branchId ?? '') === branchFilter)
    .map(row => ({ ...row, id: String(row.semesterId) })))
  const assignedSections = uniqueAllocations(subjectAllocations
    .filter(row => !subjectFilter || String(row.subjectId) === subjectFilter)
    .filter(row => !branchFilter || String(row.branchId ?? '') === branchFilter)
    .filter(row => !semesterFilter || String(row.semesterId) === semesterFilter)
    .map(row => ({ ...row, id: String(row.sectionId) })))
  const summary = [
    ['Assignments', metrics.assignments], ['Published', metrics.published], ['Students assigned', metrics.students],
    ['Submissions', metrics.received], ['Pending', metrics.pending], ['Late', metrics.late], ['Evaluated', metrics.evaluated],
  ]

  return <div className="fw-assignments-page">
    <header className="fw-heading fw-assignment-heading">
      <div><p className="portal-eyebrow">TEACHING WORKSPACE</p><h1>Assignments</h1><p>Manage coursework, submissions and student performance.</p></div>
      <div className="fw-heading-actions">
        <button className="fw-button" disabled={!canExport || saving} title="Download filtered performance as CSV" onClick={() => exportReport(reportRows, 'assignment-performance')}><FiDownload /> CSV report</button>
        <button className="fw-button" disabled={!canExport || saving} title="Download filtered performance as Excel" onClick={() => exportReport(reportRows, 'assignment-performance', true)}><FiDownload /> Excel report</button>
        {tab === 'assignments' && <>
          <button type="button" className="fw-button fw-assignment-filter-toggle" aria-expanded={filtersOpen} aria-controls={filtersId} onClick={() => setFiltersOpen(open => !open)}>
            <FiFilter aria-hidden="true" /> Filters
            {filterCount > 0 && <span className="fw-assignment-filter-count" title={`${filterCount} active filters`}>{filterCount}</span>}
            <FiChevronDown className="fw-assignment-filter-chevron" aria-hidden="true" />
          </button>
          {filterCount > 0 && <button type="button" className="fw-button" onClick={clearFilters}>Clear filters</button>}
        </>}
        <button className="fw-button" disabled={!canCreate || saving || !subjectAllocations.length} onClick={() => { setError(''); setFormTarget({}) }}><FiPlus /> New assignment</button>
      </div>
    </header>
    {error && <p className="fw-inline-error" role="alert">{error}</p>}{notice && <p className="fw-inline-success" role="status">{notice}</p>}
    <section className="fw-assignment-summary" aria-label="Assignment dashboard statistics">{summary.map(([label, value], index) => <SummaryCard key={label} label={label} value={value} tone={index === 4 && value ? 'is-warning' : ''} />)}</section>
    <div className="fw-tabs fw-assignment-tabs" role="tablist" aria-label="Assignment views">{[['assignments', 'Assignments'], ['submissions', 'Student submissions'], ['students', 'Student performance']].map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-active' : ''} onClick={() => selectTab(key)}>{label}</button>)}</div>

    {tab === 'assignments' && <section className="fw-card fw-assignment-library">
      <div id={filtersId} className="fw-assignment-filters fw-assignment-filters--inline" role="group" aria-label="Assignment filters" hidden={!filtersOpen}>
        <label className="fw-search"><FiSearch aria-hidden="true" /><input aria-label="Search assignments" placeholder="Search assignments" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label className="fw-field"><span>Subject</span><select aria-label="Filter subject" value={subjectFilter} onChange={event => { setSubjectFilter(event.target.value); setBranchFilter(''); setSemesterFilter(''); setSectionFilter('') }}><option value="">All subjects</option>{assignedSubjects.map(row => <option key={row.id} value={row.id}>{row.subjectCode || row.subjectName}</option>)}</select></label>
        <label className="fw-field"><span>Branch</span><select aria-label="Filter branch" value={branchFilter} onChange={event => { setBranchFilter(event.target.value); setSemesterFilter(''); setSectionFilter('') }}><option value="">All branches</option>{assignedBranches.map(row => <option key={row.id} value={row.id}>{row.branchName || row.branchCode || row.branchId}</option>)}</select></label>
        <label className="fw-field"><span>Semester</span><select aria-label="Filter semester" value={semesterFilter} onChange={event => { setSemesterFilter(event.target.value); setSectionFilter('') }}><option value="">All semesters</option>{assignedSemesters.map(row => <option key={row.id} value={row.id}>{row.semesterName || row.semesterNumber || row.semesterId}</option>)}</select></label>
        <label className="fw-field"><span>Section</span><select aria-label="Filter section" value={sectionFilter} onChange={event => setSectionFilter(event.target.value)}><option value="">All sections</option>{assignedSections.map(row => <option key={row.id} value={row.id}>{row.sectionName || row.sectionCode || row.sectionId}</option>)}</select></label>
        <label className="fw-field"><span>Type</span><select aria-label="Filter assignment type" value={typeFilter} onChange={event => setTypeFilter(event.target.value)}><option value="">All types</option>{TYPES.map(type => <option key={type}>{type}</option>)}</select></label>
        <label className="fw-field fw-assignment-status-filter"><span>Status</span><select aria-label="Filter assignment status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">All statuses</option>{['Draft', 'Published', 'Closed', 'Archived'].map(status => <option key={status}>{status}</option>)}</select></label>
        <label className="fw-field fw-assignment-status-filter"><span>Submission</span><select aria-label="Filter submission status" value={submissionFilter} onChange={event => setSubmissionFilter(event.target.value)}><option value="">All submissions</option>{[...SUBMISSION_STATES, 'Evaluated'].map(status => <option key={status}>{status}</option>)}</select></label>
      </div>
      {filteredAssignments.length ? <div className="fw-assignment-table-scroll"><table className="fw-assignment-table fw-assignment-list-table"><caption className="fw-assignment-sr-only">Assignment management and submission tracking</caption><thead><tr><th>Assignment</th><th>Subject · semester · section</th><th>Due / deadline</th><th>Students</th><th>Submitted</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {filteredAssignments.map(assignment => {
          const allocation = allocationFor(assignment.allocationId)
          const received = countState(assignment, 'Submitted') + countState(assignment, 'Late')
          return <tr key={assignment.id}><td data-label="Assignment"><strong>{assignment.title}</strong><small>{assignment.type} · {assignment.maxMarks} marks · {assignment.priority} priority</small></td><td data-label="Subject · semester · section">{allocation?.subjectCode} · {allocation?.semesterName} · {allocation?.sectionName}</td><td data-label="Due / deadline"><span className={assignment.dueDate < today && assignment.status === 'Published' ? 'is-overdue' : ''}>{assignment.dueDate}</span><small>Deadline {assignment.submissionDeadline}</small></td><td data-label="Students">{assignment.studentIds.length}</td><td data-label="Submitted">{received} / {assignment.studentIds.length}</td><td data-label="Status"><Status>{assignment.status}</Status></td><td data-label="Actions"><TableActionsGroup className="fw-assignment-row-actions"><TableActionButton type="view" ariaLabel={`View ${assignment.title}`} title="View submissions" onClick={() => setViewTarget(assignment)} /><TableActionButton type="edit" ariaLabel={`Edit ${assignment.title}`} title="Edit" disabled={!canEdit || saving} onClick={() => { setError(''); setFormTarget(assignment) }} />{assignment.status === 'Draft' && <button className="fw-assignment-icon-button" aria-label={`Publish ${assignment.title}`} title="Publish" disabled={!canEdit || saving} onClick={() => changeAssignmentStatus(assignment, 'Published')}><FiSend /></button>}{assignment.status === 'Published' && <button className="fw-assignment-icon-button" aria-label={`Close ${assignment.title}`} title="Close" disabled={!canEdit || saving} onClick={() => changeAssignmentStatus(assignment, 'Closed')}><FiArchive /></button>}<TableActionButton type="delete" ariaLabel={`Delete ${assignment.title}`} title="Delete" disabled={!canDelete || saving} onClick={() => { setError(''); setDeleteTarget(assignment) }} /></TableActionsGroup></td></tr>
        })}
      </tbody></table></div> : <div className="fw-assignment-empty"><FiFileText /><strong>{assignments.length ? 'No matching assignments' : 'No assignments yet'}</strong><span>{assignments.length ? 'Adjust or clear the selected filters.' : 'Create an assignment to get started.'}</span></div>}
      <footer className="fw-assignment-table-footer"><span>{filteredAssignments.length} assignments · {reportRows.length} student records</span><span>Changes update student performance and dashboard totals automatically.</span></footer>
    </section>}

    {tab === 'submissions' && <section className="fw-card fw-assignment-library">
      <button type="button" className="fw-button" disabled={saving} onClick={refreshSubmissions}><FiRefreshCw /> Refresh submissions</button>
      <div className="fw-assignment-filters fw-submission-filters"><label className="fw-search"><FiSearch /><input aria-label="Search submissions" placeholder="Search student, roll number or assignment" value={query} onChange={event => setQuery(event.target.value)} /></label><label className="fw-field"><span>Assignment</span><select value={submissionAssignment} onChange={event => setSubmissionAssignment(event.target.value)}><option value="">All assignments</option>{assignments.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label><label className="fw-field"><span>Status</span><select aria-label="Submission status filter" value={submissionFilter} onChange={event => setSubmissionFilter(event.target.value)}><option value="">All statuses</option>{[...SUBMISSION_STATES, 'Evaluated'].map(status => <option key={status}>{status}</option>)}</select></label><button className="fw-button" onClick={() => exportReport(submissions, 'student-submissions') }><FiDownload /> Export submissions</button></div>
      {submissions.length ? <div className="fw-assignment-table-scroll"><table className="fw-assignment-table fw-assignment-submission-table"><thead><tr><th>Student</th><th>Roll number</th><th>Assignment</th><th>Subject / section</th><th>Status</th><th>Submitted</th><th>Marks / grade</th><th>Actions</th></tr></thead><tbody>{submissions.map(row => <tr key={`${row.assignment.id}-${row.student.id}`}><td data-label="Student">{row.student.name}</td><td data-label="Roll number">{row.student.rollNumber}</td><td data-label="Assignment">{row.assignment.title}</td><td data-label="Subject / section">{row.allocation.subjectCode} · {row.allocation.sectionName}</td><td data-label="Status"><Status>{visibleState(row.submission)}</Status></td><td data-label="Submitted">{row.submission.submittedAt || '—'}</td><td data-label="Marks / grade">{row.submission.evaluatedAt ? `${row.submission.marks} / ${row.assignment.maxMarks} · ${row.submission.grade}` : '—'}</td><td data-label="Actions"><div className="fw-assignment-row-actions">{row.submission.files.map((file, index) => <button key={`${file.name}-${index}`} className="fw-assignment-icon-button" aria-label={`Download ${row.student.name} ${file.name}`} title={`Download ${file.name}`} onClick={() => downloadFile(file)}><FiDownload /></button>)}<button className="fw-assignment-icon-button" aria-label={`Review ${row.student.name} ${row.assignment.title}`} title="Review / evaluate" disabled={!canEdit || saving} onClick={() => openSubmission(row.assignment, row.student)}><FiEdit2 /></button></div></td></tr>)}</tbody></table></div> : <div className="fw-assignment-empty"><FiFileText /><strong>No submissions match these filters</strong><span>Try another status or search term.</span></div>}
      <footer className="fw-assignment-table-footer"><span>{submissions.length} student assignment records</span><span>{submissions.filter(row => row.submission.evaluatedAt).length} evaluated</span></footer>
    </section>}

    {tab === 'students' && <section className="fw-card fw-assignment-library">
      <details className="fw-assignment-grade-settings"><summary>Grade thresholds <span>A+ {criteria['A+']}% · A {criteria.A}% · B+ {criteria['B+']}% · B {criteria.B}% · C {criteria.C}%</span></summary><div className="fw-assignment-grade-fields">{Object.keys(DEFAULT_GRADING).map(grade => <label className="fw-field" key={grade}><span>{grade} minimum %</span><input type="number" min="0" max="100" value={criteriaDraft[grade]} onChange={event => setCriteriaDraft(current => ({ ...current, [grade]: event.target.value }))} /></label>)}<span className="fw-assignment-grade-note">Scores below C receive F. Saving recalculates all evaluated grades.</span><button className="fw-button fw-button-primary" disabled={!canEdit || saving} onClick={saveCriteria}>Save grade thresholds</button></div></details>
      <label className="fw-search fw-student-history-search"><FiSearch /><input aria-label="Search students" placeholder="Search student name or roll number" value={studentQuery} onChange={event => { setStudentQuery(event.target.value); setSelectedStudentId('') }} /></label>
      {studentMatches.length > 0 && !selectedStudentId && <div className="fw-assignment-table-scroll"><table className="fw-assignment-table fw-assignment-student-performance-table"><thead><tr><th>Student</th><th>Assigned</th><th>Submitted</th><th>Pending</th><th>Late</th><th>Marks</th><th>Grade</th><th>Overall</th></tr></thead><tbody>{studentMatches.map(student => { const performance = performanceForStudent(student.id, allReportRows, criteria); return <tr key={student.id}><td data-label="Student"><button className="fw-assignment-student-pick" onClick={() => setSelectedStudentId(student.id)}><strong>{student.name}</strong><small>{student.rollNumber} · {student.sectionName}</small></button></td><td data-label="Assigned">{performance.assigned}</td><td data-label="Submitted">{performance.submitted}</td><td data-label="Pending">{performance.pending}</td><td data-label="Late">{performance.late}</td><td data-label="Marks">{performance.maximum ? `${performance.marks} / ${performance.maximum}` : '—'}</td><td data-label="Grade">{performance.grade}</td><td data-label="Overall">{performance.percentage}</td></tr> })}</tbody></table></div>}
      {!selectedStudentId ? <div className="fw-assignment-empty"><FiSearch /><strong>Find a student to view assignment history</strong><span>Search by name or roll number, then select a student.</span></div> : <>
        <header className="fw-assignment-student-heading"><div><h2>{studentFor(selectedStudentId)?.name}</h2><p>{studentFor(selectedStudentId)?.rollNumber} · {studentFor(selectedStudentId)?.sectionName}</p></div><button className="fw-button" onClick={() => setSelectedStudentId('')}>Change student</button></header>
        <div className="fw-assignment-student-summary">{[['Received', studentTotals.received], ['Submitted', studentTotals.submitted], ['Pending', studentTotals.pending], ['Late', studentTotals.late], ['Evaluated', studentTotals.evaluated], ['Marks', studentTotals.max ? `${studentTotals.marks} / ${studentTotals.max}` : '—'], ['Overall', studentTotals.max ? `${Math.round(studentTotals.marks / studentTotals.max * 100)}%` : '—']].map(([label, value]) => <SummaryCard key={label} label={label} value={value} />)}</div>
        {studentRows.length ? <div className="fw-assignment-table-scroll"><table className="fw-assignment-table fw-assignment-submission-table"><thead><tr><th>Assignment / subject</th><th>Type · due date</th><th>Status</th><th>Submitted files</th><th>Marks</th><th>Grade / feedback</th><th>Action</th></tr></thead><tbody>{studentRows.map(row => <tr key={`${row.assignment.id}-${selectedStudentId}`}><td data-label="Assignment / subject"><strong>{row.assignment.title}</strong><small>{row.allocation.subjectCode} · {row.allocation.semesterName} · {row.allocation.sectionName}</small></td><td data-label="Type · due date">{row.assignment.type}<small>{row.assignment.dueDate}</small></td><td data-label="Status"><Status>{visibleState(row.submission)}</Status><small>{row.submission.submittedAt || 'No submission date'}</small></td><td data-label="Submitted files">{row.submission.files.map((file, index) => <button className="fw-assignment-file-link" key={`${file.name}-${index}`} onClick={() => downloadFile(file)}><FiDownload />{file.name}</button>)}</td><td data-label="Marks">{row.submission.marks === '' ? '—' : `${row.submission.marks} / ${row.assignment.maxMarks}`}</td><td data-label="Grade / feedback">{row.submission.grade || '—'}<small>{row.submission.feedback || ''}</small></td><td data-label="Action"><button className="fw-assignment-icon-button" aria-label={`Review ${row.assignment.title}`} title="Review / re-evaluate" onClick={() => openSubmission(row.assignment, row.student)}><FiEdit2 /></button></td></tr>)}</tbody></table></div> : <div className="fw-assignment-empty"><strong>No assignment history</strong><span>No assignments have been assigned to this student.</span></div>}
      </>}
    </section>}

    {formTarget !== undefined && <AssignmentForm initial={formTarget.id ? formTarget : null} onClose={closeAssignment} onSave={saveAssignment} subjectAllocations={subjectAllocations} students={students} onDownload={downloadFile} saving={saving} saveError={error} />}
    {viewTarget && <AssignmentDetails assignment={viewTarget} onClose={() => setViewTarget(null)} onManage={student => openSubmission(viewTarget, student)} onDownload={downloadFile} allocationFor={allocationFor} studentFor={studentFor} />}
    {activeAssignment && activeStudent && <SubmissionDialog key={`${activeAssignment.id}-${activeStudent.id}`} assignment={activeAssignment} student={activeStudent} criteria={criteria} onClose={() => { if (!saving) setSubmissionTarget(null) }} onSave={value => saveSubmission(activeAssignment, activeStudent, value)} onDownload={downloadFile} saving={saving} saveError={error} />}
    {deleteTarget && <PortalDialog title="Delete assignment?" onClose={() => { if (!saving) setDeleteTarget(null) }}><p className="fw-assignment-delete-copy">Delete <strong>{deleteTarget.title}</strong> and its submission history?</p>{error && <p role="alert">{error}</p>}<div className="fw-dialog-actions"><button className="fw-button" disabled={saving} onClick={() => setDeleteTarget(null)}>Cancel</button><button className="fw-button fw-button-primary" disabled={saving} onClick={deleteAssignment}><FiTrash2 /> Delete assignment</button></div></PortalDialog>}
  </div>
}
