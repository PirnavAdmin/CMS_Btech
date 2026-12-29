import { useCallback, useEffect, useMemo, useState } from 'react'
import { electiveProposalApi } from '../../api/apiEndpoints.js'

const rows = value => Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : []
const record = value => value?.proposal || value?.data?.proposal || value?.data || value || {}
const idOf = value => value?.id ?? value?.Id ?? value?.proposalId
const dateInput = value => value ? new Date(value).toISOString().slice(0, 16) : ''
const dateIso = value => value ? new Date(value).toISOString() : ''
const initialDraft = departmentId => ({ departmentId: Number(departmentId) || '', academicYearId: '', branchId: '', semesterId: '', title: '', opensAt: '', closesAt: '', options: '[\n  { "subjectId": 1, "facultyId": 1, "capacity": 40 }\n]' })

export default function HodElectives({ departmentId }) {
  const [proposals, setProposals] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [detail, setDetail] = useState(null)
  const [draft, setDraft] = useState(() => initialDraft(departmentId))
  const [monitor, setMonitor] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const proposal = record(detail)
  const options = useMemo(() => rows(detail?.options ?? detail?.data?.options), [detail])
  const revision = Number(proposal.revision ?? proposal.Revision ?? 0)
  const stage = proposal.stage ?? proposal.Stage ?? 'Draft'

  const load = useCallback(async preferredId => {
    setError('')
    try {
      const result = rows(await electiveProposalApi.list({ departmentId: Number(departmentId) || undefined, page: 1, size: 100 }))
      setProposals(result)
      const nextId = preferredId || selectedId || idOf(result[0]) || ''
      setSelectedId(nextId ? String(nextId) : '')
      if (nextId) {
        const next = await electiveProposalApi.get(nextId)
        setDetail(next)
        const p = record(next)
        setDraft({ departmentId: p.departmentId ?? departmentId ?? '', academicYearId: p.academicYearId ?? '', branchId: p.branchId ?? '', semesterId: p.semesterId ?? '', title: p.title ?? '', opensAt: dateInput(p.opensAt), closesAt: dateInput(p.closesAt), options: JSON.stringify(rows(next?.options ?? next?.data?.options).map(item => ({ subjectId: item.subjectId, facultyId: item.facultyId, capacity: item.capacity })), null, 2) })
      } else { setDetail(null); setDraft(initialDraft(departmentId)) }
    } catch (reason) { setError(reason?.backendMessage || reason?.message || 'Elective proposals load cheyyalekapoyam.') }
  }, [departmentId, selectedId])

  useEffect(() => { void load('') }, [departmentId]) // eslint-disable-line react-hooks/exhaustive-deps

  const run = async action => {
    if (busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      await action()
      setMessage('Elective proposal API lo save ayyindi.')
      await load(selectedId)
    } catch (reason) { setError(reason?.backendMessage || reason?.message || 'Elective action complete kaaledu.') }
    finally { setBusy(false) }
  }
  const payload = () => {
    const parsed = JSON.parse(draft.options)
    if (!Array.isArray(parsed) || !parsed.length) throw new Error('Options JSON lo at least oka subject option undali.')
    return { departmentId: Number(draft.departmentId), academicYearId: Number(draft.academicYearId), branchId: Number(draft.branchId), semesterId: Number(draft.semesterId), title: draft.title.trim(), opensAt: dateIso(draft.opensAt), closesAt: dateIso(draft.closesAt), options: parsed.map(item => ({ subjectId: Number(item.subjectId), facultyId: Number(item.facultyId), capacity: Number(item.capacity), ...(Array.isArray(item.sections) ? { sections: item.sections.map(section => ({ sectionId: Number(section.sectionId), capacity: Number(section.capacity) })) } : {}) })), revision }
  }
  const saveDraft = () => {
    let body
    try { body = payload() } catch (reason) { setError(reason.message); return }
    void run(async () => {
      const saved = selectedId ? await electiveProposalApi.update(selectedId, body) : await electiveProposalApi.create(body)
      const savedId = idOf(record(saved))
      if (savedId) setSelectedId(String(savedId))
    })
  }
  const step = name => run(() => electiveProposalApi[name](selectedId, { revision, note: note.trim() || null }))
  const checkMonitor = () => run(async () => setMonitor(await electiveProposalApi.monitor(selectedId, { page: 1, size: 100, waitlistOnly: false })))

  return <section className="hod-card hod-elective-workflow">
    <header className="hod-elective-flow-head"><div><span>Live elective proposal APIs</span><h2>Department elective workflow</h2><p>Proposal, approval status, preferences monitoring, allocation and finalization live backend nunchi load avuthayi.</p></div><span className="hod-status">{stage}</span></header>
    {error && <p className="hod-form-error" role="alert">{error}</p>}{message && <p className="hod-form-success" role="status">{message}</p>}
    <div className="hod-elective-form-grid">
      <label>Proposal<select value={selectedId} onChange={event => { setSelectedId(event.target.value); void load(event.target.value) }}><option value="">New proposal</option>{proposals.map(item => <option key={idOf(item)} value={idOf(item)}>#{idOf(item)} · {item.title || item.Title || 'Elective proposal'} · {item.stage || item.Stage}</option>)}</select></label>
      <label>Department ID<input type="number" min="1" value={draft.departmentId} onChange={event => setDraft({ ...draft, departmentId: event.target.value })} /></label>
      <label>Academic year ID<input type="number" min="1" value={draft.academicYearId} onChange={event => setDraft({ ...draft, academicYearId: event.target.value })} /></label>
      <label>Branch ID<input type="number" min="1" value={draft.branchId} onChange={event => setDraft({ ...draft, branchId: event.target.value })} /></label>
      <label>Semester ID<input type="number" min="1" value={draft.semesterId} onChange={event => setDraft({ ...draft, semesterId: event.target.value })} /></label>
      <label>Proposal title<input maxLength="150" value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
      <label>Preference opens<input type="datetime-local" value={draft.opensAt} onChange={event => setDraft({ ...draft, opensAt: event.target.value })} /></label>
      <label>Preference closes<input type="datetime-local" value={draft.closesAt} onChange={event => setDraft({ ...draft, closesAt: event.target.value })} /></label>
    </div>
    <label className="hod-elective-json-label">Elective options JSON<textarea rows="6" spellCheck="false" value={draft.options} onChange={event => setDraft({ ...draft, options: event.target.value })} /><small>Prathi option: subjectId, facultyId, capacity. Optional sections array lo sectionId/capacity ivvachu.</small></label>
    <div className="hod-elective-actions"><button className="hod-primary" type="button" disabled={busy} onClick={saveDraft}>Save proposal</button><button className="hod-secondary" type="button" disabled={busy || !selectedId} onClick={() => void load(selectedId)}>Refresh</button></div>
    {selectedId && <>
      <div className="hod-elective-actions"><label className="hod-elective-policy">Action note<input maxLength="900" value={note} onChange={event => setNote(event.target.value)} placeholder="Optional workflow note" /></label><span>Revision {revision} · {stage}</span></div>
      <div className="hod-elective-actions">
        <button className="hod-secondary" disabled={busy || !['Draft', 'Returned'].includes(stage)} onClick={() => step('submit')}>Submit for review</button>
        <button className="hod-secondary" disabled={busy || !['Approved'].includes(stage)} onClick={() => step('publish')}>Publish</button>
        <button className="hod-secondary" disabled={busy || !note.trim() || !['Draft', 'Pending', 'Returned', 'Approved', 'Open'].includes(stage)} onClick={() => run(() => electiveProposalApi.reschedule(selectedId, { revision, opensAt: dateIso(draft.opensAt), closesAt: dateIso(draft.closesAt), note: note.trim() }))}>Reschedule window</button>
        <button className="hod-secondary" disabled={busy || !['Open', 'Pending', 'Approved'].includes(stage)} onClick={() => step('recalculate')}>Recalculate</button>
        <button className="hod-secondary" disabled={busy || !['Open'].includes(stage)} onClick={() => step('allocate')}>Allocate</button>
        <button className="hod-primary" disabled={busy || !['Allocated'].includes(stage)} onClick={() => step('finalize')}>Finalize results</button>
        <button className="hod-secondary" disabled={busy} onClick={checkMonitor}>Monitor preferences</button>
      </div>
      {options.length > 0 && <div className="hod-elective-table-wrap"><table className="hod-table"><thead><tr><th>Subject ID</th><th>Subject</th><th>Faculty ID</th><th>Capacity</th></tr></thead><tbody>{options.map((item, index) => <tr key={`${item.subjectId}-${index}`}><td>{item.subjectId}</td><td>{item.subjectName || '—'}</td><td>{item.facultyId}</td><td>{item.capacity}</td></tr>)}</tbody></table></div>}
      {monitor && <pre className="hod-elective-monitor" aria-label="Elective preference monitor results">{JSON.stringify(monitor, null, 2)}</pre>}
      <p className="hod-form-help">Approve / return / reject actions Admin role kosam backend lo restricted. Student preference read/write endpoints Student role kosam; HOD view kosam monitor endpoint use avuthundi.</p>
    </>}
  </section>
}
