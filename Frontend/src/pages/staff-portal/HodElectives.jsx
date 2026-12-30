import { useCallback, useEffect, useMemo, useState } from 'react'
import PaginatedTableRows from './PaginatedTableRows.jsx'
import {
  academicYearApi,
  branchApi,
  electiveProposalApi,
  facultyMasterApi,
  facultyApi,
  subjectApi,
} from '../../api/apiEndpoints.js'

const rows = value => {
  if (Array.isArray(value)) return value
  for (const key of ['data', 'items', 'records', 'results', 'rows', 'content']) {
    if (Array.isArray(value?.[key])) return value[key]
  }
  return []
}
const record = value => value?.proposal || value?.data?.proposal || value?.data || value || {}
const field = (value, ...keys) => keys.map(key => value?.[key]).find(item => item !== undefined && item !== null && item !== '')
const idOf = value => field(value, 'id', 'Id', 'proposalId', 'ProposalId')
const optionId = value => field(value, 'subjectId', 'SubjectId', 'id', 'Id')
const optionName = value => field(value, 'subjectName', 'SubjectName', 'name', 'Name', 'subjectCode', 'SubjectCode')
const facultyId = value => field(value, 'facultyId', 'FacultyId', 'id', 'Id')
const facultyName = value => field(value, 'facultyName', 'FacultyName', 'name', 'Name', 'fullName', 'FullName')
const inputDate = value => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}
const isoDate = value => value ? new Date(value).toISOString() : ''
const emptyDraft = departmentId => ({
  departmentId: Number(departmentId) || '', academicYearId: '', branchId: '', semesterId: '',
  title: '', opensAt: '', closesAt: '', options: [],
})

const steps = [
  ['hod-elective-proposal', 'Proposal'], ['hod-elective-capacity', 'Faculty & capacity'],
  ['hod-elective-submit', 'Submit'], ['hod-elective-principal-review', 'Review status'],
  ['hod-elective-publish', 'Publish'], ['hod-elective-preferences', 'Preferences'],
  ['hod-elective-allocation', 'Allocation'], ['hod-elective-results', 'Results'],
]

