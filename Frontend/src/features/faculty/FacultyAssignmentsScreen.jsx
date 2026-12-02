import { useMemo, useState } from 'react'
import { FiArchive, FiCheck, FiDownload, FiEdit2, FiEye, FiFileText, FiPlus, FiSearch, FiSend, FiTrash2, FiX } from 'react-icons/fi'
import { PortalDialog, Status } from '../../components/portals/PortalUI.jsx'
import { subjectAllocations } from './mock-data/subjects.js'
import { students as sampleStudents } from './mock-data/students.js'
import './assignments.css'

const STORAGE_KEY = 'pirnav-faculty-assignments-sample-v2'
const GRADING_KEY = 'pirnav-faculty-assignment-grading-v1'
const TYPES = ['Individual', 'Group', 'Theory', 'Practical', 'Programming', 'Lab Work', 'Mini Project', 'Case Study']
const SUBMISSION_STATES = ['Submitted', 'Pending', 'Late', 'Not Submitted']
const GRADES = ['A+', 'A', 'B+', 'B', 'C', 'F']
const DEFAULT_GRADING = { 'A+': 90, A: 80, 'B+': 70, B: 60, C: 50 }
function readGrading() {
  try { const saved = JSON.parse(localStorage.getItem(GRADING_KEY)); return saved && Object.keys(DEFAULT_GRADING).every(key => Number.isFinite(Number(saved[key]))) ? Object.fromEntries(Object.keys(DEFAULT_GRADING).map(key => [key, Number(saved[key])])) : DEFAULT_GRADING }
  catch { return DEFAULT_GRADING }
}
const studentFor = id => sampleStudents.find(student => student.id === id)
const allocationFor = id => subjectAllocations.find(allocation => allocation.id === id)
const defaultStatus = () => ({ status: 'Pending', submittedAt: '', files: [], marks: '', grade: '', gradeOverride: false, feedback: '', evaluatedAt: '', attempts: [] })
const sampleFile = label => ({ name: label, type: 'text/plain', size: 1200, dataUrl: `data:text/plain;charset=utf-8,${encodeURIComponent(`${label}\nSample course attachment for the Teaching Faculty assignment workspace.`)}` })
const rosterByAllocation = allocation => sampleStudents.filter(student => student.sectionId === allocation?.sectionId)
const seedAssignment = ({ id, allocationId, title, description, instructions, type, startDate, dueDate, maxMarks, priority, difficulty, status, students, fileLabel, states }) => ({
  id, allocationId, title, description, instructions, type, startDate, dueDate, submissionDeadline: dueDate,
  academicYear: allocationFor(allocationId)?.academicYear || '2026–2027', maxMarks, priority, difficulty, status,
  allowResubmission: true, referenceFiles: [sampleFile(fileLabel)], studentIds: students.map(student => student.id),
  submissions: Object.fromEntries(students.map((student, index) => {
    const state = states[index] || 'Pending'
    const submittedAt = ['Submitted', 'Late'].includes(state) ? (state === 'Late' ? '2026-11-29' : '2026-12-01') : ''
    const evaluated = state === 'Evaluated'
    return [student.id, {
      ...defaultStatus(), status: evaluated ? 'Submitted' : state, submittedAt,
      files: submittedAt ? [sampleFile(`${student.rollNumber}_submission.txt`)] : [],
      marks: evaluated ? Math.round(maxMarks * (0.78 + (index % 3) * 0.08)) : '',
      grade: evaluated ? gradeFor(Math.round(maxMarks * (0.78 + (index % 3) * 0.08)), maxMarks) : '',
      feedback: evaluated ? 'Good explanation. Add a brief note about the time complexity.' : '',
      evaluatedAt: evaluated ? '2026-12-01' : '', attempts: submittedAt ? [{ submittedAt, fileName: `${student.rollNumber}_submission.txt` }] : [],
    }]
  })),
})
function gradeFor(marks, maximum, thresholds = DEFAULT_GRADING) {
  if (marks === '' || !Number(maximum)) return ''
  const percentage = Number(marks) / Number(maximum) * 100
  return ['A+', 'A', 'B+', 'B', 'C'].find(grade => percentage >= Number(thresholds[grade])) || 'F'
}
const allocationGroups = subjectAllocations.map(allocation => ({ allocation, students: rosterByAllocation(allocation) }))
const sampleAssignments = [
  seedAssignment({ id: 'assignment-btech-1', allocationId: subjectAllocations[0].id, title: 'Data Structures Problem Set', description: 'Implement and compare stack and queue operations with test cases and complexity analysis.', instructions: 'Submit one PDF with source code and screenshots. Include your name and roll number.', type: 'Programming', startDate: '2026-11-24', dueDate: '2026-12-10', maxMarks: 20, priority: 'High', difficulty: 'Intermediate', status: 'Published', students: allocationGroups[0].students.slice(0, 8), fileLabel: 'Stack_Queue_Reference.txt', states: ['Submitted', 'Pending', 'Submitted', 'Late', 'Evaluated', 'Not Submitted', 'Pending', 'Evaluated'] }),
  seedAssignment({ id: 'assignment-btech-2', allocationId: subjectAllocations[1].id, title: 'Relational Database Design', description: 'Normalize the supplied dataset through 3NF and explain each decomposition.', instructions: 'Draw the functional dependencies and include the final schema.', type: 'Practical', startDate: '2026-11-18', dueDate: '2026-11-30', maxMarks: 25, priority: 'Medium', difficulty: 'Intermediate', status: 'Published', students: allocationGroups[1].students.slice(0, 7), fileLabel: 'Normalization_Dataset.txt', states: ['Evaluated', 'Submitted', 'Late', 'Pending', 'Evaluated', 'Not Submitted', 'Submitted'] }),
  seedAssignment({ id: 'assignment-btech-3', allocationId: subjectAllocations[3].id, title: 'Cloud Architecture Mini Project', description: 'Prepare a small cloud-ready web application design with deployment notes.', instructions: 'Teams may submit one report per member. State each member contribution.', type: 'Mini Project', startDate: '2026-11-28', dueDate: '2026-12-15', maxMarks: 30, priority: 'Medium', difficulty: 'Advanced', status: 'Draft', students: allocationGroups[3].students.slice(0, 6), fileLabel: 'Cloud_Project_Brief.txt', states: ['Pending', 'Pending', 'Not Submitted', 'Pending', 'Pending', 'Pending'] }),
  seedAssignment({ id: 'assignment-btech-4', allocationId: subjectAllocations[2].id, title: 'ER Modelling Case Study', description: 'Model a college library lending workflow and identify constraints.', instructions: 'Submit the ER diagram and a short justification of your design decisions.', type: 'Case Study', startDate: '2026-11-10', dueDate: '2026-11-25', maxMarks: 15, priority: 'Low', difficulty: 'Beginner', status: 'Closed', students: allocationGroups[2].students.slice(0, 6), fileLabel: 'Library_Workflow.txt', states: ['Submitted', 'Late', 'Evaluated', 'Not Submitted', 'Evaluated', 'Pending'] }),
]

