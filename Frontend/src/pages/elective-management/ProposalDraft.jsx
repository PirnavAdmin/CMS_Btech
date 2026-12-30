import { useEffect, useState } from 'react'
import { electiveProposalApi as api } from '../../api/apiEndpoints'

function localTime(value) {
  if (!value) return ''
  const date = new Date(/Z$|[+-]\d\d:\d\d$/.test(value) ? value : value + 'Z')
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export default function ProposalDraft({ data, year, done }) {
  const p = data?.proposal
  const [catalog, setCatalog] = useState(null)
  const [semester, setSemester] = useState(String(p?.semesterId ?? ''))
  const [options, setOptions] = useState(() => (data?.options || []).map(o => ({
    subjectId: o.subjectId, facultyId: o.facultyId, capacity: o.capacity, minimumIntake: o.minimumIntake ?? 0,
    sections: data.sections.filter(q => q.subjectId === o.subjectId).map(({ sectionId, capacity }) => ({ sectionId, capacity })),
  })))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    api.catalog().then(result => { if (live) setCatalog(result) }).catch(e => { if (live) setError(e.message) })
    return () => { live = false }
  }, [])
  if (!catalog) return error ? <p role="alert">{error}</p> : <p>Loading mapped subjects…</p>
  const subjects = catalog.subjects.filter(s => (!year || Number(year) === s.academicYearId) && (!p || p.departmentId === s.departmentId))
  if (!subjects.length) return <p>No mapped elective subjects for your department and academic year.</p>
  const terms = [...new Map(subjects.map(s => [s.semesterId, s])).values()]
  const available = subjects.filter(s => String(s.semesterId) === semester)
  const sections = (catalog.sections || []).filter(section => String(section.semesterId) === semester)
  const update = (id, changes) => setOptions(options.map(o => o.subjectId === id ? { ...o, ...changes } : o))
  const save = async event => {
    event.preventDefault()
    if (!available.length || !options.length || busy) return
    const form = new FormData(event.currentTarget)
    const { departmentId, academicYearId, branchId, semesterId } = available[0]
    setBusy(true)
    try {
      await api.save(p?.id, {
        departmentId, academicYearId, branchId, semesterId, title: form.get('title').trim(),
        opensAt: new Date(form.get('opensAt')).toISOString(), closesAt: new Date(form.get('closesAt')).toISOString(),
        branchIds: data?.branches?.map(b => b.branchId), revision: p?.revision ?? 0, options,
      })
      done()
    } catch (e) { setError(e.message); setBusy(false) }
  }
  return <form onSubmit={save}>
    <div className="hod-elective-form-grid">
      <label>Elective group<input name="title" required maxLength={150} defaultValue={p?.title} /></label>
      <label>Department / year / branch / semester
        <select required value={semester} onChange={e => { setSemester(e.target.value); setOptions([]) }}>
          <option value="">Select mapped semester</option>
          {terms.map(t => <option key={t.semesterId} value={t.semesterId}>{t.departmentName} · {t.academicYearName} · {t.branchName} · {t.semesterName}</option>)}
        </select>
      </label>
      <label>Opens<input type="datetime-local" required name="opensAt" defaultValue={localTime(p?.opensAt)} /></label>
      <label>Closes<input type="datetime-local" required name="closesAt" defaultValue={localTime(p?.closesAt)} /></label>
    </div>
    {available.map(s => {
      const id = s.subjectId
      const current = options.find(o => o.subjectId === id)
      return <div key={id} className="hod-elective-actions">
        <label><input type="checkbox" checked={!!current} onChange={e => setOptions(e.target.checked
          ? [...options, { subjectId: id, facultyId: '', capacity: '' }] : options.filter(o => o.subjectId !== id))} />{s.subjectName}</label>
        {current && <>
          <label>Faculty<select required value={current.facultyId} onChange={e => update(id, { facultyId: Number(e.target.value) })}>
            <option value="">Select faculty</option>
            {catalog.faculty.filter(f => f.departmentId === s.departmentId).map(f => <option key={f.facultyId} value={f.facultyId}>{f.facultyName}</option>)}
          </select></label>
          {sections.map(section => {
            const quotas = current.sections || []
            const quota = quotas.find(q => q.sectionId === section.sectionId)
            const others = quotas.filter(q => q !== quota)
            const setSeats = seats => {
              const next = seats == null ? others : [...others, { sectionId: section.sectionId, capacity: seats }]
              update(id, { sections: next, capacity: next.reduce((sum, q) => sum + Number(q.capacity), 0) || '' })
            }
            return <div key={section.sectionId}>
              <label><input type="checkbox" checked={!!quota} onChange={e => setSeats(e.target.checked ? '' : null)} />Restrict seats to {section.sectionName}</label>
              {quota && <label>{section.sectionName} seats<input type="number" required min="1" max="10000" value={quota.capacity} onChange={e => setSeats(Number(e.target.value) || '')} /></label>}
            </div>
          })}
          <label>Seats<input readOnly={!!current.sections?.length} type="number" min="1" max="10000" required value={current.capacity}
            onChange={e => update(id, { capacity: Number(e.target.value) || '' })} /></label>
        </>}
      </div>
    })}
    {error && <p role="alert">{error}</p>}
    <button className="hod-primary" disabled={busy || !options.length || !available.length}>Save draft</button>
  </form>
}