export default function HodElectives({ departmentId, screen = 'hod-elective-proposal', onOpen = () => {} }) {
  const scopeId = Number(departmentId) || 0
  const [catalog, setCatalog] = useState({ years: [], branches: [], semesters: [], subjects: [], faculty: [] })
  const [catalogError, setCatalogError] = useState('')
  const [proposals, setProposals] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [detail, setDetail] = useState(null)
  const [draft, setDraft] = useState(() => emptyDraft(scopeId))
  const [note, setNote] = useState('')
  const [monitor, setMonitor] = useState(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const proposal = record(detail)
  const proposalOptions = rows(detail?.options ?? detail?.data?.options)
  const currentStage = field(proposal, 'stage', 'Stage') || 'Draft'
  const revision = Number(field(proposal, 'revision', 'Revision') || 0)
  const stepIndex = Math.max(0, steps.findIndex(([key]) => key === screen))
  const semesterOptions = useMemo(() => catalog.semesters.filter(row => {
    const branch = field(row, 'branchId', 'BranchId')
    const year = field(row, 'academicYearId', 'AcademicYearId')
    const status = field(row, 'status', 'Status')
    return (!branch || String(branch) === String(draft.branchId)) &&
      (!year || String(year) === String(draft.academicYearId)) &&
      (status === undefined || Number(status) === 1 || String(status).toLowerCase() === 'active')
  }), [catalog.semesters, draft.branchId, draft.academicYearId])
  const electiveSubjects = useMemo(() => catalog.subjects.filter(row => {
    const electiveType = String(field(row, 'electiveType', 'ElectiveType', 'elective', 'Elective') || '').toLowerCase()
    if (electiveType && !electiveType.includes('elective')) return false
    const branch = field(row, 'branchId', 'BranchId')
    const semester = field(row, 'semesterId', 'SemesterId', 'primarySemesterId', 'PrimarySemesterId')
    return (!branch || String(branch) === String(draft.branchId)) && (!semester || String(semester) === String(draft.semesterId))
  }), [catalog.subjects, draft.branchId, draft.semesterId])
  const departmentFaculty = useMemo(() => catalog.faculty.filter(row => {
    const department = field(row, 'departmentId', 'DepartmentId')
    return !department || String(department) === String(scopeId)
  }), [catalog.faculty, scopeId])
  const departmentBranches = useMemo(() => catalog.branches.filter(row => {
    const department = field(row, 'departmentId', 'DepartmentId')
    return !department || String(department) === String(scopeId)
  }), [catalog.branches, scopeId])
  const subjectMap = useMemo(() => new Map(catalog.subjects.map(row => [String(optionId(row)), row])), [catalog.subjects])
  const facultyMap = useMemo(() => new Map(catalog.faculty.map(row => [String(facultyId(row)), row])), [catalog.faculty])

  const loadCatalog = useCallback(async () => {
    const calls = await Promise.allSettled([
      academicYearApi.getAll(), branchApi.getAll(), facultyMasterApi.getSemesters(),
      subjectApi.list({}), facultyApi.getAll({ departmentId: scopeId }),
    ])
    const values = calls.map(result => result.status === 'fulfilled' ? rows(result.value) : [])
    setCatalog({ years: values[0], branches: values[1], semesters: values[2], subjects: values[3], faculty: values[4] })
    const failed = calls.filter(result => result.status === 'rejected')
    setCatalogError(failed.length ? 'Some lookup APIs could not be loaded. Refresh the page and check access to the lookup endpoints.' : '')
  }, [scopeId])

  const load = useCallback(async preferredId => {
    setLoading(true)
    setError('')
    try {
      if (!scopeId) throw new Error('HOD department mapping was not found. Ask an administrator to confirm the department mapping.')
      const result = rows(await electiveProposalApi.list({ departmentId: scopeId, page: 1, size: 100 }))
      setProposals(result)
      const nextId = preferredId === null ? '' : preferredId || selectedId || idOf(result[0]) || ''
      if (nextId) {
        const next = await electiveProposalApi.get(nextId)
        setDetail(next)
        const p = record(next)
        setSelectedId(String(idOf(p) || nextId))
        setDraft({
          departmentId: p.departmentId ?? p.DepartmentId ?? scopeId,
          academicYearId: p.academicYearId ?? p.AcademicYearId ?? '',
          branchId: p.branchId ?? p.BranchId ?? '', semesterId: p.semesterId ?? p.SemesterId ?? '',
          title: p.title ?? p.Title ?? '', opensAt: inputDate(p.opensAt ?? p.OpensAt), closesAt: inputDate(p.closesAt ?? p.ClosesAt),
          options: rows(next?.options ?? next?.data?.options).map(item => ({
            subjectId: String(item.subjectId ?? item.SubjectId ?? ''),
            facultyId: String(item.facultyId ?? item.FacultyId ?? ''),
            capacity: String(item.capacity ?? item.Capacity ?? ''),
          })),
        })
      } else {
        setSelectedId(''); setDetail(null); setDraft(emptyDraft(scopeId)); setMonitor(null)
      }
    } catch (reason) { setError(reason?.backendMessage || reason?.message || 'Elective proposals could not be loaded.') }
    finally { setLoading(false) }
  }, [scopeId, selectedId])

  useEffect(() => { void loadCatalog(); void load() }, [loadCatalog, scopeId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!selectedId || !['hod-elective-preferences', 'hod-elective-allocation', 'hod-elective-results'].includes(screen)) return
    electiveProposalApi.monitor(selectedId, { page: 1, size: 100, waitlistOnly: false })
      .then(setMonitor).catch(reason => setError(reason?.backendMessage || reason?.message || 'The preference monitor could not be loaded.'))
  }, [selectedId, screen])

  const run = async (action, success) => {
    if (busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      const result = await action()
      const savedId = idOf(record(result)) || selectedId
      setMessage(success)
      await load(savedId)
      if (['hod-elective-preferences', 'hod-elective-allocation', 'hod-elective-results'].includes(screen) && savedId) {
        setMonitor(await electiveProposalApi.monitor(savedId, { page: 1, size: 100, waitlistOnly: false }))
      }
    } catch (reason) { setError(reason?.backendMessage || reason?.message || 'The elective action could not be completed.') }
    finally { setBusy(false) }
  }

  const updateDraft = (key, value) => setDraft(current => ({ ...current, [key]: value }))
  const updateOption = (index, key, value) => setDraft(current => ({
    ...current, options: current.options.map((item, rowIndex) => rowIndex === index ? { ...item, [key]: value } : item),
  }))
  const saveProposal = (submitAfterSave = false) => {
    if (!draft.academicYearId || !draft.branchId || !draft.semesterId || !draft.title.trim() || !draft.opensAt || !draft.closesAt) {
      setError('Select an academic year, branch, and semester, then enter a title and preference dates.'); return
    }
    if (!draft.options.length || draft.options.some(item => !item.subjectId || !item.facultyId || Number(item.capacity) < 1)) {
      setError('Select a subject and department faculty, and enter a capacity greater than zero for each elective option.'); return
    }
    const body = {
      departmentId: scopeId, academicYearId: Number(draft.academicYearId), branchId: Number(draft.branchId),
      semesterId: Number(draft.semesterId), title: draft.title.trim(), opensAt: isoDate(draft.opensAt), closesAt: isoDate(draft.closesAt),
      revision, options: draft.options.map(item => ({ subjectId: Number(item.subjectId), facultyId: Number(item.facultyId), capacity: Number(item.capacity) })),
    }
    void run(async () => {
      const result = selectedId ? await electiveProposalApi.update(selectedId, body) : await electiveProposalApi.create(body)
      if (submitAfterSave && selectedId) {
        const savedProposal = record(result)
        const savedRevision = Number(savedProposal.revision ?? savedProposal.Revision ?? revision + 1)
        return electiveProposalApi.submit(selectedId, { revision: savedRevision, note: note.trim() || null })
      }
      return result
    }, submitAfterSave ? 'The proposal was saved and submitted for review.' : selectedId ? 'Proposal changes were saved.' : 'The proposal was created.')
  }
  const step = action => run(() => electiveProposalApi[action](selectedId, { revision, note: note.trim() || null }), `${action} action completed.`)
  const canEdit = ['Draft', 'Returned'].includes(currentStage)
  const title = steps[stepIndex]?.[1] || 'Elective workflow'
  const monitorData = record(monitor)
  const isProposalSetup = screen === 'hod-elective-proposal' || screen === 'hod-elective-capacity'

  return <section className="hod-card hod-elective-workflow">
    <header className="hod-elective-flow-head"><div><span>Live elective proposal workflow · Step {stepIndex + 1} of {steps.length}</span><h2>{title}</h2><p>Proposal, review, preference monitoring, allocation, and finalization sync with the backend APIs.</p></div><span className="hod-status">{currentStage}</span></header>
    <nav className="hod-elective-flow-nav" aria-label="Elective workflow steps">{steps.map(([key, label], index) => <button key={key} type="button" className={key === screen ? 'is-active' : ''} onClick={() => onOpen(key)}>{index + 1}. {label}</button>)}</nav>
    {error && <p className="hod-form-error" role="alert">{error}</p>}{catalogError && <p className="hod-form-error" role="status">{catalogError}</p>}{message && <p className="hod-form-success" role="status">{message}</p>}
    <div className="hod-elective-toolbar"><label>Backend proposal<select value={selectedId} disabled={loading || busy} onChange={event => { setMonitor(null); void load(event.target.value || null) }}><option value="">New proposal</option>{proposals.map(item => <option key={idOf(item)} value={idOf(item)}>#{idOf(item)} · {item.title || item.Title || 'Elective proposal'} · {item.stage || item.Stage}</option>)}</select></label>{selectedId && <span>Proposal #{selectedId} · Revision {revision}</span>}</div>

    {!selectedId && !isProposalSetup ? <div className="hod-elective-review-state"><span className="hod-record-icon">!</span><div><b>Create or select a proposal to continue</b><p>This workflow step needs a saved backend proposal. Complete step 1, save it, then choose it from the proposal list above.</p><button className="hod-secondary" type="button" onClick={() => onOpen('hod-elective-proposal')}>Go to Proposal</button></div></div>
    : isProposalSetup ? <>
      {screen === 'hod-elective-proposal' && <div className="hod-elective-form-grid">
        <label>Academic year<select value={draft.academicYearId} disabled={!canEdit || busy} onChange={event => updateDraft('academicYearId', event.target.value)}><option value="">Choose academic year</option>{catalog.years.map(row => { const id = field(row, 'academicYearId', 'id', 'Id'); return <option key={id} value={id}>{field(row, 'academicYearName', 'name', 'Name') || id}</option> })}</select></label>
        <label>Department<input value={scopeId ? `${field(proposal, 'departmentName', 'DepartmentName') || 'Mapped HOD department'} · ${scopeId}` : ''} readOnly /></label>
        <label>Branch<select value={draft.branchId} disabled={!canEdit || busy} onChange={event => { updateDraft('branchId', event.target.value); updateDraft('semesterId', ''); updateDraft('options', []) }}><option value="">Choose department branch</option>{departmentBranches.map(row => { const id = field(row, 'branchId', 'BranchId', 'id', 'Id'); return <option key={id} value={id}>{field(row, 'branchName', 'name', 'Name') || id}</option> })}</select></label>
        <label>Semester<select value={draft.semesterId} disabled={!canEdit || busy || !draft.branchId} onChange={event => { updateDraft('semesterId', event.target.value); updateDraft('options', []) }}><option value="">{draft.branchId && !semesterOptions.length ? 'No semesters available for this selection' : 'Choose semester'}</option>{semesterOptions.map(row => { const id = field(row, 'semesterId', 'SemesterId'); return <option key={id} value={id}>{field(row, 'semesterName', 'SemesterName', 'name', 'Name') || `Semester ${field(row, 'semesterNumber', 'SemesterNumber') || id}`}</option> })}</select></label>
        <label>Proposal title<input maxLength="150" value={draft.title} disabled={!canEdit || busy} onChange={event => updateDraft('title', event.target.value)} /></label>
        <label>Preference opens<input type="datetime-local" value={draft.opensAt} disabled={!canEdit || busy} onChange={event => updateDraft('opensAt', event.target.value)} /></label>
        <label>Preference closes<input type="datetime-local" value={draft.closesAt} disabled={!canEdit || busy} onChange={event => updateDraft('closesAt', event.target.value)} /></label>
      </div>}
      {screen === 'hod-elective-capacity' && !selectedId
        ? <div className="hod-elective-review-state"><span className="hod-record-icon">2</span><div><b>Save or select a proposal first</b><p>Faculty assignments and seat capacities load for the proposal selected above. Create the proposal in step 1, then return here to edit its options.</p></div></div>
        : <>
      <div className="hod-elective-options-heading"><div><b>{screen === 'hod-elective-capacity' ? 'Faculty assignment and seat capacity' : 'Elective options and seat capacity'}</b><small>Subjects and faculty are loaded from college APIs; server validates the selected academic scope.</small></div><button className="hod-secondary" type="button" disabled={!canEdit || busy || !draft.branchId || !draft.semesterId} onClick={() => updateDraft('options', [...draft.options, { subjectId: '', facultyId: '', capacity: '' }])}>Add elective</button></div>
      {draft.options.map((item, index) => <div className="hod-elective-option-row" key={`option-${index}`}>
        <label>Subject<select value={item.subjectId} disabled={!canEdit || busy} onChange={event => updateOption(index, 'subjectId', event.target.value)}><option value="">Choose elective subject</option>{electiveSubjects.map(row => { const id = optionId(row); return <option key={id} value={id}>{optionName(row) || id}</option> })}</select></label>
        <label>Department faculty<select value={item.facultyId} disabled={!canEdit || busy} onChange={event => updateOption(index, 'facultyId', event.target.value)}><option value="">Choose faculty</option>{departmentFaculty.map(row => { const id = facultyId(row); return <option key={id} value={id}>{facultyName(row) || id}</option> })}</select></label>
        <label>Seat capacity<input type="number" min="1" max="10000" value={item.capacity} disabled={!canEdit || busy} onChange={event => updateOption(index, 'capacity', event.target.value)} /></label>
        <button className="hod-secondary" type="button" disabled={!canEdit || busy} onClick={() => updateDraft('options', draft.options.filter((_, rowIndex) => rowIndex !== index))}>Remove</button>
      </div>)}
      {!draft.options.length && <p className="hod-empty">Add at least one elective option to prepare the proposal.</p>}
      {selectedId && !canEdit && <p className="hod-form-error">Proposal fields are locked at the {currentStage} stage. Use the workflow action to reschedule dates.</p>}
      <div className="hod-elective-actions"><button className="hod-primary" type="button" disabled={busy || loading || !canEdit} onClick={() => saveProposal(false)}>{busy ? 'Saving…' : 'Save proposal'}</button>{selectedId && <button className="hod-secondary" type="button" disabled={busy || !canEdit} onClick={() => saveProposal(true)}>Save & submit for review</button>}</div>
      </>}
    </> : <>
      <div className="hod-elective-summary">{[
        ['Proposal', field(proposal, 'title', 'Title') || '—'], ['Academic year', field(proposal, 'academicYearName', 'AcademicYearName', 'academicYearId', 'AcademicYearId') || '—'],
        ['Branch', field(proposal, 'branchName', 'BranchName', 'branchId', 'BranchId') || '—'], ['Semester', field(proposal, 'semesterName', 'SemesterName', 'semesterId', 'SemesterId') || '—'],
        ['Preference opens', field(proposal, 'opensAt', 'OpensAt') || '—'], ['Preference closes', field(proposal, 'closesAt', 'ClosesAt') || '—'],
      ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</div>
      {proposalOptions.length > 0 && <PaginatedTableRows><div className="hod-elective-table-wrap"><table className="hod-table"><thead><tr><th>Subject</th><th>Faculty</th><th>Capacity</th></tr></thead><tbody>{proposalOptions.map((item, index) => <tr key={`${item.subjectId}-${index}`}><td>{item.subjectName || subjectMap.get(String(item.subjectId))?.subjectName || item.subjectId}</td><td>{item.facultyName || facultyName(facultyMap.get(String(item.facultyId))) || item.facultyId}</td><td>{item.capacity}</td></tr>)}</tbody></table></div></PaginatedTableRows>}
      {screen === 'hod-elective-principal-review' && <div className="hod-elective-review-state"><span className="hod-record-icon">✓</span><div><b>Backend review status: {currentStage}</b><p>Approve, return, and reject actions are restricted to the College Admin role. HODs can view the live review status here.</p></div></div>}
      {screen === 'hod-elective-publish' && <ActionRow note={note} setNote={setNote} busy={busy}>
        <button className="hod-primary" type="button" disabled={busy || currentStage !== 'Approved'} onClick={() => step('publish')}>Publish to students</button>
        <label className="hod-elective-policy">New opens at<input type="datetime-local" value={draft.opensAt} onChange={event => updateDraft('opensAt', event.target.value)} disabled={busy} /></label>
        <label className="hod-elective-policy">New closes at<input type="datetime-local" value={draft.closesAt} onChange={event => updateDraft('closesAt', event.target.value)} disabled={busy} /></label>
        <button className="hod-secondary" type="button" disabled={busy || !note.trim() || !draft.opensAt || !draft.closesAt || !['Draft', 'Pending', 'Returned', 'Approved', 'Open'].includes(currentStage)} onClick={() => run(() => electiveProposalApi.reschedule(selectedId, { revision, opensAt: isoDate(draft.opensAt), closesAt: isoDate(draft.closesAt), note: note.trim() }), 'The preference window was rescheduled.')}>Reschedule preference window</button>
      </ActionRow>}
      {['hod-elective-preferences', 'hod-elective-allocation', 'hod-elective-results'].includes(screen) && <MonitorPanel monitor={monitorData} loading={busy} onRefresh={() => void run(() => electiveProposalApi.monitor(selectedId, { page: 1, size: 100, waitlistOnly: false }), 'The live preference monitor was refreshed.')} />}
      {screen === 'hod-elective-allocation' && <div className="hod-elective-actions"><button className="hod-secondary" type="button" disabled={busy || !['Preview', 'Final'].includes(currentStage)} onClick={() => step('recalculate')}>Recalculate allocation</button><button className="hod-primary" type="button" disabled={busy || currentStage !== 'Open' || new Date(proposal.closesAt ?? proposal.ClosesAt).getTime() > Date.now()} onClick={() => step('allocate')}>Run allocation</button></div>}
      {screen === 'hod-elective-results' && <div className="hod-elective-actions"><button className="hod-primary" type="button" disabled={busy || currentStage !== 'Preview'} onClick={() => step('finalize')}>Finalize and publish results</button></div>}
      {!['hod-elective-principal-review', 'hod-elective-publish', 'hod-elective-preferences', 'hod-elective-allocation', 'hod-elective-results'].includes(screen) && <ActionRow note={note} setNote={setNote} busy={busy}>
        <button className="hod-primary" type="button" disabled={busy || !['Draft', 'Returned'].includes(currentStage)} onClick={() => step('submit')}>Submit for review</button>
      </ActionRow>}
    </>}
    {selectedId && <button className="hod-secondary" type="button" disabled={busy || loading} onClick={() => void load(selectedId)}>Refresh proposal</button>}
  </section>
}

function ActionRow({ note, setNote, busy, children }) {
  return <div className="hod-elective-actions"><label className="hod-elective-policy">Workflow note<input maxLength="900" value={note} onChange={event => setNote(event.target.value)} placeholder="Optional note" disabled={busy} /></label>{children}</div>
}

function MonitorPanel({ monitor, loading, onRefresh }) {
  const counts = monitor?.counts || monitor?.summary || monitor || {}
  const metrics = [
    ['Eligible students', counts.eligible ?? counts.Eligible], ['Submitted', counts.submitted ?? counts.Submitted],
    ['Missing', counts.missing ?? counts.Missing], ['Allocated', counts.allocated ?? counts.Allocated],
    ['Waitlisted', counts.waitlisted ?? counts.Waitlisted],
  ].filter(([, value]) => value !== undefined)
  return <section className="hod-elective-monitor-panel"><div className="hod-elective-options-heading"><div><b>Live student preference monitor</b><small>Counts and demand are read from the selected proposal.</small></div><button className="hod-secondary" type="button" disabled={loading} onClick={onRefresh}>Refresh monitor</button></div>
    {metrics.length ? <div className="hod-elective-counts">{metrics.map(([label, value]) => <article key={label}><span>{label}</span><b>{value}</b></article>)}</div> : <p className="hod-empty">{loading ? 'Loading preference monitor…' : 'No monitor data yet. Refresh after students submit preferences.'}</p>}
    {Array.isArray(monitor?.demand) && monitor.demand.length > 0 && <PaginatedTableRows><div className="hod-elective-table-wrap"><table className="hod-table"><thead><tr><th>Subject ID</th><th>Capacity</th><th>First choices</th><th>Allocated</th></tr></thead><tbody>{monitor.demand.map(row => <tr key={row.subjectId}><td>{row.subjectId}</td><td>{row.capacity}</td><td>{row.firstChoices}</td><td>{row.allocated}</td></tr>)}</tbody></table></div></PaginatedTableRows>}
    {Array.isArray(monitor?.students) && monitor.students.length > 0 && <PaginatedTableRows><div className="hod-elective-table-wrap"><table className="hod-table"><thead><tr><th>Student</th><th>Section</th><th>Preference submitted</th><th>Assigned subject</th><th>Wait position</th></tr></thead><tbody>{monitor.students.map(row => <tr key={row.studentId}><td>{row.studentName || row.studentId}</td><td>{row.sectionId}</td><td>{row.submittedAt || 'Not submitted'}</td><td>{row.subjectId || '—'}</td><td>{row.waitPosition ?? '—'}</td></tr>)}</tbody></table></div></PaginatedTableRows>}
  </section>
}
