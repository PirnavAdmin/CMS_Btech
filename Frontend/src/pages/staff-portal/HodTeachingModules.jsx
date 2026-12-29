import { useEffect, useMemo, useState } from 'react'
import FacultyAssignmentsScreen from '../../features/faculty/FacultyAssignmentsScreen.jsx'
import { useLiveFacultyService } from '../../features/faculty/services/liveFacultyService.js'
import { facultyPayrollApi, marksApi } from '../../api/apiEndpoints.js'
import { syllabusApi } from '../../services/syllabusApi.js'
import { getUserCollegeId } from '../../auth/auth.js'
import { list as scopedList, record as scopedRecord } from '../../services/scopedModulesService.js'
import { useScreenAccess } from '../../auth/ScreenAccess.jsx'
import { useAcademic } from '../../context/AcademicContext.jsx'

const rows = value => Array.isArray(value) ? value : []
const download = (result, name) => {
  if (!result?.blob) throw new Error('The material download did not return a file.')
  const url = URL.createObjectURL(result.blob)
  const link = document.createElement('a')
  link.href = url; link.download = name || 'study-material'; link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1200)
}

export function HodTeachingSubjects() {
  const service = useLiveFacultyService()
  const [state, setState] = useState({ loading: true, error: '', data: null })
  useEffect(() => {
    let active = true
    service.getSubjects().then(data => { if (active) setState({ loading: false, error: '', data }) })
      .catch(error => { if (active) setState({ loading: false, error: error.message || 'Could not load your teaching allocations.', data: null }) })
    return () => { active = false }
  }, [service])
  if (state.loading) return <section className="hod-card" role="status">Loading assigned teaching subjects…</section>
  if (state.error) return <section className="hod-card" role="alert"><p>{state.error}</p></section>
  const allocations = rows(state.data?.allocations)
  return <section className="hod-card"><header className="hod-card-head"><div><h2>My teaching allocations</h2><p>Subjects and sections assigned to your signed-in teaching faculty account.</p></div><span className="hod-badge">{allocations.length} allocations</span></header>
    <div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Subject</th><th>Section</th><th>Semester</th><th>Academic year</th><th>Periods / week</th><th>Status</th></tr></thead><tbody>{allocations.map(row => <tr key={row.allocationId ?? row.id}><td><b>{row.subjectName || row.subject || '—'}</b><small>{row.subjectCode || ''}</small></td><td>{row.sectionName || row.section || row.sectionId || '—'}</td><td>{row.semesterName || row.semesterNumber || '—'}</td><td>{row.academicYearName || row.academicYear || '—'}</td><td>{row.periodsPerWeek ?? '—'}</td><td>{row.status ?? 'Active'}</td></tr>)}</tbody></table>{!allocations.length && <p className="hod-empty">No teaching allocations were returned.</p>}</div>
  </section>
}

export function HodTeachingAssignments() {
  return <section className="hod-card hod-assignment-shell"><header className="hod-card-head"><div><h2>Teaching assignments and grading</h2><p>Uses your assigned subjects, student rosters and assignment permissions.</p></div></header><FacultyAssignmentsScreen permissionPath="/staff-portal/hod-assignments" /></section>
}

