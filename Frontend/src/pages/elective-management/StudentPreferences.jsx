import { useEffect, useState } from 'react'
import { electiveProposalApi as api } from '../../api/apiEndpoints'

export default function StudentPreferences({ empty }) {
  const [rows, setRows] = useState(null)
  const [page, setPage] = useState(1)
  const [selected, select] = useState('')
  const [retry, refresh] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setError('')
    setRows(null)
    api.mine({ page, size: 25 }).then(data => {
      if (live) { setRows(data); select(String(data[0]?.id ?? '')) }
    }).catch(e => { if (live) setError(e.message) })
    return () => { live = false }
  }, [page, retry])
  if (error) return <p role="alert">{error} <button onClick={() => refresh(n => n + 1)}>Retry preferences</button></p>
  if (!rows) return <p>Loading preferences…</p>
  if (!rows.length && page === 1) return empty
  return <section className="student-electives-list">
    <label className="student-electives-group-select">Department electives
      <select value={selected} onChange={e => select(e.target.value)}>
        {rows.map(p => <option key={p.id} value={p.id}>{p.title} · {p.stage}</option>)}
      </select>
    </label>
    {page > 1 && <button onClick={() => setPage(page - 1)}>Previous</button>}
    {rows.length === 25 && <button onClick={() => setPage(page + 1)}>Next</button>}
    {selected && <Ballot key={selected} id={selected} />}
  </section>
}

function Ballot({ id }) {
  const [data, setData] = useState(null)
  const [ranked, rank] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [version, refresh] = useState(0)
  useEffect(() => {
    let live = true
    setData(null)
    setError('')
    api.ballot(id).then(result => {
      if (live) { setData(result); rank(result.subjectIds) }
    }).catch(e => { if (live) setError(e.message) })
    return () => { live = false }
  }, [id, version])
  if (!data) return error ? <p role="alert">{error} <button onClick={() => refresh(n => n + 1)}>Retry</button></p> : <p>Loading ballot…</p>
  const { proposal, options, assignedSubjectId, waitPosition, submittedAt } = data
  const final = proposal.stage === 'Final'
  const deadline = new Date(/Z$|[+-]\d\d:\d\d$/.test(proposal.closesAt) ? proposal.closesAt : proposal.closesAt + 'Z')
  const open = proposal.stage === 'Open' && Date.now() < deadline.getTime()
  const subject = id => options.find(o => o.subjectId === id)?.subjectName || id
  const submit = async () => {
    if (!open || saving || !ranked.length) return
    setSaving(true)
    try {
      await api.submit(id, ranked)
      refresh(n => n + 1)
    } catch (e) { setError(e.message) }
    finally { setSaving(false) }
  }
  return <>
    {final ? <p className="student-electives-period-note">{assignedSubjectId ? 'Allocated: ' + subject(assignedSubjectId)
      : waitPosition ? 'Waitlist position: ' + waitPosition : 'No allocation'}</p>
      : <p>{open ? 'Closes' : 'Closed'} {deadline.toLocaleString()}</p>}
    {submittedAt && <p role="status">Submitted preferences: {data.subjectIds.map(subject).join(' → ')}</p>}
    {open && <>
      <p>Select subjects in preference order. Uncheck a subject to remove it.</p>
      <div className="student-elective-cards">{options.map(o => {
        const pos = ranked.indexOf(o.subjectId)
        return <article className="student-elective-card" key={o.subjectId}>
          <label className="student-elective-check"><input type="checkbox" disabled={saving} checked={pos >= 0}
            onChange={() => rank(pos >= 0 ? ranked.filter(id => id !== o.subjectId) : [...ranked, o.subjectId])} />
            {pos >= 0 && (pos + 1) + '. '}{o.subjectName} · {o.facultyName}</label>
        </article>
      })}</div>
      <div className="student-electives-actions"><button className="is-primary" disabled={!ranked.length || saving}
        onClick={submit}>{submittedAt ? 'Update preferences' : 'Submit preferences'}</button></div>
    </>}
    {error && <p role="alert">{error}</p>}
  </>
}
