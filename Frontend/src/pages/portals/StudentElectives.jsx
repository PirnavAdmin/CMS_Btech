import { useEffect, useRef, useState } from 'react'
import { FiArrowDown, FiArrowUp, FiBookOpen, FiCheck, FiCheckCircle, FiClock, FiList, FiPlus, FiRefreshCw, FiX } from 'react-icons/fi'
import { API_BASE_URL, authenticatedRequest, electiveProposalApi, profileApi } from '../../api/apiEndpoints'
import { getUserCollegeId } from '../../auth/auth.js'
import './student-electives.css'

const tabs = ['Available Electives', 'My Preferences', 'My Allocations']
async function getGroup(row) {
  const data = await electiveProposalApi.ballot(row.id)
  if (data.proposal?.id !== row.id || !Array.isArray(data.options)) throw new Error('Invalid elective details.')
  const quotas = new Map((data.sections ?? []).map(q => [q.subjectId, q]))
  const options = data.options.map(item => {
    const quota = quotas.get(item.subjectId)
    return quota ? { ...item, capacity: quota.capacity, sectionName: quota.sectionName } : item
  })
  const record = { ...data.proposal, options, subjectCount: options.length, subjectIds: data.subjectIds ?? [],
    submittedAt: data.submittedAt ?? null, assignedSubjectId: data.assignedSubjectId ?? null, waitPosition: data.waitPosition ?? null }
  return record
}

async function listGroups() {
  const groups = []
  for (let page = 1; ; page++) {
    const rows = await electiveProposalApi.mine({ page, size: 100 })
    // The student list contains proposals only. Limit concurrent per-group reads.
    for (let i = 0; i < rows.length; i += 4) {
      groups.push(...await Promise.all(rows.slice(i, i + 4).map(getGroup)))
    }
    if (rows.length < 100) break
  }
  if (groups.some(group => group.assignedSubjectId)) {
    const response = await authenticatedRequest(API_BASE_URL + '/api/v1/student-portal/subjects', { suppressApiFailureNotice: true }).catch(() => null)
    const subjects = new Map((Array.isArray(response?.data) ? response.data : []).map(item => [item.subjectId, item]))
    for (const group of groups) {
      const subject = subjects.get(group.assignedSubjectId)
      const option = group.options.find(item => item.subjectId === group.assignedSubjectId)
      if (subject && option) {
        option.subjectCode = subject.subjectCode
        option.credits = subject.credits
      }
    }
  }
  return groups
}
const utcTime = stamp => stamp ? Date.parse(/(Z|[+-]\d\d:\d\d)$/i.test(stamp) ? stamp : stamp + 'Z') : NaN
const date = stamp => Number.isFinite(utcTime(stamp))
  ? new Date(utcTime(stamp)).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST'
  : 'Unavailable'
const open = row => row?.stage === 'Open' && utcTime(row.opensAt) <= Date.now() && Date.now() < utcTime(row.closesAt)
const final = row => row.stage === 'Final'
const status = row => final(row)
  ? row.assignedSubjectId ? 'Allocated' : row.waitPosition != null ? 'Waitlisted' : 'Unallocated'
  : row.submittedAt ? 'Submitted' : open(row) ? 'Open' : 'Closed'
const statusLabel = row => {
  const subject = final(row) && row.options.find(item => item.subjectId === row.assignedSubjectId)
  return subject?.subjectName ? 'Allocated: ' + subject.subjectName : status(row)
}
const tabFor = row => final(row) ? 2 : row.submittedAt ? 1 : 0
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th')
const priority = index => ['First', 'Second', 'Third'][index] || ordinal(index + 1)
const draftKey = (profile, id) => {
  const user = profile?.studentId || profile?.id
  return user ? 'student-proposal-draft:' + (profile.collegeId || getUserCollegeId()) + ':' + user + ':' + id : ''
}

function Facts({ items }) {
  return <dl className="se-facts">{items.map(([name, content]) =>
    <div key={name}><dt>{name}</dt><dd>{content || '—'}</dd></div>)}</dl>
}