export function HodTeachingMaterials() {
  const service = useLiveFacultyService()
  const [state, setState] = useState({ loading: true, error: '', materials: [], subjects: [], allocations: [] })
  const [form, setForm] = useState({ subjectId: '', title: '', sections: [], file: null })
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const load = async () => {
    setState(current => ({ ...current, loading: true, error: '' }))
    try {
      const [materials, teaching] = await Promise.all([service.getStudyMaterials(), service.getSubjects()])
      setState({ loading: false, error: '', materials, subjects: teaching.subjects || [], allocations: teaching.allocations || [] })
    } catch (reason) { setState(current => ({ ...current, loading: false, error: reason.message || 'Could not load study materials.' })) }
  }
  useEffect(() => { void load() }, [service]) // eslint-disable-line react-hooks/exhaustive-deps
  const subjectAllocations = useMemo(() => state.allocations.filter(row => String(row.subjectId) === String(form.subjectId)), [state.allocations, form.subjectId])
  const chosenSections = subjectAllocations.map(row => ({ id: String(row.sectionId), name: row.sectionName || `Section ${row.sectionId}` }))
  const change = key => event => setForm(current => ({ ...current, [key]: event.target.value }))
  const save = async event => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      if (editing) await service.updateStudyMaterial(editing.id, { title: form.title, visibleSections: form.sections })
      else {
        if (!form.file) throw new Error('Choose a material file to upload.')
        await service.uploadStudyMaterial({ title: form.title, subjectId: form.subjectId, visibleSections: form.sections, file: form.file })
      }
      setNotice(editing ? 'Study material updated.' : 'Study material uploaded.')
      setEditing(null); setForm({ subjectId: '', title: '', sections: [], file: null }); await load()
    } catch (reason) { setError(reason.message || 'Could not save the study material.') }
    finally { setBusy(false) }
  }
  const edit = row => { setEditing(row); setForm({ subjectId: String(row.subjectId || ''), title: row.title || '', sections: (row.visibleSections || []).map(String), file: null }) }
  const remove = async row => {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try { await service.deleteStudyMaterial(row.id); setNotice('Study material deleted.'); await load() }
    catch (reason) { setError(reason.message || 'Could not delete this material.') }
    finally { setBusy(false) }
  }
  return <div className="hod-grid hod-grid--wide">
    <section className="hod-card"><header className="hod-card-head"><div><h2>{editing ? 'Edit study material' : 'Upload study material'}</h2><p>Only subjects and sections assigned to your teaching account can be selected.</p></div></header>
      <form className="hod-form" onSubmit={save}><label>Subject<select required disabled={Boolean(editing)} value={form.subjectId} onChange={event => setForm({ subjectId: event.target.value, title: form.title, sections: [], file: null })}><option value="">Choose assigned subject</option>{state.subjects.map(row => <option key={row.id} value={row.id}>{row.code ? `${row.code} · ` : ''}{row.name}</option>)}</select></label><label>Title<input required maxLength="250" value={form.title} onChange={change('title')} /></label><label>Visible sections<select required multiple value={form.sections} onChange={event => setForm(current => ({ ...current, sections: Array.from(event.target.selectedOptions, option => option.value) }))}>{chosenSections.map(section => <option key={section.id} value={section.id}>{section.name}</option>)}</select></label>{!editing && <label>File<input required type="file" accept=".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.zip" onChange={event => setForm(current => ({ ...current, file: event.target.files?.[0] || null }))} /></label>}{error && <p className="hod-form-error" role="alert">{error}</p>}{notice && <p className="hod-form-success" role="status">{notice}</p>}<div className="hod-elective-actions"><button className="hod-primary" disabled={busy || state.loading}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Upload material'}</button>{editing && <button className="hod-secondary" type="button" onClick={() => { setEditing(null); setForm({ subjectId: '', title: '', sections: [], file: null }) }}>Cancel edit</button>}</div><small className="hod-form-help">File types: PDF, Office documents, or ZIP. Backend limit: 10 MB.</small></form>
    </section>
    <section className="hod-card"><header className="hod-card-head"><div><h2>My study materials</h2><p>Materials uploaded by your teaching account.</p></div><span className="hod-badge">{state.materials.length} files</span></header>{state.error ? <p className="hod-form-error" role="alert">{state.error}</p> : <div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Material</th><th>Subject</th><th>Sections</th><th>Uploaded</th><th>Actions</th></tr></thead><tbody>{state.materials.map(row => <tr key={row.id}><td><b>{row.title}</b><small>{row.fileName} · {row.type}</small></td><td>{row.subjectName || row.subjectId}</td><td>{(row.visibleSections || []).join(', ') || '—'}</td><td>{row.uploadedAt ? new Date(row.uploadedAt).toLocaleDateString() : '—'}</td><td><div className="hod-inline-actions"><button className="hod-row-action" type="button" disabled={busy} onClick={async () => { try { setError(''); const file = await service.downloadStudyMaterial(row.id); download(file, row.fileName) } catch (reason) { setError(reason.message || 'Download failed.') } }}>Download</button><button className="hod-row-action" type="button" disabled={busy} onClick={() => edit(row)}>Edit</button><button className="hod-row-action" type="button" disabled={busy} onClick={() => void remove(row)}>Delete</button></div></td></tr>)}</tbody></table>{!state.materials.length && <p className="hod-empty">No study materials uploaded yet.</p>}</div>}</section>
  </div>
}

