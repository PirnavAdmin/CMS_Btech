import { useEffect, useState } from 'react'
import { electiveProposalApi as api } from '../../api/apiEndpoints'
import ProposalDraft from './ProposalDraft'

const size = 25
export const utc = value => new Date(/Z$|[+-]\d\d:\d\d$/.test(value) ? value : value + 'Z')
const actions = {
  'hod-elective-submit': { Draft: 'submit', Returned: 'submit' },
  'hod-elective-publish': { Approved: 'publish' },
  'hod-elective-allocation': { Open: 'allocate' },
  'hod-elective-results': { Preview: 'finalize' },
}
const labels = { submit: 'Submit to Admin', publish: 'Publish electives', allocate: 'Run allocation', finalize: 'Publish results' }

function Pager({ page, change, more }) {
  if (page === 1 && !more) return null
  return <div className="em-pagination">
    <button disabled={page === 1} onClick={() => change(page - 1)}>Previous</button>
    Page {page}
    <button disabled={!more} onClick={() => change(page + 1)}>Next</button>
  </div>
}

export default function ProposalWorkspace({ screen, academicYearId, canEdit, onRefresh }) {
  const [rows, setRows] = useState(null)
  const [selected, select] = useState(null)
  const [page, setPage] = useState(1)
  const [version, refresh] = useState(0)
  const [error, setError] = useState('')
  const drafting = ['hod-elective-proposal', 'hod-elective-capacity'].includes(screen)
  const reload = () => { select(null); refresh(v => v + 1); onRefresh?.() }
  useEffect(() => {
    let live = true
    setRows(null)
    setError('')
    api.list({ academicYearId, page, size }).then(data => {
      if (live) setRows(data)
    }).catch(e => { if (live) setError(e.message) })
    return () => { live = false }
  }, [academicYearId, page, version])
  return <section className={screen ? 'hod-card' : 'sm-card'}>
    <div className={screen ? 'hod-elective-actions' : 'em-row-actions'}>
      <button className="sm-btn" onClick={reload}>Refresh requests</button>
      {drafting && <button className="hod-primary" onClick={() => select('new')}>New proposal</button>}
    </div>
    {error ? <p role="alert">{error}</p> : !rows ? <p>Loading proposals…</p> :
      !rows.length ? <p>No proposals on this page.</p> :
      <div className={screen ? 'hod-elective-table-wrap' : 'sm-table-wrap'}>
        <table className={screen ? 'hod-table' : 'em-table'}>
          <thead><tr><th>Proposal</th><th>Department ID</th><th>Semester ID</th><th>Stage</th><th>Closes</th><th>Details</th></tr></thead>
          <tbody>{rows.map(p => <tr key={p.id}>
            <td>{p.title}</td><td>{p.departmentId}</td><td>{p.semesterId}</td><td>{p.stage}</td>
            <td>{utc(p.closesAt).toLocaleString()}</td>
            <td><button className="sm-btn" onClick={() => select(p.id)}>View #{p.id}</button></td>
          </tr>)}</tbody>
        </table>
      </div>}
    <Pager page={page} more={rows?.length === size} change={n => { select(null); setPage(n) }} />
    {selected === 'new' ? <ProposalDraft year={academicYearId} done={reload} /> :
      selected && <Review key={selected} id={selected} {...{ screen, canEdit, drafting, reload }} />}
  </section>
}