function Result({ group }) {
  const assigned = group.options.find(subject => subject.subjectId === group.assignedSubjectId)
  const rank = group.subjectIds.indexOf(group.assignedSubjectId) + 1
  if (assigned) return <section className="se-result" role="status">
    <h3><FiCheckCircle /> Elective Successfully Allocated</h3>
    <h2>{assigned.subjectName}</h2>
    <Facts items={[['Subject Code', assigned.subjectCode], ['Faculty', assigned.facultyName], ['Credits', assigned.credits?.toString()],
      ['Preference Received', rank ? ordinal(rank) + ' Preference' : null], ['Elective Group', group.title]]} />
    <a className="se-primary" href="/student-portal/subjects">View My Subjects</a>
  </section>
  if (group.waitPosition != null) return <section className="se-result se-wait" role="status">
    <h3><FiClock /> You are on the Waiting List</h3>
    <h2>Waiting Position — {group.waitPosition}</h2>
    <p>A seat will be allocated automatically when an eligible vacancy becomes available.</p>
  </section>
  return <p role="status">{group.assignedSubjectId ? 'Subject details are unavailable. Check My Subjects.' : 'No subject was allocated for this group.'}</p>
}

function Tracker({ group }) {
  const done = final(group)
  const stages = ['Preferences Selected', 'Successfully Submitted', done ? 'Allocation Processed' : 'Allocation Pending', 'Final Result']
  return <ol className="se-tracker" aria-label="Application progress">{stages.map((label, i) =>
    <li key={label} className={i < 2 || done ? 'done' : i === 2 ? 'pending' : ''}>
      {i < 2 || done ? <FiCheckCircle /> : i === 2 ? <FiClock /> : <span aria-hidden="true">○</span>}{label}
    </li>)}</ol>
}