export function HodSyllabusLibrary({ identity = {} }) {
  const academic = useAcademic() || {}
  const [rowsState, setRowsState] = useState({ loading: true, error: '', rows: [] })
  const [revision, setRevision] = useState(0)
  const [busyId, setBusyId] = useState('')
  useEffect(() => {
    let active = true
    setRowsState(current => ({ ...current, loading: true, error: '' }))
    syllabusApi.list({ departmentId: Number(identity.departmentId) || undefined, academicYearId: Number(academic.selectedAcademicYearId) || undefined })
      .then(rows => { if (active) setRowsState({ loading: false, error: '', rows }) })
      .catch(error => { if (active) setRowsState({ loading: false, error: error.message || 'Syllabus records could not be loaded.', rows: [] }) })
    return () => { active = false }
  }, [academic.selectedAcademicYearId, identity.departmentId, revision])
  const openDocument = async document => {
    setBusyId(String(document.documentId))
    try { const file = await syllabusApi.downloadDocument(document.documentId); download(file, document.fileName) }
    catch (error) { setRowsState(current => ({ ...current, error: error.message || 'Syllabus document download failed.' })) }
    finally { setBusyId('') }
  }
  return <section className="hod-card"><header className="hod-card-head"><div><h2>Department syllabi</h2><p>Read-only syllabus records and documents scoped by the backend to your mapped HOD department.</p></div><button className="hod-row-action" type="button" onClick={() => setRevision(value => value + 1)}>Refresh</button></header>{rowsState.error && <p className="hod-form-error" role="alert">{rowsState.error}</p>}{rowsState.loading ? <p role="status">Loading syllabus records…</p> : <div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Syllabus</th><th>Course / branch</th><th>Semester</th><th>Version</th><th>Status</th><th>Documents</th></tr></thead><tbody>{rowsState.rows.map(row => <tr key={row.syllabusId}><td><b>{row.title}</b><small>{row.category}{row.subjectId ? ` · Subject ${row.subjectId}` : ''}</small></td><td>{row.courseName || row.courseId}{row.branchName ? ` · ${row.branchName}` : ''}</td><td>{row.semesterName || row.semesterId}</td><td>{row.version}</td><td>{row.status}</td><td>{(row.documents || []).map(document => <button key={document.documentId} className="hod-row-action" type="button" disabled={busyId === String(document.documentId)} onClick={() => void openDocument(document)}>{document.fileName} · Download</button>)}{!row.documents?.length && 'No files'}</td></tr>)}</tbody></table>{!rowsState.rows.length && <p className="hod-empty">No syllabus records were returned for this department/year.</p>}</div>}</section>
}

export function HodLibraryCatalog() {
  const collegeId = getUserCollegeId()
  const [state, setState] = useState({ loading: true, error: '', books: [] })
  const [search, setSearch] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    setState(current => ({ ...current, loading: true, error: '' }))
    scopedList('library/books', { collegeId, pageSize: 200 }).then(rows => {
      if (active) setState({ loading: false, error: '', books: rows.map(scopedRecord) })
    }).catch(error => { if (active) setState({ loading: false, error: error.message || 'Library catalog could not be loaded.', books: [] }) })
    return () => { active = false }
  }, [collegeId, revision])
  const books = useMemo(() => state.books.filter(row => `${row.title || ''} ${row.author || ''} ${row.isbn || ''} ${row.categoryName || ''}`.toLowerCase().includes(search.trim().toLowerCase())), [state.books, search])
  return <section className="hod-card"><header className="hod-card-head"><div><h2>Library catalog</h2><p>College library books and current availability.</p></div><button className="hod-row-action" type="button" onClick={() => setRevision(value => value + 1)}>Refresh</button></header><label className="hod-module-search"><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search title, author, ISBN or category" aria-label="Search library catalog" /></label>{state.error && <p className="hod-form-error" role="alert">{state.error}</p>}{state.loading ? <p role="status">Loading library catalog…</p> : <div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Book</th><th>Author</th><th>Category</th><th>ISBN</th><th>Copies</th><th>Available</th></tr></thead><tbody>{books.map(row => <tr key={row.bookId ?? row.id}><td><b>{row.title || '—'}</b></td><td>{row.author || '—'}</td><td>{row.categoryName || '—'}</td><td>{row.isbn || '—'}</td><td>{row.totalCopies ?? row.total_copies ?? '—'}</td><td>{row.availableCopies ?? row.available_copies ?? '—'}</td></tr>)}</tbody></table>{!books.length && <p className="hod-empty">No books match this search.</p>}</div>}</section>
}