function Review({ id, screen, canEdit, drafting, reload }) {
  const [data, setData] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    api.details(id).then(result => { if (live) setData(result) }).catch(e => { if (live) setError(e.message) })
    return () => { live = false }
  }, [id])
  if (!data) return error ? <p role="alert">{error}</p> : <p>Loading details…</p>
  const { proposal: p, options, history, sections } = data
  const action = actions[screen]?.[p.stage]
  const monitored = ['Open', 'Preview', 'Final'].includes(p.stage)
  const decide = async step => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await api.move(id, step, p.revision, note.trim() || undefined)
      reload()
    } catch (e) { setError(e.message); setBusy(false) }
  }
  return <section>
    <h3>{p.title} · {p.stage}</h3>
    <p>{[p.courseName, p.departmentName, data.branches?.map(b => b.branchName).join(", ") || p.branchName, p.academicYearName, p.semesterName].filter(Boolean).join(' / ')}</p>
    <p>{utc(p.opensAt).toLocaleString()} – {utc(p.closesAt).toLocaleString()}</p>
    {options.map(o => <p key={o.subjectId}>{o.subjectName} {o.subjectCode} {o.credits != null && '(' + o.credits + ' credits)'} · {o.facultyName} · {o.capacity} seats {o.minimumIntake > 0 && '(minimum ' + o.minimumIntake + ')'} {Number(o.cancelled) === 1 && 'Cancelled'}
      {sections.filter(q => q.subjectId === o.subjectId).map(q => <span key={q.sectionId}> · {q.sectionName} ({q.capacity})</span>)}
    </p>)}
    {history.map(h => <p key={h.revision}>Revision {h.revision} · {h.stage} {h.note} {h.actorId && 'by #' + h.actorId} {h.recordedAt && utc(h.recordedAt).toLocaleString()}</p>)}
    {error && <p role="alert">{error}</p>}
    {!screen && canEdit && p.stage === 'Pending' && <div className="em-row-actions">
      <label>Review note (required to return or reject)
        <textarea maxLength={1000} value={note} onChange={e => setNote(e.target.value)} />
      </label>
      {['Approve', 'Return', 'Reject'].map(label => <button key={label} className="sm-btn"
        disabled={busy || (label !== 'Approve' && !note.trim())}
        onClick={() => decide(label.toLowerCase())}>{label}</button>)}
    </div>}
    {drafting && ['Draft', 'Returned'].includes(p.stage) && <ProposalDraft data={data} year={p.academicYearId} done={reload} />}
    {monitored && <Monitor id={id} options={options} proposal={p}>
      {action === 'finalize' && <button className="hod-primary" disabled={busy} onClick={() => decide(action)}>Publish results</button>}
    </Monitor>}
    {action && action !== 'finalize' && <button className="hod-primary" disabled={busy}
      onClick={() => decide(action)}>{labels[action]}</button>}
  </section>
}

function Monitor({ id, options, proposal, children }) {
  const [page, setPage] = useState(1)
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setReport(null)
    api.monitor(id, { page, size }).then(data => {
      if (!live) return
      if (data.proposal.revision !== proposal.revision) setError('Proposal changed. Refresh requests.')
      else setReport(data)
    }).catch(e => { if (live) setError(e.message) })
    return () => { live = false }
  }, [id, page, proposal.revision])
  if (error) return <p role="alert">{error}</p>
  if (!report) return <p>Loading selections…</p>
  const { counts, demand, students, sections } = report
  const subject = id => options.find(o => o.subjectId === id)?.subjectName || id
  return <>
    <h3>{proposal.stage === 'Preview' ? 'Allocation preview' : proposal.stage === 'Final' ? 'Published allocation report' : 'Selection monitoring'}</h3>
    <p>Eligible {counts.eligible} · Submitted {counts.submitted} · Missing {counts.missing} · Allocated {counts.allocated} · Waitlisted {counts.waitlisted}</p>
    {sections.map(s => <p key={s.sectionId ?? 'none'}>{s.sectionName || 'No section'} · {s.submitted}/{s.eligible} submitted · {s.allocated} allocated</p>)}
    {demand.map(d => <p key={d.subjectId}>{subject(d.subjectId)} · {d.firstChoices} first choices · {d.allocated}/{d.capacity} allocated</p>)}
    <div className="sm-table-wrap"><table className="em-table hod-table">
      <thead><tr><th>Student</th><th>Preference</th><th>Subject</th><th>Waitlist</th></tr></thead>
      <tbody>{students.map(s => <tr key={s.studentId}>
        <td>{s.studentName} (#{s.studentId}) {s.sectionName}</td><td>{s.submittedAt ? 'Submitted' : 'Missing'}
          {s.submittedAt && <div>{utc(s.submittedAt).toLocaleString()}</div>}
          {s.rankings && <ol>{(Array.isArray(s.rankings) ? s.rankings : JSON.parse(s.rankings)).map(id => <li key={id}>{subject(id)}</li>)}</ol>}</td>
        <td>{subject(s.subjectId) ?? '—'}</td><td>{s.waitPosition ?? '—'}</td>
      </tr>)}</tbody>
    </table></div>
    <Pager page={page} change={setPage} more={page * size < counts.eligible} />
    {children}
  </>
}