function normalizeAssignment(row) {
  const allocation = allocationFor(row.allocationId) || subjectAllocations[0]
  const studentIds = Array.isArray(row.studentIds) ? row.studentIds : []
  const submissions = Object.fromEntries(studentIds.map(id => {
    const old = row.submissions?.[id] || {}
    return [id, { ...defaultStatus(), ...old, files: Array.isArray(old.files) ? old.files : [] }]
  }))
  return {
    ...row, allocationId: allocation.id, academicYear: row.academicYear || allocation.academicYear,
    type: TYPES.includes(row.type) ? row.type : 'Individual', startDate: row.startDate || row.assignedDate || '',
    dueDate: row.dueDate || '', submissionDeadline: row.submissionDeadline || row.dueDate || '',
    priority: row.priority || 'Medium', difficulty: row.difficulty || 'Intermediate', allowResubmission: row.allowResubmission !== false,
    referenceFiles: Array.isArray(row.referenceFiles) ? row.referenceFiles : [], studentIds, submissions,
  }
}
function readAssignments() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (Array.isArray(saved)) return saved.map(normalizeAssignment)
    // Migrate sample assignments from the first Assignment-module version.
    const legacy = JSON.parse(localStorage.getItem('pirnav-faculty-assignments-sample-v1') || 'null')
    if (Array.isArray(legacy)) return legacy.map(normalizeAssignment)
  } catch { /* Use the bundled sample when stored data is unreadable. */ }
  return sampleAssignments
}
const newId = () => globalThis.crypto?.randomUUID?.() || `assignment-${Date.now()}-${Math.random().toString(36).slice(2)}`
const isoToday = () => new Date().toISOString().slice(0, 10)
const localDateTime = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` }
const countState = (assignment, state) => assignment.studentIds.filter(id => {
  const submission = assignment.submissions[id] || defaultStatus()
  if (state === 'Evaluated') return Boolean(submission.evaluatedAt)
  if (state === 'Late') return submission.status === 'Late'
  if (submission.evaluatedAt) return state === 'Submitted' && submission.status === 'Submitted'
  return submission.status === state
}).length
const visibleState = submission => submission.evaluatedAt ? 'Evaluated' : submission.status
const makeFileRecord = file => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve({ name: file.name, type: file.type || 'application/octet-stream', size: file.size, dataUrl: String(reader.result) })
  reader.onerror = () => reject(new Error(`Could not read ${file.name}.`))
  reader.readAsDataURL(file)
})
function downloadFile(file) {
  if (!file?.dataUrl) return
  const anchor = document.createElement('a')
  anchor.href = file.dataUrl
  anchor.download = file.name || 'assignment-file'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}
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

function AssignmentForm({ initial, onClose, onSave }) {
  const initialAllocation = allocationFor(initial?.allocationId) || subjectAllocations[0]
  const normalizedInitial = initial ? normalizeAssignment(initial) : null
  const [subjectId, setSubjectId] = useState(initialAllocation.subjectId)
  const semesters = [...new Map(subjectAllocations.filter(row => row.subjectId === subjectId).map(row => [row.semesterId, row])).values()]
  const [semesterId, setSemesterId] = useState(String(initialAllocation.semesterId))
  const sections = subjectAllocations.filter(row => row.subjectId === subjectId && String(row.semesterId) === semesterId)
  const initialSection = sections.find(row => row.id === initial?.allocationId) || sections[0] || subjectAllocations[0]
  const [sectionId, setSectionId] = useState(initialSection.sectionId)
  const allocation = subjectAllocations.find(row => row.subjectId === subjectId && String(row.semesterId) === semesterId && row.sectionId === sectionId) || initialSection
  const [form, setForm] = useState(() => initial ? { ...normalizedInitial, studentIds: [...normalizedInitial.studentIds] } : {
    title: '', description: '', instructions: '', type: 'Individual', startDate: isoToday(), dueDate: '', submissionDeadline: '', maxMarks: 20,
    priority: 'Medium', difficulty: 'Intermediate', status: 'Draft', academicYear: allocation.academicYear,
    allowResubmission: true, referenceFiles: [], studentIds: [], submissions: {},
  })
  const [studentQuery, setStudentQuery] = useState('')
  const [error, setError] = useState('')
  const [fileBusy, setFileBusy] = useState(false)
  const roster = rosterByAllocation(allocation)
  const set = key => event => setForm(current => ({ ...current, [key]: event.target.value }))
  const toggleStudent = id => setForm(current => ({ ...current, studentIds: current.studentIds.includes(id) ? current.studentIds.filter(value => value !== id) : [...current.studentIds, id] }))
  const addReferenceFiles = async event => {
    const files = [...(event.target.files || [])]
    if (files.some(file => file.size > 5 * 1024 * 1024)) { setError('Each reference file must be 5 MB or smaller.'); event.target.value = ''; return }
    setFileBusy(true); setError('')
    try { const records = await Promise.all(files.map(makeFileRecord)); setForm(current => ({ ...current, referenceFiles: [...current.referenceFiles, ...records] })) }
    catch (reason) { setError(reason.message || 'Reference file could not be added.') }
    finally { setFileBusy(false); event.target.value = '' }
  }
  const submit = event => {
    event.preventDefault()
    const submissionDeadline = form.submissionDeadline || form.dueDate
    if (!allocation || !form.title.trim() || !form.startDate || !form.dueDate || !submissionDeadline || !form.studentIds.length) { setError('Complete the assignment details and select at least one student.'); return }
    if (form.dueDate < form.startDate || submissionDeadline < form.startDate) { setError('The due date and submission deadline must be on or after the start date.'); return }
    if (form.dueDate > submissionDeadline) { setError('The submission deadline must be on or after the due date.'); return }
    if (!Number.isFinite(Number(form.maxMarks)) || Number(form.maxMarks) < 1 || Number(form.maxMarks) > 1000) { setError('Maximum marks must be between 1 and 1000.'); return }
    onSave({ ...form, allocationId: allocation.id, academicYear: allocation.academicYear, title: form.title.trim(), description: form.description.trim(), instructions: form.instructions.trim(), maxMarks: Number(form.maxMarks), submissionDeadline })
  }
  return <PortalDialog title={initial ? 'Edit assignment' : 'Create assignment'} onClose={onClose}>
    <form className="fw-form fw-assignment-form" onSubmit={submit}>
      <div className="fw-assignment-form-grid">
        <label className="fw-field"><span>Subject</span><select value={subjectId} onChange={event => { const value = event.target.value; const next = subjectAllocations.find(row => row.subjectId === value); setSubjectId(value); setSemesterId(String(next.semesterId)); setSectionId(next.sectionId); setForm(current => ({ ...current, studentIds: [] })) }}>{[...new Map(subjectAllocations.map(row => [row.subjectId, row])).values()].map(row => <option key={row.subjectId} value={row.subjectId}>{row.subjectCode} · {row.subjectName}</option>)}</select></label>
        <label className="fw-field"><span>Semester</span><select value={semesterId} onChange={event => { setSemesterId(event.target.value); const next = subjectAllocations.find(row => row.subjectId === subjectId && String(row.semesterId) === event.target.value); setSectionId(next?.sectionId || ''); setForm(current => ({ ...current, studentIds: [] })) }}>{semesters.map(row => <option key={row.semesterId} value={row.semesterId}>{row.semesterName}</option>)}</select></label>
        <label className="fw-field"><span>Section</span><select value={sectionId} onChange={event => { setSectionId(event.target.value); setForm(current => ({ ...current, studentIds: [] })) }}>{sections.map(row => <option key={row.sectionId} value={row.sectionId}>{row.sectionName}</option>)}</select></label>
        <label className="fw-field"><span>Academic year</span><input value={allocation.academicYear} readOnly /></label>
        <label className="fw-field"><span>Assignment title</span><input required maxLength={120} value={form.title} onChange={set('title')} /></label>
        <label className="fw-field"><span>Assignment type</span><select value={form.type} onChange={set('type')}>{TYPES.map(type => <option key={type}>{type}</option>)}</select></label>
        <label className="fw-field"><span>Start date</span><input required type="date" value={form.startDate} onChange={set('startDate')} /></label>
        <label className="fw-field"><span>Due date</span><input required type="date" min={form.startDate} value={form.dueDate} onChange={set('dueDate')} /></label>
        <label className="fw-field"><span>Submission deadline</span><input required type="date" min={form.startDate} value={form.submissionDeadline || form.dueDate} onChange={set('submissionDeadline')} /></label>
        <label className="fw-field"><span>Maximum marks</span><input required type="number" min="1" max="1000" value={form.maxMarks} onChange={set('maxMarks')} /></label>
        <label className="fw-field"><span>Priority</span><select value={form.priority} onChange={set('priority')}><option>Low</option><option>Medium</option><option>High</option></select></label>
        <label className="fw-field"><span>Difficulty</span><select value={form.difficulty} onChange={set('difficulty')}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
        <label className="fw-field"><span>Status</span><select value={form.status} onChange={set('status')}><option>Draft</option><option>Published</option><option>Closed</option><option>Archived</option></select></label>
        <label className="fw-field fw-assignment-wide"><span>Description</span><textarea rows="2" maxLength={1000} value={form.description} onChange={set('description')} /></label>
        <label className="fw-field fw-assignment-wide"><span>Instructions</span><textarea rows="2" maxLength={1000} value={form.instructions} onChange={set('instructions')} /></label>
        <label className="fw-field"><span>Reference files <small>PDF, DOC, PPT, ZIP and other files up to 5 MB</small></span><input type="file" multiple onChange={addReferenceFiles} disabled={fileBusy} /></label>
        <label className="fw-field fw-assignment-toggle"><span>Allow resubmission</span><input type="checkbox" checked={form.allowResubmission} onChange={event => setForm(current => ({ ...current, allowResubmission: event.target.checked }))} /></label>
      </div>
      {!!form.referenceFiles.length && <div className="fw-assignment-files">{form.referenceFiles.map((file, index) => <span key={`${file.name}-${index}`}><button type="button" onClick={() => downloadFile(file)}>{file.name}</button><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setForm(current => ({ ...current, referenceFiles: current.referenceFiles.filter((_, itemIndex) => itemIndex !== index) }))}><FiX /></button></span>)}</div>}
      <fieldset className="fw-assignment-roster"><legend>Assign students <small>{form.studentIds.length} selected of {roster.length}</small></legend>
        <label className="fw-search fw-assignment-student-search"><FiSearch /><input aria-label="Find students to assign" placeholder="Filter name or roll number" value={studentQuery} onChange={event => setStudentQuery(event.target.value)} /></label>
        <div className="fw-assignment-roster-list">{roster.filter(student => `${student.name} ${student.rollNumber}`.toLowerCase().includes(studentQuery.toLowerCase())).map(student => <label key={student.id}><input type="checkbox" checked={form.studentIds.includes(student.id)} onChange={() => toggleStudent(student.id)} /><span><strong>{student.name}</strong><small>{student.rollNumber}</small></span></label>)}</div>
      </fieldset>
      {error && <p className="fw-inline-error" role="alert">{error}</p>}
      <div className="fw-dialog-actions"><button type="button" className="fw-button" onClick={onClose}>Cancel</button><button className="fw-button fw-button-primary" disabled={fileBusy}>{initial ? 'Save changes' : form.status === 'Published' ? 'Create & publish' : 'Save assignment'}</button></div>
    </form>
  </PortalDialog>
}

function SubmissionDialog({ assignment, student, criteria, onClose, onSave }) {
  const saved = assignment.submissions[student.id] || defaultStatus()
  const [form, setForm] = useState(() => ({ ...defaultStatus(), ...saved, files: [...(saved.files || [])], marks: saved.marks ?? '', grade: saved.grade || '', feedback: saved.feedback || '' }))
  const [gradeOverride, setGradeOverride] = useState(Boolean(saved.gradeOverride))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = key => event => setForm(current => ({ ...current, [key]: event.target.value }))
  const upload = async event => {
    const files = [...(event.target.files || [])]
    if (files.some(file => file.size > 5 * 1024 * 1024)) { setError('Each submission file must be 5 MB or smaller.'); event.target.value = ''; return }
    setBusy(true); setError('')
    try { const records = await Promise.all(files.map(makeFileRecord)); setForm(current => ({ ...current, status: 'Submitted', submittedAt: current.submittedAt || localDateTime(), files: [...current.files, ...records] })) }
    catch (reason) { setError(reason.message || 'Submission file could not be added.') }
    finally { setBusy(false); event.target.value = '' }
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
        <label className="fw-field fw-assignment-wide"><span>Submission file(s)</span><input type="file" multiple onChange={upload} disabled={busy || (!assignment.allowResubmission && form.files.length > 0)} /></label>
        <label className="fw-field"><span>Marks / {assignment.maxMarks}</span><input type="number" min="0" max={assignment.maxMarks} step="0.5" value={form.marks} onChange={set('marks')} /></label>
        <label className="fw-field"><span>Grade</span><select value={gradeOverride ? form.grade : ''} onChange={event => { setGradeOverride(Boolean(event.target.value)); setForm(current => ({ ...current, grade: event.target.value })) }}><option value="">Auto from marks ({gradeFor(form.marks, assignment.maxMarks, criteria) || '—'})</option>{GRADES.map(grade => <option key={grade}>{grade}</option>)}</select></label>
        <label className="fw-field fw-assignment-wide"><span>Faculty feedback</span><textarea rows="2" maxLength={1000} value={form.feedback} onChange={set('feedback')} /></label>
      </div>
      {!!form.files.length && <div className="fw-assignment-files">{form.files.map((file, index) => <span key={`${file.name}-${index}`}><button type="button" onClick={() => downloadFile(file)}><FiDownload /> {file.name}</button><button type="button" aria-label={`Remove ${file.name}`} onClick={() => setForm(current => ({ ...current, files: current.files.filter((_, itemIndex) => itemIndex !== index) }))}><FiX /></button></span>)}</div>}
      {form.evaluatedAt && <p className="fw-assignment-evaluated-note">Last evaluated {form.evaluatedAt}. Saving evaluation again records a re-evaluation.</p>}
      {error && <p className="fw-inline-error" role="alert">{error}</p>}
      <div className="fw-dialog-actions"><button type="button" className="fw-button" onClick={onClose}>Close</button><button type="submit" className="fw-button" disabled={busy}>Save submission</button><button type="button" className="fw-button fw-button-primary" onClick={() => save(true)} disabled={busy}>Save evaluation</button></div>
    </form>
  </PortalDialog>
}

function AssignmentDetails({ assignment, onClose, onManage, onDownload }) {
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

export default function FacultyAssignmentsScreen() {
  const [assignments, setAssignments] = useState(readAssignments)
  const [criteria, setCriteria] = useState(readGrading)
  const [criteriaDraft, setCriteriaDraft] = useState(() => readGrading())
  const [tab, setTab] = useState('assignments')
  const [query, setQuery] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [semesterFilter, setSemesterFilter] = useState('')
  const [sectionFilter, setSectionFilter] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [submissionFilter, setSubmissionFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [submissionAssignment, setSubmissionAssignment] = useState('')
  const [studentQuery, setStudentQuery] = useState('')
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [formTarget, setFormTarget] = useState(undefined)
  const [viewTarget, setViewTarget] = useState(null)
  const [submissionTarget, setSubmissionTarget] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const today = isoToday()
  const persist = next => {
    setAssignments(next)
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { setError('Sample changes are active for this session but could not be saved in browser storage.') }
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
      && (!semesterFilter || String(allocation?.semesterId) === semesterFilter)
      && (!sectionFilter || allocation?.sectionId === sectionFilter)
      && (!yearFilter || row.academicYear === yearFilter)
      && (!typeFilter || row.type === typeFilter)
      && (!statusFilter || row.status === statusFilter)
      && submissionMatch && (!fromDate || row.dueDate >= fromDate) && (!toDate || row.dueDate <= toDate)
  }), [assignments, query, subjectFilter, semesterFilter, sectionFilter, yearFilter, typeFilter, statusFilter, submissionFilter, fromDate, toDate])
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
    return sampleStudents.filter(student => `${student.name} ${student.rollNumber}`.toLowerCase().includes(studentQuery.trim().toLowerCase())).slice(0, 8)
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
  const clearFilters = () => { setQuery(''); setSubjectFilter(''); setSemesterFilter(''); setSectionFilter(''); setYearFilter(''); setTypeFilter(''); setStatusFilter(''); setSubmissionFilter(''); setFromDate(''); setToDate('') }
  const saveCriteria = () => {
    const thresholds = Object.values(criteriaDraft).map(Number)
    if (thresholds.some(value => !Number.isFinite(value) || value < 0 || value > 100) || thresholds.some((value, index) => index > 0 && thresholds[index - 1] <= value)) {
      setError('Grade thresholds must be between 0 and 100 and descend from A+ through C.')
      return
    }
    const nextCriteria = Object.fromEntries(Object.keys(DEFAULT_GRADING).map(key => [key, Number(criteriaDraft[key])]))
    setCriteria(nextCriteria); setCriteriaDraft(nextCriteria)
    setError('')
    try { localStorage.setItem(GRADING_KEY, JSON.stringify(nextCriteria)) } catch { setError('Grade thresholds are active for this session but could not be saved in browser storage.') }
    const nextAssignments = assignments.map(assignment => ({ ...assignment, submissions: Object.fromEntries(Object.entries(assignment.submissions).map(([id, submission]) => [id, submission.evaluatedAt && submission.marks !== '' && !submission.gradeOverride ? { ...submission, grade: gradeFor(submission.marks, assignment.maxMarks, nextCriteria) } : submission])) }))
    persist(nextAssignments)
    setNotice('Grade thresholds saved. Evaluated student grades were recalculated.')
  }
  const saveAssignment = values => {
    setNotice(''); setError('')
    let next
    if (formTarget?.id) {
      next = assignments.map(row => {
        if (row.id !== formTarget.id) return row
        const submissions = Object.fromEntries(values.studentIds.map(id => [id, row.submissions[id] || defaultStatus()]))
        return { ...row, ...values, submissions }
      })
      setNotice('Assignment updated.')
    } else {
      next = [{ ...values, id: newId(), submissions: Object.fromEntries(values.studentIds.map(id => [id, defaultStatus()])) }, ...assignments]
      setNotice(values.status === 'Published' ? 'Assignment published to the selected students.' : 'Assignment saved as a draft.')
    }
    persist(next); setFormTarget(undefined)
  }
  const changeAssignmentStatus = (assignment, status) => {
    persist(assignments.map(row => row.id === assignment.id ? { ...row, status } : row))
    setNotice(`Assignment ${status.toLowerCase()}.`)
  }
  const deleteAssignment = () => {
    if (!deleteTarget) return
    persist(assignments.filter(row => row.id !== deleteTarget.id)); setDeleteTarget(null); setNotice('Assignment and its sample submission history deleted.')
  }
  const saveSubmission = (assignment, student, value) => {
    const wasEvaluated = Boolean(assignment.submissions[student.id]?.evaluatedAt)
    const submission = { ...defaultStatus(), ...(assignment.submissions[student.id] || {}), ...value }
    if (submission.marks !== '' && !submission.grade) submission.grade = gradeFor(Number(submission.marks), assignment.maxMarks, criteria)
    if (submission.status === 'Pending' || submission.status === 'Not Submitted') { submission.submittedAt = ''; submission.files = [] }
    if (submission.submittedAt && submission.submittedAt.slice(0, 10) > assignment.submissionDeadline) submission.status = 'Late'
    if (submission.evaluatedAt) submission.status = submission.status === 'Late' ? 'Late' : 'Submitted'
    if (value.evaluatedAt && wasEvaluated) submission.reEvaluatedAt = isoToday()
    const next = assignments.map(row => row.id === assignment.id ? { ...row, submissions: { ...row.submissions, [student.id]: submission } } : row)
    persist(next); setSubmissionTarget(null); setNotice(value.evaluatedAt ? 'Evaluation saved. Student marks, grade and percentage are updated.' : 'Submission details updated.')
  }
  const openSubmission = (assignment, student) => { setViewTarget(null); setSubmissionTarget({ assignmentId: assignment.id, studentId: student.id }) }
  const activeAssignment = assignments.find(row => row.id === submissionTarget?.assignmentId)
  const activeStudent = studentFor(submissionTarget?.studentId)
  const years = [...new Set(assignments.map(row => row.academicYear))]
  const summary = [
    ['Assignments', metrics.assignments], ['Published', metrics.published], ['Students assigned', metrics.students],
    ['Submissions', metrics.received], ['Pending', metrics.pending], ['Late', metrics.late], ['Evaluated', metrics.evaluated],
  ]

  return <div className="fw-assignments-page">
    <header className="fw-heading fw-assignment-heading"><div><p className="portal-eyebrow">TEACHING WORKSPACE</p><h1>Assignments</h1><p>Manage coursework, submissions and student performance.</p></div><div className="fw-heading-actions"><button className="fw-button" title="Download filtered performance as CSV" onClick={() => exportReport(reportRows, 'assignment-performance')}><FiDownload /> CSV report</button><button className="fw-button" title="Download filtered performance as Excel" onClick={() => exportReport(reportRows, 'assignment-performance', true)}><FiDownload /> Excel report</button><button className="fw-button fw-button-primary" onClick={() => { setError(''); setFormTarget({}) }}><FiPlus /> New assignment</button></div></header>
    {error && <p className="fw-inline-error" role="alert">{error}</p>}{notice && <p className="fw-inline-success" role="status">{notice}</p>}
    <section className="fw-assignment-summary" aria-label="Assignment dashboard statistics">{summary.map(([label, value], index) => <SummaryCard key={label} label={label} value={value} tone={index === 4 && value ? 'is-warning' : ''} />)}</section>
    <div className="fw-tabs fw-assignment-tabs" role="tablist" aria-label="Assignment views">{[['assignments', 'Assignments'], ['submissions', 'Student submissions'], ['students', 'Student performance']].map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-active' : ''} onClick={() => setTab(key)}>{label}</button>)}</div>

    {tab === 'assignments' && <section className="fw-card fw-assignment-library">
      <div className="fw-assignment-filters">
        <label className="fw-search"><FiSearch /><input aria-label="Search assignments" placeholder="Search assignment, student or roll number" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label className="fw-field"><span>Subject</span><select aria-label="Filter subject" value={subjectFilter} onChange={event => setSubjectFilter(event.target.value)}><option value="">All subjects</option>{[...new Map(subjectAllocations.map(row => [row.subjectId, row])).values()].map(row => <option key={row.subjectId} value={row.subjectId}>{row.subjectCode}</option>)}</select></label>
        <label className="fw-field"><span>Semester</span><select aria-label="Filter semester" value={semesterFilter} onChange={event => setSemesterFilter(event.target.value)}><option value="">All semesters</option>{[...new Map(subjectAllocations.map(row => [row.semesterId, row])).values()].map(row => <option key={row.semesterId} value={row.semesterId}>{row.semesterName}</option>)}</select></label>
        <label className="fw-field"><span>Section</span><select aria-label="Filter section" value={sectionFilter} onChange={event => setSectionFilter(event.target.value)}><option value="">All sections</option>{[...new Map(subjectAllocations.map(row => [row.sectionId, row])).values()].map(row => <option key={row.sectionId} value={row.sectionId}>{row.sectionName}</option>)}</select></label>
        <label className="fw-field"><span>Academic year</span><select aria-label="Filter academic year" value={yearFilter} onChange={event => setYearFilter(event.target.value)}><option value="">All years</option>{years.map(year => <option key={year}>{year}</option>)}</select></label>
        <label className="fw-field"><span>Type</span><select aria-label="Filter assignment type" value={typeFilter} onChange={event => setTypeFilter(event.target.value)}><option value="">All types</option>{TYPES.map(type => <option key={type}>{type}</option>)}</select></label>
        <label className="fw-field"><span>Status</span><select aria-label="Filter assignment status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">All statuses</option>{['Draft', 'Published', 'Closed', 'Archived'].map(status => <option key={status}>{status}</option>)}</select></label>
        <label className="fw-field"><span>Submission</span><select aria-label="Filter submission status" value={submissionFilter} onChange={event => setSubmissionFilter(event.target.value)}><option value="">All submissions</option>{[...SUBMISSION_STATES, 'Evaluated'].map(status => <option key={status}>{status}</option>)}</select></label>
        <label className="fw-field"><span>Due from</span><input aria-label="Due date from" type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} /></label>
        <label className="fw-field"><span>Due to</span><input aria-label="Due date to" type="date" value={toDate} onChange={event => setToDate(event.target.value)} /></label>
        {(query || subjectFilter || semesterFilter || sectionFilter || yearFilter || typeFilter || statusFilter || submissionFilter || fromDate || toDate) && <button className="fw-button fw-assignment-clear" onClick={clearFilters}>Clear filters</button>}
      </div>
      {filteredAssignments.length ? <div className="fw-assignment-table-scroll"><table className="fw-assignment-table fw-assignment-list-table"><caption className="fw-assignment-sr-only">Assignment management and submission tracking</caption><thead><tr><th>Assignment</th><th>Subject · semester · section</th><th>Due / deadline</th><th>Students</th><th>Submitted</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {filteredAssignments.map(assignment => {
          const allocation = allocationFor(assignment.allocationId)
          const received = countState(assignment, 'Submitted') + countState(assignment, 'Late')
          return <tr key={assignment.id}><td data-label="Assignment"><strong>{assignment.title}</strong><small>{assignment.type} · {assignment.maxMarks} marks · {assignment.priority} priority</small></td><td data-label="Subject · semester · section">{allocation?.subjectCode} · {allocation?.semesterName} · {allocation?.sectionName}</td><td data-label="Due / deadline"><span className={assignment.dueDate < today && assignment.status === 'Published' ? 'is-overdue' : ''}>{assignment.dueDate}</span><small>Deadline {assignment.submissionDeadline}</small></td><td data-label="Students">{assignment.studentIds.length}</td><td data-label="Submitted">{received} / {assignment.studentIds.length}</td><td data-label="Status"><Status>{assignment.status}</Status></td><td data-label="Actions"><div className="fw-assignment-row-actions"><button className="fw-assignment-icon-button" aria-label={`View ${assignment.title}`} title="View submissions" onClick={() => setViewTarget(assignment)}><FiEye /></button><button className="fw-assignment-icon-button" aria-label={`Edit ${assignment.title}`} title="Edit" onClick={() => { setError(''); setFormTarget(assignment) }}><FiEdit2 /></button>{assignment.status === 'Draft' && <button className="fw-assignment-icon-button" aria-label={`Publish ${assignment.title}`} title="Publish" onClick={() => changeAssignmentStatus(assignment, 'Published')}><FiSend /></button>}{assignment.status === 'Published' && <button className="fw-assignment-icon-button" aria-label={`Close ${assignment.title}`} title="Close" onClick={() => changeAssignmentStatus(assignment, 'Closed')}><FiArchive /></button>}<button className="fw-assignment-icon-button is-danger" aria-label={`Delete ${assignment.title}`} title="Delete" onClick={() => setDeleteTarget(assignment)}><FiTrash2 /></button></div></td></tr>
        })}
      </tbody></table></div> : <div className="fw-assignment-empty"><FiFileText /><strong>{assignments.length ? 'No matching assignments' : 'No assignments yet'}</strong><span>{assignments.length ? 'Adjust or clear the selected filters.' : 'Create an assignment to get started.'}</span></div>}
      <footer className="fw-assignment-table-footer"><span>{filteredAssignments.length} assignments · {reportRows.length} student records</span><span>Changes update student performance and dashboard totals automatically.</span></footer>
    </section>}

    {tab === 'submissions' && <section className="fw-card fw-assignment-library">
      <div className="fw-assignment-filters fw-submission-filters"><label className="fw-search"><FiSearch /><input aria-label="Search submissions" placeholder="Search student, roll number or assignment" value={query} onChange={event => setQuery(event.target.value)} /></label><label className="fw-field"><span>Assignment</span><select value={submissionAssignment} onChange={event => setSubmissionAssignment(event.target.value)}><option value="">All assignments</option>{assignments.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label><label className="fw-field"><span>Status</span><select aria-label="Submission status filter" value={submissionFilter} onChange={event => setSubmissionFilter(event.target.value)}><option value="">All statuses</option>{[...SUBMISSION_STATES, 'Evaluated'].map(status => <option key={status}>{status}</option>)}</select></label><button className="fw-button" onClick={() => exportReport(submissions, 'student-submissions') }><FiDownload /> Export submissions</button></div>
      {submissions.length ? <div className="fw-assignment-table-scroll"><table className="fw-assignment-table fw-assignment-submission-table"><thead><tr><th>Student</th><th>Roll number</th><th>Assignment</th><th>Subject / section</th><th>Status</th><th>Submitted</th><th>Marks / grade</th><th>Actions</th></tr></thead><tbody>{submissions.map(row => <tr key={`${row.assignment.id}-${row.student.id}`}><td data-label="Student">{row.student.name}</td><td data-label="Roll number">{row.student.rollNumber}</td><td data-label="Assignment">{row.assignment.title}</td><td data-label="Subject / section">{row.allocation.subjectCode} · {row.allocation.sectionName}</td><td data-label="Status"><Status>{visibleState(row.submission)}</Status></td><td data-label="Submitted">{row.submission.submittedAt || '—'}</td><td data-label="Marks / grade">{row.submission.evaluatedAt ? `${row.submission.marks} / ${row.assignment.maxMarks} · ${row.submission.grade}` : '—'}</td><td data-label="Actions"><div className="fw-assignment-row-actions">{row.submission.files.map((file, index) => <button key={`${file.name}-${index}`} className="fw-assignment-icon-button" aria-label={`Download ${row.student.name} ${file.name}`} title={`Download ${file.name}`} onClick={() => downloadFile(file)}><FiDownload /></button>)}<button className="fw-assignment-icon-button" aria-label={`Review ${row.student.name} ${row.assignment.title}`} title="Review / evaluate" onClick={() => openSubmission(row.assignment, row.student)}><FiEdit2 /></button></div></td></tr>)}</tbody></table></div> : <div className="fw-assignment-empty"><FiFileText /><strong>No submissions match these filters</strong><span>Try another status or search term.</span></div>}
      <footer className="fw-assignment-table-footer"><span>{submissions.length} student assignment records</span><span>{submissions.filter(row => row.submission.evaluatedAt).length} evaluated</span></footer>
    </section>}

    {tab === 'students' && <section className="fw-card fw-assignment-library">
      <details className="fw-assignment-grade-settings"><summary>Grade thresholds <span>A+ {criteria['A+']}% · A {criteria.A}% · B+ {criteria['B+']}% · B {criteria.B}% · C {criteria.C}%</span></summary><div className="fw-assignment-grade-fields">{Object.keys(DEFAULT_GRADING).map(grade => <label className="fw-field" key={grade}><span>{grade} minimum %</span><input type="number" min="0" max="100" value={criteriaDraft[grade]} onChange={event => setCriteriaDraft(current => ({ ...current, [grade]: event.target.value }))} /></label>)}<span className="fw-assignment-grade-note">Scores below C receive F. Saving recalculates all evaluated grades.</span><button className="fw-button fw-button-primary" onClick={saveCriteria}>Save grade thresholds</button></div></details>
      <label className="fw-search fw-student-history-search"><FiSearch /><input aria-label="Search students" placeholder="Search student name or roll number" value={studentQuery} onChange={event => { setStudentQuery(event.target.value); setSelectedStudentId('') }} /></label>
      {studentMatches.length > 0 && !selectedStudentId && <div className="fw-assignment-table-scroll"><table className="fw-assignment-table fw-assignment-student-performance-table"><thead><tr><th>Student</th><th>Assigned</th><th>Submitted</th><th>Pending</th><th>Late</th><th>Marks</th><th>Grade</th><th>Overall</th></tr></thead><tbody>{studentMatches.map(student => { const performance = performanceForStudent(student.id, allReportRows, criteria); return <tr key={student.id}><td data-label="Student"><button className="fw-assignment-student-pick" onClick={() => setSelectedStudentId(student.id)}><strong>{student.name}</strong><small>{student.rollNumber} · {student.sectionName}</small></button></td><td data-label="Assigned">{performance.assigned}</td><td data-label="Submitted">{performance.submitted}</td><td data-label="Pending">{performance.pending}</td><td data-label="Late">{performance.late}</td><td data-label="Marks">{performance.maximum ? `${performance.marks} / ${performance.maximum}` : '—'}</td><td data-label="Grade">{performance.grade}</td><td data-label="Overall">{performance.percentage}</td></tr> })}</tbody></table></div>}
      {!selectedStudentId ? <div className="fw-assignment-empty"><FiSearch /><strong>Find a student to view assignment history</strong><span>Search by name or roll number, then select a student.</span></div> : <>
        <header className="fw-assignment-student-heading"><div><h2>{studentFor(selectedStudentId)?.name}</h2><p>{studentFor(selectedStudentId)?.rollNumber} · {studentFor(selectedStudentId)?.sectionName}</p></div><button className="fw-button" onClick={() => setSelectedStudentId('')}>Change student</button></header>
        <div className="fw-assignment-student-summary">{[['Received', studentTotals.received], ['Submitted', studentTotals.submitted], ['Pending', studentTotals.pending], ['Late', studentTotals.late], ['Evaluated', studentTotals.evaluated], ['Marks', studentTotals.max ? `${studentTotals.marks} / ${studentTotals.max}` : '—'], ['Overall', studentTotals.max ? `${Math.round(studentTotals.marks / studentTotals.max * 100)}%` : '—']].map(([label, value]) => <SummaryCard key={label} label={label} value={value} />)}</div>
        {studentRows.length ? <div className="fw-assignment-table-scroll"><table className="fw-assignment-table fw-assignment-submission-table"><thead><tr><th>Assignment / subject</th><th>Type · due date</th><th>Status</th><th>Submitted files</th><th>Marks</th><th>Grade / feedback</th><th>Action</th></tr></thead><tbody>{studentRows.map(row => <tr key={`${row.assignment.id}-${selectedStudentId}`}><td data-label="Assignment / subject"><strong>{row.assignment.title}</strong><small>{row.allocation.subjectCode} · {row.allocation.semesterName} · {row.allocation.sectionName}</small></td><td data-label="Type · due date">{row.assignment.type}<small>{row.assignment.dueDate}</small></td><td data-label="Status"><Status>{visibleState(row.submission)}</Status><small>{row.submission.submittedAt || 'No submission date'}</small></td><td data-label="Submitted files">{row.submission.files.map((file, index) => <button className="fw-assignment-file-link" key={`${file.name}-${index}`} onClick={() => downloadFile(file)}><FiDownload />{file.name}</button>)}</td><td data-label="Marks">{row.submission.marks === '' ? '—' : `${row.submission.marks} / ${row.assignment.maxMarks}`}</td><td data-label="Grade / feedback">{row.submission.grade || '—'}<small>{row.submission.feedback || ''}</small></td><td data-label="Action"><button className="fw-assignment-icon-button" aria-label={`Review ${row.assignment.title}`} title="Review / re-evaluate" onClick={() => openSubmission(row.assignment, row.student)}><FiEdit2 /></button></td></tr>)}</tbody></table></div> : <div className="fw-assignment-empty"><strong>No assignment history</strong><span>No assignments have been assigned to this student.</span></div>}
      </>}
    </section>}

    {formTarget !== undefined && <AssignmentForm initial={formTarget.id ? formTarget : null} onClose={() => setFormTarget(undefined)} onSave={saveAssignment} />}
    {viewTarget && <AssignmentDetails assignment={viewTarget} onClose={() => setViewTarget(null)} onManage={student => openSubmission(viewTarget, student)} onDownload={downloadFile} />}
    {activeAssignment && activeStudent && <SubmissionDialog key={`${activeAssignment.id}-${activeStudent.id}`} assignment={activeAssignment} student={activeStudent} criteria={criteria} onClose={() => setSubmissionTarget(null)} onSave={value => saveSubmission(activeAssignment, activeStudent, value)} />}
    {deleteTarget && <PortalDialog title="Delete assignment?" onClose={() => setDeleteTarget(null)}><p className="fw-assignment-delete-copy">Delete <strong>{deleteTarget.title}</strong> and its sample submission history?</p><div className="fw-dialog-actions"><button className="fw-button" onClick={() => setDeleteTarget(null)}>Cancel</button><button className="fw-button fw-button-primary" onClick={deleteAssignment}><FiTrash2 /> Delete assignment</button></div></PortalDialog>}
  </div>
}