export default function StudentElectives() {
  const [profile, setProfile] = useState(null)
  const [rows, setRows] = useState([])
  const [tab, setTab] = useState(null)
  const [group, setGroup] = useState(null)
  const [chosen, setChosen] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const [dirty, setDirty] = useState(false)
  const panel = useRef(null)
  const dialog = useRef(null)
  const saving = useRef(false)
  const [, tick] = useState(0)

  useEffect(() => {
    let current = true
    Promise.all([listGroups(), profileApi.getProfile().catch(() => null)])
      .then(([list, student]) => {
        if (!current) return
        setRows(list)
        setProfile(student)
        if (!student) setNotice('Academic information could not be loaded. Refresh to try again.')
      })
      .catch(reason => { if (current) setError(reason.message || 'Could not load your electives.') })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [attempt])

  useEffect(() => {
    let timer
    const schedule = () => {
      const now = Date.now()
      const deadlines = rows.filter(r => r.stage === 'Open').flatMap(r => [utcTime(r.opensAt), utcTime(r.closesAt)]).filter(t => t > now)
      if (deadlines.length) timer = setTimeout(() => {
        tick(n => n + 1)
        if (!open(group)) setConfirm(false)
        schedule()
      }, Math.min(Math.min(...deadlines) - now, 2147483647))
    }
    schedule()
    return () => clearTimeout(timer)
  }, [rows, group])

  useEffect(() => { if (confirm) dialog.current?.showModal() }, [confirm])
  useEffect(() => { if (group) panel.current?.focus() }, [group])

  const submitted = rows.filter(row => !final(row) && row.submittedAt)
  const pending = rows.filter(row => !row.submittedAt && open(row))
  const allocated = rows.filter(row => final(row) && row.assignedSubjectId)
  const lists = [rows.filter(open), submitted, rows.filter(final)]
  const active = tab ?? (pending.length ? 0 : submitted.length ? 1 : lists[2].length ? 2 : 0)
  const stats = [['Available Groups', rows.length, FiBookOpen], ['Submitted', submitted.length, FiCheckCircle],
    ['Allocated', allocated.length, FiCheck], ['Pending', pending.length, FiClock]]
  const editable = open(group)
  const options = group?.options ?? []
  const limit = Math.min(50, options.length)
  const key = draftKey(profile, group?.id)
  const visibleIds = editable ? chosen : group?.subjectIds ?? []
  const selections = visibleIds.map(id => options.find(item => item.subjectId === id))
  const mayLeave = () => !editable || !dirty || window.confirm('Discard unsaved changes to your preferences?')
  const clear = () => {
    setGroup(null); setChosen([]); setDirty(false); setError(''); setNotice(''); setConfirm(false)
  }
  const refresh = () => {
    if (!mayLeave()) return
    clear(); setTab(null); setLoading(true); setRows([]); setAttempt(n => n + 1)
  }
  const switchTab = index => {
    if (!mayLeave()) return
    clear(); setTab(index)
  }
  const updateRow = row => {
    setRows(current => current.map(item => item.id === row.id ? { ...item, ...row } : item))
    setTab(tabFor(row))
  }
  const selectGroup = row => {
    if (busy || !mayLeave()) return
    clear()
    {
      const record = row
      const { options } = record
      let ids = record.subjectIds
      const storage = draftKey(profile, row.id)
      if (storage && open(record) && !ids.length) {
        try {
          const draft = JSON.parse(localStorage.getItem(storage))
          if (Array.isArray(draft)) ids = [...new Set(draft.map(Number))].filter(id => options.some(o => o.subjectId === id)).slice(0, 50)
        } catch { /* Device storage is optional. */ }
      }
      updateRow(record); setGroup(record); setChosen(ids)
    }
  }
  const change = ids => {
    if (busy || !open(group) || ids.length > limit || new Set(ids).size !== ids.length) return
    setChosen(ids); setDirty(true); setNotice(''); setError('')
  }
  const move = (index, offset) => {
    const next = [...chosen]
    const [id] = next.splice(index, 1)
    next.splice(index + offset, 0, id)
    change(next)
  }
  const saveDraft = () => {
    try {
      localStorage.setItem(key, JSON.stringify(chosen))
      setDirty(false); setError(''); setNotice('Draft saved on this device.')
    } catch { setError('Could not save this draft on your device.') }
  }
  const submit = async () => {
    if (saving.current || !chosen.length || !group) return
    setConfirm(false)
    if (!open(group)) { setError('The selection period has ended.'); return }
    saving.current = true
    setBusy(true); setError(''); setNotice('')
    try {
      const saved = await electiveProposalApi.saveStudentPreferences(group.id, chosen)
      const record = { ...group, subjectIds: saved.subjectIds ?? chosen, submittedAt: saved.submittedAt || new Date().toISOString() }
      updateRow(record); setGroup(record); setDirty(false)
      try { if (key) localStorage.removeItem(key) } catch { /* Storage is optional. */ }
      setNotice(group.submittedAt ? 'Preferences updated successfully.' : 'Preferences submitted successfully.')
    } catch (reason) { setError(reason.message || 'Could not submit your preferences. Please try again.') }
    finally { saving.current = false; setBusy(false) }
  }

  return <main className="portal-page student-dashboard student-electives">
    <header className="se-heading"><div><FiList /><div><h1>My Electives</h1><p>Choose subjects and track your allocation.</p></div></div>
      <button disabled={loading || busy} onClick={refresh}><FiRefreshCw /> Refresh</button></header>
    {loading ? <p role="status">Loading your electives…</p> : <>
      <Facts items={[['Academic Year', profile?.academicYear], ['Branch', profile?.branch], ['Semester', profile?.semester], ['Section', profile?.section]]} />
      <section className="se-stats" aria-label="Elective summary">{stats.map(([label, count, Icon]) =>
        <article key={label}><Icon /><div><span>{label}</span><strong>{error && !rows.length ? '—' : count}</strong></div></article>)}</section>
      {error && <p className="se-error" role="alert">{error}</p>}
      {notice && <p className="se-notice" role="status">{notice}</p>}
      <section className="se-box">
        <nav aria-label="Elective groups">{tabs.map((label, i) =>
          <button key={label} disabled={busy} aria-pressed={i === active} onClick={() => switchTab(i)}>{label} <span>{lists[i].length}</span></button>)}</nav>
        {lists[active].length ? <div className="se-scroll"><table><thead><tr>
          {['Elective Group','Subjects','Deadline','Status','Action'].map(label => <th key={label}>{label}</th>)}
        </tr></thead><tbody>{lists[active].map(row => <tr key={row.id} className={group?.id === row.id ? 'selected' : ''}>
          <th scope="row">{row.title}</th><td data-label="Subjects">{row.subjectCount ?? '—'}</td><td data-label="Deadline">{date(row.closesAt)}</td>
          <td><span className={'se-pill ' + status(row)}>{statusLabel(row)}</span></td>
          <td><button disabled={busy} onClick={() => selectGroup(row)}>{final(row) ? 'View Result' : open(row) ? row.submittedAt ? 'Edit Preferences' : 'Select Subjects' : 'View Preferences'}</button></td>
        </tr>)}</tbody></table></div> : !error && <p className="se-empty">{['No electives available for selection.', 'No submitted preferences awaiting allocation.', 'No results published yet.'][active]}</p>}
      </section>
      {busy && <p role="status">Updating electives…</p>}
      {group && <section className="se-box se-panel" tabIndex={-1} ref={panel}>
        <header className="se-heading"><div><div><h2>{group.title}</h2><p>Deadline · {date(group.closesAt)}</p></div></div>
          <button aria-label="Close panel" disabled={busy} onClick={() => switchTab(active)}><FiX /></button></header>
        {group.submittedAt && <Tracker group={group} />}
        {final(group) && <Result group={group} />}
        {editable && <p className="se-info">Select your preferred subjects in priority order. Only one subject can be allocated. Your first preference is not guaranteed. Capacity shows the seat limit, not remaining seats.</p>}
        {!editable && !final(group) && <p className="se-info">The deadline has passed. Preferences are locked.</p>}
        {!final(group) && <div className="se-scroll"><table><thead><tr>
          <th>Subject</th><th>Faculty</th><th>Credits</th><th>Capacity</th>{editable && <th>Action</th>}
        </tr></thead><tbody>{options.map(item => <tr key={item.subjectId}>
          <th scope="row">{item.subjectName}<small>{item.subjectCode}</small></th>
          <td data-label="Faculty">{item.facultyName || '—'}</td><td data-label="Credits">{item.credits ?? '—'}</td><td data-label="Capacity">{item.capacity ?? '—'}<small>{item.sectionName}</small></td>
          {editable && <td><button disabled={busy || chosen.includes(item.subjectId) || chosen.length >= limit} onClick={() => change([...chosen,item.subjectId])}>
            {chosen.includes(item.subjectId) ? <><FiCheck /> Added</> : <><FiPlus /> Add</>}</button></td>}
        </tr>)}</tbody></table></div>}
        <h3>My Preferences</h3>
        {selections.length ? <ol className="se-ranks">{selections.map((item, i) => <li key={visibleIds[i]}>
          <span>{priority(i)}</span><strong>{item?.subjectName || 'Subject unavailable'}</strong>
          {editable && <div>{[-1,1].map(offset => <button key={offset} aria-label={'Move ' + item?.subjectName + (offset < 0 ? ' up' : ' down')}
            disabled={busy || i + offset < 0 || i + offset >= chosen.length} onClick={() => move(i,offset)}>{offset < 0 ? <FiArrowUp /> : <FiArrowDown />}</button>)}
            <button aria-label={'Remove ' + item?.subjectName} disabled={busy} onClick={() => change(chosen.filter(id => id !== chosen[i]))}><FiX /></button></div>}
        </li>)}</ol> : <p>{editable ? 'Add a subject to start ranking your choices.' : 'No preferences submitted.'}</p>}
        {editable && <footer>
          <button disabled={busy} onClick={() => change(group.subjectIds)}>Reset</button>
          {key && !group.submittedAt && <button disabled={busy} onClick={saveDraft}>Save Draft</button>}
          <button className="se-primary" disabled={busy || !chosen.length || selections.includes(undefined) || (Boolean(group.submittedAt) && !dirty)} onClick={() => setConfirm(true)}>
            {group.submittedAt ? 'Update Preferences' : 'Submit Preferences'}</button>
        </footer>}
        {confirm && <dialog ref={dialog} aria-labelledby="se-confirm" onCancel={() => setConfirm(false)}>
          <h2 id="se-confirm">Submit preferences?</h2><p>{group.title}</p>
          <ol>{selections.map(item => <li key={item.subjectId}>{item.subjectName}</li>)}</ol>
          <p>You can change your preferences until {date(group.closesAt)}.</p>
          <footer><button onClick={() => setConfirm(false)}>Keep editing</button><button className="se-primary" onClick={submit}>Confirm submission</button></footer>
        </dialog>}
      </section>}
    </>}
  </main>
}