export function HodMyPayslips() {
  const [state, setState] = useState({ loading: true, error: '', summary: null })
  const [selected, setSelected] = useState(null)
  const [busyId, setBusyId] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    setState({ loading: true, error: '', summary: null })
    facultyPayrollApi.getMySummary({}).then(summary => { if (active) setState({ loading: false, error: '', summary }) })
      .catch(error => { if (active) setState({ loading: false, error: error.message || 'Your payslips could not be loaded.', summary: null }) })
    return () => { active = false }
  }, [revision])
  const records = Array.isArray(state.summary?.payslips) ? state.summary.payslips : []
  const openPayslip = async row => {
    const id = row.payrollId ?? row.id
    setBusyId(String(id)); setSelected(row)
    try { setSelected(await facultyPayrollApi.getMyPayslip(id)) }
    catch (error) { setState(current => ({ ...current, error: error.message || 'Payslip details could not be loaded.' })) }
    finally { setBusyId('') }
  }
  const downloadPayslip = async row => {
    const id = row.payrollId ?? row.id
    setBusyId(String(id)); setState(current => ({ ...current, error: '' }))
    try {
      const file = await facultyPayrollApi.downloadMyPayslip(id)
      const url = URL.createObjectURL(file.blob); const link = document.createElement('a')
      link.href = url; link.download = `payslip-${row.payrollMonth || id}.pdf`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1200)
    } catch (error) { setState(current => ({ ...current, error: error.message || 'Payslip PDF download failed.' })) }
    finally { setBusyId('') }
  }
  return <div className="hod-grid hod-grid--wide"><section className="hod-card"><header className="hod-card-head"><div><h2>My payslips</h2><p>Personal payroll records returned for your signed-in account only.</p></div><button className="hod-row-action" type="button" onClick={() => setRevision(value => value + 1)}>Refresh</button></header>{state.error && <p className="hod-form-error" role="alert">{state.error}</p>}{state.loading ? <p role="status">Loading personal payslips…</p> : <div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Payroll month</th><th>Gross</th><th>Deductions</th><th>Net salary</th><th>Status</th><th>Actions</th></tr></thead><tbody>{records.map(row => { const id = String(row.payrollId ?? row.id); return <tr key={id}><td>{row.payrollMonth}</td><td>{row.grossSalary ?? '—'}</td><td>{row.deductions ?? row.totalDeductions ?? '—'}</td><td>{row.netSalary ?? '—'}</td><td>{row.status}</td><td><div className="hod-inline-actions"><button className="hod-row-action" type="button" disabled={busyId === id} onClick={() => void openPayslip(row)}>Details</button>{String(row.status).toUpperCase() === 'PAID' && <button className="hod-row-action" type="button" disabled={busyId === id} onClick={() => void downloadPayslip(row)}>Download PDF</button>}</div></td></tr> })}</tbody></table>{!records.length && <p className="hod-empty">No payslips are available for your account.</p>}</div>}</section>{selected && <section className="hod-card"><header className="hod-card-head"><div><h2>Payslip details</h2><p>{selected.payrollMonth}</p></div><button className="hod-row-action" type="button" onClick={() => setSelected(null)}>Close</button></header><dl className="hod-elective-summary">{[['Employee', selected.fullName], ['Employee ID', selected.employeeId], ['Department', selected.department], ['Designation', selected.designation], ['Payment date', selected.paidAt || selected.scheduledPayday], ['Reference', selected.paymentReference], ['Gross salary', selected.grossSalary], ['Deductions', selected.deductions], ['Net salary', selected.netSalary]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl></section>}</div>
}

export function HodMarksEntry() {
  const service = useLiveFacultyService()
  const { canAction } = useScreenAccess()
  const canEnter = canAction('/staff-portal/hod-marks', 'create') || canAction('/staff-portal/hod-marks', 'edit')
  const canApprove = canAction('/staff-portal/hod-marks', 'edit')
  const [base, setBase] = useState({ loading: true, error: '', exams: [], allocations: [], students: [] })
  const [examId, setExamId] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [marks, setMarks] = useState([])
  const [approvals, setApprovals] = useState([])
  const [form, setForm] = useState({ studentId: '', marksObtained: '', maxMarks: '100', grade: '', remarks: '' })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    Promise.all([service.getSubjects(), service.getStudents(), service.getExams()]).then(([teaching, roster, examData]) => {
      if (!active) return
      const allocations = teaching.allocations || []
      const exams = examData.exams || []
      setBase({ loading: false, error: '', exams, allocations, students: roster.students || [] })
      setExamId(current => current || String(exams[0]?.examId ?? exams[0]?.id ?? ''))
      setSectionId(current => current || String(allocations[0]?.sectionId || ''))
      setSubjectId(current => current || String(allocations[0]?.subjectId || ''))
    }).catch(reason => { if (active) setBase({ loading: false, error: reason.message || 'Teaching marks scope could not be loaded.', exams: [], allocations: [], students: [] }) })
    return () => { active = false }
  }, [service])
  const availableSubjects = useMemo(() => [...new Map(base.allocations.filter(row => !sectionId || String(row.sectionId) === sectionId).map(row => [String(row.subjectId), row])).values()], [base.allocations, sectionId])
  const students = useMemo(() => base.students.filter(row => !sectionId || String(row.sectionId) === sectionId), [base.students, sectionId])
  const refresh = async () => {
    if (!examId) { setMarks([]); setApprovals([]); return }
    const [markRows, approvalRows] = await Promise.all([
      marksApi.list({ examId, sectionId: sectionId || undefined, subjectId: subjectId || undefined }),
      marksApi.pendingApprovals({ examId, sectionId: sectionId || undefined, subjectId: subjectId || undefined }),
    ])
    setMarks(markRows); setApprovals(approvalRows)
  }
  useEffect(() => { let active = true; setError(''); refresh().catch(reason => { if (active) setError(reason.message || 'Marks records could not be loaded.') }); return () => { active = false } }, [examId, sectionId, subjectId, revision])
  const mutate = async action => {
    setBusy(true); setError(''); setNotice('')
    try { await action(); setNotice('Marks workflow updated.'); await refresh() }
    catch (reason) { setError(reason.message || 'Marks update failed.') }
    finally { setBusy(false) }
  }
  const saveMark = event => {
    event.preventDefault()
    if (!examId || !form.studentId || !subjectId || !sectionId) { setError('Choose an exam, allocated subject, section and student.'); return }
    void mutate(() => marksApi.create({ examId: Number(examId), studentId: Number(form.studentId), subjectId: Number(subjectId), sectionId: Number(sectionId), marksObtained: Number(form.marksObtained), maxMarks: Number(form.maxMarks), grade: form.grade || null, remarks: form.remarks || null }))
  }
  const submitMark = row => mutate(() => marksApi.workflow('submit', { examId: Number(examId), markIds: [Number(row.markId)], sectionId: Number(row.sectionId || sectionId), subjectId: Number(row.subjectId || subjectId) }))
  const decide = (row, status) => mutate(() => marksApi.updateApproval(row.approvalId, { status, remarks: status === 'APPROVED' ? 'Reviewed by HOD.' : 'Please correct and resubmit.', expectedVersion: row.versionNo }))
  return <div className="hod-grid hod-grid--wide"><section className="hod-card"><header className="hod-card-head"><div><h2>Marks entry and review</h2><p>Exam and roster data come from your teaching allocations; HOD review decisions use the marks approval API.</p></div><button className="hod-row-action" type="button" onClick={() => setRevision(value => value + 1)}>Refresh</button></header>{base.error && <p className="hod-form-error" role="alert">{base.error}</p>}{error && <p className="hod-form-error" role="alert">{error}</p>}{notice && <p className="hod-form-success" role="status">{notice}</p>}{base.loading ? <p role="status">Loading your teaching scope…</p> : <>
    <div className="hod-elective-form-grid"><label>Exam<select value={examId} onChange={event => setExamId(event.target.value)}><option value="">Choose exam</option>{base.exams.map(row => <option key={row.examId ?? row.id} value={row.examId ?? row.id}>{row.examName || row.name || `Exam ${row.examId ?? row.id}`}</option>)}</select></label><label>Section<select value={sectionId} onChange={event => { const nextSection = event.target.value; const nextSubjects = [...new Map(base.allocations.filter(row => !nextSection || String(row.sectionId) === nextSection).map(row => [String(row.subjectId), row])).values()]; setSectionId(nextSection); setSubjectId(current => nextSubjects.some(row => String(row.subjectId) === current) ? current : String(nextSubjects[0]?.subjectId || '')); setForm(current => ({ ...current, studentId: '' })) }}><option value="">All allocated sections</option>{[...new Map(base.allocations.map(row => [String(row.sectionId), row])).values()].map(row => <option key={row.sectionId} value={row.sectionId}>{row.sectionName || row.sectionId}</option>)}</select></label><label>Subject<select value={subjectId} onChange={event => setSubjectId(event.target.value)}><option value="">All allocated subjects</option>{availableSubjects.map(row => <option key={row.subjectId} value={row.subjectId}>{row.subjectCode ? `${row.subjectCode} · ` : ''}{row.subjectName}</option>)}</select></label></div>
    {canEnter && <form className="hod-form hod-form-row" onSubmit={saveMark}><label>Student<select required value={form.studentId} onChange={event => setForm({ ...form, studentId: event.target.value })}><option value="">Choose assigned student</option>{students.map(row => <option key={row.id} value={row.id}>{row.name} · {row.rollNumber}</option>)}</select></label><label>Marks<input required type="number" min="0" step="0.01" value={form.marksObtained} onChange={event => setForm({ ...form, marksObtained: event.target.value })} /></label><label>Maximum<input required type="number" min="0.01" step="0.01" value={form.maxMarks} onChange={event => setForm({ ...form, maxMarks: event.target.value })} /></label><label>Grade<input value={form.grade} onChange={event => setForm({ ...form, grade: event.target.value })} /></label><label>Remarks<input value={form.remarks} onChange={event => setForm({ ...form, remarks: event.target.value })} /></label><button className="hod-primary" disabled={busy || !examId || !sectionId || !subjectId}>Save mark</button></form>}
    <div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Student</th><th>Subject</th><th>Marks</th><th>Grade</th><th>Workflow</th><th>Action</th></tr></thead><tbody>{marks.map(row => <tr key={row.markId}><td>{row.studentName}<small>{row.studentCode}</small></td><td>{row.subjectName}</td><td>{row.marksObtained} / {row.maxMarks}</td><td>{row.grade || '—'}</td><td>{row.workflowStatus}</td><td>{canEnter && String(row.workflowStatus).toUpperCase() === 'DRAFT' && <button className="hod-row-action" type="button" disabled={busy} onClick={() => void submitMark(row)}>Submit for review</button>}</td></tr>)}</tbody></table>{!marks.length && <p className="hod-empty">No marks found for the selected exam and teaching scope.</p>}</div>
    <header className="hod-card-head"><div><h2>Pending approvals</h2><p>Approval list is filtered to the selected exam, section and subject.</p></div><span className="hod-badge">{approvals.length}</span></header><div className="hod-table-scroll"><table className="hod-table"><thead><tr><th>Student</th><th>Subject</th><th>Marks</th><th>Submitted</th><th>Decision</th></tr></thead><tbody>{approvals.map(row => <tr key={row.approvalId}><td>{row.studentName}<small>{row.studentCode}</small></td><td>{row.subjectName}</td><td>{row.marksObtained} / {row.maxMarks}</td><td>{row.submittedByName || 'Faculty'}</td><td>{canApprove ? <div className="hod-inline-actions"><button className="hod-row-action" disabled={busy} onClick={() => void decide(row, 'APPROVED')}>Approve</button><button className="hod-row-action" disabled={busy} onClick={() => void decide(row, 'REJECTED')}>Return</button></div> : 'View only'}</td></tr>)}</tbody></table>{!approvals.length && <p className="hod-empty">No marks approvals are pending.</p>}</div></>}
  </section></div>
}
